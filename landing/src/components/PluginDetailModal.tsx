import { useEffect, useRef, useState } from 'react';
import { Box, Check, Cpu, Play, Plug, RotateCcw, Sparkles, Target, Terminal, X } from 'lucide-react';
import {
  BLENDER_GOAL_STEPS,
  DeliveryFormat,
  HeatmapDay,
  Lang,
  PARTITION_SLICES,
  PERIOD_CRON_MAP,
  PeriodPreset,
  PluginId,
  SYNTHETIC_HEATMAP,
  VIDEO_PRESETS_CATALOG,
  VideoPreset,
} from '../data/casebookData';
import { getCopy } from '../data/i18n';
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
  const [selectedDay, setSelectedDay] = useState<HeatmapDay>(SYNTHETIC_HEATMAP[42]);
  const [selectedSliceId, setSelectedSliceId] = useState<string>(PARTITION_SLICES[0].id);
  const [bundleTab, setBundleTab] = useState<DeliveryFormat>('png');
  const [agentQuery, setAgentQuery] = useState<string>('');
  const [promptMode, setPromptMode] = useState<'preset' | 'agent-gen'>('preset');
  const [customPrompts, setCustomPrompts] = useState<Partial<Record<VideoPreset, string>>>({});
  const [blenderGoalText, setBlenderGoalText] = useState<string>(
    lang === 'zh'
      ? '复刻视频主视口结构、金属拉丝着色器与三点布光（Goal >= 88 分）'
      : 'Replicate primary silhouette, brushed-metal shader & 3-point lighting (Goal >= 88)'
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
      const controls = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]'
      ) ?? []).filter(el => el.getClientRects().length > 0);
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

  const handleAgentAutoJudge = (queryOverride?: string) => {
    const q = (queryOverride ?? agentQuery).trim();
    const lower = q.toLowerCase();
    let matched: VideoPreset = 'timeline';
    if (/(blender|3d|建模|复刻|材质|着色器|布光|渲染|goal|模型)/.test(lower)) {
      matched = 'blender';
    } else if (/(精读|公式|代码|原理|细节|推导|deep)/.test(lower)) {
      matched = 'deep-read';
    } else if (/(导图|树|结构|脉络|脑图|mindmap)/.test(lower)) {
      matched = 'mindmap';
    }
    onChangeVideoPreset(matched);
    if (q) {
      setPromptMode('agent-gen');
      const baseSpec =
        VIDEO_PRESETS_CATALOG.find((p) => p.id === matched) ?? VIDEO_PRESETS_CATALOG[0];
      const generatedPrompt =
        lang === 'zh'
          ? `[Agent 自动判定: --preset ${matched} · 已现场合成提示词]\n目标要求: ${q}\n执行基线: ${baseSpec.promptTemplateZh}`
          : `[Agent Auto-Routed: --preset ${matched} · Synthesized Prompt]\nIntent: ${q}\nBase Contract: ${baseSpec.promptTemplateEn}`;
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1B18]/45 p-4"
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
        className="ink-box relative max-h-[88vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-[#FAF6EE] p-5 sm:p-6"
      >
        {/* Modal Header (Unified with ScaffoldModal / DeployModal / TerminalModal) */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b-[1.5px] border-dashed border-[#1C1B18]/25 pb-3.5">
          <div>
            <p className="text-[11px] font-bold tracking-wide" style={{ color: accentColor }}>
              {pluginId === 'casebook' ? t.casebookSection.eyebrow : t.videoSection.eyebrow}
            </p>
            <h2 className="mt-0.5 text-xl font-extrabold text-[#1C1B18]">{modalTitle}</h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleMount(pluginId)}
              style={isMounted ? { backgroundColor: accentColor } : undefined}
              className={`ink-box-interactive inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                isMounted
                  ? 'text-[#FFFDF8]'
                  : 'bg-[#1C1B18] text-[#FAF6EE]'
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

        {/* CASEBOOK MODAL CONTENT */}
        {pluginId === 'casebook' && (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-xl text-xs leading-relaxed text-[#5A554C]">
                {t.casebookSection.desc}
              </p>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[#5A554C]">
                  {t.colPlugins.periodLabel}:
                </span>
                {PERIODS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onChangePeriod(p)}
                    className={`rounded border px-2.5 py-1 text-xs font-bold cursor-pointer ${
                      casebookPeriod === p
                        ? 'border-[#1C1B18] bg-[#1C1B18] text-[#FAF6EE]'
                        : 'border-[#1C1B18]/25 bg-[#FFFDF8] text-[#1C1B18]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="rounded-lg border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] p-4 md:col-span-7">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-[#1C1B18]">
                    {t.casebookSection.heatmapTitle}
                  </h3>
                  <span className="font-mono text-[11px] text-[#5A554C]">
                    {PERIOD_CRON_MAP[casebookPeriod].cron}
                  </span>
                </div>
                <div className="mt-3 overflow-x-auto pb-1">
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
                              className={`h-5 w-5 rounded-[3px] border cursor-pointer ${
                                isSel
                                  ? 'border-2 border-[#D94322] scale-110'
                                  : 'border-[#1C1B18]/40'
                              }`}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border-[1.5px] border-[#1C1B18] bg-[#F4EEE1] p-4 md:col-span-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between border-b border-dashed border-[#1C1B18]/25 pb-2">
                    <span className="text-xs font-bold text-[#1C1B18]">
                      {t.casebookSection.inspectTitle}
                    </span>
                    <span className="font-mono text-xs font-bold text-[#D94322]">
                      {selectedDay.date}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded border border-[#1C1B18]/20 bg-[#FFFDF8] p-2">
                      <div className="text-[10px] text-[#5A554C]">
                        {t.casebookSection.inspectCount}
                      </div>
                      <div className="font-mono font-bold text-base text-[#1C1B18]">
                        {selectedDay.unknown ? (lang === 'zh' ? '未知' : 'Unknown') : selectedDay.videosCount}
                      </div>
                    </div>
                    <div className="rounded border border-[#1C1B18]/20 bg-[#FFFDF8] p-2">
                      <div className="text-[10px] text-[#5A554C]">
                        {t.casebookSection.inspectWindow}
                      </div>
                      <div className="font-mono font-bold text-xs text-[#1C1B18] mt-1">
                        {selectedDay.peakWindow}
                      </div>
                    </div>
                  </div>
                </div>
                <p className="mt-3 rounded border border-dashed border-[#1C1B18]/30 bg-[#FFFDF8] p-2.5 text-xs text-[#1C1B18]">
                  {lang === 'zh' ? selectedDay.noteZh : selectedDay.noteEn}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="rounded-lg border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] p-4 md:col-span-6 flex items-center gap-4">
                <svg viewBox="0 0 140 140" className="h-32 w-32 shrink-0">
                  {donutSegments.map(({ slice, d }) => (
                    <path
                      key={slice.id}
                      d={d}
                      fill={slice.color}
                      stroke="#1C1B18"
                      strokeWidth={slice.id === activeSlice.id ? 2.2 : 1.2}
                      onClick={() => setSelectedSliceId(slice.id)}
                      className="cursor-pointer"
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
                <div className="flex-1 space-y-2 text-xs">
                  <div className="flex flex-wrap gap-1">
                    {PARTITION_SLICES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedSliceId(s.id)}
                        className={`rounded border px-2 py-0.5 text-[11px] font-semibold cursor-pointer ${
                          s.id === activeSlice.id
                            ? 'border-[#1C1B18] bg-[#1C1B18] text-[#FAF6EE]'
                            : 'border-[#1C1B18]/25 bg-[#FAF6EE] text-[#1C1B18]'
                        }`}
                      >
                        {lang === 'zh' ? s.nameZh : s.nameEn}
                      </button>
                    ))}
                  </div>
                  <div className="font-mono text-[11px] text-[#1C1B18]">
                    {t.casebookSection.uniqueVideos}: <strong>{activeSlice.uniqueVideos}</strong> ·{' '}
                    {t.casebookSection.activeDays}: <strong>{activeSlice.activeDays}</strong>
                  </div>
                  <div className="text-[11px] text-[#5A554C]">
                    {(lang === 'zh' ? activeSlice.keywordsZh : activeSlice.keywordsEn).join(' · ')}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] p-4 md:col-span-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#1C1B18]">
                    {t.casebookSection.bundleTitle}
                  </span>
                  <div className="flex gap-1">
                    {(['png', 'html', 'md', 'json'] as DeliveryFormat[]).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setBundleTab(fmt)}
                        className={`rounded px-2 py-0.5 text-[11px] font-bold uppercase cursor-pointer ${
                          bundleTab === fmt
                            ? 'bg-[#D94322] text-[#FFFDF8]'
                            : 'bg-[#F4EEE1] text-[#5A554C]'
                        }`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-2.5 rounded border border-[#1C1B18]/20 bg-[#FAF6EE] p-3 text-xs text-[#1C1B18]">
                  <div className="font-bold">{t.casebookSection.bundleTabs[bundleTab]}</div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#5A554C]">
                    {bundleTab === 'png'
                      ? lang === 'zh'
                        ? '适合 Dot / 微信 / Telegram 私聊直发的票券长图，带周期总结与分区环图。'
                        : 'Ready-to-send DM ticket image with period stats and partition lens.'
                      : bundleTab === 'html'
                        ? lang === 'zh'
                          ? '单文件离线交互报告：打开本地浏览器即可点选热力格与环图扇区。'
                          : 'Self-contained offline interactive HTML for clicking heatmap cells and slices.'
                        : bundleTab === 'md'
                          ? '# 2025 Q4 刷案簿 · 覆盖 81/84 天 · 知识与工程 34%'
                          : '{"period":"季","unique_videos":332,"unknown_days":3}'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VIDEO DIGEST MODAL CONTENT: Preset Registry + Agent Prompting + Blender Goal Loop (Zero canned case studies) */}
        {pluginId === 'video-digest' && (
          <div className="mt-4 space-y-4">
            {/* Preset Selector Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#235789]">
                <span>{lang === 'zh' ? '预设方案管理' : 'Preset Registry'}</span>
                <code className="rounded border border-[#235789]/30 bg-[#FFFDF8] px-2 py-0.5 text-[11px] text-[#1C1B18]">
                  {activePresetSpec.flag}
                </code>
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-md border border-[#1C1B18]/25 bg-[#F4EEE1] p-0.5">
                {(['timeline', 'deep-read', 'mindmap', 'blender'] as VideoPreset[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onChangeVideoPreset(preset)}
                    className={`rounded px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                      videoPreset === preset
                        ? 'bg-[#235789] text-[#FFFDF8]'
                        : 'text-[#5A554C] hover:text-[#1C1B18]'
                    }`}
                  >
                    {t.videoSection.modeTabs[preset]}
                  </button>
                ))}
              </div>
            </div>

            {/* Agent Auto-Judgment & Dynamic Prompt Synthesis Bar */}
            <div className="rounded-lg border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1C1B18]">
                  <Sparkles className="h-3.5 w-3.5 text-[#235789]" />
                  <span>
                    {lang === 'zh'
                      ? 'Agent 自动判定预设 · 或现场自生成提示词'
                      : 'Agent Preset Auto-Judge & Custom Prompt Synthesis'}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => setPromptMode('preset')}
                    className={`rounded px-2 py-0.5 font-bold cursor-pointer ${
                      promptMode === 'preset'
                        ? 'bg-[#1C1B18] text-[#FAF6EE]'
                        : 'bg-[#F4EEE1] text-[#5A554C]'
                    }`}
                  >
                    {lang === 'zh' ? '使用注册预设' : 'Preset Template'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPromptMode('agent-gen')}
                    className={`rounded px-2 py-0.5 font-bold cursor-pointer ${
                      promptMode === 'agent-gen'
                        ? 'bg-[#235789] text-[#FFFDF8]'
                        : 'bg-[#F4EEE1] text-[#5A554C]'
                    }`}
                  >
                    {lang === 'zh' ? 'Agent 自生成提示词' : 'Agent-Generated'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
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
                    lang === 'zh'
                      ? '输入你的研究意图（如：用 Blender 复刻主场景并配金属材质与布光）'
                      : 'Describe your intent (e.g. Replicate 3D scene in Blender with metallic shaders)'
                  }
                  className="flex-1 min-w-[200px] rounded border border-[#1C1B18]/30 bg-[#FAF6EE] px-2.5 py-1.5 text-xs text-[#1C1B18] placeholder:text-[#8C8578] focus:border-[#235789] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleAgentAutoJudge()}
                  className="ink-box-interactive inline-flex items-center gap-1 rounded bg-[#235789] px-3 py-1.5 text-xs font-bold text-[#FFFDF8] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Cpu className="h-3.5 w-3.5" />
                  <span>{lang === 'zh' ? 'Agent 判词/生成' : 'Auto-Route'}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-[#5A554C]">
                <span className="font-semibold">{lang === 'zh' ? '快捷试判:' : 'Test intent:'}</span>
                {(
                  [
                    {
                      preset: 'blender' as VideoPreset,
                      zh: '3D 场景 Blender 复刻 + Goal 达标',
                      en: '3D Blender replication + Goal',
                    },
                    {
                      preset: 'deep-read' as VideoPreset,
                      zh: '结合屏幕代码 OCR 逐段精读',
                      en: 'Deep-read code slides via OCR',
                    },
                    {
                      preset: 'mindmap' as VideoPreset,
                      zh: '提炼概念层级与思维导图',
                      en: 'Build concept mindmap tree',
                    },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.preset}
                    type="button"
                    onClick={() => {
                      const text = lang === 'zh' ? chip.zh : chip.en;
                      setAgentQuery(text);
                      handleAgentAutoJudge(text);
                    }}
                    className="rounded border border-[#1C1B18]/20 bg-[#FAF6EE] px-2 py-0.5 font-medium text-[#1C1B18] hover:border-[#235789] hover:text-[#235789] cursor-pointer"
                  >
                    {lang === 'zh' ? chip.zh : chip.en}
                  </button>
                ))}
              </div>
            </div>

            {/* Active Preset Management & Editable Prompt Schema */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="rounded-lg border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] p-4 md:col-span-7 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-[#1C1B18]">
                    {lang === 'zh' ? activePresetSpec.nameZh : activePresetSpec.nameEn}
                  </h3>
                  {customPrompts[videoPreset] && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomPrompts((prev) => {
                          const next = { ...prev };
                          delete next[videoPreset];
                          return next;
                        });
                        setPromptMode('preset');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D94322] hover:underline cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{lang === 'zh' ? '还原预设默认词' : 'Reset prompt'}</span>
                    </button>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-[#5A554C]">
                  {lang === 'zh' ? activePresetSpec.taglineZh : activePresetSpec.taglineEn}
                </p>

                <div className="rounded border border-dashed border-[#235789]/35 bg-[#FAF6EE] p-2.5 text-[11px] text-[#1C1B18]">
                  <span className="font-bold text-[#235789]">
                    {lang === 'zh' ? 'Agent 自动判定规则：' : 'Auto-Selection Rule: '}
                  </span>
                  {lang === 'zh' ? activePresetSpec.autoRuleZh : activePresetSpec.autoRuleEn}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#1C1B18] mb-1">
                    {lang === 'zh'
                      ? '预设提示词契约（可在线微调或由 Agent 覆盖）'
                      : 'Preset Prompt Contract (editable or Agent-synthesized)'}
                  </label>
                  <textarea
                    rows={3}
                    value={displayedPrompt}
                    onChange={(e) => {
                      setPromptMode('agent-gen');
                      setCustomPrompts((prev) => ({ ...prev, [videoPreset]: e.target.value }));
                    }}
                    className="w-full rounded border border-[#1C1B18]/30 bg-[#FAF6EE] p-2 font-mono text-[11px] leading-relaxed text-[#1C1B18] focus:border-[#235789] focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-lg border-[1.5px] border-[#1C1B18] bg-[#F4EEE1] p-4 md:col-span-5 flex flex-col justify-between space-y-3">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#1C1B18]">
                    <Terminal className="h-3.5 w-3.5 text-[#235789]" />
                    <span>{lang === 'zh' ? '预设 CLI 与交付产物' : 'Preset CLI & Artifacts'}</span>
                  </div>
                  <pre className="overflow-x-auto rounded border border-[#1C1B18]/25 bg-[#FFFDF8] p-2.5 font-mono text-[10.5px] leading-relaxed text-[#1C1B18] whitespace-pre-wrap break-all">
                    {activePresetSpec.cliExample}
                  </pre>
                  <div>
                    <div className="text-[11px] font-bold text-[#5A554C] mb-1">
                      {lang === 'zh' ? '该预设稳定输出：' : 'Preset outputs:'}
                    </div>
                    <ul className="flex flex-wrap gap-1.5">
                      {(lang === 'zh' ? activePresetSpec.outputsZh : activePresetSpec.outputsEn).map(
                        (item) => (
                          <li
                            key={item}
                            className="rounded border border-[#1C1B18]/25 bg-[#FFFDF8] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#1C1B18]"
                          >
                            {item}
                          </li>
                        )
                      )}
                    </ul>
                  </div>
                </div>

                {videoPreset !== 'blender' && (
                  <button
                    type="button"
                    onClick={() => onChangeVideoPreset('blender')}
                    className="w-full rounded border-[1.5px] border-dashed border-[#235789] bg-[#FFFDF8] px-3 py-2 text-left text-[11px] font-bold text-[#235789] hover:bg-[#235789] hover:text-[#FFFDF8] transition-colors cursor-pointer"
                  >
                    {lang === 'zh'
                      ? '→ 切换到 Blender 预设：体验本地安装调用 + Goal 评判闭环'
                      : '→ Switch to Blender Preset: Local install & Goal evaluation loop'}
                  </button>
                )}
              </div>
            </div>

            {/* Dedicated Blender Preset: Local Blender Installation/Invocation + Goal Evaluation Loop */}
            {videoPreset === 'blender' && (
              <div className="rounded-lg border-[1.5px] border-[#235789] bg-[#FFFDF8] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#1C1B18]/20 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Box className="h-4 w-4 text-[#235789]" />
                    <h4 className="text-xs font-extrabold text-[#1C1B18]">
                      {lang === 'zh'
                        ? 'Blender 预设机制 · 本地安装调用 & Goal 评判推进闭环'
                        : 'Blender Preset Engine · Local Invocation & Goal Evaluation Loop'}
                    </h4>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBlenderInstalled((v) => !v)}
                      className={`rounded border px-2 py-0.5 font-mono text-[10.5px] font-bold cursor-pointer ${
                        blenderInstalled
                          ? 'border-[#1D6F42] bg-[#1D6F42]/10 text-[#1D6F42]'
                          : 'border-[#B45309] bg-[#B45309]/10 text-[#B45309]'
                      }`}
                    >
                      {blenderInstalled
                        ? lang === 'zh'
                          ? 'TOOLS["blender"] · 本地已装就绪'
                          : 'TOOLS["blender"] · Installed'
                        : lang === 'zh'
                          ? '未检测到 · 将自动本地安装 Blender'
                          : 'Missing · Auto-Install Local Blender'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-5 space-y-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#1C1B18]">
                      <Target className="h-3.5 w-3.5 text-[#D94322]" />
                      <span>{lang === 'zh' ? '设定复刻 Goal 靶标' : 'Target Replication Goal'}</span>
                    </label>
                    <input
                      type="text"
                      value={blenderGoalText}
                      onChange={(e) => setBlenderGoalText(e.target.value)}
                      className="w-full rounded border border-[#1C1B18]/30 bg-[#FAF6EE] px-2.5 py-1.5 text-xs text-[#1C1B18] focus:border-[#235789] focus:outline-none"
                    />
                    <div className="rounded border border-[#1C1B18]/20 bg-[#FAF6EE] p-2.5 font-mono text-[10.5px] leading-relaxed text-[#5A554C]">
                      <div>$ casebook.py doctor --ensure blender</div>
                      <div className="text-[#1C1B18]">
                        $ blender -b --python scene_build.py -- --goal-threshold 88
                      </div>
                    </div>
                  </div>

                  <div className="sm:col-span-7 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#1C1B18]">
                        {lang === 'zh' ? 'Goal 裁判打分与推进轮次' : 'Goal Judge Iterations'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setGoalIterIdx((i) => (i + 1) % BLENDER_GOAL_STEPS.length)}
                        className="inline-flex items-center gap-1 rounded border border-[#1C1B18] bg-[#235789] px-2.5 py-0.5 text-[11px] font-bold text-[#FFFDF8] cursor-pointer"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        <span>
                          {goalIterIdx === BLENDER_GOAL_STEPS.length - 1
                            ? lang === 'zh'
                              ? '重新演练 Goal 闭环'
                              : 'Replay Goal Loop'
                            : lang === 'zh'
                              ? '推进一步 Goal 评判'
                              : 'Advance Goal Step'}
                        </span>
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {BLENDER_GOAL_STEPS.map((step, idx) => (
                        <button
                          key={step.iter}
                          type="button"
                          onClick={() => setGoalIterIdx(idx)}
                          className={`rounded border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                            goalIterIdx === idx
                              ? step.passed
                                ? 'border-[#1D6F42] bg-[#1D6F42]/12 text-[#1C1B18]'
                                : 'border-[#235789] bg-[#235789]/10 text-[#1C1B18]'
                              : 'border-[#1C1B18]/20 bg-[#FAF6EE] text-[#5A554C]'
                          }`}
                        >
                          <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                            <span>Iter 0{step.iter}</span>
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

                    <div className="rounded border border-[#1C1B18]/25 bg-[#FAF6EE] p-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between font-mono text-[10.5px]">
                        <span className="font-bold text-[#235789]">{activeGoalStep.scriptFocus}</span>
                        <span
                          className={`font-bold ${
                            activeGoalStep.passed ? 'text-[#1D6F42]' : 'text-[#D94322]'
                          }`}
                        >
                          {activeGoalStep.passed
                            ? lang === 'zh'
                              ? 'GOAL 达标通过'
                              : 'GOAL PASSED'
                            : lang === 'zh'
                              ? '继续调优推进'
                              : 'ITERATING'}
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

            <div className="rounded-lg border border-dashed border-[#1C1B18]/25 bg-[#F4EEE1]/80 px-3.5 py-2 text-[11px] text-[#5A554C]">
              {lang === 'zh'
                ? '预设均托管在统一 CLI 脚手架内：支持 Agent 自动判定选用预设、现场自生成提示词；Blender 预设通过本地 --ensure-tool 安装调起并在 Goal 阈值内自动迭代。'
                : 'All presets run on the shared CLI scaffold: Agents can auto-pick a preset or synthesize custom prompts, while the Blender preset installs/invokes local Blender and iterates under Goal thresholds.'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
