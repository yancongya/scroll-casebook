# B站观看手账：试跑、扫码与定时

[返回刷案簿](../README.md) · [在线工作台](https://yancongya.github.io/scroll-casebook/)

从仓库根目录执行以下命令。先用合成样稿确认输出，再决定是否授权自己的 B站账号。

## 样图与交付格式

**季度热力卷轴**：展开一张地图，把每天的留痕放到格子里。深蓝是记录密，灰格是未知；季报 HTML 可以点格子查当天。

![合成季度报告：探员展开卷轴，纸上是按天的观看热力图](../docs/media/synthetic-heatmap.png)

**分区检票台**：左边的放大镜装官方分区环图，右边票盘放标题关键词。HTML 点环图能看独立视频数和该分区出现过几天。两种分类不混，谁也别冒充谁。

![合成季度报告：放大镜内是分区环图，右侧票盘列出标题关键词](../docs/media/synthetic-lens.png)

**案卷页脚**：扫码回到刷案簿仓库。扫码即可打开公开项目，个人手账不会出现在仓库里。

![刷案簿报告页脚：仓库名和指向新地址的二维码](../docs/media/synthetic-footer.png)

> 上面是仓库合成样例的实际渲染截图，不是真人历史。HTML 下载到本地浏览器打开；GitHub 或聊天内的文件预览可能不会执行交互。

## 不登录试跑合成日报

需要 Python 3.10+。PNG 与同版 HTML 需要 Pillow 和支持简体中文的字体；非默认路径可用 `MEDIA_STEWARD_FONT` 指定本机字体，详见[运行说明](runtime.md)。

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

不覆盖系统已有 CLI。若已在 Dot 上完成扫码，可以显式指定可信的 `--binary` 和原有 `--auth-home`，不要从浏览器搬 Cookie。手动 `snapshot` 是有限样本；资讯追更和待看快照扩展见[运行说明](runtime.md)。

</details>

## B站定时报告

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

发送器按 `claim → 发送 → commit` 记录状态，送达不明不盲目补发。暂停、格式和已搭好的状态约定见[定时运行与数据口径](contracts.md)。

## 数据口径和隐私

- **历史留痕 ≠ 播放次数。** 收藏和稍后再看要拿同范围快照对比，没采到就写未知，不填 0。
- **保存进度 ≠ 实看时间。** 「够看几部电影」是拿视频片长打比方，不是在给你的眼睛计时。
- **凭证和真报告不进 Git。** 这里只放通用插画、合成截图与代码。默认不发邮件、不点赞、不改收藏。
- **云端托管有前提。** 宿主出站、调度、附件投递和磁盘持久化可用才行；会话过期需要重新扫码。

[Skill 入口](../SKILL.md) · [运行说明](runtime.md) · [统计与导出契约](contracts.md) · [第三方声明](../THIRD_PARTY/README.md)
