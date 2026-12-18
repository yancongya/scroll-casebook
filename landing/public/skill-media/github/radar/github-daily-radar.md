---
schema: github-daily/v1
focus: radar (Feed · 关注动态)
account: @yancongya
edition_date: 2026-12-13
source: gh-cli-readonly
---

# GitHub 日报 · 2026-12-13

> **今日晨读 (Feed · 关注动态)**：先解 scroll-casebook #48 阻塞，再合入上游字幕修复 — scroll-casebook PR #48 收到边界审阅意见（未读通知为 0，由独立 PR 搜索兜底检出）；昨日共记录 14 条活动事件，yt-dlp 上游领先 7 个提交含 B 站 ai-zh VTT 时间轴补丁。

## 账号快照 (葱鸭 (yancongya) · @yancongya)
- 公开仓库 **42** / 粉丝 **29** / 关注 **36** / 收藏项目 **318** · 金框重点日（2026-12-13）贡献 **11** 次

## 01 收件箱与待办（未读 0 ≠ 无待办）
- **需要我处理**：yancongya/scroll-casebook #48 — Fix bili-history missing cid fallback · 需要我处理（审阅指出空 playlist_id 分支未做 None 防护，需补 single-file 回归用例并重跑 pytest。）
- **等上游评审**：anthropics/claude-code-action #314（feat: allow read-only tool profile manifest validation）、astral-sh/uv #9821（docs(cron): clarify --offline wheel cache lockfile behavior）
- **我发出的其余 PR**：yancongya/bili-cli-fork #19（patch: preserve duration when history omits arc.duration）、oven-sh/bun #15402（fix(sqlite): handle WAL checkpoint on read-only mount）、Textualize/rich #3612（fix(table): wide CJK cell wrapping width calculation）

## 02 昨日活动（14 条事件）
- 推送事件 7 / 开启 PR 2 / 合并 PR 2 / 加星标 2 / 派生仓库 1
- **yancongya/scroll-casebook**：主分支与 feat/github-daily-layout 累计 5 次推送；合入 PR #46 热力卷轴校准与 PR #47 脚手架隔离。
- **astral-sh/uv**：派生上游并提交 PR #9821 离线缓存文档补丁，加星并记录到工具链底座。
- **yancongya/bili-cli-fork**：向 patch branch 推送 2 次 commit，兼容失效分 P 的空 duration 回退解析。

## 03 Feed · 关注动态
| 仓库 | 状态 | 口径备注 |
|---|---|---|
| Nemo2011/bilibili-api | 领先上游 3 个提交 | 新增 WBI 签名风控退避参数 w_rid 校验，只读历史快照接口无破坏性变更，可保持当前版本。 |
| yt-dlp/yt-dlp | 领先上游 7 个提交 | 包含 B 站多 P 合集 ai-zh 字幕 VTT 毫秒级时间轴对齐补丁，建议执行 uv tool upgrade yt-dlp。 |

## 04 全站热榜前五 & 05 为你挑的项目
- [01] **astral-sh/uv** (Rust · ★48,920) — Rust 编写的极速 Python 包与虚拟环境管理器，单文件替代 pip / venv / pipx。
- [02] **browser-use/browser-use** (Python · ★54,180) — 面向 Agent 的结构化 DOM 节点解析与离线 Playwright 动作录制框架。
- [03] **cloudflare/agents** (TypeScript · ★12,640) — 支持持久化状态机、Cron 定时唤醒与流式 RPC 的轻量 Agent 运行时。
- [优先看] **Nemo2011/bilibili-api** (Python · ★2,840) — 完整封装 B 站 WBI 鉴权、观看历史、收藏夹与 CC/AI 字幕时间轴拉取接口。
- [备选] **SYSTRAN/faster-whisper** (Python · ★14,910) — 基于 CTranslate2 的 4 倍速本地音频转写，无字幕 B 站长视频自动兜底。
- [备选] **typst/typst** (Rust · ★39,860) — 毫秒级增量编译的现代排版引擎，适合直接渲染高 DPI 纸面手账与 PDF 讲义。

---
> **EOF 数据口径**：账号、通知与仓库状态以采集时为准。星标与派生均为累计值，最近推送不等于发布新版本，没有数据的指标不作零。 · [https://github.com/yancongya/scroll-casebook](https://github.com/yancongya/scroll-casebook)
