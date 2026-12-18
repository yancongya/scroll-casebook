import {
  GithubFocusPreset,
  GITHUB_FOCUS_CATALOG,
  Lang,
  PeriodPreset,
  PluginId,
  VIDEO_PRESETS_CATALOG,
  VideoPreset,
} from './casebookData';
import { GENERATED_SKILL_BUNDLES } from './generatedSkillBundles';
import { WECHAT_DEMOS } from './generatedWechatDemo';

export type WechatPeriod = keyof typeof WECHAT_DEMOS;
export type WechatMode = keyof typeof WECHAT_DEMOS.weekly;

export type ArtifactFormat =
  | 'png'
  | 'html'
  | 'md'
  | 'json'
  | 'video'
  | 'audio'
  | 'captions'
  | 'frames';

export type ArtifactStage = 'retrieval' | 'deliverable';

export interface StudyFrameItem {
  id: string;
  filename: string;
  url: string;
  at: number;
  timecode: string;
  bytes: number;
  sha256: string;
  ocr: string;
}

export interface StudyCaptionCue {
  start: number;
  end: number;
  text: string;
}

export interface GeneratedArtifactItem {
  id: string;
  stage: ArtifactStage;
  format: ArtifactFormat;
  filename: string;
  shortLabelZh: string;
  shortLabelEn: string;
  sizeLabel: string;
  summaryZh: string;
  summaryEn: string;
  accentColor: string;
  /** Synced public asset URL when available (PNG / MP4 / WAV / VTT / JSON / HTML / MD). */
  assetUrl?: string;
  /** HTML standalone document content (with optional __ASSET_BASE__ token). */
  htmlSource: string;
  /** Markdown document content. */
  mdSource: string;
  /** Structured JSON payload for inspection & download. */
  jsonPayload: Record<string, unknown>;
  /** Optional synced media specifics for Stage 1 Study inspection. */
  videoMeta?: {
    url: string;
    posterUrl: string;
    vttUrl: string;
    duration: number;
    resolution: string;
    sha256: string;
    cues: readonly StudyCaptionCue[];
  };
  audioMeta?: {
    url: string;
    spec: string;
    sha256: string;
  };
  captionsMeta?: {
    srtUrl: string;
    vttUrl: string;
    srtText: string;
    vttText: string;
    cues: readonly StudyCaptionCue[];
  };
  framesMeta?: {
    contactSheetUrl: string;
    coverUrl: string;
    frames: readonly StudyFrameItem[];
  };
}

export interface GeneratedArtifactBatch {
  pluginId: PluginId;
  generatedAt: string;
  period?: PeriodPreset;
  videoPreset?: VideoPreset;
  githubFocus?: GithubFocusPreset;
  wechatPeriod?: WechatPeriod;
  wechatMode?: WechatMode;
  items: GeneratedArtifactItem[];
}

function fmtBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${bytes} B`;
}

function fmtTextSize(text: string): string {
  const bytes = new Blob([text]).size;
  return fmtBytes(bytes);
}

export function generatePluginArtifacts(params: {
  pluginId: PluginId;
  casebookPeriod: PeriodPreset;
  videoPreset: VideoPreset;
  githubFocus?: GithubFocusPreset;
  wechatPeriod?: WechatPeriod;
  wechatMode?: WechatMode;
  lang: Lang;
  timestampStr?: string;
}): GeneratedArtifactBatch {
  const {
    pluginId,
    casebookPeriod,
    videoPreset,
    githubFocus = 'inbox',
    lang,
    timestampStr,
  } = params;
  const generatedAt = timestampStr ?? GENERATED_SKILL_BUNDLES.generatedAt;

  if (pluginId === 'wechat-summary') {
    // Demo mirrors the task delivery; the live device contract is unchanged.
    const { wechatPeriod = 'weekly', wechatMode = 'standard' } = params;
    const { report, draft, enriched, markdown, evidence } = WECHAT_DEMOS[wechatPeriod][wechatMode];
    const base = `/skill-media/wechat/${wechatPeriod}/${wechatMode}/`;
    const prefix = `wechat-${wechatPeriod}-${wechatMode}`;
    const common = { htmlSource: '', mdSource: '', jsonPayload: enriched, stage: 'deliverable' as const };
    const items: GeneratedArtifactItem[] = [
      {
        ...common, id: `${prefix}-png`, format: 'png', filename: 'report.png',
        assetUrl: base + 'report.png', sizeLabel: fmtBytes(evidence.result.artifact.bytes),
        shortLabelZh: '原版群报长图', shortLabelEn: 'Native recap PNG', accentColor: '#126759',
        summaryZh: `微信 Skill 原版渲染，${report.summary.messages} 条虚构消息。真实任务仅回传获准的 PNG。`,
        summaryEn: `Original WeChat Skill render · ${report.summary.messages} fictional messages. Live jobs return only the approved PNG.`,
      },
      {
        ...common, id: `${prefix}-md`, format: 'md', filename: 'summary.md',
        mdSource: markdown, assetUrl: base + 'summary.md', sizeLabel: fmtBytes(evidence.files['summary.md'].bytes),
        shortLabelZh: '群报文档', shortLabelEn: 'Recap document', accentColor: '#285C43',
        summaryZh: '按实际任务文档组织的 Markdown：主题、回看线索、消息量和引用索引。与长图同源。',
        summaryEn: 'Task-style Markdown with topics, follow-up leads, message counts and citation index. Uses the same sample as the PNG.',
      },
      {
        ...common, id: `${prefix}-draft`, format: 'json', filename: 'summary.json',
        jsonPayload: draft, assetUrl: base + 'summary.json', sizeLabel: fmtBytes(evidence.files['summary.json'].bytes),
        shortLabelZh: '摘要 JSON', shortLabelEn: 'Draft JSON', accentColor: '#735281',
        summaryZh: '进入原 Skill 渲染流程前的结构化分析稿。本样例仅包含虚构输入。',
        summaryEn: 'Structured draft provided to the original Skill before rendering. Fictional demo only.',
      },
      {
        ...common, id: `${prefix}-json`, format: 'json', filename: 'summary.enriched.json',
        assetUrl: base + 'summary.enriched.json', sizeLabel: fmtBytes(evidence.files['summary.enriched.json'].bytes),
        shortLabelZh: '原版增强 JSON', shortLabelEn: 'Native enriched JSON', accentColor: '#735281',
        summaryZh: `上游增强步骤的原始输出，降噪阈值 ${report.threshold}。仅公开合成样稿提供。`,
        summaryEn: `Unmodified upstream enrichment output · threshold ${report.threshold}. Only available for synthetic samples.`,
      },
      {
        ...common, id: `${prefix}-receipt`, stage: 'retrieval', format: 'json', filename: 'receipt.json',
        jsonPayload: evidence, assetUrl: base + 'receipt.json', sizeLabel: fmtTextSize(JSON.stringify(evidence, null, 2)),
        shortLabelZh: '模拟回执', shortLabelEn: 'Demo receipt', accentColor: '#7A5410',
        summaryZh: '刷案簿模拟回执，记录原版渲染器版本、四份交付文件的字节数和 SHA-256。未连接设备。',
        summaryEn: 'Scroll Casebook demo receipt with upstream version, byte counts and SHA-256 for all four deliverables. No device was contacted.',
      },
    ];
    return { pluginId, generatedAt, wechatPeriod, wechatMode, items };
  }

  if (pluginId === 'casebook') {
    const bundle = GENERATED_SKILL_BUNDLES.casebook;
    const periodEntry = bundle.periods[casebookPeriod];
    const reportJson = periodEntry.json as Record<string, unknown>;
    const summaryObj = (reportJson.summary ?? {}) as Record<string, number>;
    const snapJson = bundle.snapshotExcerpt as Record<string, unknown>;

    const items: GeneratedArtifactItem[] = [
      // Stage 2: Deliverables first (for compact USB tray display)
      {
        id: `cb-${casebookPeriod}-png`,
        stage: 'deliverable',
        format: 'png',
        filename: `report-${periodEntry.slug}.png`,
        shortLabelZh: '实渲长图',
        shortLabelEn: 'Report PNG',
        sizeLabel: periodEntry.pngBytes,
        summaryZh: `与 report.html 同源光栅化的 B站「${casebookPeriod}」度真实手账长图（含账号卡、手账卡片流、SVG 图表与页脚扫码）`,
        summaryEn: `1:1 HTML-synced PNG (${periodEntry.slug}) with account card, ticket stack, SVG charts & QR footer`,
        accentColor: '#284FBA',
        assetUrl: periodEntry.pngUrl,
        htmlSource: periodEntry.html,
        mdSource: periodEntry.md,
        jsonPayload: reportJson,
      },
      {
        id: `cb-${casebookPeriod}-html`,
        stage: 'deliverable',
        format: 'html',
        filename: `report-${periodEntry.slug}.html`,
        shortLabelZh: 'HTML 手账',
        shortLabelEn: 'HTML Page',
        sizeLabel: periodEntry.htmlBytes,
        summaryZh: `按原仓手账模板同步渲染的「${casebookPeriod}」度可交互离线 HTML（支持日期/分区检票、片单核对与扫码页脚）`,
        summaryEn: `Interactive offline Casebook HTML (${periodEntry.slug}) synced from repo templates with interactive drawers & QR footer`,
        accentColor: '#1E5D8C',
        assetUrl: periodEntry.htmlUrl,
        htmlSource: periodEntry.html,
        mdSource: periodEntry.md,
        jsonPayload: reportJson,
      },
      {
        id: `cb-${casebookPeriod}-md`,
        stage: 'deliverable',
        format: 'md',
        filename: `report-${periodEntry.slug}.md`,
        shortLabelZh: 'MD 手账',
        shortLabelEn: 'Markdown',
        sizeLabel: fmtTextSize(periodEntry.md),
        summaryZh: `由 scripts/export_report_bundle.py md() 真实生成的「${casebookPeriod}」度 Markdown 手账与日期明细表`,
        summaryEn: 'Markdown report compiled via scripts/export_report_bundle.py with date-by-date table',
        accentColor: '#1D6F42',
        assetUrl: periodEntry.mdUrl,
        htmlSource: periodEntry.html,
        mdSource: periodEntry.md,
        jsonPayload: reportJson,
      },
      {
        id: `cb-${casebookPeriod}-json`,
        stage: 'deliverable',
        format: 'json',
        filename: 'report.json',
        shortLabelZh: 'bili-export',
        shortLabelEn: 'Export JSON',
        sizeLabel: fmtTextSize(JSON.stringify(reportJson)),
        summaryZh: `真实 ${summaryObj.records ?? 0} 条留痕 / ${summaryObj.unique ?? 0} 部独立视频的 bili-export/v1 规范化契约`,
        summaryEn: `Normalized bili-export/v1 contract (${summaryObj.records ?? 0} records, ${summaryObj.unique ?? 0} unique videos)`,
        accentColor: '#BA4279',
        assetUrl: periodEntry.jsonUrl,
        htmlSource: periodEntry.html,
        mdSource: periodEntry.md,
        jsonPayload: reportJson,
      },
      // Stage 1: Snapshot Retrieval Input
      {
        id: `cb-${casebookPeriod}-snapshot`,
        stage: 'retrieval',
        format: 'json',
        filename: 'snapshot-excerpt.json',
        shortLabelZh: '原始采集快照',
        shortLabelEn: 'Raw Snapshot',
        sizeLabel: bundle.snapshotBytes,
        summaryZh: `Stage 1 原始采集节选：来自 tests/fixtures/make_period_sample.py（全量 ${String(snapJson.total_items_collected ?? 0)} 条观看留痕）`,
        summaryEn: `Stage 1 retrieval excerpt from make_period_sample.py (${String(snapJson.total_items_collected ?? 0)} collected records)`,
        accentColor: '#7A5410',
        assetUrl: bundle.snapshotUrl,
        htmlSource: periodEntry.html,
        mdSource: periodEntry.md,
        jsonPayload: snapJson,
      },
    ];

    return {
      pluginId: 'casebook',
      generatedAt,
      period: casebookPeriod,
      items,
    };
  }

  if (pluginId === 'github-daily') {
    const entry = GENERATED_SKILL_BUNDLES.github[githubFocus];
    const focusInfo = GITHUB_FOCUS_CATALOG.find((item) => item.id === githubFocus);
    const focusName =
      (lang === 'zh' ? focusInfo?.nameZh : focusInfo?.nameEn) ?? githubFocus;
    const snapJson = entry.json as Record<string, unknown>;
    const rawSnapJson = entry.rawSnapshot as Record<string, unknown>;

    const items: GeneratedArtifactItem[] = [
      {
        id: `gh-${githubFocus}-png`,
        stage: 'deliverable',
        format: 'png',
        filename: `github-daily-${githubFocus}.png`,
        shortLabelZh: '暗色长图',
        shortLabelEn: 'Terminal PNG',
        sizeLabel: entry.pngBytes,
        summaryZh: `由 presets/github-daily-fixture.json + scripts/render_github_daily.py 真实渲染的 1:1 暗色长图（焦点：${focusName}）`,
        summaryEn: `1:1 synchronized Obsidian Terminal PNG from render_github_daily.py (${focusName})`,
        accentColor: '#1D6F42',
        assetUrl: entry.pngUrl,
        htmlSource: entry.html,
        mdSource: entry.md,
        jsonPayload: snapJson,
      },
      {
        id: `gh-${githubFocus}-html`,
        stage: 'deliverable',
        format: 'html',
        filename: `github-daily-${githubFocus}.html`,
        shortLabelZh: 'HTML 日报',
        shortLabelEn: 'HTML Brief',
        sizeLabel: fmtTextSize(entry.html),
        summaryZh: '支持 52 周热力点击与章节聚焦筛选的单文件离线 HTML（含 @yancongya 资料卡与仓库二维码页脚）',
        summaryEn: 'Interactive offline GitHub brief with 52w heatmap, focus filters & QR footer',
        accentColor: '#0F6D4D',
        assetUrl: entry.htmlUrl,
        htmlSource: entry.html,
        mdSource: entry.md,
        jsonPayload: snapJson,
      },
      {
        id: `gh-${githubFocus}-md`,
        stage: 'deliverable',
        format: 'md',
        filename: `github-daily-${githubFocus}.md`,
        shortLabelZh: 'MD 简报',
        shortLabelEn: 'MD Brief',
        sizeLabel: fmtTextSize(entry.md),
        summaryZh: `scripts/render_github_daily.py 导出的标准 Markdown 简报与Feed 关注动态表格`,
        summaryEn: 'Structured Markdown digest with morning triage & repository feed table',
        accentColor: '#2B5B84',
        assetUrl: entry.mdUrl,
        htmlSource: entry.html,
        mdSource: entry.md,
        jsonPayload: snapJson,
      },
      {
        id: `gh-${githubFocus}-json`,
        stage: 'deliverable',
        format: 'json',
        filename: 'github-snapshot.json',
        shortLabelZh: '日报 JSON',
        shortLabelEn: 'Brief JSON',
        sizeLabel: fmtTextSize(JSON.stringify(snapJson)),
        summaryZh: 'github-daily/v1 标准化出件快照（PR #48 阻塞队列、14 条活动分布、Feed 关注动态与精选排行）',
        summaryEn: 'github-daily/v1 normalized contract (PR #48 action queue, activity & radar)',
        accentColor: '#8B5E1A',
        assetUrl: entry.jsonUrl,
        htmlSource: entry.html,
        mdSource: entry.md,
        jsonPayload: snapJson,
      },
      // Stage 1: Raw CLI Endpoint Capture
      {
        id: `gh-${githubFocus}-raw`,
        stage: 'retrieval',
        format: 'json',
        filename: 'github-snapshot-raw.json',
        shortLabelZh: 'gh CLI 采证',
        shortLabelEn: 'gh CLI Capture',
        sizeLabel: entry.rawSnapshotBytes,
        summaryZh: 'Stage 1 只读 gh api / gh search prs 原始端点采样日志与仓库对比输入快照',
        summaryEn: 'Stage 1 read-only gh api + gh search prs capture log & raw endpoint payload',
        accentColor: '#2D6A4F',
        assetUrl: entry.rawSnapshotUrl,
        htmlSource: entry.html,
        mdSource: entry.md,
        jsonPayload: rawSnapJson,
      },
    ];

    return {
      pluginId: 'github-daily',
      generatedAt,
      githubFocus,
      items,
    };
  }

  // Video Digest (`study`) — genuine Stage 1 Retrieval Media + Stage 2 Preset Deliverables
  const study = GENERATED_SKILL_BUNDLES.study;
  const stage1 = study.stage1;
  const presetBundle = study.presets[videoPreset];
  const presetInfo = VIDEO_PRESETS_CATALOG.find((item) => item.id === videoPreset);
  const presetName =
    (lang === 'zh' ? presetInfo?.nameZh : presetInfo?.nameEn) ?? videoPreset;
  const lessonJson = presetBundle.json as Record<string, unknown>;
  const stage2Json: Record<string, unknown> =
    videoPreset === 'blender' && presetBundle.verification
      ? (presetBundle.verification as Record<string, unknown>)
      : {
          delivery_manifest: presetBundle.delivery,
          lesson: lessonJson,
        };

  const items: GeneratedArtifactItem[] = [
    // Stage 2: Deliverables first (4 crisp buttons on compact tray)
    {
      id: `study-${videoPreset}-png`,
      stage: 'deliverable',
      format: 'png',
      filename: videoPreset === 'blender' ? 'lesson-blender-long.png' : `lesson-${videoPreset}-long.png`,
      shortLabelZh: videoPreset === 'blender' ? '3D 验收长图' : '研读长图',
      shortLabelEn: videoPreset === 'blender' ? 'Render PNG' : 'Study PNG',
      sizeLabel: presetBundle.pngBytes,
      summaryZh: `由 study_lesson + study_lesson_web 真实同源渲染的长图成品（预设：${presetName}）`,
      summaryEn: `1:1 Chromium-synced PNG from study_lesson_web (${presetName})`,
      accentColor: videoPreset === 'blender' ? '#9A5B0B' : '#21365C',
      assetUrl: presetBundle.pngUrl,
      htmlSource: presetBundle.html,
      mdSource: presetBundle.md,
      jsonPayload: stage2Json,
    },
    {
      id: `study-${videoPreset}-html`,
      stage: 'deliverable',
      format: 'html',
      filename: 'lesson.html',
      shortLabelZh: 'HTML 课件',
      shortLabelEn: 'HTML Guide',
      sizeLabel: fmtTextSize(presetBundle.html),
      summaryZh: '真实的 modules/study_lesson_web.py 交互网页，内置 Stage 1 原片播放、字幕联动跳转与抽帧证据折叠',
      summaryEn: 'Real study_lesson_web.py HTML with live Stage 1 MP4 playback, caption cues & frame refs',
      accentColor: '#39547C',
      assetUrl: presetBundle.htmlUrl,
      htmlSource: presetBundle.html,
      mdSource: presetBundle.md,
      jsonPayload: stage2Json,
    },
    {
      id: `study-${videoPreset}-md`,
      stage: 'deliverable',
      format: 'md',
      filename: 'lesson.md',
      shortLabelZh: 'MD 讲义',
      shortLabelEn: 'Markdown',
      sizeLabel: fmtTextSize(presetBundle.md),
      summaryZh: `通过 study_lesson.normal() 校验并关联 I01-S00x / I01-F00x 证据索引的真实 Markdown 讲义`,
      summaryEn: 'Validated study_lesson.normal() Markdown citing real I01-S00x & I01-F00x evidence IDs',
      accentColor: '#1D6F42',
      assetUrl: presetBundle.mdUrl,
      htmlSource: presetBundle.html,
      mdSource: presetBundle.md,
      jsonPayload: stage2Json,
    },
    {
      id: `study-${videoPreset}-json`,
      stage: 'deliverable',
      format: 'json',
      filename: videoPreset === 'blender' ? 'verification.json' : 'delivery.json',
      shortLabelZh: videoPreset === 'blender' ? 'Goal 门禁' : '交付清单',
      shortLabelEn: videoPreset === 'blender' ? 'Goal Checks' : 'Delivery JSON',
      sizeLabel: fmtTextSize(JSON.stringify(stage2Json)),
      summaryZh:
        videoPreset === 'blender'
          ? 'modules/study_blender_goals.assess() 实测 5 项 toon-face-threshold 门禁评分 (93/88 PASS)'
          : 'casebook-study-delivery/v1 多格式 SHA-256 校验清单与规范化 lesson.json',
      summaryEn:
        videoPreset === 'blender'
          ? 'Real modules/study_blender_goals.assess() 5-check toon-face-threshold verification'
          : 'casebook-study-delivery/v1 SHA-256 manifest paired with canonical lesson.json',
      accentColor: '#4C3D8F',
      assetUrl:
        videoPreset === 'blender' ? presetBundle.jsonUrl : presetBundle.deliveryUrl,
      htmlSource: presetBundle.html,
      mdSource: presetBundle.md,
      jsonPayload: stage2Json,
    },
    // Stage 1: Real FFmpeg Retrieval Media & Evidence Artifacts
    {
      id: `study-${videoPreset}-video`,
      stage: 'retrieval',
      format: 'video',
      filename: 'video.mp4',
      shortLabelZh: '原片视频',
      shortLabelEn: 'Video MP4',
      sizeLabel: fmtBytes(stage1.video.bytes),
      summaryZh: `Stage 1 采得原片 sample-data/lesson.mp4（${stage1.video.resolution} · ${stage1.video.duration}s），挂载实时 WebVTT 字幕`,
      summaryEn: `Stage 1 captured MP4 (${stage1.video.resolution}, ${stage1.video.duration}s) with live WebVTT track`,
      accentColor: '#1E40AF',
      assetUrl: stage1.video.url,
      htmlSource: presetBundle.html,
      mdSource: stage1.captions.vttText,
      jsonPayload: stage1.video as Record<string, unknown>,
      videoMeta: {
        url: stage1.video.url,
        posterUrl: stage1.coverUrl,
        vttUrl: stage1.captions.vttUrl,
        duration: stage1.video.duration,
        resolution: stage1.video.resolution,
        sha256: stage1.video.sha256,
        cues: stage1.captions.cues,
      },
    },
    {
      id: `study-${videoPreset}-audio`,
      stage: 'retrieval',
      format: 'audio',
      filename: 'audio.wav',
      shortLabelZh: '16kHz 音频',
      shortLabelEn: 'PCM Audio',
      sizeLabel: fmtBytes(stage1.audio.bytes),
      summaryZh: `Stage 1 由 FFmpeg 抽取的单声道 ${stage1.audio.spec} 音频（供本地 Whisper 离线转写输入）`,
      summaryEn: `Stage 1 FFmpeg-extracted ${stage1.audio.spec} waveform ready for local Whisper ASR`,
      accentColor: '#0F766E',
      assetUrl: stage1.audio.url,
      htmlSource: presetBundle.html,
      mdSource: stage1.captions.srtText,
      jsonPayload: stage1.audio as Record<string, unknown>,
      audioMeta: {
        url: stage1.audio.url,
        spec: stage1.audio.spec,
        sha256: stage1.audio.sha256,
      },
    },
    {
      id: `study-${videoPreset}-captions`,
      stage: 'retrieval',
      format: 'captions',
      filename: 'captions.vtt',
      shortLabelZh: '字幕 SRT/VTT',
      shortLabelEn: 'Captions',
      sizeLabel: fmtTextSize(stage1.captions.srtText),
      summaryZh: `modules/study.publish_subs() 解析并同步输出的 ${stage1.captions.cues.length} 条带时间码字幕`,
      summaryEn: `${stage1.captions.cues.length} time-indexed cues published via modules/study.publish_subs()`,
      accentColor: '#4338CA',
      assetUrl: stage1.captions.vttUrl,
      htmlSource: presetBundle.html,
      mdSource: stage1.captions.srtText,
      jsonPayload: {
        cues: stage1.captions.cues,
        srtUrl: stage1.captions.srtUrl,
        vttUrl: stage1.captions.vttUrl,
      },
      captionsMeta: {
        srtUrl: stage1.captions.srtUrl,
        vttUrl: stage1.captions.vttUrl,
        srtText: stage1.captions.srtText,
        vttText: stage1.captions.vttText,
        cues: stage1.captions.cues,
      },
    },
    {
      id: `study-${videoPreset}-frames`,
      stage: 'retrieval',
      format: 'frames',
      filename: 'contact-sheet.png',
      shortLabelZh: 'FFmpeg 截图组',
      shortLabelEn: 'Frames & Sheet',
      sizeLabel: fmtBytes(stage1.contactSheet.bytes),
      summaryZh: `FFmpeg 抽取的 5 张关键帧 + 1 张自适应高分截图 + 3×2 contact-sheet.png 总览图`,
      summaryEn: '5 FFmpeg uniform keyframes + adaptive zoom shot + 3x2 contact-sheet.png',
      accentColor: '#B45309',
      assetUrl: stage1.contactSheet.url,
      htmlSource: presetBundle.html,
      mdSource: stage1.frames
        .map((f) => `- [${f.timecode}] ${f.id} (${f.filename}) ${f.ocr || ''}`)
        .join('\n'),
      jsonPayload: {
        contactSheet: stage1.contactSheet,
        frames: stage1.frames,
      },
      framesMeta: {
        contactSheetUrl: stage1.contactSheet.url,
        coverUrl: stage1.coverUrl,
        frames: stage1.frames,
      },
    },
    {
      id: `study-${videoPreset}-evidence`,
      stage: 'retrieval',
      format: 'json',
      filename: 'evidence.json',
      shortLabelZh: 'evidence.json',
      shortLabelEn: 'Evidence Catalog',
      sizeLabel: fmtTextSize(JSON.stringify(stage1.evidenceJson)),
      summaryZh: 'Stage 1 只读证据包（casebook-study/v1）与 UP 主 sources.json 元数据快照',
      summaryEn: 'Stage 1 read-only casebook-study/v1 evidence index paired with sources.json',
      accentColor: '#5B21B6',
      assetUrl: '/skill-media/study/capture/evidence.json',
      htmlSource: presetBundle.html,
      mdSource: JSON.stringify(stage1.sourcesJson, null, 2),
      jsonPayload: {
        evidence: stage1.evidenceJson,
        sources: stage1.sourcesJson,
      },
    },
  ];

  return {
    pluginId: 'video-digest',
    generatedAt,
    videoPreset,
    items,
  };
}
