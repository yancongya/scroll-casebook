# 证据取证与四件套研读实录 · sample-data/lesson.mp4

单视频 · 场景与操作步骤 · 预设 `blender`

## 执行摘要与账号归属
- 原片来源：`BV14K421v7r` · 青蓝节点工坊 · 执行台 @yancongya · 片长 12.0s
- 阶段 1 取证资产：`video.mp4`, `audio.wav` (16kHz PCM), `captions.srt`, `captions.vtt`, `frame-001..005.jpg`, `adaptive-shot-001.jpg`, `contact-sheet.png`

基于 sample-data/lesson.mp4（12.0s）与真实抽帧证据生成的「Blender 实作与核验」离线研读课件。Stage 1 保留音视频、WebVTT/SRT 字幕与 6 张 FFmpeg 关键帧，Stage 2 由 study_lesson + study_lesson_web 校验并同源渲染。

**先备知识：** Python >= 3.11 + ffmpeg（提取 16kHz WAV 与 JPEG 关键帧）；只读 evidence.json：无需重下原片即可切换 5 套研读预设

## 章节提纲

- 00:00:00 空白工程追加 ToonFaceMix 节点：验证独立 .blend 资产无缺失引用 (append_asset = 1)
- 00:00:04 眼白灰度隔离与明暗边步长检查：校验 face_edge_min_step_px >= 18 且 eye_before <= 4
- 00:00:08 旋转灯光多角度实渲门禁：确认 rotated_light_pixel_delta = 0 才通过验收

## 逐章研读笔记

### 00:00:00 空白工程追加 ToonFaceMix 节点

**目标：** 验证独立 .blend 资产无缺失引用 (append_asset = 1)

先从全新空白工程追加 ToonFaceMix 节点组，确保不依赖原教学环境贴图或驱动；实测 append_asset = 1 达标。

#### 操作路径
1. 选择主节点组
2. 打包外部灰度图
3. 空白工程 File > Append
4. 跑第一轮 Cycles 检查

**节点、参数与易错点：** 若眼白仍接在同一路梯度下，调整脸部阈值时眼白边界会跟着飘移。

**核对标准：** append_asset = 1/1，face_edge_min_step_px 当前实测 21.6 px (>= 18 px 门槛)。

> [00:00:00] `I01-S001`：选中立方体，进入编辑模式，切到边选择。
![00:00:01 证据帧 I01-F001](/scroll-casebook/skill-media/study/capture/item-01/frame-001.jpg)
![00:00:03 证据帧 I01-F002](/scroll-casebook/skill-media/study/capture/item-01/frame-002.jpg)

### 00:00:04 眼白灰度隔离与明暗边步长检查

**目标：** 校验 face_edge_min_step_px >= 18 且 eye_before <= 4

对照原片 04–08 秒逻辑，把眼白遮罩输入端改为固定灰度 0.50，只在阈值跨过临界角时整体切换受光面。

#### 易错提醒
eye_before_switch_delta 实测 2.1 px (<= 4)；eye_after_switch_delta 实测 52.0 px (>= 45)。

**核对标准：** 正侧光角度切换前后，眼白边界保持锐利整块跳变，不出现渐隐灰边。

> [00:00:04] `I01-S002`：对同一组边按 Ctrl+B 做倒角，拖动控制宽度。
![00:00:05 证据帧 I01-F003](/scroll-casebook/skill-media/study/capture/item-01/frame-003.jpg)
![00:00:06 证据帧 I01-F006](/scroll-casebook/skill-media/study/capture/item-01/adaptive-shot-001.jpg)

### 00:00:08 旋转灯光多角度实渲门禁

**目标：** 确认 rotated_light_pixel_delta = 0 才通过验收

执行 toon-face-threshold 五项声明式门禁打分（93/88 PASS），同时旋转场景主光源确认表面明暗边界稳定（0 px 偏差）。

#### 验收标准
5/5 指标全绿灯，仅担保 Blender 5.3 + Cycles CPU 路径；临时音视频在出件后自动清理。

> [00:00:08] `I01-S003`：转到斜侧看高光是否沿新边连续。
![00:00:08 证据帧 I01-F004](/scroll-casebook/skill-media/study/capture/item-01/frame-004.jpg)
![00:00:10 证据帧 I01-F005](/scroll-casebook/skill-media/study/capture/item-01/frame-005.jpg)

## Blender Goal 门禁核验 (toon-face-threshold)

| 检查项 | 目标门槛 | 实测值 | 状态 |
|---|---|---|---|
| append_asset | >= 1 | 1 | PASS |
| face_edge_min_step_px | >= 18 | 21.6 | PASS |
| eye_before_switch_delta | <= 4 | 2.1 | PASS |
| eye_after_switch_delta | >= 45 | 52.0 | PASS |
| rotated_light_pixel_delta | <= 0 | 0.0 | PASS |

## 术语表

- **evidence.json**：Stage 1 产出的只读取证目录，记录全片字幕时段与关键帧文件校验。
- **contact-sheet.png**：Stage 1 由 FFmpeg 拼接的全片缩略图联络表，用于快速扫描画面密度。
- **delivery.json**：Stage 2 交付清单（casebook-study-delivery/v1），锁定各格式 sha256 修订指纹。

---
> **EOF 交付签章**：@yancongya · [https://github.com/yancongya/scroll-casebook](https://github.com/yancongya/scroll-casebook)
