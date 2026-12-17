# 📺 刷案簿：每天视奸自己

> 白天说「就刷五分钟」，晚上打开报告：哟，这位嫌疑人怎么又是我？

**装给 Dot、Bot 或云端 Agent 的 B 站手账 Skill。** 扫一次码，CLI 只读采样，Cron 到点开工，把自己的观看留痕画成一张会讲故事的图。只调查本人，不窥探别人。

![小电视探员的三站旅程：敲终端、追闹钟、翻开图表手账](docs/media/cli-cron-charts.png)

**CLI 采证 → Cron 提审 → 图表出庭。** **支持 24 小时云端托管**：自己的电脑可以关机，只要云端宿主支持按时唤醒和持久保存状态。不是全天高频刷接口，也不承诺每种 Bot 都能唤醒或发附件。

**先试玩：[交互落地页工作台](landing/README.md)**。选五个 Agent 之一，看底座和插件装好后再跑第一项任务。网页是模拟演示，不需要扫码或输入凭证。落地页里的日报样例由 `sample-data/landing-daily-public/` 的公开合成快照与演示美术素材生成，保留「合成样稿」标识，不含真实账号或观看记录。

## 🤖 复制这一句，交给你的 Agent

```text
请在你可后台调度、能保留本地状态的云电脑上安装 https://github.com/yancongya/scroll-casebook，按 README 先用合成数据跑通并发我一张样图，再让我扫码授权自己的 B 站账号；确认我选的周期、北京时间和投递私聊后，设置定时报告，凭证、观看历史和真实报告只留在私有运行目录，不提交 Git、不发邮件。
```

代码仓库可公开浏览；安装不需要把私人账号信息交给仓库。真实账号由本人扫码；没有安全的扫码交互，就先停在合成演示，不要让 Agent 向你索要 Cookie。

## 🔍 这位小电视探员会什么？

| 卖点 | 它干的事 |
| --- | --- |
| **CLI 化** | 安装、扫码、只读快照、生成报告，拆成可组合的命令。不必打开网页把收藏一条条抄进表格。 |
| **Cron 托管** | 日、周、月、季、年可以独立设时间、错峰发。Dot 或其它宿主负责唤醒和投递，Skill 只收集、渲染和提供发送去重状态。 |
| **图表化** | 观看节奏、热力日历、官方分区、标题关键词、进度榜和片单。季报 HTML 能直接点热力格和环图，不是把 PNG 塞进网页就下班。 |
| **Agent 复盘** | 支持把具体标题、时段和回看理由写成小记，数字仍来自同一份事实模型。没有证据就不替你脑补剧情。 |
| **一次出四份** | PNG 发私聊，HTML 下载后离线交互，Markdown 方便复盘，JSON 喂给别的工具。 |

## 🧩 两张插件卡，插进同一个底座

日报负责**长期跟踪**，视频研读负责**把一份材料学明白**。两个插件共用工具、运行环境和账号配置，但各自有入口和产物。两张透明底、复笔手绘 SVG 沿用刷案簿小电视探员。打开落地页弹窗，探员会逐帧查图表或对照胶片写笔记；下方是同一套画稿。想加第三种玩法，从[插件开发规范](references/plugin-development.md)起步，不用复制整套工程。

需要调用另一台设备上的独立 Skill？[本机执行、宿主调度规范](references/local-device-pipeline.md)以微信总结为首个接入范例：Mac 上独立安装，宿主只负责任务、回执和经批准的交付。该接入不改变上述两项内置插件。

### 📺 日报：自己当嫌疑人，自己看证据

<img src="landing/src/assets/report-scout.svg" alt="日报：小电视探员核查图表和日历" width="320" />

