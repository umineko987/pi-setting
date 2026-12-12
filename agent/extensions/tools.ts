/**
 * /tools 管理全局暴露策略；按需展开的工具只在当前会话分支生效。
 */

import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
	getAgentDir,
	getSettingsListTheme,
	type ExtensionAPI,
	type ExtensionContext,
	type ToolInfo,
} from "@earendil-works/pi-coding-agent";
import { Container, type SettingItem, SettingsList, truncateToWidth } from "@earendil-works/pi-tui";
import { Type } from "typebox";

const LOADER = "load_tools";
const MODES = ["direct", "codemode", "deferred"] as const;
type Mode = (typeof MODES)[number];
interface ToolsState {
	version: 2;
	tools: Record<string, Mode>;
}

const GROUPS = [
	{ id: "editing", hint: "file editing and undo", tools: ["read", "outline", "grep", "write", "replace", "replace_match", "insert", "undo_last_change"] },
	{ id: "web", hint: "search, fetch and research", tools: ["web_search", "web_fetch", "web_research"] },
	{ id: "memory", hint: "search history and manage durable memories", tools: ["ctx_search", "ctx_memory", "ctx_expand", "ctx_reduce", "ctx_note"] },
	{ id: "subagent", hint: "delegate, fetch results or steer agents", tools: ["Agent", "get_subagent_result", "steer_subagent"] },
	{ id: "workflow", hint: "multi-agent workflows ONLY on explicit user request", tools: ["SubagentWorkflow"] },
];

function groupOf(name: string) {
	return GROUPS.find((group) => group.tools.includes(name));
}

// 原生间接工具不受 setActiveTools 的开关控制，MCP 仍由 /mcp 管理。
function managed(tool: ToolInfo): boolean {
	// 工作流按请求注入的返回通道，不是全局可选工具。
	if (tool.sourceInfo.source === "sdk" && tool.name === "StructuredOutput") return false;
	return tool.name !== LOADER && tool.sourceInfo.path !== "builtin:mcp" && !tool.name.startsWith("mcp__") &&
		(tool.exposure === "direct" || tool.exposure === "model-only");
}

function modesFor(tool: ToolInfo): string[] {
	if (tool.name === "codemode") return ["direct", "disabled"];
	if (tool.exposure === "model-only") return ["direct", "deferred", "disabled"];
	return [...MODES, "disabled"];
}

const STATE_PATH = join(getAgentDir(), "tool-selection.json");

function loadGlobalState(): ToolsState | undefined {
	let raw: string;
	try {
		raw = readFileSync(STATE_PATH, "utf8");
	} catch (error) {
		if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
			return undefined;
		}
		throw error;
	}

	const parsed = JSON.parse(raw);
	if (parsed?.version === 1 && Array.isArray(parsed.enabledTools) && parsed.enabledTools.every((n: unknown) => typeof n === "string")) {
		return { version: 2, tools: Object.fromEntries(parsed.enabledTools.map((name: string) => [name, "direct"])) };
	}
	if (parsed?.version !== 2 || !parsed.tools || typeof parsed.tools !== "object" || Array.isArray(parsed.tools) ||
		!Object.values(parsed.tools).every((mode) => MODES.includes(mode as Mode))) {
		throw new Error(`无效的工具配置文件：${STATE_PATH}`);
	}
	return parsed;
}

function saveGlobalState(state: ToolsState): void {
	mkdirSync(dirname(STATE_PATH), { recursive: true });
	const temporaryPath = `${STATE_PATH}.${process.pid}.${Date.now()}.tmp`;

	try {
		writeFileSync(temporaryPath, `${JSON.stringify(state, null, 2)}\n`, {
			encoding: "utf8",
			mode: 0o600,
		});
		renameSync(temporaryPath, STATE_PATH);
	} finally {
		rmSync(temporaryPath, { force: true });
	}
}

