# 每日活动日历 · Orca Daily Calendar

> 在 Orca 右侧栏按天回看你和 AI 都做了什么：会话、Token、费用、活跃时段与半年热力图。

[![GitHub release](https://img.shields.io/github/v/release/yorinki/orca-daily-calendar)](https://github.com/yorinki/orca-daily-calendar/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

![每日活动日历面板截图](docs/screenshot.png)

移植自 Hermes 的 `hermes-daily-calendar` 插件，并针对 Orca 重新设计数据层与交互：把 Orca 本机的多 Agent 会话索引与 Hermes 状态库合并成一份每日用量日历。

## 功能

- **月历**：每天显示 Token、主要工作会话标题或 AI 小结、模型圆点与费用；今天 / 选中 / 周末清晰区分。
- **KPI 概览**：工作会话数（单独标注定时 / 后台任务）、Token（含缓存 / 计费一键切换）、费用、活跃天数、最忙一天，并与上月对比。
- **当天详情**：合并各 Agent 会话生成的「当天工作」摘要（按项目分组）、AI 小结、输入 / 输出 / 缓存 / 费用、24 小时时间条、当天会话列表（工作会话优先，定时 / 后台标记为「后台」）。
- **多 Agent 按天归集**：长会话按 Orca 消息索引里的消息时间拆分到实际活跃的每一天，Token / 费用按消息数比例分摊，不再只算在会话创建当天。
- **摘要不再只来自 Hermes**：Hermes 的每日小结定时任务现在也会读取 Orca 其它 Agent 的活跃会话，生成覆盖全部 Agent 的 AI 小结（`scope: "all-agents"`）；插件优先显示它。旧版只覆盖 Hermes 的小结仅用于 Hermes 会话为主的日期，其余日期按所有工作会话标题自动生成「当天工作」摘要。
- **后台任务降噪**：Hermes cron（信息差雷达、GitHub 热点、日历小结）与 Orca 的 Look around / Tidy-up 计入 Token 和费用，但不计入工作会话数、不占用每日摘要，在会话列表中置底并标记为「后台」。
- **会话详情**：点击任意会话就地展开，查看 Agent、模型、项目路径、分支、消息数、API / 工具调用、Token 明细和恢复命令（可一键复制）。
- **统计图**：每日 Token 柱状图、周 × 小时活跃热力图、模型构成环图、Agent 构成、项目 Top、近半年热力图（点格子跳转到那天）。
- **主题与布局**：配色全部取自 Orca 主题变量，深浅色自动跟随；兼容窄侧栏与宽面板，支持宽屏双栏。
- **多 Agent 汇总**：Claude、Codex、DSH、Hermes 等一视同仁；Hermes 会话保留完整的 Token 与费用明细。

## 安装

### 从 Orca 插件市场

在 Orca **Settings → Plugins** 中搜索「每日活动日历」，或直接安装：

```sh
orca plugin install yorinki/orca-daily-calendar
```

安装时会请求以下权限，确认后即可在右侧栏点击日历图标打开：

- `trusted-worker`：插件代码在本机独立的 Node.js 进程中运行（需要读取下方列出的本地数据文件）。
- 「日历」侧栏面板。
- 不申请任何额外的 Orca 能力（`capabilities: []`），也不访问网络。

### 从源码

```sh
git clone https://github.com/yorinki/orca-daily-calendar.git
orca plugin install ./orca-daily-calendar
```

## 数据来源

worker 只读取本机文件，不发起任何网络请求：

| 来源 | 读取内容 |
| --- | --- |
| Orca 会话索引 `<Orca 用户数据目录>/ai-vault/session-parse-cache.v*.sqlite` | 各 Agent 会话的标题、模型、起止时间、总 Token、项目路径、恢复命令 |
| Orca 消息索引 `<Orca 用户数据目录>/ai-vault/session-search.sqlite` | 每条消息的时间戳；用于把跨天长会话拆分到实际活跃日期并计算当天时段 |
| Hermes `state.db` 及 `profiles/*/state.db` | 逐项 Token（输入 / 输出 / 缓存读写 / 推理）、API 调用、工具调用、费用与模型 |
| Hermes `daily-summaries.json` | 每日 AI 小结：`scope: "all-agents"` 的条目覆盖 Hermes 与 Orca 其它 Agent；旧条目仅在无其它 Agent 工作会话的日期使用 |

合并规则：同一 `agent:sessionId` 只保留一条；Hermes 会话以 `state.db` 为准，Orca 索引只补齐路径、分支、恢复命令等；没有逐项明细的 Orca 会话只统计总 Token，不估算费用。数据源缺失时（例如未安装 Hermes）会自动降级并在页脚说明。

## 统计口径

- 长会话按 `session-search.sqlite` 的消息时间拆分到实际活跃的每一天；Token 与费用按当天消息数比例分摊（整数使用最大余数法，确保总和不变）。没有消息索引记录的会话按会话开始时间（本地时区）归入当天。
- **含缓存** = 输入 + 输出 + 缓存读 + 缓存写；**计费** = 输入 + 输出。没有逐项明细的会话在两种口径下都按总 Token 计。
- **工作会话** = 除 Hermes cron 与 Orca Look around / Tidy-up 之外的会话；定时 / 后台会话仍计入 Token、费用和图表，但单独统计。
- 费用优先取实际 / 后端计价；缺失时按 `src/pricing.ts` 中的官方价快照估算（显示 `≈`）；无明细会话不估算。
- 每日摘要：Hermes 定时任务读取 Hermes 与 Orca 其它 Agent 会话后写入 `daily-summaries.json`（`scope: "all-agents"`），插件直接显示；旧版不含其它 Agent 的小结只在 Hermes 会话为主的日期显示，其余日期按各 Agent 工作会话标题生成「当天工作」。

## 开发

```sh
# 校验 Manifest / 文件
orca plugin validate .

# 运行单元测试（数据合并、计价、worker 缓存与投影）
orca plugin test .

# 在 Orca 中加载开发目录，改文件自动重载并截图
orca plugin dev watch . --check --shot .orca/shots

# 单独截图当前面板
orca plugin shot local.daily-calendar --panel calendar --json
```

目录结构：

- `src/worker.ts`：worker 入口与请求缓存（`calendar.data` / `calendar.month` / `calendar.session`）。
- `src/data.ts`：读取 Orca 索引与 Hermes 状态库、合并会话、生成每日汇总 / 小时热力 / 月数据。
- `src/pricing.ts`：内置价格快照与模型名归一化。
- `src/panel.html` / `panel.css` / `panel.js`：无构建步骤的纯浏览器 JS 面板。
- `src/*.test.ts`：`orca plugin test` 运行的测试。

## License

[MIT](LICENSE)