- **追的是变化，不是每天抄一遍总数。** 有前后快照才比较收藏、待看等变化；缺基线就不报增减。保存的播放进度也不冒充真实观看时长。
- **五种周期不是同一张纸改日期。** 日报回顾当天时段和片单，长周期看热力、分区和趋势。PNG、HTML、Markdown、JSON 从同一份数据生成。
- **云端值班，按计划采样。** 宿主需要支持定时和持久状态。网页里的探员和热力图用合成数据，不会读取真实观看记录。

### 🎞️ 视频研读：收藏夹不是脑子，暂停是为了学会

<img src="landing/src/assets/study-scout.svg" alt="视频研读：小电视探员从胶片找关键帧，在看片台写笔记" width="320" />

- **不把字幕切碎当总结。** 先看全片或全部分 P，按实操、理论、案例等内容组织；用字幕、关键帧和时间戳串起「讲了什么、怎么做、去哪段核对」。原片、示意和独立实测分开写。
- **文档、网页、长图同稿输出。** 编辑用 Markdown，查证据用带原片定位的 HTML，回顾用长图；另有 JSON 和交付清单。普通研读默认保留所选证据，不把原视频和音频当成长期包袱。
- **演示的视图不是写作预设。** 落地页可切时间轴、逐段精读和思维导图；真正影响笔记组织的是 CLI 的内容预设。缺字幕、关键画面或验证条件时标出缺口，不把猜测写成实测。

```sh
python casebook.py study preset list
python casebook.py study pipeline --media tutorial.mp4 --out notes
```

工作流会按阶段交接提纲、证据和成稿；设置可信 Agent 入口或按提示供稿即可续跑。步骤、结构化输入和 Blender 独立验收见[研读交付基线](references/study-delivery-baseline.md)。

## 🎟️ 样图：数字真的住在插画里

**季度热力卷轴**：展开一张地图，把每天的留痕放到格子里。深蓝是记录密，灰格是未知；季报 HTML 可以点格子查当天。

![合成季度报告：探员展开卷轴，纸上是按天的观看热力图](docs/media/synthetic-heatmap.png)

**分区检票台**：左边的放大镜装官方分区环图，右边票盘放标题关键词。HTML 点环图能看独立视频数和该分区出现过几天。两种分类不混，谁也别冒充谁。

![合成季度报告：放大镜内是分区环图，右侧票盘列出标题关键词](docs/media/synthetic-lens.png)

**案卷页脚**：扫码回到刷案簿仓库。扫码即可打开公开项目，个人手账不会出现在仓库里。

![刷案簿报告页脚：仓库名和指向新地址的二维码](docs/media/synthetic-footer.png)

> 上面是仓库合成样例的实际渲染截图，不是真人历史。HTML 下载到本地浏览器打开；GitHub 或聊天内的文件预览可能不会执行交互。

## 🧪 先审一个不存在的人：不用登录就能试

需要 Python 3.10+。PNG 与同版 HTML 需要 Pillow 和支持简体中文的字体；非默认路径可用 `MEDIA_STEWARD_FONT` 指定本机字体，详见[运行说明](references/runtime.md)。

```sh
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install Pillow

DEMO="$(mktemp -d)"
python3 tests/fixtures/make_period_sample.py > "$DEMO/snapshot.json"
python3 casebook.py report render "$DEMO/snapshot.json" \
  --period 季 --on 2025-12-31 --synthetic --out "$DEMO/report.svg"
python3 scripts/steward.py bundle "$DEMO/snapshot.json" \
  --period 季 --on 2025-12-31 --out-dir "$DEMO/quarter"
printf '样稿在：%s\n' "$DEMO/quarter"
```

统一入口先渲染一张 `report.svg`（不依赖 Pillow）；兼容的 `steward.py bundle` 再生成 `report.png`、`report.html`、`report.md` 和 `report.json`。打开 `report.png` 或 `report.html` 看交互；HTML 下载到本地浏览器打开，GitHub 或聊天内的文件预览可能不会执行交互。输出目录必须是新目录，不覆盖旧报告。

<details>
<summary><b>🔐 换成自己的账号：安装、扫码、验证</b></summary>

