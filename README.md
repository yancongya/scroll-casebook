# 刷案簿 · Scroll Casebook

## 项目介绍

刷案簿是给 Dot、Bot 和云端 Agent 用的**可插拔 CLI 自动化工作台**。它让 Agent 按统一入口调用不同的采集、分析和导出流程，把零散记录整理成可回看、可核对的报告或笔记。共用的是工具和任务约定，账号权限、数据和产物仍由各插件独立管理。

**[打开交互落地页](https://yancongya.github.io/scroll-casebook/)**：在浏览器看脚手架与插件如何装配，试跑并下载公开样稿。网页无需登录，不会读取个人账号、连接 Mac 或启动定时任务。

## 框架怎么运转

```text
用户 / Agent 宿主 → 刷案簿 CLI 与运行配置
                    ├── 仓内插件 → 取证 → 分析 → 校验与导出
                    └── 本机任务计划 → 授权设备上的独立 Skill → 成品与回执
```

| 层 | 负责什么 |
| --- | --- |
| **宿主** | Dot、Bot 或其他 Agent 负责按需调用、定时唤醒和投递。有私有任务时，由宿主确认设备、数据范围与接收方。 |
| **共用脚手架** | `casebook.py` 管入口、环境检查和插件注册；运行配置引用需要的 CLI、媒体工具和私有目录。配置不保存凭证，也不自动授权。 |
| **插件与预设** | 内置插件按需加载，负责各自的统计、分析与导出；周期、分析深度和笔记组织方式属于预设，不是新插件。FFmpeg 等同机工具由需要它的插件调用。 |
| **跨设备接入** | `local-pipeline` 提供环境装配、任务计划和回执校验；独立 Skill 留在目标设备执行，实际调度与投递由宿主接线。 |

[插件开发规范](references/plugin-development.md) · [跨设备任务与回执契约](references/local-device-pipeline.md)

## 核心特性

- **一个入口，业务独立。** 运行环境可以复用，日报账本、研读证据和其他插件状态不混存。
- **数据可追溯。** 报告保留统计口径，研读笔记可回到原片时间戳。多种格式可从同一份报告数据或成稿导出，但每个插件的交付清单不同。
- **可离线验收，再接真实任务。** 先用合成样稿或本地材料验证。换机可按固定版本装配和检查，不复制旧机凭证；发现上游更新先审查，不自动升级。
- **调度与执行分开。** 浏览器只演示；真实运行需相应工具和权限，定时还需要宿主支持唤醒、持久状态与投递。

## 项目结构

```text
casebook.py  /  SKILL.md   CLI 总入口 / Agent 使用说明
modules/                   插件注册、运行配置、业务模块与本机任务契约
scripts/                   采集、统计、报告渲染及样稿同步脚本
presets/  /  templates/   业务预设、环境版本清单、插件开发模板
landing/  /  sample-data/  交互落地页 / 公开演示输入
references/  /  tests/    使用与开发文档 / 自动化测试
```

## 插件说明

工作台展示四项能力；其中两个是内置 CLI 插件，GitHub 日报当前提供演示，微信群聊总结是独立 Mac Skill 的接入范例。

| 插件 | 用来做什么 | 可用入口 / 边界 |
| --- | --- | --- |
| **B站观看手账** | 回看自己的观看留痕、收藏与待看变化，按日、周、月、季、年出报 | 内置 `report`。可离线试跑；读本人记录才需授权 |
| **视频研读** | 把视频、图文或已有证据整理成带时间定位的笔记，方便复做 | 内置 `study pipeline`。可先用本地文件，不需 B站账号 |
| **GitHub 日报** | 一份晨读看待处理 PR、近期活动、上游变化和项目精选 | 当前仓库提供合成演示与报告渲染模板；未接入统一 CLI 的实时采集和定时 |
| **微信群聊总结** | 生成日、周、月群报，回顾话题、活跃时段和发言排行 | 独立 Mac Skill，由刷案簿提供接入计划和回执校验；网页仅是合成演示 |

### B站观看手账

按周期看时段、分区、关键词和片单，导出 PNG、交互 HTML、Markdown、JSON。没采到的日期标为「未知」，不补零；保存的播放进度也不冒充实际观看时长。

- `python3 casebook.py report --help` 查看入口；`report cron` 管理本地定时计划。
- [B站试跑、扫码和 Cron 指南](references/bilibili-quickstart.md)保留样图、合成试跑命令及授权步骤。宿主另行配置定时唤醒与投递，且须能持久保存状态。

### 视频研读

先对照字幕、关键帧和时间戳，再整理步骤、原理和核对线索。支持从本地材料开始，按阶段续跑。默认以 Markdown、HTML 交付，长图可用于回顾；原片、示意和独立实测分开标注。

```sh
python3 casebook.py study preset list
python3 casebook.py study pipeline --media tutorial.mp4 --out notes
```

完整流程见[研读交付基线](references/study-delivery-baseline.md)；Blender 类材料需要实测时，另见[实操验收](references/blender-verification.md)。

### GitHub 日报

落地页可切换收件箱与 PR、昨日活动、上游雷达、热榜与精选。暗色报告、Markdown 和结构化 JSON 使用仓库里的[合成快照](presets/github-daily-fixture.json)与[渲染模板](scripts/render_github_daily.py)；演示里的统计、接入和运行提示不代表读取了你的 GitHub 账号。

### 微信群聊总结

网页可选日、周、月和标准、深度、全文。每套公开样稿含 **PNG 长图、Markdown 群报、分析稿 JSON、增强版 JSON** 四份；刷案簿的模拟回执单独列出。长图由原微信 Skill 渲染，网页使用虚构聊天，不会查询微信。

实际运行使用独立的 [微信总结 Skill](https://github.com/yancongya/wechat-mcp-macos)，需在 Mac 另行安装与授权。聊天原文和未获准的文件留在本机；Dots 只接收经批准的 PNG 与回执。先用 `python3 casebook.py local-pipeline list` 查看支持项，列表不代表已安装或已开通定时。

[Mac 接入指南](references/local-plugins/wechat-summary.md) · [本机执行与跨设备调度](references/local-device-pipeline.md)

## 给 Agent 的起步指令

```text
请从 https://github.com/yancongya/scroll-casebook 安装刷案簿。我会指定想试的插件。
先用公开合成样稿或我指定的本地素材验证。未经我确认，不登录账号、不读取真实聊天，也不设定时或外发。需要真实数据或私聊投递时，先核对来源、范围和目的地。
```

新设备先用 `python3 casebook.py doctor` 核对工具，再用 `python3 casebook.py plugins` 查看已注册的内置插件。凭证、私人记录和真实报告不提交 Git。

[Skill 入口](SKILL.md) · [运行说明](references/runtime.md) · [统计与导出契约](references/contracts.md) · [落地页维护](landing/README.md) · [第三方声明](THIRD_PARTY/README.md)
