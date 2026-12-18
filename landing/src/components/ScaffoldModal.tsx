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
    tabZh: '平台 CLI 与隔离',
    tabEn: 'Platform CLIs',
    file: 'azazo1/bili-cli · gh CLI · --auth-home / --state',
    accent: '#D94322',
    titleZh: '平台 CLI 驱动与 --auth-home / --state 凭据隔离',
    titleEn: 'Platform CLI Drivers & --auth-home / --state Isolation',
    eyebrowZh: '共有脚手架 01 · B 站 + GitHub 只读命令与权限边界',
    eyebrowEn: 'Shared Scaffold 01 · Bilibili & GitHub CLI Auth Boundary',
    summaryZh:
      '三大插件统一通过宿主绑定的只读 CLI 访问上游：B站日报与视频研读调用 azazo1/bili-cli，GitHub 日报调用 gh / 只读 API；真实 Cookie 与 Token 严格封存在私有目录。',
    summaryEn:
      'All 3 plugins call host-bound read-only CLIs: Bilibili Daily & Video Study use azazo1/bili-cli while GitHub Daily reads via gh / scoped token, keeping private credentials sealed locally.',
    pointsZh: [
      '统一经由 --auth-home 与 --state 隔离 B 站 Cookie 与 GitHub Token，私有目录 chmod 700 / 600，绝不进 Git。',
      '视频研读仅读公开字幕/分 P，GitHub 日报仅拉个人通知/PR/热力快照，互不污染各自状态库。',
      '通过 casebook.py --profile runtime.json doctor 一次性校验 bili / gh 与外部工具有效性。',
    ],
    pointsEn: [
      'Cookies and GitHub tokens stay strictly inside private --auth-home / --state folders (chmod 700/600), never committed.',
      'Study fetches public captions while GitHub Daily reads scoped PR/activity snapshots without cross-polluting auth state.',
      'Validated end-to-end via casebook.py --profile runtime.json doctor in one pass.',
    ],
    contractLabelZh: '双平台只读 CLI 宿主调用契约',
    contractLabelEn: 'Multi-Platform Read-Only CLI Contract',
    snippet: `python3 casebook.py --profile "$PROFILE" doctor
bili --auth-home "$BILI_AUTH" whoami
gh auth status --hostname github.com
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
    file: 'scripts/report_cron.py + github daily cron',
    accent: '#B45309',
    titleZh: '24h Cron · 离机错峰接班与防重发状态机',
    titleEn: '24h Cron · Multi-Plugin Staggered Daemon',
    eyebrowZh: '共有脚手架 04 · 电脑下班，探员接班',
    eyebrowEn: 'Shared Scaffold 04 · Staggered CST Wake-ups & Dedupe',
    summaryZh:
      'report_cron.py 管理 B 站各周期的计划与防重发。GitHub 日报是独立只读 CLI，若需定时则由宿主配置运行及私聊投递。',
    summaryEn:
      'Bilibili reports have a delivery ledger and staggered schedules. GitHub Daily is a separate read-only CLI and needs host-managed scheduling and private delivery.',
    pointsZh: [
      'B站日报按 08:30/周一11:00/月初14:00 错峰；GitHub 日报只读生成，不处理 PR 队列。',
      '内置 plan / set / run 子命令：先 claim 锁定批次号，送达附件后再 commit 落盘状态。',
      '自动化各自验收，不会因插入插件而自动开启定时唤醒或投递。',
    ],
    pointsEn: [
      'Staggers Bilibili periods (08:30 / Mon 11:00 / 1st 14:00); GitHub Daily does not modify the PR queue.',
      'claim → send → commit lock prevents duplicate messages or silent drops during network retries.',
      'Plugging in a workflow does not enable schedules or DMs.',
    ],
    contractLabelZh: '多插件 24h Cron 托管调度命令',
    contractLabelEn: 'Multi-Plugin 24h Cron Commands',
    snippet: `python3 scripts/report_cron.py --state "$CRON_STATE" set \\
  --periods 日 周 月 季 年 --deliver png