```sh
STATE="$HOME/.local/state/bilibili-skill"
python3 scripts/steward.py --state "$STATE" setup
python3 scripts/steward.py --state "$STATE" login
python3 scripts/steward.py --state "$STATE" doctor --check-login
PRIVATE="$(mktemp -d)"
python3 scripts/steward.py --state "$STATE" snapshot --out "$PRIVATE/snapshot.json"
python3 scripts/steward.py bundle "$PRIVATE/snapshot.json" \
  --period 日 --out-dir "$PRIVATE/today"
```

不覆盖系统已有 CLI。若已在 Dot 上完成扫码，可以显式指定可信的 `--binary` 和原有 `--auth-home`，不要从浏览器搬 Cookie。手动 `snapshot` 是有限样本；资讯追更和待看快照扩展见[运行说明](references/runtime.md)。

</details>

## ⏰ Cron：电脑下班，探员接班

在 Dot 上，让宿主定时唤醒 Agent；其它 Bot 可接自己的托管调度。**只改下面的配置不会创建定时任务。** 要在宿主另外设唤醒时刻；交付消息或附件也由宿主完成。

```sh
CRON_STATE="$HOME/.local/state/bilibili-cron"
python3 casebook.py report cron --state "$CRON_STATE" set \
  --periods 日 周 月 季 年 --deliver png
python3 casebook.py report cron --state "$CRON_STATE" plan
```

宿主按自己设好的时刻调用 `python3 casebook.py report cron --state "$CRON_STATE" run --only 日` 等命令：日报负责采集，须传可信的 `--binary` 和 `--auth-home`；其余周期只聚合已有账本，例如 `run --only 周`。PNG 是示例投递格式；也可配置 HTML、MD 或 JSON。

| 周期 | 错峰排法示例（北京时间，非自动默认） | 手账看什么 |
| --- | --- | --- |
| 日 | 每天 08:30 | 昨天哪段最密、在哪些视频之间换台 |
| 周 | 周一 11:00 | 星期 × 时段热力、最密的几段记录 |
| 月 | 每月 1 日 14:00 | 活跃日历、跨天重复遇见的 UP 和视频 |
| 季 | 季初 1 日 17:00 | 上季各月分区怎么变、季度卷轴 |
| 年 | 元旦 20:00 | 上年月度走势、季度章节、跨月重逢 |

发送器按 `claim → 发送 → commit` 记录状态，送达不明不盲目补发。暂停、格式和已搭好的状态约定见[定时运行与数据口径](references/contracts.md)。

## 🧾 探员守则

- **历史留痕 ≠ 播放次数。** 收藏和稍后再看要拿同范围快照对比，没采到就写未知，不填 0。
- **保存进度 ≠ 实看时间。** 「够看几部电影」是拿视频片长打比方，不是在给你的眼睛计时。
- **凭证和真报告不进 Git。** 这里只放通用插画、合成截图与代码。默认不发邮件、不点赞、不改收藏。
- **云端托管有前提。** 宿主出站、调度、附件投递和磁盘持久化可用才行；会话过期需要重新扫码。

[Skill 入口](SKILL.md) · [运行说明](references/runtime.md) · [统计与导出契约](references/contracts.md) · [第三方声明](THIRD_PARTY/README.md)

## 插件入口

一个 Skill，两条业务线；共用工具、环境和账号引用，不共用业务账本。新增能力优先归入现有插件的预设，不把预设当插件。

- `python casebook.py report`：日、周、月、季、年报的统一入口；离线渲染用 `report render`，定时生成、补检和去重统一走 `report cron`，原 `daily` 命令兼容。
- `python casebook.py study pipeline`：开始、续跑和离线修订视频／图文笔记，MD、HTML 与长图共用同稿，不使用报告的定时投递或私有账本。
- 账号准备、只读快照和四件套打包仍可用 `scripts/steward.py`；它是保留的兼容入口，不是第二套业务流程。
