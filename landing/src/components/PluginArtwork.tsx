import { useId } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import type { Lang, PluginId } from '../data/casebookData';

const INK = '#233658';

export function moveScout(e: PointerEvent<HTMLElement>) {
  if (e.pointerType === 'touch' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = e.currentTarget.getBoundingClientRect();
  const x = Math.max(-1, Math.min(1, (e.clientX - box.left) / (box.width / 2) - 1));
  const y = Math.max(-1, Math.min(1, (e.clientY - box.top) / (box.height / 2) - 1));
  e.currentTarget.style.setProperty('--scout-x', String(x));
  e.currentTarget.style.setProperty('--scout-y', String(y));
}

export function resetScout(e: PointerEvent<HTMLElement>) {
  e.currentTarget.style.removeProperty('--scout-x');
  e.currentTarget.style.removeProperty('--scout-y');
}

// New themed illustrations based on the canonical report mascot reference.
const REPORT_ART = new URL('../assets/report-scout.webp', import.meta.url).href;
const STUDY_ART = new URL('../assets/study-scout.webp', import.meta.url).href;

export function CasebookScout() {
  const eyeClipId = useId();
  return <svg viewBox="170 200 670 540" className="plugin-art-svg plugin-scout-svg" aria-hidden="true">
    <defs>
      <clipPath id={eyeClipId}>
        <path d="M344 471 Q416 444 473 464 L484 526 L347 529 Z M534 427 Q591 412 646 427 L653 489 L530 487 Z"/>
      </clipPath>
    </defs>
    <g className="scout-far" fill="#5e9bc8"><ellipse cx="280" cy="641" rx="100" ry="14" opacity=".16" /></g>
    <g className="scout-mid" fill="#f5bf48"><path d="M750 368l10 22 22 10-22 10-10 22-10-22-22-10 22-10z" /></g>
    <g className="scout-lift">
      <g className="scout-body">
        <image href={REPORT_ART} width="1122" height="1402" />
        <g className="scout-tracking">
          <path d="M344 471 Q416 444 473 464 L484 526 L347 529 Z M534 427 Q591 412 646 427 L653 489 L530 487 Z" fill="#FCEBCC"/>
          <g className="scout-pupils">
            <image href={REPORT_ART} width="1122" height="1402" clipPath={`url(#${eyeClipId})`} />
          </g>
        </g>
      </g>
    </g>
    <g className="scout-near" fill="none" stroke="#dd719f" strokeWidth="4"><path d="M685 669q61-22 111-9" strokeDasharray="6 10" /></g>
  </svg>;
}

export function OriginalPluginScene({ report }: { report: boolean }) {
  return <img className="plugin-original-img" src={report ? REPORT_ART : STUDY_ART}
    alt={report ? '刷案簿探员用放大镜查看报告图表，旁边是日历和案卷' : '刷案簿探员在看片台核对胶片，把关键帧整理成笔记'} />;
}

const MOSAIC = Array.from({ length: 40 }, (_, i) => ({
  x: 34 + (i % 10) * 20,
  y: 22 + Math.floor(i / 10) * 18,
  tint: ['#D2E0EA', '#A9C4D7', '#E9BC91', '#7093B6'][(i * 11 + Math.floor(i / 10)) % 4],
  beat: (i % 10) * 34 + (i % 4) * 22,
}));

export function StudyScanner() {
  return (
    <svg viewBox="0 0 280 116" className="plugin-art-svg study-scanner" aria-hidden="true">
      <path d="M21 16h238v84H21z" fill="#F9F7ED" stroke={INK} strokeWidth="1.5" />
      <path d="M26 21h15m-15 0v10m228-10h-15m15 0v10M26 95h15m-15 0V85m228 10h-15m15 0V85" fill="none" stroke="#477BA4" strokeWidth="1.35" />
      <g className="study-squares" shapeRendering="crispEdges">
        {MOSAIC.map(({ x,y,tint,beat },i) => <rect key={i} className="study-pixel" style={{ '--pixel-delay': beat + 'ms' } as CSSProperties} x={x} y={y} width="17" height="15" fill={tint} />)}
      </g>
      <g className="study-scan-beam" fill="none">
        <path d="M28 17v80" stroke="#477BA4" strokeWidth="7" opacity=".22" />
        <path d="M28 17v80" stroke="#235789" strokeWidth="1.5" />
      </g>
      <g className="study-output">
        <path d="M48 37h76v44H48z" fill="#ADC9DA" stroke={INK} strokeWidth="1.6" />
        <path d="M79 49l17 10-17 10z" fill="#FFF8E8" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M127 61h21m-5-5 5 5-5 5" fill="none" stroke="#CC623D" strokeWidth="1.9" />
        <path d="M156 37h66v44h-66z" fill="#FFF6DF" stroke={INK} strokeWidth="1.6" />
        <path d="M165 50h43m-43 9h47m-47 9h31M167 33v9m17-9v9m17-9v9" fill="none" stroke="#477BA4" strokeWidth="1.5" strokeLinecap="round" />
      </g>
      <path d="M20 107h240" stroke="#93ABC0" strokeWidth="1.5" />
      <path className="study-progress" d="M20 107h240" pathLength="1" stroke="#C86A46" strokeWidth="2.5" />
    </svg>
  );
}

export function PluginCardPreview({ id, lang }: { id: PluginId; lang: Lang }) {
  const report = id === 'casebook';
  return <div aria-hidden="true" className="plugin-card-preview" data-plugin-art={report ? 'report' : 'study'}>
    <span className="plugin-card-caption">{report ? (lang === 'zh' ? '探员值班中' : 'SCOUT ON DUTY') : (lang === 'zh' ? '切片工作台' : 'FRAME LAB')}</span>
    {report ? <CasebookScout /> : <StudyScanner />}
  </div>;
}

export function PluginFeatureHero({ id, lang }: { id: PluginId; lang: Lang }) {
  const report = id === 'casebook';
  const title = report
    ? (lang === 'zh' ? '把「再刷五分钟」画成图。' : 'Turn “five more minutes” into charts.')
    : (lang === 'zh' ? '暂停。别只收藏，学会再走。' : 'Pause. Don’t just save it. Learn it.');
  const description = report
    ? (lang === 'zh' ? '探员只查自己的案：按日、周、月、季、年整理观看留痕，看节奏、看分区，也把数据缺口明白写出来。' : 'Investigate your own watch history: spot viewing rhythms, categories and data gaps across five report periods.')
    : (lang === 'zh' ? '拆开一条教程：对齐字幕、关键帧与时间戳，讲清作者说了什么、怎么做、回原片哪里看。' : 'Align captions, keyframes and timestamps to explain what the tutorial says, how to follow it, and where to revisit it.');
  const tags = report ? (lang === 'zh' ? ['五种周期', '云端定时', '四种导出'] : ['5 periods','Scheduled','4 formats'])
    : (lang === 'zh' ? ['时间戳证据','按场景选择组织方式','MD / HTML / 长图'] : ['Timestamped evidence','Adaptable notes','MD / HTML / long image']);
  return <section className="plugin-feature-hero" data-plugin-art={report ? 'report' : 'study'}>
    <p className="plugin-feature-kicker"><span>{report ? '01' : '02'}</span>{report ? 'SCROLL CASEBOOK / REPORT' : 'SCROLL CASEBOOK / STUDY'}</p>
    <div className="plugin-feature-illustration"><OriginalPluginScene report={report} /></div>
    <div className="plugin-feature-copy">
      <h3>{title}</h3>
      <p>{description}</p>
      <ul>{tags.map(tag => <li key={tag}>{tag}</li>)}</ul>
    </div>
  </section>;
}
