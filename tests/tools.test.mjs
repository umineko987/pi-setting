import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, test } from "node:test";

const dir = mkdtempSync(join(tmpdir(), "pi-tools-"));
after(() => rmSync(dir, { recursive: true, force: true }));
process.env.PI_CODING_AGENT_DIR = dir;
const { default: install } = await import("../agent/extensions/tools.ts");
const file = join(dir, "tool-selection.json");
const selection = readFileSync(new URL("../agent/tool-selection.json", import.meta.url));
beforeEach(() => writeFileSync(file, selection));

function session() {
	const registered = ["read", "grep", "write", "edit", "ls", "ctx_search", "ctx_memory", "load_tools"]
		.map(name => ({ name, exposure: "direct", sourceInfo: { path: "test" } }));
	const events = {}, commands = {}, branch = [], errors = [];
	let active = ["read"], loader;
	const ctx = {
		mode: "tui",
		sessionManager: { getBranch: () => branch },
		ui: { notify: message => errors.push(message), custom: () => assert.fail("不应打开可写面板") },
	};
	install({
		on: (name, fn) => { events[name] = () => fn({}, ctx); },
		registerCommand: (name, command) => { commands[name] = () => command.handler("", ctx); },
		registerTool: tool => { loader = tool; },
		getAllTools: () => registered,
		getActiveTools: () => active,
		setActiveTools: names => { active = names; },
		appendEntry: (customType, data) => branch.push({ type: "custom", customType, data }),
	});
	function visible(snapshot = active) {
		if (!active.includes(loader.name)) return snapshot;
		const declared = registered.filter(tool => active.includes(tool.name));
		const { hiddenDeclarations } = loader.prepareLoadout({ declared, callable: declared });
		return snapshot.filter(name => !hiddenDeclarations.includes(name));
	}
	return { events, commands, branch, errors, loader, visible, get active() { return active; } };
}

test("仓库工具名单启用 grep，不启用原生 edit", async () => {
	const s = session();
	await s.events.session_start();
	assert.deepEqual(s.visible(), ["read", "grep", "write", "load_tools"]);
});

test("子代理第二轮：过滤已生成的快照和实际活动工具，不放宽子代理范围", async () => {
	writeFileSync(file, JSON.stringify({ version: 2, tools: { read: "direct", write: "direct" } }));
	const s = session();
	await s.events.session_start();
	s.active.splice(s.active.indexOf("write"), 1); // 子代理不允许 write
	await s.events.before_agent_start();
	assert.deepEqual(s.visible(), ["read"]);
	s.active.push("grep", "ls"); // pi-subagents 的 turn_end 监听器重新激活工具
	const snapshot = [...s.active]; // Pi 在 turn_start 前已记录工具变化
	await s.events.turn_start();
	assert.deepEqual(s.visible(snapshot), ["read"]);
	assert.deepEqual(s.active, ["read", "load_tools"]);
});

test("按需加载只在当前分支生效，切回后恢复", async () => {
	const s = session();
	await s.events.session_start();
	await s.loader.execute("id", { group: "memory" });
	assert.ok(s.visible().includes("ctx_search"));
	const entry = s.branch.pop();
	await s.events.session_tree();
	assert.ok(!s.visible().includes("ctx_search"));
	s.branch.push(entry);
	await s.events.session_tree();
	assert.ok(s.visible().includes("ctx_search"));
});

test("配置缺失时初始化，读取失败时不打开面板、不覆盖原文件", async () => {
	rmSync(file);
	const s = session();
	await s.events.session_start();
	assert.deepEqual(JSON.parse(readFileSync(file, "utf8")).tools, { read: "direct" });
	for (const raw of ['{"version":', '{"version":2,"tools":{"read":"invalid"}}']) {
		writeFileSync(file, raw);
		await s.commands.tools();
		assert.match(s.errors.pop(), /无法读取全局工具配置/);
		assert.equal(readFileSync(file, "utf8"), raw);
	}
});
