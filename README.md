# Pi Setting

记录我日常使用的 Pi 设置：插件组合、工具选择、界面习惯，以及上下文管理配置。

仓库只收录可共享的工作流配置，插件按本机实际安装版本固定 npm 包版本；不收录模型与提供商配置、模型兼容扩展、凭据、会话及缓存。

这套组合主要围绕代码定位与修改、外部资料检索和长会话展开：代码检索使用 `rg` / `anchor_grep`；文件修改使用行锚点工具；网络搜索、网页提取和研究汇总由 Parallel 提供，需要浏览器交互时使用 Playwright。Magic Context 负责当前会话的上下文压缩与恢复，不承担跨会话记忆。

## 配置特点

- **中文与主题**：中文界面搭配自定义深色主题 [`wallpaper-dark`](agent/themes/wallpaper-dark.json)，使用常规 TUI 模式。
- **图片粘贴**：[`keybindings.json`](agent/keybindings.json) 将剪贴板图片粘贴绑定为 `Alt+V`。
- **全局工具选择**：通过本地 `tools.ts` 扩展管理工具开关，选择保存在 [`tool-selection.json`](agent/tool-selection.json)，跨项目和会话共用；包含行锚点编辑、网页检索、上下文管理、子代理与工作流等工具选择。
- **思考与重试**：[`settings.json`](agent/settings.json) 中默认思考等级为 `xhigh`，显示思考内容，并启用自动重试。
- **子代理**：[`subagents.json`](agent/subagents.json) 将后台子代理并发上限设为 4、嵌套子代理并发上限设为 2，并显示所用模型。
- **上下文管理**：Magic Context 启用当前会话压缩、恢复和待办覆盖层，执行阈值设为 85%；关闭持久记忆、自动记忆搜索与提升、Git 提交索引、dreamer、sidekick 和 embedding；另有[自定义行为说明](config/cortexkit/magic-context-compression-only.md)约束其使用范围。
- **代码原则**：[`APPEND_SYSTEM.md`](agent/APPEND_SYSTEM.md) 要求保持最小 diff、测试只覆盖当前改动，并禁止无实际用途的 Hash、Checksum 和 Fingerprint。
- **项目交接**：在仓库根目录维护 `progress.md`，记录目标与边界、当前状态、关键决策与坑、下一步；不纳入版本控制。

## Pi 插件

| 插件 | 版本 | 作用 |
|---|---|---|
| `@juicesharp/rpiv-ask-user-question` | `2.15.0` | 通过选项、预览等方式向用户提出结构化问题 |
| `@juicesharp/rpiv-i18n` | `2.15.0` | 中文界面 |
| `pi-token-stats` | `0.1.1` | Token 用量统计 |
| `pi-hashline-edit-pro` | `7.2.0` | 基于行锚点读取、搜索和编辑文件，支持局部替换与撤销修改 |
| `@cortexkit/pi-magic-context` | `0.49.68` | 当前会话的上下文压缩、恢复与待办覆盖层；本工作流不启用持久记忆 |
| [`@parallel-web/pi-extension`](https://github.com/parallel-web/parallel-npm-packages/tree/main/packages/pi-extension) | `1.3.0` | `web_search` 搜索来源，`web_fetch` 提取网页，`web_research` 汇总研究并提供来源 |
| [`@tintinweb/pi-subagents`](https://github.com/tintinweb/pi-subagents) | `0.26.2` | 子代理执行、并发调度与脚本化工作流编排 |

## 本地扩展

| 扩展 | 作用 |
|---|---|
| [`tools.ts`](agent/extensions/tools.ts) | 提供 `/tools` 全局工具开关，跨项目和会话保存工具选择 |

## MCP 服务

由 Pi 内置 MCP 接入（用户级 `~/.pi/agent/mcp.json`，示例见 [`mcp.example.json`](config/mcp/mcp.example.json)）：自动启用 `codemode`，Playwright 工具仅通过 `codemode` 暴露。共享示例将本机缓存中的启动路径替换为固定版本的 `npx` 命令。

| 服务 | 版本 | 作用 |
|---|---|---|
| `@playwright/mcp` | `0.0.82` | 浏览器自动化、网页交互与页面检查，当前浏览器路径为 `/usr/bin/chromium` |

## 目录结构

```text
pi-setting/
├── README.md
├── .gitignore                       # 排除凭据、会话、缓存和依赖
├── agent/
│   ├── settings.json                # Pi 设置与插件版本
│   ├── keybindings.json             # 快捷键
│   ├── APPEND_SYSTEM.md             # 代码原则与项目交接记录要求
│   ├── tool-selection.json          # 全局工具选择
│   ├── subagents.json               # 子代理并发与模型显示设置
│   ├── extensions/
│   │   ├── tools.ts                 # 工具开关扩展
│   │   └── tools.LICENSE            # 上游 MIT 许可
│   └── themes/wallpaper-dark.json   # 自定义深色主题
└── config/
    ├── rpiv-i18n/locale.json         # 中文界面设置
    ├── cortexkit/
    │   ├── magic-context.jsonc      # 仅当前会话压缩的配置
    │   └── magic-context-compression-only.md # 自定义上下文管理规则
    └── mcp/mcp.example.json          # MCP 服务配置示例
```
