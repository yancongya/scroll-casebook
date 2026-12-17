# 落地页公开日报样例输入

本目录仅存放**公开合成演示**输入，供 `scripts/sync_landing_artifacts.py --only daily` 重新生成落地页默认「日」周期样例：

- `demo-snapshot.json`：2025-06-14 的 78 条合成留痕与演示账号「示例手账」（发布 24 / 粉丝 860 / 虚构账号 · 仅用于公开展示），`synthetic: true`。不是真实账号、真实观看历史或实际播放次数。
- `editorial-draft.json`：公开演示用的 AI 今日小记草稿，由现有 `bili_editorial.editorial_copy` 校验后写入生成模型的 `daily_editorial`。

配套的公开演示美术素材位于仓库 `assets/`：`bili-ticket-cover.png`（封面）、`bili-ticket-avatar.png` / `bili-ticket-avatar-name.txt`（演示头像与昵称「示例手账」），以及同批 `panel-*.png`、`live-*.png` 插画。私有安装目录的 `assets/`、真实报告与编辑稿不会进入仓库。

重新生成（输出 `landing/public/skill-media/casebook/daily/` 与 `landing/src/data/generatedSkillBundles.ts` 的「日」条目）：

```sh
MEDIA_STEWARD_FONT=/path/to/cjk-font.ttf python3 scripts/sync_landing_artifacts.py --only daily
```

`report.json` 保持标准导出结构，不序列化 `daily_editorial`；小记已渲染进 `report.png` 及 HTML 切片。演示样稿页眉保留「合成样稿」，Markdown 保留「合成演示，不代表个人记录。」。
