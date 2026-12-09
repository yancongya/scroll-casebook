import { useEffect, useRef, useState } from 'react';
import { Check, Plug, X } from 'lucide-react';
import {
  DeliveryFormat,
  HeatmapDay,
  Lang,
  PARTITION_SLICES,
  PERIOD_CRON_MAP,
  PeriodPreset,
  PluginId,
  SYNTHETIC_HEATMAP,
  VIDEO_SAMPLES,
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
  const [sampleIdx, setSampleIdx] = useState<number>(0);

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
        'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), [tabindex="0"]'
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
  const sample = VIDEO_SAMPLES[sampleIdx] ?? VIDEO_SAMPLES[0];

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
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-dashed border-[#1C1B18]/25 pb-3.5">
          <div>
            <p className="text-[11px] font-bold tracking-wide text-[#D94322]">
              {pluginId === 'casebook' ? t.casebookSection.eyebrow : t.videoSection.eyebrow}
            </p>
            <h2 className="mt-0.5 text-xl font-extrabold text-[#1C1B18]">{modalTitle}</h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleMount(pluginId)}
              className={`ink-box-interactive inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                isMounted
                  ? 'bg-[#D94322] text-[#FFFDF8]'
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

        {/* VIDEO DIGEST MODAL CONTENT */}
        {pluginId === 'video-digest' && (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 font-mono text-xs font-bold text-[#235789]">
                {lang === 'zh' ? '合成样例' : 'Synthetic sample'}
                <select value={sampleIdx} onChange={e => setSampleIdx(Number(e.target.value))}
                  className="min-w-0 max-w-full rounded border border-[#235789]/35 bg-[#FFFDF8] px-2 py-1 text-xs">
                  {VIDEO_SAMPLES.map((v,i) => <option key={v.bvid} value={i}>{lang === 'zh' ? v.titleZh : v.titleEn}</option>)}
                </select>
              </label>

              <div className="flex items-center gap-1 rounded-md border border-[#1C1B18]/25 bg-[#F4EEE1] p-0.5">
                {(['timeline', 'deep-read', 'mindmap'] as VideoPreset[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onChangeVideoPreset(preset)}
                    className={`rounded px-2.5 py-1 text-xs font-semibold cursor-pointer ${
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

            <div className="rounded-lg border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] p-4">
              <div className="text-xs font-mono text-[#5A554C]">
                {lang === 'zh' ? '示例片源' : 'Demo footage'} · {sample.duration}
              </div>
              <h3 className="mt-1 text-base font-bold text-[#1C1B18]">
                {lang === 'zh' ? sample.titleZh : sample.titleEn}
              </h3>

              {videoPreset === 'timeline' && (
                <div className="study-timeline mt-4 grid grid-cols-1 gap-2">
                  {sample.timeline.map((item) => (
                    <div
                      key={item.time}
                      className="rounded border border-[#1C1B18]/25 bg-[#FAF6EE] p-3"
                    >
                      <div className="flex items-center gap-2">
                        <span className="rounded border border-[#1C1B18] bg-[#FFFDF8] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#D94322]">
                          {item.time}
                        </span>
                        <span className="text-xs font-bold text-[#1C1B18]">
                          {lang === 'zh' ? item.labelZh : item.labelEn}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-[#5A554C]">
                        {lang === 'zh' ? item.summaryZh : item.summaryEn}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {videoPreset === 'deep-read' && (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(lang === 'zh' ? sample.deepReadZh : sample.deepReadEn).map((sec) => (
                    <div
                      key={sec.heading}
                      className="rounded border border-[#1C1B18]/25 bg-[#FAF6EE] p-3"
                    >
                      <h4 className="text-xs font-bold text-[#1C1B18]">{sec.heading}</h4>
                      <ul className="mt-2 space-y-1.5 text-xs text-[#5A554C]">
                        {sec.points.map((pt, i) => (
                          <li key={i}>— {pt}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}

              {videoPreset === 'mindmap' && (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {sample.mindmapBranches.map((branch) => (
                    <div
                      key={branch.nodeZh}
                      className="rounded border border-[#1C1B18] bg-[#FAF6EE] p-3"
                    >
                      <div className="border-b border-dashed border-[#1C1B18]/30 pb-1.5 text-xs font-bold text-[#235789]">
                        {lang === 'zh' ? branch.nodeZh : branch.nodeEn}
                      </div>
                      <ul className="mt-2 space-y-1 font-mono text-[11px] text-[#1C1B18]">
                        {(lang === 'zh' ? branch.leavesZh : branch.leavesEn).map((leaf) => (
                          <li key={leaf}>├─ {leaf}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="rounded-lg border border-dashed border-[#1C1B18]/25 bg-[#F4EEE1]/80 px-3.5 py-2 text-[11px] text-[#5A554C]">
              {lang === 'zh'
                ? '实跑时优先用可获取的原片字幕；缺字幕时可接本地听写，再按需用 FFmpeg 截图、OCR 读界面。弹窗是合成演示，不会下载或分析视频。'
                : 'The live CLI prefers available source captions and can use local ASR, FFmpeg keyframes and OCR. This synthetic demo does not download or analyze a video.'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
