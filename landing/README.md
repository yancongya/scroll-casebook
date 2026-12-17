# 刷案簿 · 交互落地页

这个前端随 Skill 一起维护，但不参与 Python CLI 安装与运行。舞台上的 Bot、安装日志、时钟、任务执行及平台适配命令都是浏览器内的模拟；不需要登录、账号凭证或 API Key，不执行 shell 命令，不开启定时任务。

## 本地预览

需要 Node.js 22.12+（或 24 LTS）和 npm。

```sh
cd landing
npm ci
npm run dev -- --host 127.0.0.1
```

## 两段式开场

1. 第一位 Agent 快速放大居中，字体在后台准备。整队用一次缩放转场入位，其余四位以短间隔接连入场；铭牌、指令横条、导航和标语错峰亮相。
2. 点「模拟安装」后，角色区上移，脚手架在画布中心分层绘制外框、标题轨、连线和齿轮；画布按上方实际文字高度预留间距。界面稳定约四秒后，再逐项点亮六个底座模块、插接两个插件。装配完成前「开始任务」和任务示例不可用；重置可取消未完成的演示。操作系统开启减少动态效果时，跳过转场动画但保留待机和解锁顺序。

## 检查与构建

```sh
npm run lint
npm test
npm run build
npm run preview -- --host 127.0.0.1 --port 4417
```

浏览器验收（另开终端，需要 Python Playwright 和 Chromium）：`python tests/check_landing.py`。可通过 `CHROMIUM_PATH` 指定本机 Chromium，通过 `CASEBOOK_SCREENSHOTS` 保存验收截图。生产静态文件在 `landing/dist/`；不需要启动 Python 服务。

## 公开日报样例（合成样稿）

落地页默认周期「日」展示的 B 站日报来自公开合成演示，不含真实账号、观看记录或定时任务状态；页眉保留「合成样稿」，正文保留「合成演示，不代表个人记录。」。

- 输入（均随仓库版本化）：
  - `sample-data/landing-daily-public/demo-snapshot.json`：78 条合成留痕、演示账号「示例手账」（发布 24 / 粉丝 860）、日期 2025-06-14。
  - `sample-data/landing-daily-public/editorial-draft.json`：AI 今日小记草稿，经 `scripts/bili_editorial.py` 的 `editorial_copy` 校验后写入 `model['daily_editorial']`。
  - `assets/bili-ticket-cover.png`、`assets/bili-ticket-avatar.png`、`assets/bili-ticket-avatar-name.txt`：公开演示封面、头像与昵称；其它 `assets/panel-*.png`、`assets/live-*.png` 为同批公开插画。私有安装目录的 `assets/` 与真实日报不进入 Git。
- 生成（只需重新生成日报，不触碰周/月/季/年、视频研读与 GitHub 日报）：

```sh
MEDIA_STEWARD_FONT=/path/to/cjk-font.ttf python3 scripts/sync_landing_artifacts.py --only daily
```

  脚本从演示快照聚合日报，显式调用 `write_bundle(model, out, cover=…, avatar=…, label="示例手账")`，重写 `landing/public/skill-media/casebook/daily/` 下的 `report.png`、`report.html`、`report.md`、`report.json`、`slices/`，并只替换 `landing/src/data/generatedSkillBundles.ts` 中「日」这一项及其 `generatedAt`。封面、头像、昵称、快照或编辑稿任一缺失时会报出具体路径并失败，不会悄悄退回 orbit 插画。
- 完整同步仍用 `npm run sync:artifacts`；其中「日」同样走上述公开演示流程，其它周期沿用各自的合成样本。`npm run sync:verify` 继续做全量产物校验。

## 第四个插件展示：微信总结

「模拟安装」后，微信总结作为第四个 U 盘插入共有脚手架。点插件可展开、插拔，打开详情后试玩群报；在窄屏上使用同一插件托盘，不是独立导航页面。独立示例按微信总结 Skill 的日 / 周 / 月、默认降噪阈值、04:00 日界线生成合成预览。日维度用小时柱状图；周月显示每日趋势、日期 × 小时热力图和羽化热度条，可切日期检查。Mac 离线时演示返回 blocked，不展示空日报。站上不读取设备、不安装、不调度；真实接入用[本机执行规范](../references/local-device-pipeline.md)。

微信总结复用 U 盘的「开始任务」与逐个出件流程，支持从卡片或详情启动，并将日 / 周 / 月及标准 / 深度 / 全文预设应用到样稿。PNG、离线 HTML、Markdown、JSON 和带 SHA-256 的模拟回执均可预览或下载；真实运行只交付获准的成品。在线 / 离线是浏览器演示分支，离线不出件。
可用 `python3 scripts/sync_wechat_demo.py --verify` 核对 9 套公开样稿（从仓库根目录运行）。
