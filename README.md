# Pi Setting

记录我日常使用的 Pi 设置：插件组合、工具选择、界面习惯，以及上下文管理配置。

仓库只收录可共享的工作流配置，插件按本机实际安装版本固定 npm 包版本；不收录模型与提供商配置、模型兼容扩展、凭据、会话及缓存。

这套组合主要围绕代码定位与修改、外部资料检索和长会话展开：代码检索使用 `rg` / 带锚点的 `grep`；文件修改使用[行锚点工具](config/pi-hashline-edit-pro/config.json)；网络搜索、网页提取和研究汇总由 Parallel 提供。Magic Context 负责会话上下文压缩、恢复和持久记忆。

## 安装与复现

验证环境：Linux，Pi `1.10.0`，Node.js `22.23.5`。可用 `npm install -g --ignore-scripts @earendil-works/pi-coding-agent@1.10.0` 安装宿主，用 `pi --version` 和 `node --version` 核对版本。脚本工具说明使用了 [Pi 1.9.0 新增的 `api()`](https://github.com/earendil-works/pi/releases/tag/v1.9.0)。

按下表放置文件（默认路径）。已有配置请逐项合并，保留自己的模型、凭据和其他扩展。

| 仓库 | 本机 |
|---|---|
| `agent/` 下的文件和子目录 | `~/.pi/agent/`，保持相对路径 |
| `config/rpiv-i18n/locale.json` | `~/.config/rpiv-i18n/locale.json` |
| `config/pi-hashline-edit-pro/config.json` | `~/.config/pi-hashline-edit-pro/config.json` |
| `config/cortexkit/magic-context.jsonc` | `~/.config/cortexkit/magic-context.jsonc` |
| `config/mcp/mcp.example.json`（可选） | `~/.pi/agent/mcp.json`，先安装下文的 AOCI |

- **Pi**：首次启动会尝试安装 `settings.json` 中的插件，用 `pi list` 核对。自行配置模型提供商和登录凭据；更新配置后重启 Pi。
- **Magic Context**：要自动生成历史摘要，请在本机 `historian.pi` 中补上 `"model": "提供商/模型ID"`，使用已授权的实际模型。共享文件只设了推理等级。未指定模型时，[Pi 不会继承会话模型生成摘要](https://raw.githubusercontent.com/cortexkit/magic-context/d155b1a7dba8e94e76e851f4f4b45f56a290c0e1/CONFIGURATION.md)，但插件仍会接管压缩。若要使用 Pi 原生压缩，请在 Magic Context 配置中将 `compaction.enabled` 设为 `false`。
- **Parallel**：在 Pi 中运行 `/login parallel`，或在启动前设置环境变量 `PARALLEL_API_KEY`。用 `/parallel-login` 查看认证状态。

## 配置特点

- **中文与主题**：中文界面使用内置 `dark` 主题和常规 TUI 模式，另保留可选的自定义主题 [`wallpaper-dark`](agent/themes/wallpaper-dark.json)。
- **图片粘贴**：[`keybindings.json`](agent/keybindings.json) 将剪贴板图片粘贴绑定为 `Alt+V`。
- **全局工具选择**：通过本地 `/tools` 为工具选择常驻、仅脚本调用（`codemode`）、按需加载或禁用；配置保存在 [`tool-selection.json`](agent/tool-selection.json)，跨项目和会话共用。网页检索和撤销通过 `codemode` 调用，记忆搜索和多代理工作流等工具通过 `load_tools` 按需展开，展开状态仅在当前分支生效。
- **思考与重试**：[`settings.json`](agent/settings.json) 中默认思考等级为 `xhigh`，显示思考内容，并启用自动重试。
- **子代理**：[`subagents.json`](agent/subagents.json) 将后台子代理并发上限设为 10、嵌套子代理并发上限设为 2；使用精简工具描述，并显示所用模型。
- **只读子代理**：[`Explore`](agent/agents/Explore.md) 和 [`Plan`](agent/agents/Plan.md) 覆盖同名内置定义，默认只向模型提供 `read`、`grep`、`outline` 和 `bash`。Bash 的只读要求由提示词约束，不是文件系统沙箱。
- **上下文管理**：[Magic Context](config/cortexkit/magic-context.jsonc) 对所有模型使用 `light` 预设，精简系统提示词和 `ctx_*` 工具及参数说明。启用会话压缩、恢复和待办覆盖层，执行阈值为 85%；同时开启持久记忆、自动搜索和自动提升。Git 提交索引、dreamer 和 sidekick 仍关闭。共享配置不启用 embedding；需要向量检索时请在本机配置服务和凭据。
- **代码原则**：[`APPEND_SYSTEM.md`](agent/APPEND_SYSTEM.md) 要求保持最小 diff、测试只覆盖核心行为和必要回归风险，并禁止无实际用途的 Hash、Checksum 和 Fingerprint。

## Pi 插件

| 插件 | 版本 | 作用 |
|---|---|---|
| `@juicesharp/rpiv-ask-user-question` | `2.15.0` | 通过选项、预览等方式向用户提出结构化问题 |
| `@juicesharp/rpiv-i18n` | `2.15.0` | 中文界面 |
| `pi-token-stats` | `0.1.1` | Token 用量统计 |
| `pi-hashline-edit-pro` | `7.1.1` | 基于行锚点读取、搜索和编辑文件，支持局部替换与撤销修改 |
| `@cortexkit/pi-magic-context` | `0.49.55` | 会话上下文压缩、恢复、待办覆盖层与持久记忆 |
| [`@parallel-web/pi-extension`](https://github.com/parallel-web/parallel-npm-packages/tree/main/packages/pi-extension) | `1.3.0` | `web_search` 搜索来源，`web_fetch` 提取网页，`web_research` 汇总研究并提供来源 |
| [`@tintinweb/pi-subagents`](https://github.com/tintinweb/pi-subagents) | `0.25.0` | 子代理执行、并发调度与脚本化工作流编排 |

## 本地扩展

| 扩展 | 作用 |
|---|---|
| [`tools.ts`](agent/extensions/tools.ts) | 提供 `/tools` 全局工具暴露策略，跨项目和会话保存工具选择 |

## MCP 服务

Pi 从用户级 `~/.pi/agent/mcp.json` 读取服务配置（[共享示例](config/mcp/mcp.example.json)）。`autoEnableCodemode` 为 `false`，`codemode` 已在全局工具选择中启用。从 [AOCI v0.2.0-rc5 发布页](https://github.com/aoci-spec/aoci-code/releases/tag/v0.2.0-rc5) 按平台安装并将 `aoci` 加入 `PATH`，运行 `aoci --version` 核对。示例按命令名启动，不锁定可执行文件版本。

| 服务 | 版本 | 作用 |
|---|---|---|
| `aoci` | `0.2.0-rc5` | 默认启用，通过 `aoci mcp` 提供仓库索引工具 |
| `@playwright/mcp` | `0.0.82` | 默认禁用；启用后使用 `/usr/bin/firefox`，以无头、隔离模式运行 |

## 回归测试

仅开发工具选择器时需要在仓库根目录安装测试依赖。测试使用临时配置目录和模拟的 Pi 事件，不调用模型。

```sh
npm install --ignore-scripts --no-save --no-package-lock @earendil-works/pi-coding-agent@1.10.0
node --test tests/tools.test.mjs
```

## 目录结构

```text
pi-setting/
├── README.md
├── .gitignore                       # 排除凭据、会话、缓存和依赖
├── tests/tools.test.mjs             # 工具选择器回归测试
├── agent/
│   ├── settings.json                # Pi 设置与插件版本
│   ├── keybindings.json             # 快捷键
│   ├── APPEND_SYSTEM.md             # 代码原则
│   ├── tool-selection.json          # 全局工具选择
│   ├── subagents.json               # 子代理并发与模型显示设置
│   ├── agents/                      # Explore、Plan 的工具范围和任务提示词
│   ├── extensions/
│   │   ├── tools.ts                 # 工具暴露策略扩展
│   │   └── tools.LICENSE            # 上游 MIT 许可
│   └── themes/wallpaper-dark.json   # 自定义深色主题
└── config/
    ├── rpiv-i18n/locale.json         # 中文界面设置
    ├── pi-hashline-edit-pro/config.json  # 行锚点工具设置
    ├── cortexkit/
    │   └── magic-context.jsonc      # 会话压缩与持久记忆
    └── mcp/mcp.example.json          # MCP 服务配置示例
```
