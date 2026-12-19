# 私有日报头像刷新

采集使用登录状态或同账号的资料；增强 CLI 将上游资料的 face 映射为 avatar。仅下载经过既有 HTTPS CDN 白名单和图像限制验证的地址；下载后解码、缩放并原子保存 PNG。

日报来源字段 avatar_source 区分 refreshed（当次确实下载并保存）、cached（同账号的已有快照）、unavailable（无可用快照，渲染沿用私有美术素材）。缓存、回退头像或运行健康检查不代表刷新成功。正常渲染和编辑润色走相同的头像选择逻辑。不会为更新头像重发已投递的日报。

验证：CLI 模型、命令、API 测试；刷案簿 Python 回归；同一已授权账号实测头像下载及隔离润色渲染。不把头像、账号凭据、观看记录或预览纳入发布。

## 编译安装

在可信的 bili-cli 源码（已验证上游修订 `e7dd112b5872d17a6e6f11b925595fcddc9a8178`）应用 `patches/bili-avatar-field.patch`，然后运行 `go test ./internal/model ./internal/cli ./internal/api`，再用 `go build -o <新二进制绝对路径> ./cmd/bili` 构建。保留现有历史与动态补丁，使用新的输出路径验证后再切换私有配置的 `bili-report`，无需重新登录。
