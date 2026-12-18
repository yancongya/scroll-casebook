# 刷案簿 · Scroll Casebook

<a href="https://yancongya.github.io/scroll-casebook/">
  <img src="docs/media/readme-workbench.svg" width="1060" alt="手绘刷案簿工作台：Agent 小电视、共享核心和四张独立插卡" />
</a>

**用同一套工作台，整理不同来源的记录。**

## 项目介绍

刷案簿是给 Dot、Bot 和云端 Agent 用的**可插拔 CLI 自动化工作台**。它让 Agent 按统一入口调用不同的采集、分析和导出流程，把零散记录整理成可回看、可核对的报告或笔记。共用的是工具和任务约定，账号权限、数据和产物仍由各插件独立管理。

**[试玩交互工作台 ↗](https://yancongya.github.io/scroll-casebook/)**　·　[看框架](#框架怎么运转)　·　[找插件](#插件说明)

在浏览器可看装配、试跑任务并下载公开样稿。无需登录，不会读取个人账号、连接 Mac 或启动定时任务。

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

工作台展示四项能力；其中三个是内置 CLI 插件，微信群聊总结是独立 Mac Skill 的接入范例。

<table>
  <tr>
    <td width="50%" align="center">
      <a href="#b站观看手账"><img src="landing/src/assets/report-scout.svg" width="146" alt="手绘小电视在 B 站观看手账上核对图表" /></a><br />
      <strong>01 · B站观看手账</strong><br />
      内置 CLI · 回看自己的观看留痕<br />
      <a href="#b站观看手账">使用说明</a> · <a href="landing/public/skill-media/casebook/daily/report.png">日报样稿</a>
    </td>
    <td width="50%" align="center">
      <a href="#视频研读"><img src="landing/src/assets/study-scout.svg" width="146" alt="手绘小电视查看关键帧和笔记" /></a><br />
      <strong>02 · 视频研读</strong><br />
      内置 CLI · 整理证据与步骤笔记<br />
      <a href="#视频研读">使用说明</a> · <a href="landing/public/skill-media/study/course/deep-read/lesson.png">研读样稿</a>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="#github-日报"><img src="landing/src/assets/github-scout.svg" width="146" alt="手绘 GitHub 日报工作台" /></a><br />
      <strong>03 · GitHub 日报</strong><br />
      内置 CLI · 巡检 PR、部署与仓库进展<br />
      <a href="#github-日报">使用说明</a> · <a href="landing/public/skill-media/github/inbox/github-daily-inbox.png">晨读样稿</a>
    </td>
    <td width="50%" align="center">
      <a href="#微信群聊总结"><img src="landing/src/assets/wechat-scout.svg" width="218" alt="手绘葱鸭在 Mac 和 Dots 之间递交封好的群报" /></a><br />
      <strong>04 · 微信群聊总结</strong><br />
      独立 Mac Skill · 回看群聊话题与节奏<br />
      <a href="#微信群聊总结">使用说明</a> · <a href="landing/public/skill-media/wechat/weekly/standard/report.png">群报样稿</a>
    </td>
  </tr>
</table>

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

通过本机已授权的 `gh` 只读查看待办、昨日活动、贡献日历、重点仓库的构建／部署／发布、GitHub Home Feed 与官方 Trending。登录首页动态由宿主 Agent 从可见的 GitHub Home 逐页捕获，再导入私有快照；REST 接收事件不能冒充个性化首页。默认输出适合手机阅读的终端风长图；可从已有私有快照重渲染，不重新采集活动。权限不足、未核对和确认为零会分别标明。

```sh
GH="$HOME/.local/state/scroll-casebook/github"
python3 casebook.py github snapshot --out "$GH/snapshot.json"
# Agent 按同一快照及仓库证据编写 editorial.json
python3 casebook.py github daily --snapshot "$GH/snapshot.json" --editorial "$GH/editorial.json" --require-editorial --out "$GH/first-run"
```

[授权、采集口径与生成指南](references/github-daily.md) · [公开合成样稿数据](presets/github-daily-fixture.json)。落地页只展示合成样稿，既不读取账号，也不启动真实定时任务。

### 微信群聊总结

网页可选日、周、月和标准、深度、全文。每套公开样稿含 **PNG 长图、Markdown 群报、分析稿 JSON、增强版 JSON** 四份；刷案簿的模拟回执单独列出。长图由原微信 Skill 渲染，网页使用虚构聊天，不会查询微信。

实际运行使用独立的 [微信总结 Skill](https://github.com/yancongya/wechat-mcp-macos)，需在 Mac 另行安装与授权。聊天原文和未获准的文件留在本机；Dots 只接收经批准的 PNG 与回执。先用 `python3 casebook.py local-pipeline list` 查看支持项，列表不代表已安装或已开通定时。

[Mac 接入指南](references/local-plugins/wechat-summary.md) · [本机执行与跨设备调度](references/local-device-pipeline.md)

## 产物预览

左边是 B站合成季报的热力卷轴，右边是原微信 Skill 公开周报的活跃度节选。点图可查看完整报告，两份均不含私人记录。

<p align="center">
  <a href="landing/public/skill-media/casebook/quarterly/report.png"><img src="docs/media/synthetic-heatmap.png" width="415" alt="B站合成季报热力卷轴" /></a>
  <a href="landing/public/skill-media/wechat/weekly/standard/report.png"><img src="docs/media/readme-wechat-detail.webp" width="415" alt="微信周报预览：原图中的消息曲线、热力图与活跃度色带" /></a>
</p>

<details>
<summary>展开原版 B站手账流程插画</summary>

![原手绘插画：小电视探员从终端采集，按时出图](docs/media/cli-cron-charts.png)

</details>

## 给 Agent 的起步指令

```text
请从 https://github.com/yancongya/scroll-casebook 安装刷案簿。我会指定想试的插件。
先用公开合成样稿或我指定的本地素材验证。未经我确认，不登录账号、不读取真实聊天，也不设定时或外发。需要真实数据或私聊投递时，先核对来源、范围和目的地。
```

新设备先用 `python3 casebook.py doctor` 核对工具，再用 `python3 casebook.py plugins` 查看已注册的内置插件。凭证、私人记录和真实报告不提交 Git。

[Skill 入口](SKILL.md) · [运行说明](references/runtime.md) · [统计与导出契约](references/contracts.md) · [落地页维护](landing/README.md) · [第三方声明](THIRD_PARTY/README.md)
