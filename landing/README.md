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