export default function toolsExtension(pi: ExtensionAPI) {
	let modes = new Map<string, Mode>();
	let loaded = new Set<string>();
	const disabled = new Set<string>();

	function modeFor(name: string, hasCodemode: boolean) {
		const mode = modes.get(name);
		return mode === "codemode" && !hasCodemode ? "deferred" : mode;
	}

	function currentState(): ToolsState {
		return { version: 2, tools: Object.fromEntries(modes) };
	}

	function applyTools(): void {
		const active = new Set(pi.getActiveTools());
		const names: string[] = [];
		disabled.clear();
		for (const tool of pi.getAllTools()) {
			if (managed(tool)) {
				if (modes.has(tool.name)) names.push(tool.name);
				else disabled.add(tool.name);
			} else if (tool.name !== LOADER && active.has(tool.name)) {
				names.push(tool.name);
			}
		}
		// 即使没有按需工具，也保留声明过滤器；没有可加载的组时它会隐藏自己。
		names.push(LOADER);
		pi.setActiveTools(names);
	}

	function restoreGlobalState(ctx: ExtensionContext): boolean {
		try {
			const saved = loadGlobalState();
			if (saved) {
				modes = new Map(Object.entries(saved.tools));
			} else {
				const active = new Set(pi.getActiveTools());
				const selected = pi.getAllTools().filter((tool) => managed(tool) && active.has(tool.name));
				modes = new Map(selected.map((tool) => [tool.name, "direct"]));
				saveGlobalState(currentState());
			}
			const entry = ctx.sessionManager.getBranch().findLast((item) => item.type === "custom" && item.customType === "tools-loaded");
			loaded = new Set(entry?.type === "custom" ? entry.data as string[] : []);
			applyTools();
			return true;
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			ctx.ui.notify(`无法读取全局工具配置：${message}`, "error");
			return false;
		}
	}

	function reveal(names: string[]): void {
		const fresh = names.filter((name) => !loaded.has(name));
		if (!fresh.length) return;
		for (const name of fresh) loaded.add(name);
		pi.appendEntry("tools-loaded", [...loaded]);
		// 重新计算声明，不改变其他扩展或子代理当前的工具范围。
		pi.setActiveTools(pi.getActiveTools());
	}

	// 内置 tool_search 只索引原生 codemode/deferred。对第三方 direct 工具，
	// 保留原注册和调用链，只从模型请求中移除声明及其规则。
	pi.registerTool({
		name: LOADER,
		label: "按需加载工具",
		exposure: "model-only",
		defaultActive: false,
		description: "Reveal deferred tools for this branch.",
		parameters: Type.Object({ group: Type.String({ description: "Group ID or exact deferred tool name" }) }),
		prepareLoadout({ declared, callable }) {
			const codemode = declared.find((tool) => tool.name === "codemode" && !disabled.has(tool.name));
			const scripts: string[] = [];
			// Pi 在 turn_start 前已生成快照；过滤整段历史里被重新激活的声明。
			const hidden = [...disabled];
			const groups = new Set<string>();
			for (const { name } of declared) {
				const mode = modeFor(name, !!codemode);
				if (mode === "codemode" && callable.some((tool) => tool.name === name)) {
					scripts.push(name);
					hidden.push(name);
				} else if (mode === "deferred") {
					const group = groupOf(name);
					groups.add(group ? `${group.id}: ${group.hint}` : name);
					if (!loaded.has(name)) hidden.push(name);
				}
			}
			const descriptions: Record<string, string> = {};
			if (groups.size) {
				descriptions[LOADER] = `Load a group for direct use from the next call on this branch: ${[...groups].join("; ")}.`;
			} else {
				hidden.push(LOADER);
			}
			if (codemode && scripts.length) {
				descriptions.codemode = `${codemode.description}\nScript-only tools: ${scripts.join(", ")}. Look up with await api(name).`;
			}
			return { hiddenDeclarations: hidden, descriptions };
		},
		async execute(_id, { group }) {
			const active = pi.getActiveTools();
			const hasCodemode = active.includes("codemode");
			const names = active.filter((name) => modeFor(name, hasCodemode) === "deferred" &&
				(groupOf(name)?.id === group || name === group));
			if (!names.length) throw new Error(`Unknown or unavailable deferred group: ${group}`);
			reveal(names);
			return { content: [{ type: "text", text: `Available next call: ${names.join(", ")}` }], details: { loaded: names } };
		},
	});

	pi.on("tool_result", (event) => {
		if (event.toolName !== "Agent" || event.isError) return;
		reveal(pi.getActiveTools().filter((name) => modes.get(name) === "deferred" &&
			(name === "get_subagent_result" || name === "steer_subagent")));
	});

	pi.registerCommand("tools", {
		description: "全局配置工具暴露方式（常驻、脚本、按需、禁用）",
		handler: async (_args, ctx) => {
			if (ctx.mode !== "tui") {
				ctx.ui.notify("/tools 仅支持 TUI 模式", "error");
				return;
			}

			// 每次打开面板都重新读取全局状态，以接收其他会话的修改。
			if (!restoreGlobalState(ctx)) return;

			await ctx.ui.custom((tui, theme, _kb, done) => {
				const items: SettingItem[] = pi.getAllTools().filter(managed).map((tool) => ({
					id: tool.name,
					label: `[${groupOf(tool.name)?.id ?? tool.namespace?.name ?? "other"}] ${tool.name}`,
					currentValue: modes.get(tool.name) ?? "disabled",
					values: modesFor(tool),
					description: tool.name === "codemode" ? "关闭后，脚本工具改为按需加载。" : undefined,
				})).sort((a, b) => a.label.localeCompare(b.label));

				const container = new Container();
				container.addChild(
					new (class {
						render(width: number) {
							return [
								theme.fg("accent", theme.bold(truncateToWidth("工具配置（全局）", width))),
								truncateToWidth("direct 常驻 · codemode 脚本 · deferred 按需 · disabled 禁用", width), "",
							];
						}
						invalidate() {}
					})(),
				);

				const settingsList = new SettingsList(
					items,
					Math.min(items.length + 2, 15),
					getSettingsListTheme(),
					(id, newValue) => {
						const previous = modes.get(id);
						if (newValue === "disabled") modes.delete(id);
						else modes.set(id, newValue as Mode);
						try {
							const state = currentState();
							saveGlobalState(state);
							pi.appendEntry("tools-config", state);
							if (loaded.delete(id)) pi.appendEntry("tools-loaded", [...loaded]);
							applyTools();
						} catch (error) {
							if (previous) modes.set(id, previous);
							else modes.delete(id);
							settingsList.updateValue(id, previous ?? "disabled");
							const message = error instanceof Error ? error.message : String(error);
							ctx.ui.notify(`无法保存全局工具配置：${message}`, "error");
						}
					},
					() => done(undefined),
					{ enableSearch: true },
				);

				container.addChild(settingsList);

				return {
					capturesViewportInput: settingsList.capturesViewportInput,
					render(width: number) {
						return container.render(width);
					},
					invalidate() {
						container.invalidate();
					},
					handleInput(data: string) {
						settingsList.handleInput?.(data);
						tui.requestRender();
					},
				};
			});
		},
	});

	// 每个新建、恢复、派生或重载的会话都应用同一份全局选择。
	pi.on("session_start", async (_event, ctx) => {
		restoreGlobalState(ctx);
	});

	// pi-subagents 在扩展的 turn_end 之后重算工具范围。这里只移除禁用项，
	// 不能用 applyTools() 把子代理自己排除的工具加回去。
	function removeDisabled(): void {
		const active = pi.getActiveTools();
		if (active.some((name) => disabled.has(name))) {
			pi.setActiveTools(active.filter((name) => !disabled.has(name)));
		}
	}
	pi.on("before_agent_start", removeDisabled);
	pi.on("turn_start", removeDisabled);

	// 全局策略不随树导航回退，仅还原目标分支已展开的工具。
	pi.on("session_tree", async (_event, ctx) => {
		restoreGlobalState(ctx);
	});
}
