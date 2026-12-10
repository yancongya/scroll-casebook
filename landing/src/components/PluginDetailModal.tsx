import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Box,
  Calendar,
  Check,
  Clock,
  Cpu,
  Edit3,
  Eye,
  FileCode2,
  GitBranch,
  Layers,
  PieChart,
  Play,
  Plug,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import {
  BLENDER_GOAL_STEPS,
  DeliveryFormat,
  HeatmapDay,
  Lang,
  PARTITION_SLICES,
  PERIOD_CRON_MAP,
  PeriodPreset,
  PluginId,
  PRACTICAL_BLOCK_DEMOS,
  REPORT_RELIABILITY_STAGES,
  STUDY_PIPELINE_STAGES,
  SYNTHETIC_HEATMAP,
  THEORY_NODE_DEMOS,
  TIMELINE_CHAPTER_DEMOS,
  VIDEO_PRESETS_CATALOG,
  VideoPreset,
} from '../data/casebookData';
import { getCopy } from '../data/i18n';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { PluginFeatureHero } from './PluginArtwork';

interface PluginDetailModalProps {
  pluginId: PluginId | null;
  lang: Lang;
  isMounted: boolean;
  onToggleMount: (id: PluginId) => void;
  casebookPeriod: PeriodPreset;
  onChangePeriod: (p: PeriodPreset) => void;
  videoPreset: VideoPreset;
  onChangeVideoPreset: (vp: VideoPreset) => void;
  onClose: () => void;
}

const LEVEL_COLORS: Record<number, string> = {
  0: '#F4EEE1',
  1: '#D5E1EC',
  2: '#8FB2D1',
  3: '#3F76A6',
  4: '#235789',
};

const PERIODS: PeriodPreset[] = ['日', '周', '月', '季', '年'];

const STAGE_ACCENTS: Record<
  string,
  { border: string; bgSoft: string; badge: string; text: string; bar: string }
> = {
  collect: {
    border: 'border-[#D94322]',
    bgSoft: 'bg-[#FFF3EF]',
    badge: 'bg-[#D94322] text-[#FFFDF8]',
    text: 'text-[#D94322]',
    bar: 'border-l-4 border-l-[#D94322]',
  },
  delta: {
    border: 'border-[#C77D18]',
    bgSoft: 'bg-[#FEF7EA]',
    badge: 'bg-[#C77D18] text-[#FFFDF8]',
    text: 'text-[#9A5B0B]',
    bar: 'border-l-4 border-l-[#C77D18]',
  },
  integrity: {
    border: 'border-[#235789]',
    bgSoft: 'bg-[#EEF4FA]',
    badge: 'bg-[#235789] text-[#FFFDF8]',
    text: 'text-[#235789]',
    bar: 'border-l-4 border-l-[#235789]',
  },
  receipt: {
    border: 'border-[#1D6F42]',
    bgSoft: 'bg-[#ECF7F0]',
    badge: 'bg-[#1D6F42] text-[#FFFDF8]',
    text: 'text-[#1D6F42]',
    bar: 'border-l-4 border-l-[#1D6F42]',
  },
  acquire: {
    border: 'border-[#D94322]',
    bgSoft: 'bg-[#FFF3EF]',
    badge: 'bg-[#D94322] text-[#FFFDF8]',
    text: 'text-[#D94322]',
    bar: 'border-l-4 border-l-[#D94322]',
  },
  preset: {
    border: 'border-[#5E46B8]',
    bgSoft: 'bg-[#F3F0FC]',
    badge: 'bg-[#5E46B8] text-[#FFFDF8]',
    text: 'text-[#5E46B8]',
    bar: 'border-l-4 border-l-[#5E46B8]',
  },
  compose: {
    border: 'border-[#235789]',
    bgSoft: 'bg-[#EEF4FA]',
    badge: 'bg-[#235789] text-[#FFFDF8]',
    text: 'text-[#235789]',
    bar: 'border-l-4 border-l-[#235789]',
  },
  deliver: {
    border: 'border-[#1D6F42]',
    bgSoft: 'bg-[#ECF7F0]',
    badge: 'bg-[#1D6F42] text-[#FFFDF8]',
    text: 'text-[#1D6F42]',
    bar: 'border-l-4 border-l-[#1D6F42]',
  },
};

const PRESET_THEMES: Record<
  VideoPreset,
  {
    tabBg: string;
    surfaceBg: string;
    borderAccent: string;
    chipActive: string;
    chipIdle: string;
  }
> = {
  timeline: {
    tabBg: 'bg-[#235789] text-[#FFFDF8]',
    surfaceBg: 'bg-[#F4F8FC]',
    borderAccent: 'border-[#235789]',
    chipActive: 'bg-[#235789] text-[#FFFDF8] border-[#1C1B18]',
    chipIdle: 'bg-[#FFFDF8] text-[#235789] border-[#235789]/35 hover:border-[#235789]',
  },
  'deep-read': {
    tabBg: 'bg-[#4C3D8F] text-[#FFFDF8]',
    surfaceBg: 'bg-[#F6F3FD]',
    borderAccent: 'border-[#4C3D8F]',
    chipActive: 'bg-[#4C3D8F] text-[#FFFDF8] border-[#1C1B18]',
    chipIdle: 'bg-[#FFFDF8] text-[#4C3D8F] border-[#4C3D8F]/35 hover:border-[#4C3D8F]',
  },
  mindmap: {
    tabBg: 'bg-[#155E4E] text-[#FFFDF8]',
    surfaceBg: 'bg-[#EFF8F4]',
    borderAccent: 'border-[#155E4E]',
    chipActive: 'bg-[#155E4E] text-[#FFFDF8] border-[#1C1B18]',
    chipIdle: 'bg-[#FFFDF8] text-[#155E4E] border-[#155E4E]/35 hover:border-[#155E4E]',
  },
  blender: {
    tabBg: 'bg-[#9A5B0B] text-[#FFFDF8]',
    surfaceBg: 'bg-[#FDF6EB]',
    borderAccent: 'border-[#9A5B0B]',
    chipActive: 'bg-[#9A5B0B] text-[#FFFDF8] border-[#1C1B18]',
    chipIdle: 'bg-[#FFFDF8] text-[#8B4B16] border-[#C77D18]/45 hover:border-[#9A5B0B]',
  },
};

type CasebookTabId = 'heatmap' | 'partitions';
type StudyTabId = 'structure' | 'preview';

