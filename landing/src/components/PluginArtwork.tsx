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

// Redrawn into separate layers from the existing report mascot: ochre goggles,
// blue CRT shell and orange field jacket. No clipped or flattened raster eyes.
export function CasebookScout() {
  return (
    <svg viewBox="0 0 280 116" className="plugin-art-svg" aria-hidden="true">
      <g className="scout-far" fill="none" stroke="#7397BA" strokeWidth="1.3" strokeLinecap="round">
        <path d="M12 86 Q38 34 97 47 M174 36 Q219 19 267 56" strokeDasharray="3 6" />
        <path d="M33 31v12m-6-6h12M243 22v14m-7-7h14" />
        <path d="M52 75l6-9 6 9-6 9zm164-23 5-6 5 6-5 6z" fill="#F2BA52" stroke="none" />
        <path d="M12 106Q135 95 268 106" opacity=".58" />
      </g>
      <g className="scout-mid">
        <path d="M22 59L80 53L91 100L32 105Z" fill="#FCE9BF" stroke={INK} strokeWidth="1.6" />
        <path d="M34 84l11-9 12 4 15-15M34 92l36-5" fill="none" stroke="#DC684B" strokeWidth="2" />
        <path d="M199 63l46-14 15 41-49 14z" fill="#D8E7F0" stroke={INK} strokeWidth="1.6" />
        <path d="M215 88l-2-9m11 6-5-14m14 11-5-16m14 12-7-21" stroke="#477BA4" strokeWidth="4" />
      </g>
      <g className="scout-lift">
        <g className="scout-body">
          <path d="M104 114l6-19q10-16 34-15 26-2 38 34" fill="#EB8B51" stroke={INK} strokeWidth="2" />
          <path d="M131 88l11 12 14-12-4 14-11 5-10-6z" fill="#F4C55D" stroke={INK} strokeWidth="1.25" />
          <path d="M101 58q-5-2-4 8l3 13q1 6 7 4m70-25q9-5 10 4l-2 14q-2 6-8 6" fill="#5298C9" stroke={INK} strokeWidth="1.8" />
          <rect x="102" y="40" width="80" height="49" rx="19" fill="#5298C9" stroke={INK} strokeWidth="2.1" />
          <rect x="109" y="46" width="64" height="36" rx="14" fill="#FFF4D9" stroke={INK} strokeWidth="1.6" />
          <path d="M119 56q6-5 12-3m17 0q6-3 12 2" fill="none" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
          <ellipse cx="126" cy="63" rx="7" ry="8" fill="#FFFDF8" /><ellipse cx="154" cy="63" rx="7" ry="8" fill="#FFFDF8" />
          <g className="scout-pupils" fill={INK}>
            <ellipse cx="126" cy="63" rx="3.15" ry="4.2" /><ellipse cx="154" cy="63" rx="3.15" ry="4.2" />
          </g>
          <g fill="#E88779"><ellipse cx="119" cy="72" rx="4" ry="2.4" /><ellipse cx="161" cy="72" rx="4" ry="2.4" /></g>
          <path d="M135 71q6 5 11 0" fill="none" stroke="#B24C34" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M105 45q4-19 16-24 19-8 34-1 17 5 22 23z" fill="#EBA254" stroke={INK} strokeWidth="2" />
          <path d="M100 44q36-13 81-1l5 8q-43-11-90 0z" fill="#F1BC64" stroke={INK} strokeWidth="2" />
          <path d="M118 32q20-8 44 0" fill="none" stroke={INK} strokeWidth="3.8" />
          <g fill="#8FC9DA" stroke={INK} strokeWidth="1.7">
            <ellipse cx="128" cy="29" rx="10" ry="6" transform="rotate(-9 128 29)" />
            <ellipse cx="154" cy="29" rx="10" ry="6" transform="rotate(8 154 29)" />
          </g>
          <path d="M124 28l5-2m22 2 5-1" stroke="#FFF8E8" strokeWidth="1.7" strokeLinecap="round" />
        </g>
      </g>
      <g className="scout-near">
        <path d="M14 112q48-11 103-3m51 0q51-10 97-7" fill="none" stroke="#D76A4D" strokeWidth="1.7" strokeLinecap="round" strokeDasharray="4 4" />
        <g transform="translate(183 68) rotate(19)" fill="#C6E1E8" stroke={INK} strokeWidth="2">
          <circle cx="10" cy="12" r="11" /><path d="M9 23v12" stroke="#BA653D" strokeWidth="4" strokeLinecap="round" />
          <path d="M4 12q0-5 6-6" fill="none" stroke="#FFFDF8" strokeLinecap="round" />
        </g>
      </g>
    </svg>
  );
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
  return <section className="plugin-feature-hero" data-plugin-art={report ? 'report' : 'study'} onPointerMove={report ? moveScout : undefined} onPointerLeave={report ? resetScout : undefined}>
    <div className="plugin-feature-copy">
      <p className="plugin-feature-kicker">{report ? '01 / CASE FILE' : '02 / FRAME LAB'}</p>
      <h3>{title}</h3>
      <p>{description}</p>
      <ul>{tags.map(tag => <li key={tag}>{tag}</li>)}</ul>
    </div>
    <div className="plugin-feature-illustration">{report ? <CasebookScout /> : <StudyScanner />}</div>
  </section>;
}
