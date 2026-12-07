# Bilibili Skill / B 站手账

独立的 B 站只读 Skill：安装 CLI、复用授权或扫码、读取历史／收藏／稍后再看、查看指定视频资料，并按自然周期生成 PNG 手账或 SVG 图表。可单独使用，也可由总管调用。

## 不登录先试出图

```sh
python3 scripts/steward.py doctor
python3 scripts/steward.py report tests/fixtures/bili-review-synthetic.json --period 日 --out out/day.model.json
python3 scripts/steward.py render out/day.model.json --out out/day.svg
# 安装 Pillow 和 CJK 字体后可生成 PNG
python3 scripts/steward.py render out/day.model.json --out out/day.png
python3 -m unittest discover -s tests -v
```

报告名字不能重用，避免覆盖已生成图片。演示快照完全是合成数据，不连接网站或账号。PNG 默认插画折角版，可加载自己的本地封面和头像；不附带原使用者的美术或头像。

## 实际使用

从 [运行说明](references/runtime.md) 按需选择指定版本安装、隔离扫码、只读快照及关注投稿扩展。默认私有状态目录为 `~/.bilibili-skill`；迁移已有授权请显式指定 `--binary` 和 `--auth-home`，不复制 Cookie 或扫描浏览器。API 未返回足够数据时报告样本边界。不开定时，不外发，不进行站内互动。

技能入口见 [SKILL.md](SKILL.md)，扩展口径见 [分层与接口](references/contracts.md)。上游补丁许可见 [第三方声明](THIRD_PARTY/README.md)。

### 生成长图或交互报告

`steward.py bundle SNAPSHOT --period 周 --out-dir NEW_DIR` 从同一份快照生成 PNG、离线 HTML、Markdown 和 JSON。日、周、月、季、年各有统计视角，季报 HTML 的热力格和分区环可以直接点击。插画为通用素材，真实头像与报告不随仓库分发。

使用 `scripts/report_cron.py` 管理独立私有运行目录，由宿主调度选择报告周期并完成投递。凭证、观看历史、私有账号资料、私人报表和调度收据不进 Git，也不进入 CI。见 [运行方式与统计口径](references/contracts.md)。