export function PluginDetailModal({
  pluginId,
  lang,
  isMounted,
  onToggleMount,
  casebookPeriod,
  onChangePeriod,
  videoPreset,
  onChangeVideoPreset,
  onClose,
}: PluginDetailModalProps) {
  const t = getCopy(lang);
  useBodyScrollLock(Boolean(pluginId));

  // Modular active tab states
  const [casebookTab, setCasebookTab] = useState<CasebookTabId>('heatmap');
  const [studyTab, setStudyTab] = useState<StudyTabId>('structure');

  // Casebook interactive state
  const [selectedDay, setSelectedDay] = useState<HeatmapDay>(SYNTHETIC_HEATMAP[42]);
  const [selectedSliceId, setSelectedSliceId] = useState<string>(PARTITION_SLICES[0].id);
  const [bundleTab, setBundleTab] = useState<DeliveryFormat>('png');
  const [reportStageId, setReportStageId] = useState<string>(REPORT_RELIABILITY_STAGES[0].id);

  // Video digest interactive state
  const [studyStageId, setStudyStageId] = useState<string>(STUDY_PIPELINE_STAGES[0].id);
  const [selectedBlockIdx, setSelectedBlockIdx] = useState<number>(0);
  const [timelineIdx, setTimelineIdx] = useState<number>(0);
  const [practicalIdx, setPracticalIdx] = useState<number>(0);
  const [theoryIdx, setTheoryIdx] = useState<number>(0);
  const [revisePreview, setRevisePreview] = useState<boolean>(false);
  const [agentQuery, setAgentQuery] = useState<string>('');
  const [editingPrompt, setEditingPrompt] = useState<boolean>(false);
  const [customPrompts, setCustomPrompts] = useState<Partial<Record<VideoPreset, string>>>({});
  const [blenderGoalText, setBlenderGoalText] = useState<string>(
    lang === 'zh'
      ? 'Toon 卡通面部明暗交界 + 眼白切换 + 灯光角度独立性达标'
      : 'Toon face shadow step + eye switch + rotated light isolation'
  );
  const [blenderInstalled, setBlenderInstalled] = useState<boolean>(true);
  const [goalIterIdx, setGoalIterIdx] = useState<number>(0);

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const closeAction = useRef(onClose);
  closeAction.current = onClose;

  useEffect(() => {
    if (!pluginId) return;
    const returnFocus = document.activeElement;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAction.current();
      if (e.key !== 'Tab') return;
      const controls = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]'
        ) ?? []
      ).filter((el) => el.getClientRects().length > 0);
      if (!controls.length) return;
      if (e.shiftKey && document.activeElement === controls[0]) {
        e.preventDefault();
        controls.at(-1)?.focus();
      } else if (!e.shiftKey && document.activeElement === controls.at(-1)) {
        e.preventDefault();
        controls[0].focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (returnFocus instanceof HTMLElement) returnFocus.focus({ preventScroll: true });
    };
  }, [pluginId]);

  if (!pluginId) return null;

  const activeSlice =
    PARTITION_SLICES.find((s) => s.id === selectedSliceId) ?? PARTITION_SLICES[0];
  const activePresetSpec =
    VIDEO_PRESETS_CATALOG.find((p) => p.id === videoPreset) ?? VIDEO_PRESETS_CATALOG[0];
  const activeGoalStep = BLENDER_GOAL_STEPS[goalIterIdx] ?? BLENDER_GOAL_STEPS[0];
  const defaultPresetPrompt =
    lang === 'zh' ? activePresetSpec.promptTemplateZh : activePresetSpec.promptTemplateEn;
  const displayedPrompt = customPrompts[videoPreset] ?? defaultPresetPrompt;

  const activeReportStage =
    REPORT_RELIABILITY_STAGES.find((s) => s.id === reportStageId) ?? REPORT_RELIABILITY_STAGES[0];
  const activeStudyStage =
    STUDY_PIPELINE_STAGES.find((s) => s.id === studyStageId) ?? STUDY_PIPELINE_STAGES[0];
  const activePresetTheme = PRESET_THEMES[videoPreset];
  const activeReportAccent = STAGE_ACCENTS[activeReportStage.id] ?? STAGE_ACCENTS.collect;
  const activeStudyAccent = STAGE_ACCENTS[activeStudyStage.id] ?? STAGE_ACCENTS.acquire;

  const currentBlocks = lang === 'zh' ? activePresetSpec.blocksZh : activePresetSpec.blocksEn;
  const safeBlockIdx = selectedBlockIdx < currentBlocks.length ? selectedBlockIdx : 0;

  const handleAgentAutoJudge = (queryOverride?: string) => {
    const q = (queryOverride ?? agentQuery).trim();
    const lower = q.toLowerCase();
    let matched: VideoPreset = 'timeline';
    if (/(blender|3d|建模|复刻|材质|着色器|布光|渲染|goal|模型)/.test(lower)) {
      matched = 'blender';
    } else if (/(精读|实操|公式|代码|参数|ocr|细节|步骤|deep|practical)/.test(lower)) {
      matched = 'deep-read';
    } else if (/(导图|树|结构|脉络|理论|图解|mindmap|theory)/.test(lower)) {
      matched = 'mindmap';
    }
    onChangeVideoPreset(matched);
    setSelectedBlockIdx(0);
    if (q) {
      const baseSpec =
        VIDEO_PRESETS_CATALOG.find((p) => p.id === matched) ?? VIDEO_PRESETS_CATALOG[0];
      const generatedPrompt =
        lang === 'zh'
          ? `[已自动匹配「${baseSpec.nameZh}」]\n你的目标: ${q}\n写法要求: ${baseSpec.promptTemplateZh}`
          : `[Auto-picked "${baseSpec.nameEn}"]\nGoal: ${q}\nRule: ${baseSpec.promptTemplateEn}`;
      setCustomPrompts((prev) => ({ ...prev, [matched]: generatedPrompt }));
      if (matched === 'blender') {
        setBlenderGoalText(q);
        setGoalIterIdx(0);
      }
    }
  };

  const weeks = Array.from({ length: 12 }, (_, w) =>
    SYNTHETIC_HEATMAP.filter((day) => day.weekIdx === w)
  );

  let cumulative = 0;
  const donutSegments = PARTITION_SLICES.map((slice) => {
    const startAngle = (cumulative / 100) * Math.PI * 2 - Math.PI / 2;
    cumulative += slice.share;
    const endAngle = (cumulative / 100) * Math.PI * 2 - Math.PI / 2;
    const rOuter = 58;
    const rInner = 32;
    const x1 = 70 + Math.cos(startAngle) * rOuter;
    const y1 = 70 + Math.sin(startAngle) * rOuter;
    const x2 = 70 + Math.cos(endAngle) * rOuter;
    const y2 = 70 + Math.sin(endAngle) * rOuter;
    const ix1 = 70 + Math.cos(endAngle) * rInner;
    const iy1 = 70 + Math.sin(endAngle) * rInner;
    const ix2 = 70 + Math.cos(startAngle) * rInner;
    const iy2 = 70 + Math.sin(startAngle) * rInner;
    const largeArc = slice.share > 50 ? 1 : 0;
    const d = [
      `M ${x1} ${y1}`,
      `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x2} ${y2}`,
      `L ${ix1} ${iy1}`,
      `A ${rInner} ${rInner} 0 ${largeArc} 0 ${ix2} ${iy2}`,
      'Z',
    ].join(' ');
    return { slice, d };
  });

  const modalTitle =
    pluginId === 'casebook' ? t.colPlugins.casebookTitle : t.colPlugins.videoTitle;

  const accentColor = pluginId === 'casebook' ? '#D94322' : '#235789';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1B18]/45 p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        data-plugin-dialog={pluginId}
        role="dialog"
        aria-modal="true"
        aria-label={modalTitle}
        className="ink-box relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-[#FAF6EE] p-4 sm:p-5"
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-start justify-between gap-2.5 border-b-[1.5px] border-dashed border-[#1C1B18]/25 pb-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold tracking-wide" style={{ color: accentColor }}>
              {pluginId === 'casebook' ? t.casebookSection.eyebrow : t.videoSection.eyebrow}
            </p>
            <h2 className="mt-0.5 text-lg sm:text-xl font-extrabold text-[#1C1B18]">{modalTitle}</h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleMount(pluginId)}
              style={isMounted ? { backgroundColor: accentColor } : undefined}
              className={`ink-box-interactive inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                isMounted ? 'text-[#FFFDF8]' : 'bg-[#1C1B18] text-[#FAF6EE]'
              }`}
            >
              {isMounted ? <Check className="h-3.5 w-3.5" /> : <Plug className="h-3.5 w-3.5" />}
              <span>
                {isMounted
                  ? lang === 'zh'
                    ? '已插入核心 · 点击拔出'
                    : 'Plugged · Click to Eject'
                  : lang === 'zh'
                    ? '点击插入机械核心'
                    : 'Plug Into Core'}
              </span>
            </button>

            <button
              type="button"
              ref={closeRef}
              onClick={onClose}
              aria-label={lang === 'zh' ? '关闭弹窗' : 'Close dialog'}
              className="ink-box-interactive rounded-md bg-[#FFFDF8] p-1.5 text-[#1C1B18] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <PluginFeatureHero id={pluginId} lang={lang} />

        {/* ===================== CASEBOOK MODAL (00 Baseline -> 01a Views -> 01b Outputs) ===================== */}
        {pluginId === 'casebook' && (
          <div className="mt-3.5 space-y-3.5">
            {/* 00 · Running Baseline Flow */}
            <div className="ink-box-sm drafting-paper rounded-lg bg-[#FAF5EA] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded bg-[#D94322] px-2 py-0.5 text-[10.5px] font-extrabold text-[#FFFDF8]">
                    <ShieldCheck className="h-3 w-3" />
                    {lang === 'zh' ? '四步运行流水线（点击看每步分工）' : '4-Step Workflow'}
                  </span>
                  <span className="text-[11px] font-mono font-bold text-[#5A554C]">
                    {lang === 'zh'
                      ? PERIOD_CRON_MAP[casebookPeriod].scheduleZh
                      : PERIOD_CRON_MAP[casebookPeriod].scheduleEn}
                  </span>
                </div>

                {/* Period Stamp Switcher */}
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-semibold text-[#5A554C] mr-0.5">
                    {lang === 'zh' ? '周期:' : 'Period:'}
                  </span>
                  {PERIODS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onChangePeriod(p)}
                      className={`rounded border px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                        casebookPeriod === p
                          ? 'border-[#1C1B18] bg-[#1C1B18] text-[#FAF6EE]'
                          : 'border-[#1C1B18]/25 bg-[#FFFDF8] text-[#1C1B18]'
                      }`}
                    >
                      {t.periods[p]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                {REPORT_RELIABILITY_STAGES.map((stage, idx) => {
                  const active = stage.id === activeReportStage.id;
                  const accent = STAGE_ACCENTS[stage.id] ?? STAGE_ACCENTS.collect;
                  return (
                    <button
                      key={stage.id}
                      type="button"
                      onClick={() => setReportStageId(stage.id)}
                      className={`rounded-md border-[1.5px] px-2.5 py-1.5 text-left transition-all cursor-pointer ${
                        active
                          ? `${accent.border} ${accent.bgSoft} shadow-[2px_2px_0_#1C1B18] -translate-y-0.5`
                          : 'border-[#1C1B18]/20 bg-[#FFFDF8] text-[#5A554C] hover:border-[#1C1B18]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono font-bold">
                        <span className={`rounded px-1.5 ${active ? accent.badge : 'bg-[#EFE8D8] text-[#5A554C]'}`}>
                          {stage.step}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[9.5px] text-[#5A554C] truncate">
                          {lang === 'zh' ? stage.artifact : stage.artifactEn}
                          {idx < REPORT_RELIABILITY_STAGES.length - 1 && (
                            <ArrowRight className="hidden md:inline h-2.5 w-2.5 text-[#5A554C]" />
                          )}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-extrabold text-[#1C1B18]">
                        {lang === 'zh' ? stage.titleZh : stage.titleEn}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div
                className={`grid grid-cols-1 gap-2 rounded border border-[#1C1B18]/20 bg-[#FFFDF8] px-3 py-2 text-[11px] md:grid-cols-12 ${activeReportAccent.bar}`}
              >
                <div className="md:col-span-4">
                  <strong className={activeReportAccent.text}>
                    {lang === 'zh' ? '收什么：' : 'In: '}
                  </strong>
                  <span className="text-[#1C1B18]">
                    {lang === 'zh' ? activeReportStage.inputsZh : activeReportStage.inputsEn}
                  </span>
                </div>
                <div className="md:col-span-5">
                  <strong className="text-[#1C1B18]">
                    {lang === 'zh' ? '怎么算：' : 'Rule: '}
                  </strong>
                  <span className="text-[#5A554C]">
                    {lang === 'zh' ? activeReportStage.ruleZh : activeReportStage.ruleEn}
                  </span>
                </div>
                <div className="md:col-span-3">
                  <strong className="text-[#1D6F42]">
                    {lang === 'zh' ? '交出：' : 'Out: '}
                  </strong>
                  <span className="text-[#1C1B18] font-semibold">
                    {lang === 'zh' ? activeReportStage.outputsZh : activeReportStage.outputsEn}
                  </span>
                </div>
              </div>
            </div>

            {/* 01a · Interactive Views (Tabs) */}
            <div className="space-y-2.5">
              <div role="tablist" className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1C1B18]/20 pb-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      {
                        id: 'heatmap' as CasebookTabId,
                        icon: Calendar,
                        zh: '热力与单日盘查',
                        en: 'Heatmap & Day Check',
                        activeClass: 'bg-[#235789] text-[#FFFDF8] border-[#1C1B18]',
                      },
                      {
                        id: 'partitions' as CasebookTabId,
                        icon: PieChart,
                        zh: '分区占比与关键词',
                        en: 'Partition Breakdown',
                        activeClass: 'bg-[#1D6F42] text-[#FFFDF8] border-[#1C1B18]',
                      },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = casebookTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setCasebookTab(tab.id)}
                        className={`inline-flex items-center gap-1.5 rounded-md border-[1.5px] px-3 py-1 text-xs font-extrabold transition-all cursor-pointer ${
                          active
                            ? `${tab.activeClass} shadow-[2px_2px_0_#1C1B18]`
                            : 'border-[#1C1B18]/25 bg-[#FFFDF8] text-[#5A554C] hover:text-[#1C1B18]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{lang === 'zh' ? tab.zh : tab.en}</span>
                      </button>
                    );
                  })}
                </div>
                <span className="hidden sm:inline text-[11px] font-semibold text-[#5A554C]">
                  {lang === 'zh' ? '报告里的两大核心视图' : 'Core Report Views'}
                </span>
              </div>

              {/* TAB 1: Cobalt Blueprint Heatmap + Kraft Manila Day Card */}
              {casebookTab === 'heatmap' && (
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-12">
                  <div className="ink-box-sm drafting-paper rounded-lg bg-[#FFFDF8] overflow-hidden md:col-span-7">
                    <div className="flex items-center justify-between gap-2 border-b-[1.5px] border-[#1C1B18] bg-[#EEF4FA] px-3.5 py-2">
                      <h3 className="text-xs font-extrabold text-[#235789]">
                        {t.casebookSection.heatmapTitle}
                      </h3>
                      <span className="text-[10.5px] font-semibold text-[#235789]">
                        {lang === 'zh' ? '点格子查看当天记录' : 'Click any square'}
                      </span>
                    </div>
                    <div className="p-3.5">
                      <div className="overflow-x-auto pb-1">
                        <div className="inline-grid grid-flow-col gap-1" role="grid">
                          {weeks.map((week, wIdx) => (
                            <div key={wIdx} className="flex flex-col gap-1">
                              {week.map((day) => {
                                const isSel = selectedDay.date === day.date;
                                const bg = day.unknown ? '#D4CEC3' : LEVEL_COLORS[day.level];
                                return (
                                  <button
                                    key={day.date}
                                    type="button"
                                    onClick={() => setSelectedDay(day)}
                                    aria-label={`${day.date} ${day.unknown ? 'Unknown' : `${day.videosCount} entries`}`}
                                    style={{ backgroundColor: bg }}
                                    className={`h-5 w-5 rounded-[3px] border cursor-pointer transition-transform ${
                                      isSel
                                        ? 'border-2 border-[#D94322] scale-115 shadow-[1px_1px_0_#1C1B18]'
                                        : 'border-[#1C1B18]/40 hover:scale-105'
                                    }`}
                                  />
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="ink-box-sm rounded-lg bg-[#F5EBDD] p-3.5 md:col-span-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between border-b-2 border-dashed border-[#1C1B18]/25 pb-2">
                        <span className="text-xs font-extrabold text-[#1C1B18]">
                          {t.casebookSection.inspectTitle}
                        </span>
                        <span className="rotate-1 rounded border-[1.5px] border-[#D94322] bg-[#FFFDF8] px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#D94322] shadow-[1px_1px_0_#D94322]">
                          {selectedDay.date}
                        </span>
                      </div>
                      <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded border-[1.5px] border-[#1C1B18]/30 bg-[#FFFDF8] p-2">
                          <div className="text-[10px] text-[#5A554C]">
                            {t.casebookSection.inspectCount}
                          </div>
                          <div
                            className={`font-mono font-extrabold text-base ${
                              selectedDay.unknown ? 'text-[#D94322]' : 'text-[#1C1B18]'
                            }`}
                          >
                            {selectedDay.unknown
                              ? lang === 'zh'
                                ? '未知'
                                : 'Unknown'
                              : selectedDay.videosCount}
                          </div>
                        </div>
                        <div className="rounded border-[1.5px] border-[#1C1B18]/30 bg-[#FFFDF8] p-2">
                          <div className="text-[10px] text-[#5A554C]">
                            {t.casebookSection.inspectWindow}
                          </div>
                          <div className="font-mono font-bold text-xs text-[#235789] mt-1">
                            {selectedDay.peakWindow}
                          </div>
                        </div>
                      </div>
                    </div>
                    <p className="mt-2.5 rounded border-l-4 border-l-[#D94322] border border-[#1C1B18]/20 bg-[#FFFDF8] p-2 text-xs text-[#1C1B18]">
                      {lang === 'zh' ? selectedDay.noteZh : selectedDay.noteEn}
                    </p>
                  </div>
                </div>
              )}

              {/* TAB 2: Sage Specimen Partition Donut Lens */}
              {casebookTab === 'partitions' && (
                <div className="ink-box-sm rounded-lg border-l-4 border-l-[#1D6F42] bg-[#EFF7F2] p-4 flex flex-col sm:flex-row items-center gap-4">
                  <svg viewBox="0 0 140 140" className="h-32 w-32 shrink-0">
                    {donutSegments.map(({ slice, d }) => (
                      <path
                        key={slice.id}
                        d={d}
                        fill={slice.color}
                        stroke="#1C1B18"
                        strokeWidth={slice.id === activeSlice.id ? 2.4 : 1.2}
                        onClick={() => setSelectedSliceId(slice.id)}
                        className="cursor-pointer transition-opacity hover:opacity-90"
                      />
                    ))}
                    <text
                      x="70"
                      y="67"
                      textAnchor="middle"
                      className="fill-[#1C1B18] text-sm font-extrabold font-mono"
                    >
                      {activeSlice.share}%
                    </text>
                    <text
                      x="70"
                      y="82"
                      textAnchor="middle"
                      className="fill-[#5A554C] text-[9px] font-semibold"
                    >
                      {lang === 'zh' ? activeSlice.nameZh : activeSlice.nameEn}
                    </text>
                  </svg>
                  <div className="flex-1 space-y-2.5 text-xs min-w-0">
                    <div className="flex flex-wrap gap-1.5">
                      {PARTITION_SLICES.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setSelectedSliceId(s.id)}
                          style={s.id === activeSlice.id ? { backgroundColor: s.color } : undefined}
                          className={`rounded border px-2.5 py-1 text-xs font-bold cursor-pointer ${
                            s.id === activeSlice.id
                              ? 'border-[#1C1B18] text-[#FFFDF8]'
                              : 'border-[#1C1B18]/25 bg-[#FFFDF8] text-[#1C1B18]'
                          }`}
                        >
                          {lang === 'zh' ? s.nameZh : s.nameEn}
                        </button>
                      ))}
                    </div>
                    <div className="font-mono text-xs text-[#1C1B18]">
                      {t.casebookSection.uniqueVideos}: <strong>{activeSlice.uniqueVideos}</strong> ·{' '}
                      {t.casebookSection.activeDays}: <strong>{activeSlice.activeDays}</strong>
                    </div>
                    <div className="text-xs text-[#1D6F42] font-semibold">
                      {(lang === 'zh' ? activeSlice.keywordsZh : activeSlice.keywordsEn).join(' · ')}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 01b · Final Output Bundle (Bottom Step!) */}
            <div className="ink-box-sm rounded-lg overflow-hidden bg-[#FFFDF8]">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1C1B18] px-3.5 py-2 text-[#FAF6EE]">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                  <span>{lang === 'zh' ? '最终交出四份报告' : 'Final 4-Format Bundle'}</span>
                </span>
                <div className="flex gap-1">
                  {(['png', 'html', 'md', 'json'] as DeliveryFormat[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setBundleTab(fmt)}
                      className={`rounded px-2 py-0.5 font-mono text-[10.5px] font-bold uppercase cursor-pointer ${
                        bundleTab === fmt
                          ? 'bg-[#D94322] text-[#FFFDF8]'
                          : 'bg-[#2E2C27] text-[#CFC7B8] hover:text-[#FFFDF8]'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>
              <div className="dossier-ruled px-3.5 py-2.5 text-xs text-[#1C1B18] flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 font-bold text-[#D94322]">
                  <FileCode2 className="h-3.5 w-3.5" />
                  <span>{t.casebookSection.bundleTabs[bundleTab]}</span>
                </div>
                <p className="text-[11.5px] leading-relaxed text-[#1C1B18]">
                  {bundleTab === 'png'
                    ? lang === 'zh'
                      ? '长图票券：直接发到微信、Telegram 或 Dot 对话里就能看懂。'
                      : 'Ticket image ready to read inside WeChat, Telegram, or Dot.'
                    : bundleTab === 'html'
                      ? lang === 'zh'
                        ? '单文件互动网页：断网也能点开格子查看当天刷过什么。'
                        : 'Offline interactive HTML for clicking cells and slices.'
                      : bundleTab === 'md'
                        ? '# 2025 Q4 刷案簿 · 抓取 81/84 天（其余 3 天标为「未知」）· 知识与工程 34%'
                        : '{"period":"季","unique_videos":332,"unknown_days":3}'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ===================== VIDEO DIGEST MODAL (00 Baseline -> 01 Preset Selection -> 01a Content & Sample -> 01b Outputs) ===================== */}
        {pluginId === 'video-digest' && (
          <div className="mt-3.5 space-y-3.5">
            {/* 00 · Running Baseline: 4-Step Pipeline Rail */}
            <div className="ink-box-sm drafting-paper rounded-lg bg-[#FAF6EC] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded bg-[#235789] px-2 py-0.5 text-[10.5px] font-extrabold text-[#FFFDF8]">
                  <Sparkles className="h-3 w-3" />
                  {lang === 'zh' ? '四步通用流水线（点击看每步分工）' : '4-Step Workflow'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const idx = STUDY_PIPELINE_STAGES.findIndex((s) => s.id === activeStudyStage.id);
                    const next = STUDY_PIPELINE_STAGES[(idx + 1) % STUDY_PIPELINE_STAGES.length];
                    setStudyStageId(next.id);
                  }}
                  className="rounded border border-[#1C1B18] bg-[#FFFDF8] px-2 py-0.5 text-[10.5px] font-bold text-[#1C1B18] hover:bg-[#235789] hover:text-[#FFFDF8] cursor-pointer"
                >
                  {lang === 'zh' ? '下一步 →' : 'Next →'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                {STUDY_PIPELINE_STAGES.map((stage, idx) => {
                  const active = stage.id === activeStudyStage.id;
                  const accent = STAGE_ACCENTS[stage.id] ?? STAGE_ACCENTS.acquire;
                  return (
                    <button
                      key={stage.id}
                      type="button"
                      onClick={() => setStudyStageId(stage.id)}
                      className={`rounded-md border-[1.5px] px-2.5 py-1.5 text-left transition-all cursor-pointer ${
                        active
                          ? `${accent.border} ${accent.bgSoft} shadow-[2px_2px_0_#1C1B18] -translate-y-0.5`
                          : 'border-[#1C1B18]/20 bg-[#FFFDF8] text-[#5A554C] hover:border-[#1C1B18]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                        <span className={`rounded px-1.5 ${active ? accent.badge : 'bg-[#EFE8D8] text-[#5A554C]'}`}>
                          {stage.step}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[9.5px] text-[#5A554C] truncate">
                          {lang === 'zh' ? stage.artifact : stage.artifactEn}
                          {idx < STUDY_PIPELINE_STAGES.length - 1 && (
                            <ArrowRight className="hidden md:inline h-2.5 w-2.5 text-[#5A554C]" />
                          )}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-extrabold text-[#1C1B18]">
                        {lang === 'zh' ? stage.titleZh : stage.titleEn}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div
                className={`grid grid-cols-1 gap-2 rounded border border-[#1C1B18]/20 bg-[#FFFDF8] px-3 py-2 text-[11px] md:grid-cols-12 ${activeStudyAccent.bar}`}
              >
                <div className="md:col-span-4">
                  <strong className={activeStudyAccent.text}>
                    {lang === 'zh' ? '拿到：' : 'In: '}
                  </strong>
                  <span className="text-[#1C1B18]">
                    {lang === 'zh' ? activeStudyStage.inputsZh : activeStudyStage.inputsEn}
                  </span>
                </div>
                <div className="md:col-span-5">
                  <strong className="text-[#1C1B18]">
                    {lang === 'zh' ? '怎么处理：' : 'Action: '}
                  </strong>
                  <span className="text-[#5A554C]">
                    {lang === 'zh' ? activeStudyStage.ruleZh : activeStudyStage.ruleEn}
                  </span>
                </div>
                <div className="md:col-span-3">
                  <strong className="text-[#1D6F42]">
                    {lang === 'zh' ? '产出：' : 'Out: '}
                  </strong>
                  <span className="text-[#1C1B18] font-semibold">
                    {lang === 'zh' ? activeStudyStage.outputsZh : activeStudyStage.outputsEn}
                  </span>
                </div>
              </div>
            </div>

            {/* 01 · Unified Preset Selection + Agent Auto-Picker */}
            <div className="ink-box-sm rounded-lg bg-[#FFFDF8] p-3 space-y-2.5">
              {/* Top row: Selected Preset <h3> + Manual 4-Preset Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="rounded bg-[#1C1B18] px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#FAF6EE]">
                    {lang === 'zh' ? '预设方案' : 'Preset'}
                  </span>
                  <span className={`rounded px-2 py-0.5 text-[10.5px] font-extrabold ${activePresetTheme.tabBg}`}>
                    {activePresetSpec.flag}
                  </span>
                  {/* Keep active preset name as FIRST <h3> inside video-digest dialog */}
                  <h3 className="text-sm sm:text-base font-extrabold text-[#1C1B18]">
                    {lang === 'zh' ? activePresetSpec.nameZh : activePresetSpec.nameEn}
                  </h3>
                  <span className="rounded border border-[#1C1B18]/20 bg-[#F4EEE1] px-2 py-0.5 font-mono text-[10.5px] text-[#5A554C]">
                    {lang === 'zh' ? activePresetSpec.samplingZh : activePresetSpec.samplingEn}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1 rounded-md border-[1.5px] border-[#1C1B18] bg-[#F4EEE1] p-1">
                  {(['timeline', 'deep-read', 'mindmap', 'blender'] as VideoPreset[]).map((preset) => {
                    const pTheme = PRESET_THEMES[preset];
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          onChangeVideoPreset(preset);
                          setSelectedBlockIdx(0);
                        }}
                        className={`rounded px-2.5 py-1 text-xs font-bold cursor-pointer transition-all ${
                          videoPreset === preset
                            ? `${pTheme.tabBg} shadow-[1px_1px_0_#1C1B18]`
                            : 'text-[#5A554C] hover:text-[#1C1B18]'
                        }`}
                      >
                        {t.videoSection.modeTabs[preset]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Integrated Warm Amber Agent Auto-Select Row */}
              <div className="rounded-md border border-dashed border-[#C77D18] bg-[#FFF8EB] px-2.5 py-2 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#8B4B16] shrink-0">
                  <Cpu className="h-3.5 w-3.5" />
                  <span>{lang === 'zh' ? '不知道选哪个？写需求让 Agent 自动挑：' : 'Unsure? Let Agent pick:'}</span>
                </div>

                <div className="flex flex-1 min-w-0 items-center gap-1.5">
                  <input
                    type="text"
                    value={agentQuery}
                    onChange={(e) => setAgentQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAgentAutoJudge();
                      }
                    }}
                    placeholder={
                      lang === 'zh' ? '输入想怎么学（如：提取代码参数 / 做 3D 复刻）' : 'e.g. extract code OCR / 3D Blender'
                    }
                    className="flex-1 min-w-0 rounded border border-[#C77D18]/45 bg-[#FFFDF8] px-2 py-1 text-xs text-[#1C1B18] focus:border-[#9A5B0B] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleAgentAutoJudge()}
                    className="ink-box-interactive rounded bg-[#C77D18] px-2.5 py-1 text-[11px] font-bold text-[#FFFDF8] shrink-0 cursor-pointer"
                  >
                    {lang === 'zh' ? '自动判型' : 'Match'}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1 text-[10.5px] shrink-0">
                  {(
                    [
                      { preset: 'deep-read' as VideoPreset, zh: '看代码与参数', en: 'Code & Params', qZh: '提取屏幕代码参数', qEn: 'Code OCR' },
                      { preset: 'mindmap' as VideoPreset, zh: '理清概念脉络', en: 'Concept Map', qZh: '梳理概念逻辑导图', qEn: 'Theory mindmap' },
                      { preset: 'blender' as VideoPreset, zh: '3D 场景复刻', en: '3D Scene', qZh: 'Blender 复刻 3D 材质', qEn: 'Blender 3D' },
                    ] as const
                  ).map((c) => (
                    <button
                      key={c.preset}
                      type="button"
                      onClick={() => {
                        const q = lang === 'zh' ? c.qZh : c.qEn;
                        setAgentQuery(q);
                        handleAgentAutoJudge(q);
                      }}
                      className="rounded border border-[#C77D18]/40 bg-[#FFFDF8] px-2 py-0.5 font-semibold text-[#8B4B16] hover:bg-[#9A5B0B] hover:text-[#FFFDF8] cursor-pointer"
                    >
                      {lang === 'zh' ? c.zh : c.en}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Modular Content Tabs: What It Writes vs Live Sample */}
            <div className="space-y-2.5">
              <div role="tablist" className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1C1B18]/20 pb-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={studyTab === 'structure'}
                    onClick={() => setStudyTab('structure')}
                    className={`inline-flex items-center gap-1.5 rounded-md border-[1.5px] px-3 py-1 text-xs font-extrabold transition-all cursor-pointer ${
                      studyTab === 'structure'
                        ? `${activePresetTheme.tabBg} border-[#1C1B18] shadow-[2px_2px_0_#1C1B18]`
                        : 'border-[#1C1B18]/25 bg-[#FFFDF8] text-[#5A554C] hover:text-[#1C1B18]'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'zh' ? '这套写法写什么' : 'What It Writes'}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={studyTab === 'preview'}
                    onClick={() => setStudyTab('preview')}
                    className={`inline-flex items-center gap-1.5 rounded-md border-[1.5px] px-3 py-1 text-xs font-extrabold transition-all cursor-pointer ${
                      studyTab === 'preview'
                        ? `${activePresetTheme.tabBg} border-[#1C1B18] shadow-[2px_2px_0_#1C1B18]`
                        : 'border-[#1C1B18]/25 bg-[#FFFDF8] text-[#5A554C] hover:text-[#1C1B18]'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'zh'
                        ? `做出什么效果（${activePresetSpec.nameZh}）`
                        : `Live Sample (${activePresetSpec.nameEn})`}
                    </span>
                  </button>
                </div>

                <span className="hidden sm:inline text-[11px] font-semibold text-[#5A554C]">
                  {lang === 'zh'
                    ? '切换上方预设，这里同步更新'
                    : 'Synced with selected preset'}
                </span>
              </div>

              {/* TAB 1: Full-width Tinted Manila Dossier Card */}
              {studyTab === 'structure' && (
                <div className="relative min-w-0 pt-5">
                  <div
                    className={`absolute top-0 left-3 inline-flex items-center gap-1 rounded-t-md border-[1.5px] border-b-0 border-[#1C1B18] px-2.5 py-0.5 text-[10.5px] font-extrabold ${activePresetTheme.tabBg}`}
                  >
                    <span>{activePresetSpec.flag}</span>
                  </div>

                  <div
                    className={`ink-box-sm dossier-ruled rounded-lg rounded-tl-none p-3.5 space-y-2.5 ${activePresetTheme.surfaceBg}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#1C1B18]">
                        {lang === 'zh' ? '适合什么视频 & 写进哪 4 块内容' : 'Best For & 4 Content Blocks'}
                      </span>
                      <div className="flex items-center gap-2">
                        {customPrompts[videoPreset] && (
                          <button
                            type="button"
                            onClick={() => {
                              setCustomPrompts((prev) => {
                                const next = { ...prev };
                                delete next[videoPreset];
                                return next;
                              });
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#D94322] hover:underline cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>{lang === 'zh' ? '恢复默认' : 'Reset'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingPrompt((v) => !v)}
                          className="inline-flex items-center gap-1 rounded border border-[#1C1B18]/30 bg-[#FFFDF8] px-2 py-0.5 text-[10.5px] font-bold text-[#1C1B18] cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" />
                          <span>
                            {editingPrompt
                              ? lang === 'zh'
                                ? '收起'
                                : 'Done'
                              : lang === 'zh'
                                ? '看看/改写法要求'
                                : 'View/Edit Rule'}
                          </span>
                        </button>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-[#1C1B18]">
                      {lang === 'zh' ? activePresetSpec.taglineZh : activePresetSpec.taglineEn}
                    </p>

                    <div className="flex flex-wrap gap-1.5">
                      {currentBlocks.map((block, idx) => (
                        <button
                          key={block}
                          type="button"
                          onClick={() => setSelectedBlockIdx(idx)}
                          className={`rounded border px-2.5 py-0.5 text-xs font-bold transition-all cursor-pointer ${
                            safeBlockIdx === idx ? activePresetTheme.chipActive : activePresetTheme.chipIdle
                          }`}
                        >
                          {block}
                        </button>
                      ))}
                    </div>

                    <div className="rounded border border-[#1C1B18]/15 bg-[#FFFDF8]/90 px-3 py-1.5 text-[11px] text-[#5A554C]">
                      <strong className="text-[#1C1B18]">{currentBlocks[safeBlockIdx]}</strong>
                      {' · '}
                      {videoPreset === 'blender'
                        ? lang === 'zh'
                          ? '只把实测达标的工程写入报告，没过 88 分就打回重调。'
                          : 'Only passing Blender checks mark the step ready.'
                        : lang === 'zh'
                          ? '每段内容都直接挂着原片时间点，不会凭空编造。'
                          : 'Every section links directly to real video timestamps.'}
                    </div>

                    {editingPrompt && (
                      <textarea
                        rows={2}
                        value={displayedPrompt}
                        onChange={(e) =>
                          setCustomPrompts((prev) => ({ ...prev, [videoPreset]: e.target.value }))
                        }
                        className="w-full rounded border border-[#1C1B18]/40 bg-[#FFFDF8] p-2 text-xs leading-relaxed text-[#1C1B18] focus:outline-none"
                      />
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: Dedicated Interactive Showcase + Merged Final Output Strip */}
              {studyTab === 'preview' && (
                <div className="space-y-3">
                  {videoPreset === 'timeline' && (() => {
                    const activeCh = TIMELINE_CHAPTER_DEMOS[timelineIdx] ?? TIMELINE_CHAPTER_DEMOS[0];
                    return (
                      <div className="ink-box rounded-lg overflow-hidden bg-[#F4F8FC] border-[#235789]">
                        <div className="drafting-paper flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-[#1C1B18] bg-[#E3EEF8] px-4 py-2">
                          <div className="flex items-center gap-2">
                            <Clock className="h-4 w-4 text-[#235789]" />
                            <span className="text-xs font-extrabold text-[#1C1B18]">
                              {lang === 'zh'
                                ? '时间轴速览示例 · 按话题分段 + 关键点截图'
                                : 'Timeline Sample · Topic Chapters & Key Shots'}
                            </span>
                          </div>
                          <span className="rounded border border-[#235789]/40 bg-[#FFFDF8] px-2 py-0.5 text-[10.5px] font-bold text-[#235789]">
                            {lang === 'zh' ? '已查漏：开头到结尾 100% 覆盖' : 'Full-Video Coverage Verified'}
                          </span>
                        </div>

                        <div className="p-3.5 space-y-2.5">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            {TIMELINE_CHAPTER_DEMOS.map((ch, idx) => {
                              const active = idx === timelineIdx;
                              return (
                                <button
                                  key={ch.id}
                                  type="button"
                                  onClick={() => setTimelineIdx(idx)}
                                  className={`rounded-md border-[1.5px] p-2 text-left transition-all cursor-pointer ${
                                    active
                                      ? 'border-[#235789] bg-[#FFFDF8] shadow-[2px_2px_0_#235789] -translate-y-0.5'
                                      : 'border-[#1C1B18]/20 bg-[#FAFBFD] text-[#5A554C] hover:border-[#235789]/50'
                                  }`}
                                >
                                  <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                                    <span className="text-[#235789]">{ch.range}</span>
                                    <span className="rounded bg-[#E3EEF8] px-1.5 text-[#235789]">
                                      {ch.citedRefs} {lang === 'zh' ? '处出处' : 'refs'}
                                    </span>
                                  </div>
                                  <div className="mt-1 text-xs font-extrabold text-[#1C1B18]">
                                    {lang === 'zh' ? ch.titleZh : ch.titleEn}
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                            <div className="sm:col-span-5 rounded border-[1.5px] border-[#235789]/35 bg-[#FFFDF8] p-2.5 space-y-1">
                              <div className="flex items-center justify-between font-mono text-[10.5px]">
                                <span className="font-bold text-[#235789]">截图 @ {activeCh.shotAt}</span>
                                <span className="rounded bg-[#EEF4FA] px-1.5 py-0.5 text-[#235789] font-bold">
                                  {lang === 'zh' ? '精选 1 帧' : '1 Key Frame'}
                                </span>
                              </div>
                              <p className="text-[11px] leading-relaxed text-[#1C1B18]">
                                {lang === 'zh' ? activeCh.shotWhyZh : activeCh.shotWhyEn}
                              </p>
                            </div>
                            <div className="sm:col-span-7 rounded border-[1.5px] border-[#1C1B18]/20 border-l-4 border-l-[#235789] bg-[#FFFDF8] p-2.5 space-y-1">
                              <div className="text-[11px] font-extrabold text-[#235789]">
                                {lang === 'zh' ? '这一段怎么写：' : 'Chapter Summary:'}
                              </div>
                              <p className="text-[11.5px] leading-relaxed text-[#1C1B18]">
                                {lang === 'zh' ? activeCh.takeawayZh : activeCh.takeawayEn}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {videoPreset === 'deep-read' && (() => {
                    const activeBlk = PRACTICAL_BLOCK_DEMOS[practicalIdx] ?? PRACTICAL_BLOCK_DEMOS[0];
                    return (
                      <div className="ink-box rounded-lg overflow-hidden bg-[#F6F3FD] border-[#4C3D8F]">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-[#1C1B18] bg-[#EAE3FA] px-4 py-2">
                          <div className="flex items-center gap-2">
                            <Layers className="h-4 w-4 text-[#4C3D8F]" />
                            <span className="text-xs font-extrabold text-[#1C1B18]">
                              {lang === 'zh'
                                ? '逐段精读示例 · 识字核对参数，照着做不迷路'
                                : 'Deep-Read Sample · Verified UI & Parameter Steps'}
                            </span>
                          </div>
                          <span className="rounded border border-[#4C3D8F]/40 bg-[#FFFDF8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#4C3D8F]">
                            {lang === 'zh' ? '屏幕文字识别 ON' : 'Screen OCR ON'}
                          </span>
                        </div>

                        <div className="p-3.5 space-y-2.5">
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {PRACTICAL_BLOCK_DEMOS.map((blk, idx) => {
                              const active = idx === practicalIdx;
                              return (
                                <button
                                  key={blk.type}
                                  type="button"
                                  onClick={() => setPracticalIdx(idx)}
                                  className={`rounded-md border-[1.5px] px-2.5 py-1.5 text-left transition-all cursor-pointer ${
                                    active
                                      ? 'border-[#4C3D8F] bg-[#FFFDF8] shadow-[2px_2px_0_#4C3D8F] -translate-y-0.5'
                                      : 'border-[#1C1B18]/20 bg-[#FAF8FE] text-[#5A554C] hover:border-[#4C3D8F]/50'
                                  }`}
                                >
                                  <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                                    <span style={{ color: blk.toneColor }}>@{blk.timestamp}</span>
                                    <span className="text-[9.5px] text-[#5A554C]">{blk.ocrBadge}</span>
                                  </div>
                                  <div className="mt-0.5 text-[11px] font-extrabold text-[#1C1B18]">
                                    {lang === 'zh' ? blk.labelZh : blk.labelEn}
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          <div
                            style={{ borderLeftColor: activeBlk.toneColor }}
                            className="rounded border-[1.5px] border-[#1C1B18]/25 border-l-4 bg-[#FFFDF8] p-3 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-extrabold text-[#1C1B18]">
                                {lang === 'zh' ? activeBlk.titleZh : activeBlk.titleEn}
                              </span>
                              <span className="rounded bg-[#F4EEE1] px-2 py-0.5 font-mono text-[10px] font-bold text-[#1C1B18]">
                                @{activeBlk.timestamp}
                              </span>
                            </div>
                            {activeBlk.type === 'route' ? (
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                                {(lang === 'zh' ? activeBlk.itemsZh : activeBlk.itemsEn).map((step, i, arr) => (
                                  <span key={step} className="inline-flex items-center gap-1.5">
                                    <span className="rounded border border-[#235789]/35 bg-[#EEF4FA] px-2 py-0.5 text-[#235789]">
                                      {step}
                                    </span>
                                    {i < arr.length - 1 && <ArrowRight className="h-3 w-3 text-[#5A554C]" />}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <ul className="space-y-1 text-[11.5px] text-[#1C1B18] list-disc pl-4">
                                {(lang === 'zh' ? activeBlk.itemsZh : activeBlk.itemsEn).map((line) => (
                                  <li key={line}>{line}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {videoPreset === 'mindmap' && (() => {
                    const activeNode = THEORY_NODE_DEMOS[theoryIdx] ?? THEORY_NODE_DEMOS[0];
                    return (
                      <div className="ink-box rounded-lg overflow-hidden bg-[#EFF8F4] border-[#155E4E]">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-[#1C1B18] bg-[#D9F0E6] px-4 py-2">
                          <div className="flex items-center gap-2">
                            <GitBranch className="h-4 w-4 text-[#155E4E]" />
                            <span className="text-xs font-extrabold text-[#1C1B18]">
                              {lang === 'zh'
                                ? '思维导图示例 · 讲透概念因果，注明何时不适用'
                                : 'Mindmap Sample · Clear Concepts & Boundaries'}
                            </span>
                          </div>
                          <span className="rounded border border-[#155E4E]/40 bg-[#FFFDF8] px-2 py-0.5 text-[10px] font-bold text-[#155E4E]">
                            {lang === 'zh' ? '每章最多配 3 张图，拒绝凑数' : 'Max 3 Visuals / Chapter'}
                          </span>
                        </div>

                        <div className="p-3.5 space-y-2.5">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            {THEORY_NODE_DEMOS.map((node, idx) => {
                              const active = idx === theoryIdx;
                              return (
                                <button
                                  key={node.id}
                                  type="button"
                                  onClick={() => setTheoryIdx(idx)}
                                  className={`rounded-md border-[1.5px] p-2 text-left transition-all cursor-pointer ${
                                    active
                                      ? 'border-[#155E4E] bg-[#FFFDF8] shadow-[2px_2px_0_#155E4E] -translate-y-0.5'
                                      : 'border-[#1C1B18]/20 bg-[#F6FBF9] text-[#5A554C] hover:border-[#155E4E]/50'
                                  }`}
                                >
                                  <div className="font-mono text-[10px] font-bold text-[#155E4E]">
                                    {lang === 'zh' ? node.blockTypeZh : node.blockTypeEn}
                                  </div>
                                  <div className="mt-0.5 text-xs font-extrabold text-[#1C1B18]">
                                    {lang === 'zh' ? node.titleZh : node.titleEn}
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                            <div className="sm:col-span-7 rounded border-[1.5px] border-[#155E4E]/35 border-l-4 border-l-[#155E4E] bg-[#FFFDF8] p-2.5 space-y-1.5">
                              <p className="text-[11.5px] leading-relaxed text-[#1C1B18]">
                                {lang === 'zh' ? activeNode.summaryZh : activeNode.summaryEn}
                              </p>
                              <div className="rounded bg-[#FDF6EB] border border-dashed border-[#C77D18]/45 px-2.5 py-1 text-[10.5px] text-[#8B4B16] font-semibold">
                                {lang === 'zh' ? activeNode.boundaryZh : activeNode.boundaryEn}
                              </div>
                            </div>
                            <div className="sm:col-span-5 rounded border-[1.5px] border-[#1C1B18]/25 bg-[#FFFDF8] p-2.5 flex flex-col justify-between space-y-1.5">
                              <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#155E4E]">
                                <Eye className="h-3.5 w-3.5" />
                                <span>{lang === 'zh' ? '图片是截的还是画的？' : 'Visual Source Tag'}</span>
                              </div>
                              <div className="rounded border border-[#155E4E]/30 bg-[#EFF8F4] px-2.5 py-2 font-mono text-[10.5px] font-bold text-[#155E4E]">
                                {lang === 'zh' ? activeNode.visualLabelZh : activeNode.visualLabelEn}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {videoPreset === 'blender' && (
                    <div className="ink-box rounded-lg overflow-hidden bg-[#FDF6EB] border-[#9A5B0B]">
                      <div className="workshop-hatch flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-[#1C1B18] px-4 py-2">
                        <div className="flex items-center gap-2">
                          <Box className="h-4 w-4 text-[#9A5B0B]" />
                          <span className="text-xs font-extrabold text-[#1C1B18]">
                            {lang === 'zh'
                              ? 'Blender 复刻示例 · 空白工程实渲打分，过 88 分才放行'
                              : 'Blender Sample · Clean-Scene Render Gate (Pass >= 88)'}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setBlenderInstalled((v) => !v)}
                          className={`rounded border px-2 py-0.5 text-[10.5px] font-bold cursor-pointer ${
                            blenderInstalled
                              ? 'border-[#1D6F42] bg-[#ECF7F0] text-[#1D6F42]'
                              : 'border-[#D94322] bg-[#FFF3EF] text-[#D94322]'
                          }`}
                        >
                          {blenderInstalled
                            ? lang === 'zh'
                              ? '本地 Blender 已就绪'
                              : 'Local Blender Ready'
                            : lang === 'zh'
                              ? '未配本地路径 · 先列 Goal 清单'
                              : 'No Local Blender · Goal List Only'}
                        </button>
                      </div>

                      <div className="p-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-12">
                        <div className="sm:col-span-5 space-y-2 min-w-0">
                          <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#8B4B16]">
                            <Target className="h-3.5 w-3.5 text-[#D94322]" />
                            <span>{lang === 'zh' ? '你想做出来的目标效果 (Goal)' : 'Target Goal'}</span>
                          </label>
                          <textarea
                            rows={3}
                            value={blenderGoalText}
                            onChange={(e) => setBlenderGoalText(e.target.value)}
                            className="w-full rounded border-[1.5px] border-[#C77D18]/50 bg-[#FFFDF8] px-2.5 py-1.5 text-xs text-[#1C1B18] focus:border-[#9A5B0B] focus:outline-none"
                          />
                          <p className="text-[11px] text-[#5A554C]">
                            {lang === 'zh'
                              ? '做不出来会直接指出哪一项扣分并打回重调，不会覆盖已通过的版本。'
                              : 'Failures point out exact flaws without overwriting previously passed files.'}
                          </p>
                        </div>

                        <div className="sm:col-span-7 space-y-2 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-[#1C1B18]">
                              {lang === 'zh' ? '当前实渲得分 (及格线 88 分)' : 'Render Check Score (Pass >= 88)'}
                            </span>
                            <button
                              type="button"
                              onClick={() => setGoalIterIdx((i) => (i + 1) % BLENDER_GOAL_STEPS.length)}
                              className="ink-box-interactive inline-flex items-center gap-1 rounded bg-[#9A5B0B] px-2.5 py-0.5 text-[11px] font-bold text-[#FFFDF8] cursor-pointer"
                            >
                              <Play className="h-3 w-3 fill-current" />
                              <span>
                                {goalIterIdx === BLENDER_GOAL_STEPS.length - 1
                                  ? lang === 'zh'
                                    ? '重头演示'
                                    : 'Replay'
                                  : lang === 'zh'
                                    ? '推进下一轮打分'
                                    : 'Next Round'}
                              </span>
                            </button>
                          </div>

                          <div className="relative h-3 w-full rounded border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] overflow-hidden">
                            <div
                              style={{ width: `${activeGoalStep.score}%` }}
                              className={`h-full transition-all duration-300 ${
                                activeGoalStep.passed ? 'bg-[#1D6F42]' : 'bg-[#D94322]'
                              }`}
                            />
                            <div style={{ left: '88%' }} className="absolute top-0 bottom-0 w-0.5 bg-[#1C1B18]" />
                          </div>

                          <div className="grid grid-cols-3 gap-1.5">
                            {BLENDER_GOAL_STEPS.map((step, idx) => (
                              <button
                                key={step.iter}
                                type="button"
                                onClick={() => setGoalIterIdx(idx)}
                                className={`rounded border-[1.5px] px-2 py-1 text-left transition-all cursor-pointer ${
                                  goalIterIdx === idx
                                    ? step.passed
                                      ? 'border-[#1D6F42] bg-[#ECF7F0] text-[#1C1B18] shadow-[2px_2px_0_#1C1B18]'
                                      : 'border-[#D94322] bg-[#FFF3EF] text-[#1C1B18] shadow-[2px_2px_0_#1C1B18]'
                                    : 'border-[#1C1B18]/20 bg-[#FFFDF8] text-[#5A554C]'
                                }`}
                              >
                                <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                                  <span>{lang === 'zh' ? `第 ${step.iter} 轮` : `Round ${step.iter}`}</span>
                                  <span className={step.passed ? 'text-[#1D6F42]' : 'text-[#D94322]'}>
                                    {step.score}/100
                                  </span>
                                </div>
                                <div className="mt-0.5 truncate text-[10px] font-semibold">
                                  {lang === 'zh' ? step.phaseZh.split('·')[1] : step.phaseEn.split('·')[1]}
                                </div>
                              </button>
                            ))}
                          </div>

                          <div
                            className={`rounded border border-[#1C1B18]/25 bg-[#FFFDF8] p-2.5 text-xs space-y-1 ${
                              activeGoalStep.passed
                                ? 'border-l-4 border-l-[#1D6F42]'
                                : 'border-l-4 border-l-[#D94322]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                              <span className="font-bold text-[#8B4B16]">{activeGoalStep.scriptFocus}</span>
                              <span
                                className={`rounded px-1.5 py-0.5 font-bold ${
                                  activeGoalStep.passed
                                    ? 'bg-[#1D6F42] text-[#FFFDF8]'
                                    : 'bg-[#D94322] text-[#FFFDF8]'
                                }`}
                              >
                                {activeGoalStep.passed
                                  ? lang === 'zh'
                                    ? '✓ 达标放行'
                                    : '✓ Passed'
                                  : lang === 'zh'
                                    ? '打回重调'
                                    : 'Needs Fix'}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#1C1B18]">
                              {lang === 'zh' ? activeGoalStep.checkZh : activeGoalStep.checkEn}
                            </p>
                            <p className="text-[11px] font-semibold text-[#5A554C]">
                              {lang === 'zh' ? activeGoalStep.nextActionZh : activeGoalStep.nextActionEn}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                </div>
              )}
            </div>

            {/* Standalone Fixed Final Deliverables Strip */}
            <div className="ink-box-sm rounded-lg border-l-4 border-l-[#1D6F42] bg-[#ECF7F0] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#1D6F42]">
                  {lang === 'zh' ? '✓ 最终交给你这些文件' : '✓ Final Output Files'}
                </span>
                <button
                  type="button"
                  onClick={() => setRevisePreview((v) => !v)}
                  className={`rounded border px-2 py-0.5 text-[10.5px] font-bold cursor-pointer ${
                    revisePreview
                      ? 'border-[#1C1B18] bg-[#1C1B18] text-[#FAF6EE]'
                      : 'border-[#1D6F42]/45 bg-[#FFFDF8] text-[#1D6F42]'
                  }`}
                >
                  {revisePreview
                    ? lang === 'zh'
                      ? '✓ 离线改稿说明'
                      : '✓ Offline Revise'
                    : lang === 'zh'
                      ? '想改文字怎么处理？'
                      : 'How to Revise?'}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <ul className="flex flex-wrap gap-1.5">
                  {(lang === 'zh' ? activePresetSpec.outputsZh : activePresetSpec.outputsEn).map(
                    (item) => (
                      <li
                        key={item}
                        className="rounded border border-[#1D6F42]/40 bg-[#FFFDF8] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#1C1B18]"
                      >
                        {item}
                      </li>
                    )
                  )}
                </ul>
                <span className="text-[11px] text-[#46423A]">
                  {revisePreview
                    ? lang === 'zh'
                      ? '改稿不用重下视频：直接用上次留下的证据包重排导出即可。'
                      : 'Revisions reuse the saved evidence bundle without re-downloading.'
                    : lang === 'zh'
                      ? '做完自动删掉占空间的临时视频，只保留轻便讲义与清单。'
                      : 'Temp media files clean up automatically after export.'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