python3 casebook.py github daily --focus inbox --snapshot "$GH/github-snapshot.json" --editorial "$GH/editorial.json" --require-editorial --out "$GH/daily"
python3 scripts/report_cron.py --state "$CRON_STATE" run --only 季`,
  },
  {
    id: 'stats-core',
    tabZh: '采样与统计底座',
    tabEn: 'Stats Core',
    file: 'report_core.py · github-daily/v1',
    accent: '#D94322',
    titleZh: '只读采样与统计规则',
    titleEn: 'Read-Only Snapshot Contract & Honest Stats Core',
    eyebrowZh: '共有脚手架 05 · snapshot-v1 · bili-report/v1 · github-daily/v1',
    eyebrowEn: 'Shared Scaffold 05 · Verified Data Schemas',
    summaryZh:
      'B站日报、视频研读和 GitHub 日报使用各自的事实结构。微信总结独立在 Mac 执行，不将聊天原文纳入底座。B站缺失日期标「未知」不补 0；GitHub 收件箱 0 未读不掩盖待改 PR，昨日事件数绝不冒充 52 周提交之和。',
    summaryEn:
      'Bilibili, Video Study and GitHub use their own validated data schemas. WeChat runs separately on the Mac; raw chats stay outside this scaffold. Missing Bilibili dates stay unknown. In the GitHub sample, unread notifications, pending PRs and activity are separate counts.',
    pointsZh: [
      'steward.py 输出脱敏的 media-steward/snapshot-v1 与 bili-report/v1 结构。',
      'GitHub 日报对齐 github-daily/v1：独立核算 PR 裁决队列、52 周绿格矩阵与上游分支基线。',
      '所有下游长图、网页、Markdown 共用同一份校验 JSON，指标阈值绝不硬编码分叉。',
    ],
    pointsEn: [
      'steward.py emits sanitized media-steward/snapshot-v1 & bili-report/v1 JSON decoupled from auth.',
      'GitHub Daily enforces github-daily/v1: separating PR triage, 52w heatmap & repository feed.',
      'PNG, HTML, MD & JSON read from one calibrated JSON source of truth.',
    ],
    contractLabelZh: '内置插件的数据结构与统计规则',
    contractLabelEn: 'Multi-Plugin Schema & Honesty Rules',
    snippet: `{
  "schemas": ["bili-report/v1", "study-digest/v1", "github-daily/v1"],
  "honesty_rules": {
    "missing_bili_snapshot": "unknown",
    "zero_inbox_hides_prs": false,
    "events_24h_equals_52w_commits": false
  }
}`,
  },
  {
    id: 'render-bundle',
    tabZh: '多端渲染与复盘',
    tabEn: 'Render & Bundle',
    file: 'export_report_bundle.py · study_render · github_render',
    accent: '#1D6F42',
    titleZh: '明暗双主题手绘渲染与四件套同源导出',
    titleEn: 'Light & Dark Co-Aligned Renderers & 4-Format Bundle',
    eyebrowZh: '共有脚手架 06 · 暖色手账 + 暗色终端双引擎导出',
    eyebrowEn: 'Shared Scaffold 06 · Light Paper & Dark Obsidian Bundle',
    summaryZh:
      '同一份校验模型同时驱动暖色工程纸引擎（B站日报 / 视频研读）与暗色黑曜石终端引擎（GitHub 日报），统一导出 PNG、单文件交互 HTML、Markdown 与 JSON。',
    summaryEn:
      'Renders verified JSON across two distinct engines—warm drafting-paper (Bilibili Daily / Video Study) and dark obsidian terminal (GitHub Daily)—emitting aligned PNG, HTML, MD & JSON.',
    pointsZh: [
      'export_report_bundle / draw_scrapbook 服务 B站日报；study_render 输出视频时间轴联动网页。',
      'github_render 输出暗色终端长图与 52 周交互热力 HTML，保留只读签名二维码与数据口径尾注。',
      '内置三套免登录真实风格样例（含 @yancongya 暗色样例与扫码页脚），装好即可 30 秒看齐全部新版产物。',
    ],
    pointsEn: [
      'export_report_bundle & study_render power warm paper journals and interactive video timelines.',
      'github_render outputs obsidian dark-mode morning briefs with 52w heatmap & PR triage HTML.',
      'Includes synthetic fixtures across all 3 plugins for instant zero-login verification.',
    ],
    contractLabelZh: '明暗双主题多端统一渲染管线',
    contractLabelEn: 'Dual-Theme Unified Rendering Pipeline',
    snippet: `scripts/export_report_bundle.py  # B站日报：暖色纸面四件套
  ├─ modules/study_render.py         # 视频研读：时间轴 / 导图 / Blender
  ├─ modules/github_render.py        # GitHub 日报：黑曜石暗色终端四件套
  └─ scripts/bili_editorial.py       # agent_evidence 纯证据校验`,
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
                {lang === 'zh' ? 'B站日报 · 视频研读 · GitHub 日报 共用脚手架' : 'Shared Host Scaffolding (All 3 Plugins)'}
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
