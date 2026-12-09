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

// Standalone vector cels: same scout and paper-and-ink language as the landing page.
const REPORT_ART = new URL('../assets/report-scout.svg', import.meta.url).href;
const STUDY_ART = new URL('../assets/study-scout.svg', import.meta.url).href;

export function CasebookScout() {
  return <svg viewBox="0 0 230 133" className="plugin-art-svg plugin-scout-svg" aria-hidden="true">
    <g stroke="#292928" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <g className="scout-far"><path d="M37 75l44-8 9 43-46 12z" fill="#ead0a0" /><path d="M43 84l35-7m-29 18 12-3m4-1 10-2" fill="none" stroke="#a07c4c" strokeWidth="1.5" /></g>
      <g className="scout-mid"><path d="M171 61l4 8 9 3-9 3-4 8-3-8-8-3 8-3z" fill="#dfaa52" /></g>
      <g className="scout-lift"><g className="scout-body">
        <path d="M99 112l-9 22h55l-7-24z" fill="#d85a3e"/>
        <path d="M106 108l8 15 6-7 8 5 2-12z" fill="#edbe62" />
        <path d="M102 73l-7-17m38 15 9-17" fill="none" strokeWidth="3.8" />
        <circle cx="93" cy="54" r="4.8" fill="#6389a9" /><circle cx="144" cy="53" r="4.8" fill="#6389a9" />
        <path d="M97 71q19-8 41-2 10 3 10 14l-1 17q-1 11-13 12l-32 1q-12-1-12-12l-1-16q0-11 8-14z" fill="#628db3" />
        <path d="M102 78q15-6 32-3 8 1 8 11l-1 11q-1 9-10 9l-26 1q-9-1-9-9v-10q0-8 6-10z" fill="#fff1d4" />
        <g className="scout-pupils" fill="#292928" stroke="none"><ellipse cx="110" cy="91" rx="2.5" ry="3.6"/><ellipse cx="128" cy="90" rx="2.5" ry="3.6"/></g>
        <path d="M114 97q4 5 9 0" fill="none" strokeWidth="1.7" />
        <path d="M86 76q-3-3 7-8 3-14 23-14 14-2 24 11 12 3 14 9-1 5-12 1-24-12-48 1-6 3-8 0z" fill="#dfa449"/>
        <ellipse cx="108" cy="63" rx="6.5" ry="3.7" fill="#92bfc0" strokeWidth="1.6"/><ellipse cx="125" cy="61" rx="6.5" ry="3.7" fill="#92bfc0" strokeWidth="1.6"/>
      </g></g>
      <g className="scout-near" fill="none" stroke="#b35036" strokeWidth="1.8"><path d="M154 108l9-6m-3 13 12-2" /></g>
    </g>
  </svg>;
}

export function OriginalPluginScene({ report }: { report: boolean }) {
  return <img className="plugin-original-img" src={report ? REPORT_ART : STUDY_ART}
    alt={report ? '刷案簿探员用放大镜查看报告图表，旁边是日历和案卷' : '刷案簿探员对照胶片，把关键帧写进笔记'} />;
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
