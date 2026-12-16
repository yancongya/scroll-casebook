# 变更说明：统一 CLI 与双插件整合

- 日期：2026-12-10
- 整合分支：`integration/unify-casebook`
- 目标分支：`main`
- 草稿 PR：https://github.com/yancongya/scroll-casebook/pull/1
- 整合基线：`origin/main` `0ded83e99fcf0bfb10efd3589508a0bac3bea07c`
- 分支 HEAD（文档提交前）：`f25c1971d2bc77f899a776e78d7ac10610724b44`

## 一、目标与范围

在同一个仓库中保留最新版落地页和两个内部插件：

- `report`：日报及周、月、季、年报告。
- `study`：视频／课程学习笔记。

两者共用统一 CLI、运行环境和账号配置入口，但各自维护业务流程、预设与产物。不拆仓，不借机重写前端。

## 二、提交清单

| 提交 | 说明 |
|---|---|
| `4e1646bb104bf4c3f5a5b5d1604092380bd93dfc` | 统一 `report` 与 `study` 插件到 `casebook.py` CLI，引入共享脚手架、插件注册表、预设、学习模块与测试 |
| `f70d410f2038e80b1ef4d0de49d4840b3d05d5f9` | cherry-pick 日报采集可靠性修复，避免重复引入底座 |
| `60189f2a51d6116349099bacc645599f9f101cb0` | 对齐 README/SKILL 的正式入口，补充两个插件的说明 |
| `f25c1971d2bc77f899a776e78d7ac10610724b44` | 修复学习流水线在 Windows 主机上的路径、临时文件、CLI 识别与字体回退问题 |
| 本文档提交 | 增加本变更说明，便于合并评审与后续回溯 |

## 三、主要变更

### 3.1 统一 CLI 与共享脚手架

- 正式入口按代码与文档统一为：
  - `python casebook.py report`
  - `python casebook.py report cron ...`
  - `python casebook.py study pipeline ...`
- 保留旧入口兼容：`daily`、`scripts/steward.py` 仍可用。
- 引入共享运行时、插件注册表、插件模板、统一预设与检查脚本。
- 插件产物继续各自隔离：`report` 使用报告账本与回执；`study` 使用独立采集、草稿与课程目录，不复用报告定时投递。

### 3.2 日报可靠性修复

仅 cherry-pick `ada4c6c` 修复提交，未重复引入 `fix/report-source-reliability` 的底座变更。修复覆盖：

- 粉丝数保留原始采集时间，不再丢失 `as_of`。
- 关注投稿按报告日过滤，避免跨日混入。
- 收藏与待看状态可区分：
  - `verified/comparable`：查过且没有变化。
  - `sample`：覆盖不全。
  - `unavailable`：没拿到数据。
- 已投递回执会阻止重复生成与发送。

### 3.3 学习插件与流水线

- 普通视频走完整 `study pipeline`：采集证据 → 提纲 → 草稿 → 发布。
- Blender／多分 P 场景支持分 P 清单、预设切换、原片跳转、截图证据与覆盖门禁。
- 覆盖门禁要求每个必验 Goal 都有真实执行证据；缺 P、缺证据或存在失败时保持草稿，不允许标记验收通过。
- Windows 兼容性修复：
  - 目录归属判断不再受 Windows 8.3 短路径影响。
  - 临时文件写入不再因 Windows 文件占用导致替换失败。
  - 自定义 CLI 脚本可正确识别为可执行入口。
  - 字体回退支持 `MEDIA_STEWARD_FONT` 与常见中文字体，不再硬依赖 Linux Noto 路径。

### 3.4 落地页处理

- 页面、弹窗、样式、插画代码保持 `main` 原样。
- `lab/landing-workbench` 只取 `main` 确实缺少的插件卡说明和入口文档，未整目录覆盖。
- main 曾移除的六张报告插画没有被恢复：当前渲染与示例只在 `.gitignore` 白名单中提到它们，没有实际引用；本次只保留公开通用素材。
- 未带回 `lab/landing-workbench` 的 `@google/genai`、`dotenv`、`express` 等依赖变更。

## 四、验收结果

