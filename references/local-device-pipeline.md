# 本机执行、宿主调度插件规范 · v1

刷案簿 CLI 只负责生成任务和校验回执。Dots（或其他受信任宿主）负责定时唤醒、选中已授权的设备、检查回执和私聊投递。Mac 上原有的 Skill 负责业务；不迁移账号、密钥、数据库或全文上下文。原有 `report` / `study` 不变。这个规范不引入网络插件加载器、远程端口或任意命令配置。

## 三类接法，不开三套同名系统

| 类型 | 已有实现与边界 |
| --- | --- |
| 共用脚手架 | casebook.py 和 runtime profile 管入口、可选工具、配置引用；不保存插件业务数据。 |
| 仓内功能插件与同机外置工具 | report / study 走显式注册。外置工具由宿主提供可信绝对路径，仍由已注册插件调用；没有「填 Git URL 就安装」的加载器。 |
| 跨设备外挂 Skill | 独立安装在目标设备，沿用自身业务流水线；刷案簿负责提供任务/回执契约，宿主负责设备、调度与交付。 |

落地页卡片不代表可运行插件。当前第三张 GitHub 日报卡已有样稿渲染，但展示的 `casebook.py github ...` 并未注册到真实 CLI；在接入并验收前应按演示对待。

复用的是生命周期和交付边界，不是报告状态，也不是把所有外部代码装进同一个 Python 环境。

## 迁移时装配环境

在新 Agent 上先取得**包含此装配器的刷案簿 Skill 版本**，然后在实际目标设备依次运行：

```sh
python3 casebook.py local-pipeline environment plan --target mac
python3 casebook.py local-pipeline environment install --target mac --root "$HOME/.local/share/scroll-casebook-env"
python3 casebook.py local-pipeline environment check --target mac --root "$HOME/.local/share/scroll-casebook-env"
```

- `dot` 选项安装基本报告渲染的 Python 环境；`mac` 另部署独立微信总结 checkout 和它的 `backend/.venv`。应以输出的 Python 路径运行 Skill。固定的外部代码版本和直接依赖在 `presets/local-environment-v1.json`；各平台重新解析间接依赖，实际安装后留版本快照，check 校验该环境没有漂移。这不是离线 wheel 包。
- install 仅部署依赖与代码，重复运行复用通过检查的环境。版本升级使用新目录，旧环境保留；不复制旧机器的 venv、授权、报告库或投递账本。先保持旧设备工作，等新设备验收后再切换绑定。
- 外部系统能力另验：Mac 微信客户端、中文字体与获准采用的本地分析运行时；Dot 做 B 站真实采集需要对应只读 CLI 和本人授权，做视频研读可能需要 FFmpeg / FFprobe 及相应独立上游引擎。装配器不修改客户端、不提权、不自动登录、不安装常驻服务或开启定时。
- `environment plan` 默认只读比对本机 Scroll 提交（Git HEAD 或发行版本标记）、锁定的微信总结提交与各自上游的公开 `main`（Dot 角色只查 Scroll）；也可单独跑 `environment update-check --target mac`。提交不同时标 `review-required`，不能仅凭 SHA 不同断定是前进而非分支重写。Agent 先审差异、在隔离环境验收，再更新装配清单；不自动拉取、不改原 Skill。查不到记为 `unknown`，用 `plan --offline` 可跳过。`environment check` 始终只校验本机已安装版本。
- Agent 验收顺序：plan → install → check → 合成渲染 → 用户批准目标数据与目的地 → 开启跨设备定时。不要用真实账号当安装烟测。

## 接入新插件

1. 在 `modules/local_pipeline.py` 登记评审过的插件 ID、上游仓库、平台、可用周期、允许交付的文件名和安装指南。登记不等于安装。不从预设、回执或任务包动态加载代码。
2. 提供该插件的 Agent 安装指南：目标设备、固定版本、已有安装检查、独立依赖、合成验收、旧版回退。用户授权本机安装后才执行。真实数据权限与安装权限分开。
3. 每个设备保留私有绑定：不透明的 binding ID → 已授权数据范围、固定 checkout 与运行目录。宿主只保存设备引用、binding ID、周期、时区、批准的私聊目的地和自己的投递回执。没有明确绑定就不运行；不得根据群名模糊匹配或换到其他设备。
4. 先跑合成演练，再由用户批准确切数据范围和接收方后启用真实调度。默认 demo 不读业务数据，live 计划不是读取或投递授权。

## 两端交换什么

- 任务：`casebook-local-job/v1`，包含稳定插件 ID、binding、周期、明确的 UTC 半开区间 `[start, end)`、上游完整提交 SHA、demo/live 和确定性 job_id。宿主在首次调度时固定区间，重试时复用同一任务，不重新解释「昨天」。
- 回执：`casebook-local-result/v1`，带同一 job_id，状态只有 `ready`、`blocked` 或 `failed`。ready 仅携带允许的成品文件名、字节数和 SHA-256；其余只带枚举原因，不发送命令输出、路径或原始聊天。无完整覆盖应报 `coverage-incomplete`，不要当作零消息。回执校验不证明授权、覆盖或内容正确；可选的 --artifact 额外校验本地 PNG 签名、大小和哈希。
- 传输：由宿主已授权的设备连接执行；不接受任务里指定的机器、命令或外发地址。成品生成后，宿主只从绑定运行目录取得允许的成品，检查实际大小、哈希和内容边界；拒绝符号链接、越界路径和未批准的附件。回执本身不触发任何副作用。
- 重试：每个 job_id 在本机持久保留状态和已验收成品；有成品则复用，不重复采集。宿主按 job_id 和批准目的地做持久投递去重，发送前认领，收到确定成功回执后才记为已发送；不确定时先核对投递历史。Mac 离线不生成报告，不自动扩大授权。

```sh
python3 casebook.py local-pipeline list
python3 casebook.py local-pipeline plan wechat-summary \
  --binding demo-wechat --period daily --start 2025-06-13T20:00:00Z \
  --end 2025-06-14T20:00:00Z --revision "$REVIEWED_WECHAT_SHA" > job.json
python3 casebook.py local-pipeline validate-result job.json result.json --artifact /approved/report.png
```

以上命令是计划与校验，不启动 Mac、不采集、不创建调度、不发送消息。设备上的执行和宿主的投递，由对应 Agent 按插件指南接线。首个接入：[微信总结](local-plugins/wechat-summary.md)。
