import { useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  Clock,
  Copy,
  Film,
  Layers,
  Mic,
  TerminalSquare,
  X,
} from 'lucide-react';
import { Lang, ScaffoldModuleId } from '../data/casebookData';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface ScaffoldModalProps {
  moduleId: ScaffoldModuleId | null;
  onSelectModule: (id: ScaffoldModuleId) => void;
  lang: Lang;
  onClose: () => void;
}

interface ScaffoldSpec {
  id: ScaffoldModuleId;
  tabZh: string;
  tabEn: string;
  file: string;
  accent: string;
  titleZh: string;
  titleEn: string;
  eyebrowZh: string;
  eyebrowEn: string;
  summaryZh: string;
  summaryEn: string;
  pointsZh: string[];
  pointsEn: string[];
  contractLabelZh: string;
  contractLabelEn: string;
  snippet: string;
}

const SCAFFOLD_SPECS: ScaffoldSpec[] = [
  {
    id: 'bili-cli',
    tabZh: 'bili-cli 隔离',
    tabEn: 'bili-cli Auth',
    file: 'azazo1/bili-cli · --auth-home / --state',
    accent: '#D94322',
    titleZh: 'bili-cli 驱动与 --auth-home 账号隔离',
    titleEn: 'bili-cli Driver & --auth-home Isolation',
    eyebrowZh: '共有脚手架 01 · B 站底座命令与权限边界',
    eyebrowEn: 'Shared Scaffold 01 · Bilibili CLI & Auth Boundary',
    summaryZh:
      '双插件均通过宿主注册的 azazo1/bili-cli（bili / bili-report / bili-activity）读取 B 站数据：刷案簿调个人只读历史/收藏，视频研读调公开视频字幕与简介，真实 Cookie 严格封存在私有目录。',
    summaryEn:
      'Both skills invoke host-bound azazo1/bili-cli binaries (bili / bili-report / bili-activity): Casebook reads isolated watch traces while Study fetches public video metadata & captions with strict cookie sealing.',
    pointsZh: [
      '统一经由 --auth-home 与 --state 隔离真实登录态，私有目录强制 chmod 700 / 600，绝不提交 Git。',
      '视频研读模式直接调用 bili video subtitle / view 只读抓字幕与分 P 信息，不污染用户刷案簿账号状态。',
      '通过 casebook.py --profile runtime.json doctor 一次性体检二进制路径与登录有效期。',
    ],
    pointsEn: [
      'Cookies & state live strictly inside private --auth-home / --state folders (chmod 700/600), never pushed to Git.',
      'Study plugin uses read-only bili video subtitle & view endpoints without touching personal watch logs.',
      'Validated via casebook.py --profile runtime.json doctor in one pass.',
    ],
    contractLabelZh: 'bili-cli 宿主注册与调用契约',
    contractLabelEn: 'bili-cli Host Invocation Contract',
    snippet: `python3 casebook.py --profile "$PROFILE" doctor
bili --auth-home "$AUTH_HOME" whoami
bili video view BV1xK4y1Z7qA --json
bili video subtitle BV1xK4y1Z7qA --out "$STUDY/subtitles"`,
  },
  {
    id: 'asr',
    tabZh: 'ASR 语音识别',
    tabEn: 'ASR Speech',
    file: 'modules/study_vid2md_local.py + whisper',
    accent: '#235789',
    titleZh: 'ASR 本地语音转写与字幕兜底',
    titleEn: 'Local ASR Transcription & Subtitle Fallback',
    eyebrowZh: '共有脚手架 02 · faster-whisper int8 + 字幕提取',
    eyebrowEn: 'Shared Scaffold 02 · faster-whisper int8 + Subtitles',
    summaryZh:
      '当 UP 主未上传 CC 字幕或只有纯音频讲解时，脚手架自动降级至本地 ASR 管线：先提取 16kHz 单声道 PCM，再走 CPU int8 faster-whisper / whisper CLI 生成带精确时间戳的逐字稿。',
    summaryEn:
      'When public captions are missing, scaffolding seamlessly falls back to local ASR: extracting 16kHz mono PCM and running CPU int8 faster-whisper / whisper CLI for timestamped transcripts.',
    pointsZh: [
      '优先复用 bili-cli 官方字幕轨（零转录成本）；缺失或残缺时自动触发本地 faster-whisper int8 ASR。',
      '在 modules/runtime.py 中通过 TOOLS["whisper"] 注册绝对路径，支持离线 CPU 高效分段推理。',
      '转写结果保留精确起止秒数（start_sec / end_sec），直接对齐后续时间轴切片与证据引用。',
    ],
    pointsEn: [
      'Prefers official bili-cli subtitles first; automatically triggers local faster-whisper int8 ASR on missing tracks.',
      'Bound via TOOLS["whisper"] inside casebook-runtime/v1 without polluting global PATH.',
      'Preserves segment-level start/end timestamps so study notes cite exact spoken moments.',
    ],
    contractLabelZh: '本地 ASR 转写兜底流水线',
    contractLabelEn: 'Local ASR Fallback Pipeline',
    snippet: `# 1. 优先尝试 bili 字幕；无字幕则自动落入本地 PCM + faster-whisper
python3 modules/study_vid2md_local.py \\
  --input "$MEDIA/audio.m4s" \\
  --whisper-bin "$TOOLS_WHISPER" \\
  --compute-type int8 \\
  --out "$STUDY/transcript.json"`,
  },
  {
    id: 'media-tools',
    tabZh: 'FFmpeg / OCR / 3D',
    tabEn: 'FFmpeg / OCR / 3D',
    file: 'modules/runtime.py (casebook-runtime/v1)',
    accent: '#1D6F42',
    titleZh: '媒体抽帧、OCR 识屏与 Blender 实验室',
    titleEn: 'Media Frame Extraction, OCR & Blender Lab',
    eyebrowZh: '共有脚手架 03 · ffmpeg / ffprobe / tesseract / blender',
    eyebrowEn: 'Shared Scaffold 03 · ffmpeg / ffprobe / tesseract / blender',
    summaryZh:
      '统一封装重型外部多媒体二进制工具：ffmpeg/ffprobe 负责音视频流探测与关键帧截取，tesseract 识别幻灯片与板书文字，blender 支撑实验性 3D 场景与视觉资产管线。',
    summaryEn:
      'Centralizes heavy multimedia binaries in casebook-runtime/v1: ffmpeg/ffprobe for streams and keyframes, tesseract for slide OCR, and blender for experimental 3D rendering.',
    pointsZh: [
      'modules/runtime.py 定义完整 TOOLS 注册表（ffmpeg / ffprobe / whisper / tesseract / blender）。',
      '插件只读取运行时 profile 注入的绝对路径，跨 macOS / Linux / 云主机零手工改环境变量。',
      '关键帧截图 + Tesseract OCR 与 ASR 语音文本交叉印证，杜绝纯靠标题党猜视频内容。',
    ],
    pointsEn: [
      'modules/runtime.py registers exact binary paths for ffmpeg, ffprobe, whisper, tesseract, and blender.',
      'Zero manual PATH hacking across macOS, Linux laptops, and headless cloud hosts.',
      'Pairs extracted keyframes + Tesseract OCR with ASR text to ground video digests in screen evidence.',
    ],
    contractLabelZh: 'casebook-runtime/v1 外部工具清单',
    contractLabelEn: 'casebook-runtime/v1 Tool Registry',
    snippet: `{
  "schema": "casebook-runtime/v1",
  "tools": {
    "bili": "/abs/path/bili",
    "ffmpeg": "/abs/path/ffmpeg",
    "ffprobe": "/abs/path/ffprobe",
    "whisper": "/abs/path/whisper",
    "tesseract": "/abs/path/tesseract",
    "blender": "/abs/path/blender"
  }
}`,
  },
  {
    id: 'cron-daemon',
    tabZh: '24h Cron 托管',
    tabEn: '24h Cron',
    file: 'scripts/report_cron.py',
    accent: '#B45309',
    titleZh: '24h Cron · 离机接班与防重发状态机',
    titleEn: '24h Cron · Off-Duty Daemon & Claim-Commit',
    eyebrowZh: '共有脚手架 04 · 电脑下班，探员接班',
    eyebrowEn: 'Shared Scaffold 04 · Staggered CST Wake-ups & Dedupe',
    summaryZh:
      '原以为它是插件，其实它是共有底座的调度心脏：report_cron.py 为 Dot 与云主机提供北京时间错峰排班、离线休眠唤醒以及 claim → 发送 → commit 幂等状态机，防止断网重试重复发两条日报。',
    summaryEn:
      'Not a standalone plugin—it is the shared scheduling engine powering staggered CST wake-ups and idempotent claim → send → commit delivery for Dot and cloud hosts while your laptop sleeps.',
    pointsZh: [
      '支持按日（08:30）、周一（11:00）、月初（14:00）、季初（17:00）、元旦（20:00）错峰投递。',
      '内置 plan / set / run --only 子命令：先 claim 锁定批次号，送达附件后再 commit 落盘状态。',
      '所有复用该脚手架的插件共享同一套定时唤醒与私聊附件投递通道，无需自写调度器。',
    ],
    pointsEn: [
      'Staggered CST windows: 08:30 Daily, Mon 11:00 Weekly, 1st 14:00 Monthly, Quarter 17:00, Jan 1st 20:00.',
      'claim → send → commit lock prevents duplicate messages or silent drops during network retries.',
      'Shared across skills so new workflows inherit cloud wake-up & DM attachment delivery automatically.',
    ],
    contractLabelZh: '24h Cron 托管调度命令',
    contractLabelEn: '24h Cron Scheduling Commands',
    snippet: `python3 scripts/report_cron.py --state "$CRON_STATE" set \\
  --periods 日 周 月 季 年 --deliver png
python3 scripts/report_cron.py --state "$CRON_STATE" plan
python3 scripts/report_cron.py --state "$CRON_STATE" run --only 季`,
  },
  {
    id: 'stats-core',
    tabZh: '采样与统计底座',
    tabEn: 'Stats Core',
    file: 'scripts/steward.py + report_core.py',
    accent: '#D94322',
    titleZh: '只读采样契约与诚实统计底座',
    titleEn: 'Read-Only Snapshot Contract & Honest Stats Engine',
    eyebrowZh: '共有脚手架 05 · snapshot-v1 与 bili-report/v1',
    eyebrowEn: 'Shared Scaffold 05 · snapshot-v1 & bili-report/v1',
    summaryZh:
      '把采样契约（media-steward/snapshot-v1）和周期边界核算（bili-report/v1 + scripts/profile.json）锁定在底座层：严格遵守四条探员铁律，未采样日标「未知」而不造假 0。',
    summaryEn:
      'Locks snapshot normalization (media-steward/snapshot-v1) and period math (bili-report/v1 + profile.json) at the core: uncovered dates stay Unknown rather than fabricating zero.',
    pointsZh: [
      'steward.py snapshot 对原始留痕脱敏排序，向下游暴露稳定的 media-steward/snapshot-v1 结构。',
      'report_core.py 按北京时间自然周期切分日/周/月/季/年，核算活跃时段窗口与分区占比。',
      '通过 scripts/profile.json 统一注册指标阈値与配色方案，下游渲染零硬编码分叉。',
    ],
    pointsEn: [
      'steward.py snapshot emits sanitized media-steward/snapshot-v1 JSON decoupled from auth.',
      'report_core.py slices exact CST natural periods, peak windows, and official partition shares.',
      'scripts/profile.json registers metrics, thresholds, and palette tokens centrally.',
    ],
    contractLabelZh: '只读采样与诚实口径规则',
    contractLabelEn: 'Sampling & Honesty Rules',
    snippet: `{
  "snapshot_schema": "media-steward/snapshot-v1",
  "report_schema": "bili-report/v1",
  "honesty_rules": {
    "missing_snapshot": "unknown",
    "history_is_play_count": false,
    "saved_progress_is_watch_time": false
  }
}`,
  },
  {
    id: 'render-bundle',
    tabZh: '多端渲染与复盘',
    tabEn: 'Render & Bundle',
    file: 'export_report_bundle.py + study_render.py',
    accent: '#1D6F42',
    titleZh: '多端手绘渲染、同坐标导出与纯证据复盘',
    titleEn: 'Co-Aligned Sketch Renderer & Evidence-Only Notes',
    eyebrowZh: '共有脚手架 06 · PNG / HTML / MD / JSON 与 agent_evidence',
    eyebrowEn: 'Shared Scaffold 06 · 4-Format Bundle & agent_evidence',
    summaryZh:
      '同一份事实模型直出 4 种协同格式：PNG 私聊票券长图、单文件离线交互 HTML、Markdown 复盘稿与 JSON；Agent 仅通过 agent_evidence 补充纯证据小记，绝不篡改任何统计数字。',
    summaryEn:
      'Renders one verified JSON into 4 coordinate-aligned artifacts—PNG ticket, offline HTML, Markdown review, and JSON—while injecting agent_evidence commentary without touching numeric facts.',
    pointsZh: [
      'export_report_bundle.py 统筹 draw_report / draw_scrapbook，study_render 输出时间码联动 HTML。',
      'bili_editorial.py 校验 agent_evidence 文案必须对应已核验切片，拒绝脑补未发生的剧情。',
      '内置 make_period_sample.py 30 秒免登录合成样例，新插件接入即可零门槛预览全部产物。',
    ],
    pointsEn: [
      'export_report_bundle.py + draw_scrapbook.py + study_render emit aligned PNG, HTML, MD & JSON.',
      'bili_editorial.py validates agent_evidence prose against verified JSON metrics only.',
      'Includes make_period_sample.py synthetic fixtures for instant 30-second dry runs.',
    ],
    contractLabelZh: '多端统一渲染与复盘管线',
    contractLabelEn: 'Unified Rendering & Editorial Modules',
    snippet: `scripts/export_report_bundle.py  # 日/周/月/季/年四件套
  ├─ scripts/draw_report.py          # 手绘长图主画布
  ├─ scripts/draw_scrapbook.py       # 离线交互 HTML 手账
  ├─ modules/study_render.py         # 视频时间轴/导图渲染
  └─ scripts/bili_editorial.py       # agent_evidence 证据校验`,
  },
];

