# 刷案簿 · 交互落地页

这个前端随 Skill 一起维护，但不参与 Python CLI 安装与运行。舞台上的 Bot、安装日志、时钟、任务执行及平台适配命令都是浏览器内的模拟；不需要登录、账号凭证或 API Key，不执行 shell 命令，不开启定时任务。

## 工作台展示什么

| 插件 | 公开演示 |
| --- | --- |
| B站观看手账 | 五种周期；长图、离线网页、Markdown 和 JSON |
| 视频研读 | 预设化拆解、取证时间戳与多格式笔记 |
| GitHub 日报 | 使用合成快照展示 PR、活动、上游和精选 |
| 微信群聊总结 | 九套公开样稿；长图、Markdown、两份摘要 JSON，模拟回执单列 |

完整入口与实际运行范围见[项目 README](../README.md)。

## 本地预览

需要 Node.js 22.12+（或 24 LTS）和 npm。

```sh
cd landing
npm ci
npm run dev -- --host 127.0.0.1
```

## 两段式开场

1. 第一位 Agent 快速放大居中，字体在后台准备。整队用一次缩放转场入位，其余四位以短间隔接连入场；铭牌、指令横条、导航和标语错峰亮相。
2. 点「模拟安装」后，角色区上移，脚手架在画布中心分层绘制外框、标题轨、连线和齿轮；画布按上方实际文字高度预留间距。界面稳定约四秒后，再逐项点亮六个底座模块、插接四个插件。装配完成前「开始任务」和任务示例不可用；重置可取消未完成的演示。操作系统开启减少动态效果时，跳过转场动画但保留待机和解锁顺序。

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

「模拟安装」后，微信总结作为第四个 U 盘插入共有脚手架。它复用任务与产物预览交互；日 / 周 / 月、标准 / 深度 / 全文使用隔离的合成输入，不连接个人设备。

展示按实际任务交付区分来源：

- `report.png`：固定版 [原微信工作流](https://github.com/yancongya/wechat-mcp-macos/blob/041585b572b79ef876e7554101fcb81889f1deb9/scripts/chat-summary-workflow.sh#L116-L126)的增强、校验、渲染原图，刷案簿沿用其设备回传文件名。
- `summary.md`：任务级正式文档，按历史交付保留主题、回看线索、消息量、数据覆盖和引用索引；与 PNG 共用同一份演示摘要和统计，不是上游 `render` 的默认产物。公开样稿不包含真实消息跳转。
- `summary.json` 和 `summary.enriched.json`：分别是渲染输入分析稿、上游增强输出。
- `receipt.json`：刷案簿模拟调度回执，单独列出，不计为微信报告。含四份文件的字节数和 SHA-256。

没有独立 HTML 群报或网页自绘长图；落地页只展示可下载的真实格式。真实设备的回传范围仍遵循[本机执行规范](../references/local-device-pipeline.md)，本次没有扩大私人产物的共享范围。

复核已提交样稿：在仓库根目录运行 `python3 scripts/sync_wechat_demo.py --verify`。需重建时，使用包含锁定提交的独立上游 checkout，运行 `python3 scripts/sync_wechat_demo.py --upstream /path/to/wechat-mcp-macos`。脚本只使用固定修订的代码及随仓素材、公开合成输入和空白运行目录，不读取实际聊天或头像；非 macOS 环境使用 CJK 替代字体。
