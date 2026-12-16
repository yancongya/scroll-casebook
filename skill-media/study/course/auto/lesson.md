# 证据取证与四件套研读实录 · sample-data/lesson.mp4

单视频 · 操作步骤 · 预设 `auto`

## 执行摘要与账号归属
- 原片来源：`BV14K421v7r` · 青蓝节点工坊 · 执行台 @yancongya · 片长 12.0s
- 阶段 1 取证资产：`video.mp4`, `audio.wav` (16kHz PCM), `captions.srt`, `captions.vtt`, `frame-001..005.jpg`, `adaptive-shot-001.jpg`, `contact-sheet.png`

基于 sample-data/lesson.mp4（12.0s）与真实抽帧证据生成的「自主判断重点与模板」离线研读课件。Stage 1 保留音视频、WebVTT/SRT 字幕与 6 张 FFmpeg 关键帧，Stage 2 由 study_lesson + study_lesson_web 校验并同源渲染。

**先备知识：** Python >= 3.11 + ffmpeg（提取 16kHz WAV 与 JPEG 关键帧）；只读 evidence.json：无需重下原片即可切换 5 套研读预设

## 章节提纲

- 00:00:00 01 · 证据目录先行与去噪抽帧：先建字幕时间段与关键帧索引，不直接拿文案覆盖原片
- 00:00:04 02 · 时间码与图文双轨互证：每条结论都能回溯到原片时间点与抽样截图
- 00:00:08 03 · 四件套离线打包与复用：一次采证离线生成 HTML / MD / 长图 PNG / 元数据 JSON

## 逐章研读笔记

### 00:00:00 01 · 证据目录先行与去噪抽帧

**目标：** 先建字幕时间段与关键帧索引，不直接拿文案覆盖原片

先把字幕、音频和抽样截图沉淀进只读 evidence.json 证据目录，再决定套用哪套写法卡匣。（当前模式：自主判断重点与模板，自动识别字幕与画面信号后锁定 `practical` 写法规范。）

#### 操作路径
1. ffmpeg 抽 16kHz audio.wav
2. 字幕转写写 captions.vtt
3. 按步长抽 5 张关键帧 + contact-sheet
4. 输出只读 evidence.json

**容易踩的坑：** 切勿跳过证据包直接凭模型记忆写步骤；画面参数模糊时须老实标记待核对。

> [00:00:00] `I01-S001`：选中立方体，进入编辑模式，切到边选择。
![00:00:01 证据帧 I01-F001](/scroll-casebook/skill-media/study/capture/item-01/frame-001.jpg)
![00:00:03 证据帧 I01-F002](/scroll-casebook/skill-media/study/capture/item-01/frame-002.jpg)

### 00:00:04 02 · 时间码与图文双轨互证

**目标：** 每条结论都能回溯到原片时间点与抽样截图

正文里的每条结论都必须绑定真实时间区间与证据编号（I01-S00x / I01-F00x），方便一键跳转回原片求证。

#### 易错提醒
截图引用 I01-F003 (00:05.6s) 与高分辨率自适应裁切 adaptive-shot-001.jpg (00:06.5s)，并与同期字幕 [I01-S002] 严格对齐。

**动手练习：** 点按章节跳转按钮后，固定播放器能否精准停在 00:04–00:08 字幕区间并同步亮起 WebVTT 字幕？

**参考答案：** 可以：study_lesson_web 通过 JSON cues 自动注入 VTTCue 并在点击 [data-sec] 时跳转到精确秒数。

> [00:00:04] `I01-S002`：对同一组边按 Ctrl+B 做倒角，拖动控制宽度。
![00:00:05 证据帧 I01-F003](/scroll-casebook/skill-media/study/capture/item-01/frame-003.jpg)
![00:00:06 证据帧 I01-F006](/scroll-casebook/skill-media/study/capture/item-01/adaptive-shot-001.jpg)

### 00:00:08 03 · 四件套离线打包与复用

**目标：** 一次采证离线生成 HTML / MD / 长图 PNG / 元数据 JSON

最后将同一份已核验结构同步导出为交互式离线 HTML 课件、结构化 Markdown 笔记、竖版长图 PNG 与 sha256 交付清单 JSON。

#### 尾段防漏与磁盘清理
08–12 秒片尾区段已被 I01-S003 与 I01-F005 全覆盖引用；临时大体积媒体按 --retain-media 策略按需清理。

> [00:00:08] `I01-S003`：转到斜侧看高光是否沿新边连续。
![00:00:08 证据帧 I01-F004](/scroll-casebook/skill-media/study/capture/item-01/frame-004.jpg)
![00:00:10 证据帧 I01-F005](/scroll-casebook/skill-media/study/capture/item-01/frame-005.jpg)

## 术语表

- **evidence.json**：Stage 1 产出的只读取证目录，记录全片字幕时段与关键帧文件校验。
- **contact-sheet.png**：Stage 1 由 FFmpeg 拼接的全片缩略图联络表，用于快速扫描画面密度。
- **delivery.json**：Stage 2 交付清单（casebook-study-delivery/v1），锁定各格式 sha256 修订指纹。

---
> **EOF 交付签章**：@yancongya · [https://github.com/yancongya/scroll-casebook](https://github.com/yancongya/scroll-casebook)