| 项目 | 结果 | 说明 |
|---|---|---|
| 前端构建 | 通过 | `npm ci`、`npm run lint`、`npm test`（13/13）、`npm run build` |
| 仓库浏览器自检 | 已知基线失败 | 两项像素阈值断言在未修改的 `origin/main` 上同样失败，非本次引入 |
| 自定义浏览器验收 | 通过 | 1440×900 与 390×844；模拟安装、两个插件弹窗、教程、Blender 预设切换、任务执行均正常，无横向溢出、无页面错误 |
| Python 单测 | 通过 | 日报侧 53 项 OK（2 skipped）；学习侧 62 项 OK（5 skipped，均为 POSIX 权限/符号链接语义） |
| 日报真实入口 | 通过 | 隔离状态下生成日、周、月、季、年五份 SVG；兼容 `steward.py bundle` 生成 PNG/HTML/MD/JSON 四件套 |
| Cron 演练 | 通过 | 隔离 state 完成 `set/plan/show`；`claim → commit` 后再次 `refresh_bundle` 被回执阻止，未重复发送 |
| 普通视频学习 | 通过 | `sample-data/lesson.mp4 + lesson.srt` 走完整流水线到 `published`；笔记讲清动作与判据，无来源时不虚构 |
| 学习产物一致性 | 通过 | MD、HTML、长图与 `lesson.json` 同稿；`delivery.json` 全部哈希一致；HTML 保留 `t=` 原片跳转与截图 |
| Blender 实跑 | 通过 | `world-camera-color` 与 `toon-face-threshold` 由本机 Blender 实渲通过，保留 `.blend`、渲染、日志与回执 |
| Blender 覆盖门禁 | 通过 | 两项目标齐全为 `2/2 release allowed`；去掉一项为 `1/2 release blocked` |
| 多分 P 样本 | 保留草稿 | 使用合成视频，只走到 `awaiting-draft`，未标记为课程验收通过 |
| 旧回执回放 | 无 | 未找到可回放旧回执，未用旧回执或合成数据代替本次实跑 |

## 五、未纳入与已知缺项

- `7bfc7bf`（学习交付验收修复）：本地对象库、reflog、工作区补丁与 GitHub API 均找不到。本次未整合，不声称已验收；找到补丁或可访问提交后需先核对基线再单独补入。
- `lab/landing-workbench` 的旧页面、弹窗、样式、插画和新增依赖：特意不带回。
- 凭证、登录态、账号快照、私人报告、个人配置与原始视频：未纳入提交。唯一新增媒体是 127 KB 合成测试片 `sample-data/lesson.mp4`。
- 未创建线上定时任务，未发送真实日报，未合并 `main`，未删除任何分支。

## 六、合并前准备

- 推送前再次 `fetch`，最新 `origin/main` 仍为 `0ded83e`，与整合基线一致。
- PR 当前为 `MERGEABLE / CLEAN`，无冲突，无 CI 检查项。
- 建议合并方式：保留提交历史的 merge commit，便于追溯到四个来源提交与文档提交。
- 合入 `main` 后建议复核：
  1. `npm run build` 与 `npm test`。
  2. `python casebook.py plugins` 与 `python casebook.py doctor`。
  3. 用隔离数据跑一次 `report render` 与 `study pipeline` 冒烟。
  4. 确认线上定时任务没有被改动。
- 旧分支清理：PR 合并且验收无误后，`lab/study-plugins`、`fix/report-source-reliability`、`lab/landing-workbench` 可评估删除；`7bfc7bf` 找到并补入前，不应按“已整合”处理。

---

# 补记：合并 Dot 学习交付守卫与本地整合基线

- 日期：2026-12-17
- 基线：以本地快照 `scroll-casebook-2026-12-16-14-33-35` 为最终功能与设计基线，在其上保留 `main` 历史建立整合分支；不用远端 `main` 覆盖本地成果。
- 来源：只补入 `dot/study-delivery-guards` 的独有提交 `7bfc7bf`（学习交付契约与发布守卫），未带入 `lab/study-plugins` 已被基线包含的旧提交，也未使用 `lab/landing-workbench` 的旧落地页或整分支覆盖。
- 其他分支：`feat/github-daily-layout`（964b899，合成 GitHub 日报版式预览）、`fix/report-source-reliability`（ada4c6c，与已入主干的 f70d410 补丁一致）、`fix/report-partition-layout`（0cfe844）、`integration/unify-casebook`（a8e7a69）均已包含在基线中，无需重复合并。
- 交付守卫：新增 `tested-blender` 预设交付声明、只读来源链接提取、网页栏目与全章路线校验、`awaiting-release-review` 状态、Blender `replication/` 验收凭据校验，以及十分钟以上视频的提纲缺口检查；相应更新插件开发规范与研读交付基线文档。
- 保留基线修改：Windows 端口处理、延迟导入 Pillow、本地交付回执校验等既有基线行为未被远端旧版本覆盖。
