import { useId } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import type { Lang, PluginId } from '../data/casebookData';

const INK = '#1C1B18';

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

// Standalone vector cels: Scallion Duck IP & paper-and-ink language.
const REPORT_ART = new URL('../assets/report-scout.svg', import.meta.url).href;
const STUDY_ART = new URL('../assets/study-scout.svg', import.meta.url).href;

export function CasebookScout() {
  const uid = useId().replace(/:/g, '');
  const leekId = `card-peek-leek-${uid}`;
  return (
    <svg viewBox="0 0 248 92" className="plugin-art-svg plugin-scout-svg" aria-hidden="true">
      <defs>
        <linearGradient id={leekId} x1="160" y1="6" x2="160" y2="84" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#CEEC51" />
          <stop offset="56%" stopColor="#BFE549" />
          <stop offset="80%" stopColor="#EDF9BF" />
          <stop offset="100%" stopColor="#FFFDF8" />
        </linearGradient>
      </defs>
      <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
        {/* Far parallax layer: subtle ledger / calendar corner */}
        <g className="scout-far" strokeWidth="1.6">
          <path d="M18 46l48-6 8 40-49 9z" fill="#FFF3D8" />
          <path d="M26 57l31-4m-28 12l11-3 9 3 11-9" fill="none" stroke="#D94322" strokeWidth="1.8" />
        </g>

        {/* Hero Peek Layer: Hidden below horizon at rest, pops up on full-card hover! */}
        <g className="scout-lift">
          <g className="scout-body">
            {/* Back small 3rd green scallion leaf */}
            <path d="M190 28l18 10-12 31z" fill="#A4D140" strokeWidth="2.8" />

            {/* Exact wide two-pronged green-to-white Scallion Duck crest & peeking head */}
            <path
              d="M122 84c-1-20-5-43-10-60l24-8c4 15 6 29 7 42 3-17 6-36 12-52l42 6c-4 22-8 42-10 61 1 4 2 7 2 11z"
              fill={`url(#${leekId})`}
              strokeWidth="3.2"
            />
            {/* Olive inner frond fold strip on left prong */}
            <path d="M124 21l6-2c3 14 5 27 6 39l-6 1c-2-13-4-25-6-38z" fill="#80A82E" opacity=".34" stroke="none" />

            {/* Rosy oval blush cheeks */}
            <ellipse cx="131" cy="76" rx="6.2" ry="3.4" fill="#FF89AA" stroke="none" opacity=".92" />
            <ellipse cx="179" cy="76" rx="6.2" ry="3.4" fill="#FF89AA" stroke="none" opacity=".92" />

            {/* Slanted determined brows */}
            <path d="M138 61l10 4.5m24-4.5-10 4.5" fill="none" strokeWidth="2.6" />

            {/* Pure solid black tilted oval eyes (no white dots, matching sticker!) */}
            <g className="scout-pupils" fill={INK} stroke="none">
              <ellipse cx="144" cy="69" rx="4.4" ry="2.9" transform="rotate(-17 144 69)" />
              <ellipse cx="168" cy="69" rx="4.4" ry="2.9" transform="rotate(17 168 69)" />
            </g>

            {/* Plump yellow dome bill + right cheek crease peeking above bottom ledge */}
            <path d="M142 84c1-13 26-13 27 0z" fill="#FFE05B" strokeWidth="2.8" />
            <path d="M169 73c6 3 7 9 2 12" fill="none" strokeWidth="2.4" />
          </g>
        </g>

        {/* Mid parallax layer: bold "盯——" overlapping left prong & sweeping across stalks */}
        <g className="scout-mid scout-stare">
          <path
            d="M90 38h11v24H90z M90 46h11 M90 54h11 M105 40h15 M113 40v23l-4-2"
            fill="none"
            stroke={INK}
            strokeWidth="3.2"
          />
          <path
            className="scout-stare-dash"
            d="M126 49c24-1 58-1 88 3"
            fill="none"
            stroke={INK}
            strokeWidth="4"
          />
        </g>

        {/* Bottom horizon peek ledge */}
        <line x1="90" y1="84" x2="218" y2="84" stroke={INK} strokeWidth="2.8" />

        {/* Near parallax spark */}
        <g className="scout-near" fill="none" stroke="#D94322" strokeWidth="1.9">
          <path d="M210 24l9-4m-4 11l11-1" />
        </g>
      </g>
    </svg>
  );
}