export function ScaffoldModal({
  moduleId,
  onSelectModule,
  lang,
  onClose,
}: ScaffoldModalProps) {
  const [copied, setCopied] = useState(false);
  useBodyScrollLock(Boolean(moduleId));

  useEffect(() => {
    if (!moduleId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moduleId, onClose]);

  if (!moduleId) return null;

  const active = SCAFFOLD_SPECS.find((s) => s.id === moduleId) ?? SCAFFOLD_SPECS[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(active.snippet);
    } catch {
      // ignore clipboard errors
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const renderIcon = (id: ScaffoldModuleId) => {
    if (id === 'bili-cli') return <TerminalSquare className="h-3.5 w-3.5 shrink-0" />;
    if (id === 'asr') return <Mic className="h-3.5 w-3.5 shrink-0" />;
    if (id === 'media-tools') return <Film className="h-3.5 w-3.5 shrink-0" />;
    if (id === 'cron-daemon') return <Clock className="h-3.5 w-3.5 shrink-0" />;
    if (id === 'stats-core') return <BarChart3 className="h-3.5 w-3.5 shrink-0" />;
    return <Layers className="h-3.5 w-3.5 shrink-0" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1B18]/45 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={lang === 'zh' ? active.titleZh : active.titleEn}
        className="ink-box relative max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-[#FAF6EE] p-5 sm:p-6"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b-[1.5px] border-dashed border-[#1C1B18]/25 pb-3.5">
          <div>
            <p className="text-[11px] font-bold tracking-wide" style={{ color: active.accent }}>
              {lang === 'zh' ? active.eyebrowZh : active.eyebrowEn}
            </p>
            <h2 className="mt-0.5 text-xl font-extrabold text-[#1C1B18]">
              {lang === 'zh' ? active.titleZh : active.titleEn}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'zh' ? '关闭弹窗' : 'Close dialog'}
            className="ink-box-interactive rounded-md bg-[#FFFDF8] p-1.5 text-[#1C1B18] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* All 6 Shared Scaffold Switcher Tabs */}
        <div
          role="tablist"
          aria-label={lang === 'zh' ? '共有脚手架模块切换' : 'Switch shared scaffold module'}
          className="mt-3.5 flex flex-wrap gap-1.5"
        >
          {SCAFFOLD_SPECS.map((spec) => {
            const isActive = spec.id === active.id;
            return (
              <button
                key={spec.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => onSelectModule(spec.id)}
                className={`inline-flex items-center gap-1.5 rounded-md border-[1.5px] px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  isActive
                    ? 'border-[#1C1B18] bg-[#1C1B18] text-[#FAF6EE]'
                    : 'border-[#1C1B18]/25 bg-[#FFFDF8] text-[#1C1B18] hover:border-[#D94322]'
                }`}
              >
                {renderIcon(spec.id)}
                <span>{lang === 'zh' ? spec.tabZh : spec.tabEn}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="mt-4 space-y-4">
          <div className="rounded-lg border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#1C1B18]/20 pb-2">
              <span className="font-mono text-xs font-bold" style={{ color: active.accent }}>
                {active.file}
              </span>
              <span className="text-[11px] font-semibold text-[#5A554C]">
                {lang === 'zh' ? '刷案簿 report & 视频研读 study 共用脚手架' : 'Shared Host Scaffolding'}
              </span>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-[#1C1B18]">
              {lang === 'zh' ? active.summaryZh : active.summaryEn}
            </p>

            <ul className="mt-3 space-y-1.5 text-xs text-[#5A554C]">
              {(lang === 'zh' ? active.pointsZh : active.pointsEn).map((pt, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="font-mono font-bold" style={{ color: active.accent }}>
                    0{i + 1}.
                  </span>
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Code / Contract Snippet */}
          <div className="rounded-lg border-[1.5px] border-[#1C1B18] bg-[#F4EEE1] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#1C1B18]">
                {lang === 'zh' ? active.contractLabelZh : active.contractLabelEn}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded border border-[#1C1B18] bg-[#FFFDF8] px-2.5 py-1 text-[11px] font-bold text-[#1C1B18] cursor-pointer hover:bg-[#1C1B18] hover:text-[#FAF6EE] transition-colors"
              >
                {copied ? <Check className="h-3 w-3 text-[#1D6F42]" /> : <Copy className="h-3 w-3" />}
                <span>
                  {copied
                    ? lang === 'zh'
                      ? '已复制'
                      : 'Copied'
                    : lang === 'zh'
                      ? '复制片段'
                      : 'Copy'}
                </span>
              </button>
            </div>

            <pre className="mt-2.5 overflow-x-auto rounded border border-[#1C1B18]/20 bg-[#FFFDF8] p-3 font-mono text-[11.5px] leading-relaxed text-[#1C1B18]">
              {active.snippet}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
