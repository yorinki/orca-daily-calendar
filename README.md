# 每日活动日历 · Orca Daily Calendar

> 在 Orca 右侧栏按天回看你和 AI 都做了什么：会话、Token、费用、活跃时段与半年热力图。
> A daily activity calendar for Orca: review your AI agent sessions, tokens, cost, active hours and a half-year heatmap.
> 界面跟随 Orca 语言自动切换中文 / English。 The UI follows Orca's language automatically (简体中文 / English).

[简体中文](#简体中文) | [English](#english)

[![GitHub release](https://img.shields.io/github/v/release/yorinki/orca-daily-calendar)](https://github.com/yorinki/orca-daily-calendar/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

| 中文界面 / Chinese UI | English UI |
| --- | --- |
| ![每日活动日历中文界面](docs/screenshot.png) | ![Daily Calendar English UI](docs/screenshot-en.png) |

---

## 简体中文

移植自 Hermes 的 `hermes-daily-calendar` 插件，并针对 Orca 重新设计数据层与交互：把 Orca 本机的多 Agent 会话索引与 Hermes 状态库合并成一份每日用量日历。面板文案根据 Orca 界面语言（`orca.locale`）自动切换中文或英文。

### 功能

- **月历**：每天显示 Token、主要工作会话标题或 AI 小结、模型圆点与费用；今天 / 选中 / 周末清晰区分。
- **KPI 概览**：工作会话数（单独标注定时 / 后台任务）、Token（含缓存 / 计费一键切换）、费用、活跃天数、最忙一天，并与上月对比。
- **当天详情**：合并各 Agent 会话生成的「当天工作」摘要（按项目分组）、AI 小结、输入 / 输出 / 缓存 / 费用、24 小时时间条、当天会话列表（工作会话优先，定时 / 后台标记为「后台」）。
- **多 Agent 按天归集**：长会话按 Orca 消息索引里的消息时间拆分到实际活跃的每一天，Token / 费用按消息数比例分摊，不再只算在会话创建当天。
- **全部 Agent 的 AI 摘要**：Hermes 的每日小结定时任务读取 Hermes 与 Orca 其它 Agent 的活跃会话，生成覆盖全部 Agent 的 AI 小结（`scope: "all-agents"`）；插件优先显示它。旧版只覆盖 Hermes 的小结仅用于 Hermes 会话为主的日期，其余日期按工作会话标题自动生成「当天工作」摘要。
- **后台任务降噪**：Hermes cron（信息差雷达、GitHub 热点、日历小结）与 Orca 的 Look around / Tidy-up 计入 Token 和费用，但不计入工作会话数、不占用每日摘要，在会话列表中置底并标记为「后台」。
- **会话详情**：点击任意会话就地展开，查看 Agent、模型、项目路径、分支、消息数、API / 工具调用、Token 明细和恢复命令（可一键复制）。
- **统计图**：每日 Token 柱状图、周 × 小时活跃热力图、模型构成环图、Agent 构成、项目 Top、近半年热力图（点格子跳转到那天）。
- **主题与布局**：配色全部取自 Orca 主题变量，深浅色自动跟随；兼容窄侧栏与宽面板，支持宽屏双栏。

### 安装

在 Orca **Settings → Plugins** 中搜索「每日活动日历 / Daily Calendar」，或直接安装：

```sh
orca plugin install yorinki/orca-daily-calendar
```

安装时会请求以下权限，确认后即可在右侧栏点击日历图标打开：

- `trusted-worker`：插件代码在本机独立的 Node.js 进程中运行（需要读取下方列出的本地数据文件）。
- 「日历 / Calendar」侧栏面板。
- 不申请任何额外的 Orca 能力（`capabilities: []`），也不访问网络。

源码安装：

```sh
git clone https://github.com/yorinki/orca-daily-calendar.git
orca plugin install ./orca-daily-calendar
```

### 数据来源

worker 只读取本机文件，不发起任何网络请求：

| 来源 | 读取内容 |
| --- | --- |
| Orca 会话索引 `<Orca 用户数据目录>/ai-vault/session-parse-cache.v*.sqlite` | 各 Agent 会话的标题、模型、起止时间、总 Token、项目路径、恢复命令 |
| Orca 消息索引 `<Orca 用户数据目录>/ai-vault/session-search.sqlite` | 每条消息的时间戳；用于把跨天长会话拆分到实际活跃日期并计算当天时段 |
| Hermes `state.db` 及 `profiles/*/state.db` | 逐项 Token（输入 / 输出 / 缓存读写 / 推理）、API 调用、工具调用、费用与模型 |
| Hermes `daily-summaries.json` | 每日 AI 小结：`scope: "all-agents"` 的条目覆盖 Hermes 与 Orca 其它 Agent；旧条目仅在无其它 Agent 工作会话的日期使用 |

合并规则：同一 `agent:sessionId` 只保留一条；Hermes 会话以 `state.db` 为准，Orca 索引只补齐路径、分支、恢复命令等；没有逐项明细的 Orca 会话只统计总 Token，不估算费用。数据源缺失时（例如未安装 Hermes）会自动降级并在页脚说明。

### 统计口径

- 长会话按 `session-search.sqlite` 的消息时间拆分到实际活跃的每一天；Token 与费用按当天消息数比例分摊（整数使用最大余数法，确保总和不变）。没有消息索引记录的会话按会话开始时间（本地时区）归入当天。
- **含缓存** = 输入 + 输出 + 缓存读 + 缓存写；**计费** = 输入 + 输出。没有逐项明细的会话在两种口径下都按总 Token 计。
- **工作会话** = 除 Hermes cron 与 Orca Look around / Tidy-up 之外的会话；定时 / 后台会话仍计入 Token、费用和图表，但单独统计。
- 费用优先取实际 / 后端计价；缺失时按 `src/pricing.ts` 中的官方价快照估算（显示 `≈`）；无明细会话不估算。
- 每日摘要：Hermes 定时任务读取 Hermes 与 Orca 其它 Agent 会话后写入 `daily-summaries.json`（`scope: "all-agents"`），插件直接显示；旧版不含其它 Agent 的小结只在 Hermes 会话为主的日期显示，其余日期按各 Agent 工作会话标题生成「当天工作」。

### 开发

```sh
orca plugin validate .     # 校验 Manifest / 文件
orca plugin test .         # 运行单元测试（数据合并、计价、worker 缓存与投影）
orca plugin dev watch . --check --shot .orca/shots
orca plugin shot local.daily-calendar --panel calendar --json
```

目录：`src/worker.ts`（worker 入口与缓存）、`src/data.ts`（读取与合并会话、生成汇总）、`src/pricing.ts`（价格快照）、`src/panel.html` / `panel.css` / `panel.js`（无构建步骤的面板，含中英文文案）、`src/*.test.ts`（测试）。

---

## English

A daily activity calendar plugin for [Orca](https://github.com/stablyai/orca), ported from the Hermes `hermes-daily-calendar` plugin and rebuilt for Orca's data model. It merges Orca's local multi-agent session index with Hermes state databases into one daily usage calendar. The panel automatically switches between Chinese and English according to Orca's UI language (`orca.locale`).

### Features

- **Month calendar**: each day shows tokens, top work-session titles or the AI summary, model dots and cost; today, selected and weekend days are easy to tell apart.
- **KPI overview**: work sessions (routine/background jobs shown separately), tokens (one-click switch between all tokens and billed tokens), cost, active days and busiest day, with month-over-month deltas.
- **Day details**: a "Day's work" digest generated from all agents' sessions (grouped by project), the AI summary, input / output / cache / cost pills, a 24-hour activity strip and the day's session list (work sessions first, routine/background sessions marked "Routine" at the bottom).
- **Per-day attribution for every agent**: long sessions are split across the days they were actually active using message timestamps from Orca's session index; tokens and cost are prorated by message count instead of being booked only on the creation day.
- **AI summaries for all agents**: the Hermes daily-summary cron reads both Hermes and other Orca agents' active sessions and writes summaries covering all agents (`scope: "all-agents"`), which the panel prefers. Older Hermes-only summaries are only used on Hermes-only days; other days fall back to a digest of work-session titles.
- **Less routine noise**: Hermes cron jobs and Orca Look around / Tidy-up count toward tokens and cost, but not toward work-session counts or daily summaries, and are placed at the bottom of the session list marked "Routine".
- **Session details**: click any session to expand Agent, model, project path, branch, message count, API / tool calls, token breakdown and resume command (with one-click copy).
- **Charts**: daily token bars, weekday × hour activity heatmap, model donut, agent breakdown, top projects and a 6-month heatmap (click a cell to jump to that day).
- **Theme & layout**: all colors come from Orca theme variables and follow light/dark mode automatically; works in narrow sidebars and wide panels (two-column layout on wide panels).

### Install

Search for "每日活动日历 / Daily Calendar" in Orca **Settings → Plugins**, or install directly:

```sh
orca plugin install yorinki/orca-daily-calendar
```

The install asks for:

- `trusted-worker`: the plugin runs its own code in a separate Node.js process on this machine (to read the local data files below).
- The "日历 / Calendar" sidebar panel.
- No extra Orca capabilities (`capabilities: []`) and no network access.

From source:

```sh
git clone https://github.com/yorinki/orca-daily-calendar.git
orca plugin install ./orca-daily-calendar
```

### Data sources

The worker only reads local files and makes no network requests:

| Source | What it reads |
| --- | --- |
| Orca session index `<Orca user data>/ai-vault/session-parse-cache.v*.sqlite` | Session title, model, start/end times, total tokens, project path and resume command for each agent |
| Orca message index `<Orca user data>/ai-vault/session-search.sqlite` | Per-message timestamps, used to split multi-day sessions across active days and compute activity hours |
| Hermes `state.db` and `profiles/*/state.db` | Input / output / cache read & write / reasoning tokens, API calls, tool calls, cost and model |
| Hermes `daily-summaries.json` | Daily AI summaries: entries with `scope: "all-agents"` cover Hermes and other Orca agents; older entries are only used on days without non-Hermes work sessions |

Merge rules: one row per `agent:sessionId`; Hermes `state.db` wins for Hermes sessions and the Orca index fills in path, branch and resume command; Orca sessions without a token breakdown only report total tokens and are not cost-estimated. Missing sources (e.g. no Hermes install) degrade gracefully and are noted in the footer.

### Metrics

- Long sessions are split across their active days using `session-search.sqlite`; tokens and cost are prorated by message count (integer fields use largest-remainder rounding so totals stay exact). Sessions without message-index records fall back to their start day (local time).
- **All tokens** = input + output + cache read + cache write; **Billed** = input + output. Sessions without a breakdown use total tokens for both modes.
- **Work sessions** = all sessions except Hermes cron jobs and Orca Look around / Tidy-up; routine/background sessions still count toward tokens, cost and charts, but are reported separately.
- Cost prefers actual/backend values; missing costs are estimated from the built-in price snapshot (`src/pricing.ts`, shown with `≈`); sessions without a breakdown are not estimated.
- Daily summaries: the Hermes cron writes `daily-summaries.json` from Hermes and other Orca agents (`scope: "all-agents"`) and the panel shows it directly; older Hermes-only summaries appear only on Hermes-only days and other days use the generated "Day's work" digest.

### Development

```sh
orca plugin validate .     # validate manifest and files
orca plugin test .         # unit tests (merge, pricing, worker cache/projection)
orca plugin dev watch . --check --shot .orca/shots
orca plugin shot local.daily-calendar --panel calendar --json
```

Layout: `src/worker.ts` (worker entry and cache), `src/data.ts` (read/merge sessions and build aggregates), `src/pricing.ts` (price snapshot), `src/panel.html` / `panel.css` / `panel.js` (build-free panel with zh/en strings), `src/*.test.ts` (tests).

## License

[MIT](LICENSE)