export function OriginalPluginScene({ report }: { report: boolean }) {
  return (
    <img
      className="plugin-original-img"
      src={report ? REPORT_ART : STUDY_ART}
      alt={
        report
          ? '刷案簿工作流：CLI 只读采样、热力日历与每日趋势核验'
          : '视频总结工作流：胶片关键帧对齐、字幕切片与结构化笔记'
      }
    />
  );
}

const MOSAIC = Array.from({ length: 24 }, (_, i) => ({
  x: 12 + (i % 6) * 20,
  y: 16 + Math.floor(i / 6) * 16,
  tint: ['#D2E0EA', '#A9C4D7', '#E9BC91', '#7093B6'][(i * 11 + Math.floor(i / 6)) % 4],
  beat: (i % 6) * 55 + (i % 4) * 32,
}));

export function StudyCardScanOverlay() {
  return (
    <div aria-hidden="true" className="study-card-scan pointer-events-none absolute inset-0 z-0 overflow-hidden">
      {/* Subtle full-card drafting scan corner reticles */}
      <span className="study-scan-reticle absolute left-1.5 top-1.5 h-3 w-3 border-l-2 border-t-2 border-[#235789]" />
      <span className="study-scan-reticle absolute right-1.5 top-1.5 h-3 w-3 border-r-2 border-t-2 border-[#235789]" />
      <span className="study-scan-reticle absolute bottom-1.5 left-1.5 h-3 w-3 border-b-2 border-l-2 border-[#235789]" />
      <span className="study-scan-reticle absolute bottom-1.5 right-1.5 h-3 w-3 border-b-2 border-r-2 border-[#235789]" />
      {/* Full-card sweeping Cobalt scan beam */}
      <div className="study-full-beam absolute inset-y-0 left-0 w-10">
        <div className="h-full w-full bg-gradient-to-r from-transparent via-[#235789]/18 to-transparent" />
        <div className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-[#235789]/80" />
      </div>
    </div>
  );
}

export function StudyScanner() {
  const uid = useId().replace(/:/g, '');
  const leekId = `study-card-leek-${uid}`;
  return (
    <svg viewBox="0 0 256 96" className="plugin-art-svg study-scanner" aria-hidden="true">
      <defs>
        <linearGradient id={leekId} x1="194" y1="4" x2="194" y2="80" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#CEEC51" />
          <stop offset="54%" stopColor="#BFE549" />
          <stop offset="78%" stopColor="#EDF9BF" />
          <stop offset="100%" stopColor="#FFFDF8" />
        </linearGradient>
      </defs>

      {/* Quiet dashed storyboard frame visible at rest */}
      <g className="scout-far">
        <path
          d="M8 12h128v68H8z"
          fill="#FFFDF8"
          fillOpacity=".65"
          stroke="#235789"
          strokeWidth="1.3"
          strokeDasharray="4 3"
        />
        <path
          d="M14 17h10m-10 0v8m116-8h-10m10 0v8M14 75h10m-10 0v-8m116 8h-10m10 0v-8"
          fill="none"
          stroke="#477BA4"
          strokeWidth="1.3"
        />
      </g>

      {/* Stop-motion mosaic keyframes */}
      <g className="study-squares" shapeRendering="crispEdges">
        {MOSAIC.map(({ x, y, tint, beat }, i) => (
          <rect
            key={i}
            className="study-pixel"
            style={{ '--pixel-delay': beat + 'ms' } as CSSProperties}
            x={x}
            y={y}
            width="16"
            height="12"
            rx="1.5"
            fill={tint}
          />
        ))}
      </g>

      {/* Storyboard scan beam (syncs with full-card scan sweep!) */}
      <g className="study-scan-beam" fill="none">
        <path d="M12 13v66" stroke="#477BA4" strokeWidth="7" opacity=".25" />
        <path d="M12 13v66" stroke="#235789" strokeWidth="1.8" />
      </g>

      {/* Structured slice output card */}
      <g className="scout-mid study-output">
        <path d="M16 27h44v36H16z" fill="#ADC9DA" stroke={INK} strokeWidth="1.5" />
        <path d="M33 37l13 8-13 8z" fill="#FFF8E8" stroke={INK} strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M64 45h14m-4-4 4 4-4 4" fill="none" stroke="#D94322" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M82 27h46v36H82z" fill="#FFF6DF" stroke={INK} strokeWidth="1.5" />
        <path d="M89 38h29m-29 8h31m-31 8h20" fill="none" stroke="#235789" strokeWidth="1.5" strokeLinecap="round" />
      </g>

      {/* Large, unmistakable Thinking Scallion Duck IP (exact 2-prong leek-bulb proportions, NO scarf, 🤔 wing under chin!) */}
      <g className="study-duck-think" stroke={INK} strokeLinecap="round" strokeLinejoin="round">
        <g className="study-duck-bob" transform="rotate(-4 192 66)">
          {/* Small 3rd back scallion leaf */}
          <path d="M214 27l12 6-9 22z" fill="#A4D140" strokeWidth="2.4" />

          {/* Exact wide two-pronged green-to-white Scallion Duck body (NO scarf!) */}
          <path
            d="M164 69c-2-19-6-40-10-55l20-6c3 13 5 25 6 36 3-16 6-33 12-48l34 6c-4 19-8 37-10 55 3 10 4 19 1 25-6 5-16 7-28 7-13 0-22-3-26-9-1-4 0-8 1-11z"
            fill={`url(#${leekId})`}
            strokeWidth="2.8"
          />
          {/* Olive inner frond fold strip inside left prong */}
          <path d="M160 15l5-1.6c3 11 4 21 5 31l-5 1c-2-10-3-20-5-30.4z" fill="#80A82E" opacity=".34" stroke="none" />

          {/* Pastel pink cheeks */}
          <ellipse cx="171" cy="67" rx="5.2" ry="2.8" fill="#FF89AA" stroke="none" opacity=".92" />
          <ellipse cx="209" cy="67" rx="5.2" ry="2.8" fill="#FF89AA" stroke="none" opacity=".92" />

          {/* Asymmetric 🤔 thinking brows (left slanted down, right arched high) */}
          <path d="M176 53l8 3" fill="none" strokeWidth="2.4" />
          <path d="M196 51c4-4 8-4 11-1" fill="none" strokeWidth="2.4" />

          {/* Pure solid black tilted oval eyes (no white dots, matching sticker!) */}
          <g className="scout-pupils" fill={INK} stroke="none">
            <ellipse cx="181" cy="60" rx="3.8" ry="2.5" transform="rotate(-14 181 60)" />
            <ellipse cx="201" cy="59.5" rx="3.8" ry="2.5" transform="rotate(11 201 59.5)" />
          </g>

          {/* Plump yellow dome bill + right cheek crease */}
          <path d="M181 70c1-9 19-9 20 0 0 5-20 5-20 0z" fill="#FFE05B" strokeWidth="2.4" />
          <path d="M202 63c4 2 4 7 1 9" fill="none" strokeWidth="2" />

          {/* ICONIC 🤔 POSE: Plump white duck wing curved cleanly up to cup directly under the yellow chin/bill */}
          <path
            d="M164 87c-6-5-6-13 2-15 6-2 13 1 22 1 4 0 6 3 5 6-2 3-7 4-14 2-4-1-7 0-7 4"
            fill="#FFFDF8"
            strokeWidth="2.5"
          />
          <path d="M184 75c3 0 5 1 6 2.5" fill="none" strokeWidth="1.7" />
        </g>

        {/* Cel-animated thought cloud & "?" spark */}
        <g className="study-thought-spark">
          <circle cx="222" cy="36" r="2.1" fill="#FFFDF8" strokeWidth="1.5" />
          <circle cx="227" cy="29" r="3" fill="#FFFDF8" strokeWidth="1.5" />
          <path
            d="M229 20c-5 0-8-6-4-9 2-5 10-6 14-1 5-2 11 3 8 9 3 4-2 10-8 8-4 2-9 0-10-7z"
            fill="#FFF8E3"
            strokeWidth="1.8"
          />
          <path d="M236 12c0-3 4-3 4 0 1 2-2 3-2 5" fill="none" stroke="#D94322" strokeWidth="2" />
          <circle cx="238" cy="20" r="1.1" fill="#D94322" stroke="none" />
        </g>
      </g>

      {/* Bottom timeline progress rail */}
      <g className="scout-near">
        <path d="M8 88h240" stroke="#93ABC0" strokeWidth="1.6" strokeLinecap="round" />
        <path
          className="study-progress"
          d="M8 88h240"
          pathLength="1"
          stroke="#D94322"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

export function PluginCardPreview({ id, lang }: { id: PluginId; lang: Lang }) {
  const report = id === 'casebook';
  return (
    <div
      aria-hidden="true"
      className="plugin-card-preview"
      data-plugin-art={report ? 'report' : 'study'}
    >
      <span className="plugin-card-caption">
        {report
          ? lang === 'zh'
            ? '悬停盯梢 · 我会一直视奸你，直到永远'
            : 'HOVER · WATCHING YOU FOREVER'
          : lang === 'zh'
            ? '悬停扫描 · 收藏夹吃灰终结者'
            : 'HOVER · WATCH-LATER TERMINATOR'}
      </span>
      {report ? <CasebookScout /> : <StudyScanner />}
    </div>
  );
}

export function PluginFeatureHero({ id, lang }: { id: PluginId; lang: Lang }) {
  const report = id === 'casebook';
  const title = report
    ? lang === 'zh'
      ? '「我会一直视奸你，直到永远。」'
      : '“I will keep watching you. Forever.”'
    : lang === 'zh'
      ? '不写死套路：预设化管线、Agent 自判词，还能调 Blender 闭环复刻。'
      : 'Managed presets, Agent prompt synthesis & local Blender Goal replication.';
  const description = report
    ? lang === 'zh'
      ? '放心，只视奸本人，绝不窥探别人。白天嘴硬说「就刷五分钟」，晚上 CLI 只读采证、Cron 错峰递案卷，按日/周/月/季/年画成可点选热力与分区图表——没采到的天数老实标「未知」，绝不拿 0 充数。'
      : 'Relax—self-audit only. Swore “just five minutes”? Read-only CLI snapshots and staggered Cron file heatmaps and partition charts across 5 report periods; missing days honestly stay “Unknown,” never padded with zero.'
    : lang === 'zh'
      ? '把「怎么拆视频」做成可管理的预设体系：既支持 Agent 根据问题自动判定最匹配预设，也允许 Agent 现场自生成定制提示词；切换到 Blender 预设时，可设置目标（Goal）并在本地安装调起 Blender 无头复刻，再经由 Goal 评判机制逐轮打分推进。'
      : 'Video extraction as a managed preset system: Agents can auto-route to the right preset or synthesize custom prompts on the fly. Switch to the Blender preset to set a replication Goal, install & invoke local Blender, and iterate via scored Goal checks.';
  const tags = report
    ? lang === 'zh'
      ? ['五种周期', '24h Cron 托管', '一次出四份']
      : ['5 periods', '24h Cron', '4-format bundle']
    : lang === 'zh'
      ? ['预设化管理', 'Agent 自动判词/自生词', 'Blender 本地调用 + Goal 推进']
      : ['Preset Registry', 'Agent Auto-Prompt', 'Local Blender + Goal Loop'];

  return (
    <section className="plugin-feature-hero" data-plugin-art={report ? 'report' : 'study'}>
      <div className="plugin-feature-illustration">
        <OriginalPluginScene report={report} />
      </div>
      <div className="plugin-feature-copy">
        <p className="plugin-feature-kicker">
          <span>{report ? '01' : '02'}</span>
          {report ? 'SCROLL CASEBOOK / REPORT' : 'SCROLL CASEBOOK / STUDY'}
        </p>
        <h3>{title}</h3>
        <p>{description}</p>
        <ul>
          {tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
