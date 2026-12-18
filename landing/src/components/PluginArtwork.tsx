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
const GITHUB_ART = new URL('../assets/github-scout.svg', import.meta.url).href;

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

export function OriginalPluginScene({ id }: { id: PluginId }) {
  const src =
    id === 'casebook' ? REPORT_ART : id === 'video-digest' ? STUDY_ART : GITHUB_ART;
  const alt =
    id === 'casebook'
      ? 'B站日报工作流：B站 CLI 只读采样、热力日历与每日趋势核验'
      : id === 'video-digest'
        ? '视频总结工作流：胶片关键帧对齐、字幕切片与结构化笔记'
        : 'GitHub 日报工作流：PR 待办分拣、52 周贡献热力与Feed 关注动态';
  return <img className="plugin-original-img" src={src} alt={alt} />;
}

const MOSAIC = Array.from({ length: 24 }, (_, i) => ({
  x: 12 + (i % 6) * 20,
  y: 16 + Math.floor(i / 6) * 16,
  tint: ['#D2E0EA', '#A9C4D7', '#E9BC91', '#7093B6'][(i * 11 + Math.floor(i / 6)) % 4],
  beat: (i % 6) * 55 + (i % 4) * 32,
}));

const MINI_STUDY_MOSAIC = Array.from({ length: 12 }, (_, i) => ({
  x: 7 + (i % 4) * 11,
  y: 9 + Math.floor(i / 4) * 9,
  tint: ['#D2E0EA', '#A9C4D7', '#E9BC91', '#7093B6'][(i * 7 + Math.floor(i / 4)) % 4],
  beat: (i % 4) * 65 + Math.floor(i / 4) * 45,
}));

export function MiniCasebookScout({
  orientation = 'horizontal',
}: {
  orientation?: 'horizontal' | 'vertical';
}) {
  const uid = useId().replace(/:/g, '');
  const leekId = `usb-mini-leek-${uid}`;
  const isVert = orientation === 'vertical';
  return (
    <div
      aria-hidden="true"
      data-usb-hover-art="casebook"
      className={`pointer-events-none absolute z-0 overflow-hidden ${
        isVert
          ? 'inset-x-0.5 bottom-0 h-[56px]'
          : 'bottom-0 right-[22px] h-[34px] w-[74px]'
      }`}
    >
      <svg
        viewBox="0 0 112 64"
        className="h-full w-full overflow-visible"
        preserveAspectRatio="xMidYMax meet"
      >
        <defs>
          <linearGradient id={leekId} x1="74" y1="6" x2="74" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#CEEC51" />
            <stop offset="56%" stopColor="#BFE549" />
            <stop offset="82%" stopColor="#EDF9BF" />
            <stop offset="100%" stopColor="#FFFDF8" />
          </linearGradient>
        </defs>
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <g className="usb-scout-lift scout-lift">
            <g className="scout-body">
              {/* Back small 3rd green scallion leaf */}
              <path d="M90 19l11 6-7 19z" fill="#A4D140" strokeWidth="2.2" />

              {/* Signature two-pronged green-to-white Scallion Duck crest */}
              <path
                d="M48 58c-1-13-3-28-6-39l15-5c2 9 4 19 4 27 2-11 4-23 8-33l26 4c-3 14-5 27-6 39 1 3 1 5 1 7z"
                fill={`url(#${leekId})`}
                strokeWidth="2.4"
              />
              <path d="M49 16l4-1.5c2 9 3 17 4 25l-4 .8c-1.5-8-3-16-4-24.3z" fill="#80A82E" opacity=".34" stroke="none" />

              {/* Rosy cheeks */}
              <ellipse cx="55" cy="52" rx="4.2" ry="2.2" fill="#FF89AA" stroke="none" opacity=".92" />
              <ellipse cx="86" cy="52" rx="4.2" ry="2.2" fill="#FF89AA" stroke="none" opacity=".92" />

              {/* Determined brows */}
              <path d="M59 42l6.5 3m15-3-6.5 3" fill="none" strokeWidth="2.1" />

              {/* Cursor-following black tilted oval eyes */}
              <g className="scout-pupils" fill={INK} stroke="none">
                <ellipse cx="63" cy="47.5" rx="3.1" ry="2.1" transform="rotate(-17 63 47.5)" />
                <ellipse cx="78.5" cy="47.5" rx="3.1" ry="2.1" transform="rotate(17 78.5 47.5)" />
              </g>

              {/* Plump yellow dome bill */}
              <path d="M62 58c.8-8.5 16.5-8.5 17.5 0z" fill="#FFE05B" strokeWidth="2.2" />
            </g>

            {/* Mini "盯" stare glyph & spark */}
            <g className="scout-mid scout-stare">
              <path
                d="M16 24h7.5v16H16z M16 29.5h7.5 M16 35h7.5 M26 25.5h10.5 M31.5 25.5v15l-2.5-1.5"
                fill="none"
                stroke={INK}
                strokeWidth="2.3"
              />
              <path
                className="scout-stare-dash"
                d="M39 32c9-.5 18-.5 28 1.5"
                fill="none"
                stroke={INK}
                strokeWidth="2.4"
              />
            </g>
            <g className="scout-near" fill="none" stroke="#D94322" strokeWidth="1.8">
              <path d="M99 13l6-3m-3 7.5l7.5-.5" />
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}

export function StudyCardScanOverlay({ compact = false }: { compact?: boolean }) {
  return (
    <div
      aria-hidden="true"
      data-usb-scan-overlay={compact ? 'compact' : 'full'}
      className="study-card-scan pointer-events-none absolute inset-0 z-0 overflow-hidden"
    >
      {/* Subtle full-module drafting scan corner reticles */}
      <span
        className={`study-scan-reticle absolute left-1 top-1 border-l-2 border-t-2 border-[#235789] ${
          compact ? 'h-2 w-2' : 'left-1.5 top-1.5 h-3 w-3'
        }`}
      />
      <span
        className={`study-scan-reticle absolute right-1 top-1 border-r-2 border-t-2 border-[#235789] ${
          compact ? 'h-2 w-2' : 'right-1.5 top-1.5 h-3 w-3'
        }`}
      />
      <span
        className={`study-scan-reticle absolute bottom-1 left-1 border-b-2 border-l-2 border-[#235789] ${
          compact ? 'h-2 w-2' : 'bottom-1.5 left-1.5 h-3 w-3'
        }`}
      />
      <span
        className={`study-scan-reticle absolute bottom-1 right-1 border-b-2 border-r-2 border-[#235789] ${
          compact ? 'h-2 w-2' : 'bottom-1.5 right-1.5 h-3 w-3'
        }`}
      />
      {/* Full-card / full-dongle sweeping Cobalt scan beam */}
      <div
        className={`${
          compact ? 'usb-compact-full-beam w-7' : 'study-full-beam w-10'
        } absolute inset-y-0 left-0`}
      >
        <div className="h-full w-full bg-gradient-to-r from-transparent via-[#235789]/22 to-transparent" />
        <div className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-[#235789]/85" />
      </div>
    </div>
  );
}

export function MiniStudyScanner({
  orientation = 'horizontal',
}: {
  orientation?: 'horizontal' | 'vertical';
}) {
  const uid = useId().replace(/:/g, '');
  const leekId = `usb-study-leek-${uid}`;
  const isVert = orientation === 'vertical';
  return (
    <div
      aria-hidden="true"
      data-usb-hover-art="video-digest"
      className={`pointer-events-none absolute z-0 overflow-hidden ${
        isVert
          ? 'inset-x-1 bottom-1 h-[52px]'
          : 'bottom-0.5 right-[22px] h-[28px] w-[70px]'
      }`}
    >
      <svg
        viewBox="0 0 112 56"
        className="h-full w-full overflow-visible"
        preserveAspectRatio="xMidYMax meet"
      >
        <defs>
          <linearGradient id={leekId} x1="84" y1="6" x2="84" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#CEEC51" />
            <stop offset="56%" stopColor="#BFE549" />
            <stop offset="82%" stopColor="#EDF9BF" />
            <stop offset="100%" stopColor="#FFFDF8" />
          </linearGradient>
        </defs>

        {/* Quiet dashed mini storyboard frame */}
        <g className="scout-far">
          <rect
            x="4"
            y="6"
            width="48"
            height="35"
            rx="2"
            fill="#FFFDF8"
            fillOpacity=".7"
            stroke="#235789"
            strokeWidth="1.2"
            strokeDasharray="3 2"
          />
        </g>

        {/* Mini stop-motion mosaic tiles */}
        <g shapeRendering="crispEdges">
          {MINI_STUDY_MOSAIC.map(({ x, y, tint, beat }, i) => (
            <rect
              key={i}
              className="study-pixel"
              style={{ '--pixel-delay': beat + 'ms' } as CSSProperties}
              x={x}
              y={y}
              width="8.5"
              height="6.5"
              rx="1.2"
              fill={tint}
            />
          ))}
        </g>

        {/* Mini storyboard scan laser */}
        <g className="usb-mini-scan-beam" fill="none">
          <path d="M5 7v33" stroke="#477BA4" strokeWidth="5" opacity=".28" />
          <path d="M5 7v33" stroke="#235789" strokeWidth="1.7" />
        </g>

        {/* Mini thinking Scallion Duck peeking on hover */}
        <g className="study-duck-think" stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <g className="study-duck-bob">
            <path d="M96 19l7 4-5 14z" fill="#A4D140" strokeWidth="1.9" />
            <path
              d="M66 47c-1-12-3-24-6-33l12-4c2 8 3 15 4 22 2-10 4-20 8-29l20 4c-2 11-5 22-6 33 1 5 2 9 0 12-4 3-10 4-17 4-7 0-12-2-14-5z"
              fill={`url(#${leekId})`}
              strokeWidth="2.1"
            />
            <ellipse cx="70" cy="45" rx="3.2" ry="1.8" fill="#FF89AA" stroke="none" opacity=".9" />
            <ellipse cx="92" cy="45" rx="3.2" ry="1.8" fill="#FF89AA" stroke="none" opacity=".9" />
            <path d="M73 37l5 2" fill="none" strokeWidth="1.8" />
            <path d="M84 36c3-2.5 5-2.5 7-.5" fill="none" strokeWidth="1.8" />
            <g className="scout-pupils" fill={INK} stroke="none">
              <ellipse cx="76" cy="41.5" rx="2.5" ry="1.6" transform="rotate(-14 76 41.5)" />
              <ellipse cx="88" cy="41" rx="2.5" ry="1.6" transform="rotate(11 88 41)" />
            </g>
            <path d="M76 47c.8-5.5 11.5-5.5 12.2 0 0 3-12.2 3-12.2 0z" fill="#FFE05B" strokeWidth="1.9" />
            <path
              d="M66 55c-3.5-3-3.5-8 1.5-9 3.5-1 7.5.6 13 .6 2.5 0 3.8 1.8 3 3.6-1 1.8-4 2.4-8.5 1.2"
              fill="#FFFDF8"
              strokeWidth="1.9"
            />
          </g>
          <g className="study-thought-spark">
            <circle cx="101" cy="18" r="1.6" fill="#FFFDF8" strokeWidth="1.2" />
            <circle cx="104.5" cy="12.5" r="2.2" fill="#FFFDF8" strokeWidth="1.2" />
            <path d="M106 6c0-2 2.8-2 2.8 0 .5 1.3-1.4 2-1.4 3.4" fill="none" stroke="#D94322" strokeWidth="1.6" />
          </g>
        </g>

        {/* Bottom progress rail */}
        <path d="M4 47h50" stroke="#93ABC0" strokeWidth="1.4" strokeLinecap="round" />
        <path
          className="study-progress"
          d="M4 47h50"
          pathLength="1"
          stroke="#D94322"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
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

const MINI_GH_CELLS = Array.from({ length: 15 }, (_, i) => ({
  x: 7 + (i % 5) * 9.5,
  y: 12 + Math.floor(i / 5) * 8.5,
  tint: ['#26362d', '#0e4429', '#26a641', '#39d353'][(i * 5 + Math.floor(i / 5)) % 4],
  beat: (i % 5) * 55 + Math.floor(i / 5) * 40,
}));

export function GithubCardScanOverlay({ compact = false }: { compact?: boolean }) {
  return (
    <div
      aria-hidden="true"
      data-usb-scan-overlay={compact ? 'compact' : 'full'}
      className="study-card-scan pointer-events-none absolute inset-0 z-0 overflow-hidden"
    >
      <span
        className={`study-scan-reticle absolute left-1 top-1 border-l-2 border-t-2 border-[#9BEBA6] ${
          compact ? 'h-2 w-2' : 'left-1.5 top-1.5 h-3 w-3'
        }`}
      />
      <span
        className={`study-scan-reticle absolute right-1 top-1 border-r-2 border-t-2 border-[#9BEBA6] ${
          compact ? 'h-2 w-2' : 'right-1.5 top-1.5 h-3 w-3'
        }`}
      />
      <span
        className={`study-scan-reticle absolute bottom-1 left-1 border-b-2 border-l-2 border-[#9BEBA6] ${
          compact ? 'h-2 w-2' : 'bottom-1.5 left-1.5 h-3 w-3'
        }`}
      />
      <span
        className={`study-scan-reticle absolute bottom-1 right-1 border-b-2 border-r-2 border-[#9BEBA6] ${
          compact ? 'h-2 w-2' : 'bottom-1.5 right-1.5 h-3 w-3'
        }`}
      />
      <div
        className={`${
          compact ? 'usb-compact-full-beam w-7' : 'study-full-beam w-10'
        } absolute inset-y-0 left-0`}
      >
        <div className="h-full w-full bg-gradient-to-r from-transparent via-[#9BEBA6]/24 to-transparent" />
        <div className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-[#9BEBA6]/85" />
      </div>
    </div>
  );
}

export function MiniGithubScout({
  orientation = 'horizontal',
}: {
  orientation?: 'horizontal' | 'vertical';
}) {
  const uid = useId().replace(/:/g, '');
  const leekId = `usb-gh-leek-${uid}`;
  const isVert = orientation === 'vertical';
  return (
    <div
      aria-hidden="true"
      data-usb-hover-art="github-daily"
      className={`pointer-events-none absolute z-0 overflow-hidden ${
        isVert ? 'inset-x-1 bottom-1 h-[54px]' : 'bottom-0.5 right-[22px] h-[30px] w-[72px]'
      }`}
    >
      <svg
        viewBox="0 0 112 56"
        className="h-full w-full overflow-visible"
        preserveAspectRatio="xMidYMax meet"
      >
        <defs>
          <linearGradient id={leekId} x1="84" y1="6" x2="84" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#CEEC51" />
            <stop offset="56%" stopColor="#BFE549" />
            <stop offset="82%" stopColor="#EDF9BF" />
            <stop offset="100%" stopColor="#FFFDF8" />
          </linearGradient>
        </defs>

        {/* Mini dark terminal matrix */}
        <g className="scout-far">
          <rect x="4" y="6" width="52" height="36" rx="3" fill="#0B0E12" stroke="#354249" strokeWidth="1.2" />
          <path d="M9 11h18" stroke="#9BEBA6" strokeWidth="1.4" strokeLinecap="round" />
        </g>
        <g shapeRendering="crispEdges">
          {MINI_GH_CELLS.map(({ x, y, tint, beat }, i) => (
            <rect
              key={i}
              className="study-pixel"
              style={{ '--pixel-delay': beat + 'ms' } as CSSProperties}
              x={x}
              y={y + 3}
              width="7"
              height="6"
              rx="1"
              fill={tint}
            />
          ))}
        </g>
        <g className="usb-mini-scan-beam" fill="none">
          <path d="M5 7v34" stroke="#9BEBA6" strokeWidth="4" opacity=".32" />
          <path d="M5 7v34" stroke="#9BEBA6" strokeWidth="1.6" />
        </g>

        {/* Mini Scallion Duck with square programmer glasses */}
        <g className="study-duck-think" stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <g className="study-duck-bob">
            <path d="M96 19l7 4-5 14z" fill="#A4D140" strokeWidth="1.9" />
            <path
              d="M66 47c-1-12-3-24-6-33l12-4c2 8 3 15 4 22 2-10 4-20 8-29l20 4c-2 11-5 22-6 33 1 5 2 9 0 12-4 3-10 4-17 4-7 0-12-2-14-5z"
              fill={`url(#${leekId})`}
              strokeWidth="2.1"
            />
            <ellipse cx="70" cy="45" rx="3.2" ry="1.8" fill="#FF89AA" stroke="none" opacity=".9" />
            <ellipse cx="92" cy="45" rx="3.2" ry="1.8" fill="#FF89AA" stroke="none" opacity=".9" />
            <rect x="72" y="37" width="8.5" height="6.5" rx="1.4" fill="#EAF0EB" strokeWidth="1.6" />
            <rect x="84" y="37" width="8.5" height="6.5" rx="1.4" fill="#EAF0EB" strokeWidth="1.6" />
            <g className="scout-pupils" fill={INK} stroke="none">
              <circle cx="76" cy="40.5" r="1.6" />
              <circle cx="88" cy="40.5" r="1.6" />
            </g>
            <path d="M76 47c.8-5.5 11.5-5.5 12.2 0 0 3-12.2 3-12.2 0z" fill="#FFE05B" strokeWidth="1.9" />
          </g>
          <g className="study-thought-spark">
            <circle cx="101" cy="18" r="1.8" fill="#9BEBA6" stroke="#1C1B18" strokeWidth="1.2" />
          </g>
        </g>

        <path d="M4 47h52" stroke="#2D3B43" strokeWidth="1.4" strokeLinecap="round" />
        <path
          className="study-progress"
          d="M4 47h52"
          pathLength="1"
          stroke="#9BEBA6"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

const GH_HEAT_TILES = Array.from({ length: 28 }, (_, i) => ({
  x: 16 + (i % 7) * 16,
  y: 26 + Math.floor(i / 7) * 13,
  tint: ['#26362d', '#0e4429', '#26a641', '#39d353'][(i * 7 + Math.floor(i / 7)) % 4],
  beat: (i % 7) * 45 + (i % 4) * 35,
}));

export function GithubDailyScout() {
  const uid = useId().replace(/:/g, '');
  const leekId = `gh-card-leek-${uid}`;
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

      {/* Dark terminal container */}
      <g className="scout-far">
        <rect x="8" y="10" width="128" height="70" rx="5" fill="#10151a" stroke="#1D6F42" strokeWidth="1.4" />
        <text x="16" y="21" fontFamily="monospace" fontSize="8" fontWeight="700" fill="#9beba6">
          &gt;_ PR #48 · 52W HEATMAP
        </text>
      </g>

      <g shapeRendering="crispEdges">
        {GH_HEAT_TILES.map(({ x, y, tint, beat }, i) => (
          <rect
            key={i}
            className="study-pixel"
            style={{ '--pixel-delay': beat + 'ms' } as CSSProperties}
            x={x}
            y={y}
            width="12"
            height="10"
            rx="1.5"
            fill={tint}
          />
        ))}
      </g>

      <g className="study-scan-beam" fill="none">
        <path d="M12 13v64" stroke="#9beba6" strokeWidth="6" opacity=".24" />
        <path d="M12 13v64" stroke="#1D6F42" strokeWidth="1.8" />
      </g>

      {/* Hover output: PR triage & 14-event segmented bar */}
      <g className="scout-mid study-output">
        <rect x="14" y="26" width="114" height="48" rx="4" fill="#10151a" stroke="#f6cd91" strokeWidth="1.4" />
        <text x="20" y="39" fontFamily="monospace" fontSize="8" fontWeight="700" fill="#f6cd91">
          ACTION: scroll-casebook #48
        </text>
        <rect x="20" y="45" width="46" height="7" rx="2" fill="#76dc8f" />
        <rect x="68" y="45" width="22" height="7" rx="2" fill="#a2baf6" />
        <rect x="92" y="45" width="14" height="7" rx="2" fill="#c4a7ed" />
        <rect x="108" y="45" width="12" height="7" rx="2" fill="#ecbb72" />
        <text x="20" y="65" fontFamily="monospace" fontSize="8" fill="#eaf0eb">
          14 events · 2 PRs
        </text>
      </g>

      {/* Scallion Duck with glasses inspecting morning brief */}
      <g className="study-duck-think" stroke={INK} strokeLinecap="round" strokeLinejoin="round">
        <g className="study-duck-bob" transform="rotate(-3 192 66)">
          <path d="M214 27l12 6-9 22z" fill="#A4D140" strokeWidth="2.4" />
          <path
            d="M164 69c-2-19-6-40-10-55l20-6c3 13 5 25 6 36 3-16 6-33 12-48l34 6c-4 19-8 37-10 55 3 10 4 19 1 25-6 5-16 7-28 7-13 0-22-3-26-9-1-4 0-8 1-11z"
            fill={`url(#${leekId})`}
            strokeWidth="2.8"
          />
          <ellipse cx="171" cy="67" rx="5.2" ry="2.8" fill="#FF89AA" stroke="none" opacity=".92" />
          <ellipse cx="209" cy="67" rx="5.2" ry="2.8" fill="#FF89AA" stroke="none" opacity=".92" />
          <rect x="174" y="53" width="14" height="10" rx="2" fill="#EAF0EB" strokeWidth="2" />
          <rect x="194" y="53" width="14" height="10" rx="2" fill="#EAF0EB" strokeWidth="2" />
          <line x1="188" y1="57" x2="194" y2="57" strokeWidth="2" />
          <g className="scout-pupils" fill={INK} stroke="none">
            <circle cx="181" cy="58" r="2.6" />
            <circle cx="201" cy="58" r="2.6" />
          </g>
          <path d="M181 70c1-9 19-9 20 0 0 5-20 5-20 0z" fill="#FFE05B" strokeWidth="2.4" />
        </g>
        <g className="study-thought-spark">
          <circle cx="228" cy="20" r="6" fill="#1D6F42" strokeWidth="1.8" />
          <path d="M225 20l2 2 4-4" fill="none" stroke="#FFFDF8" strokeWidth="1.8" />
        </g>
      </g>

      <g className="scout-near">
        <path d="M8 88h240" stroke="#354249" strokeWidth="1.6" strokeLinecap="round" />
        <path
          className="study-progress"
          d="M8 88h240"
          pathLength="1"
          stroke="#1D6F42"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

export function PluginCardPreview({ id, lang }: { id: PluginId; lang: Lang }) {
  const artKind = id === 'casebook' ? 'report' : id === 'video-digest' ? 'study' : 'github';
  return (
    <div
      aria-hidden="true"
      className="plugin-card-preview"
      data-plugin-art={artKind}
    >
      <span className="plugin-card-caption">
        {id === 'casebook'
          ? lang === 'zh'
            ? '悬停盯梢 · 葱鸭探头查岗'
            : 'HOVER · SCOUT PEEKS UP'
          : id === 'video-digest'
            ? lang === 'zh'
              ? '悬停扫描 · 收藏夹吃灰终结者'
              : 'HOVER · WATCH-LATER TERMINATOR'
            : lang === 'zh'
              ? '悬停 · 热力与 PR 扫描'
              : 'HOVER · PR & HEATMAP'}
      </span>
      <div className="plugin-card-stage">
        {id === 'casebook' ? (
          <CasebookScout />
        ) : id === 'video-digest' ? (
          <StudyScanner />
        ) : (
          <GithubDailyScout />
        )}
      </div>
    </div>
  );
}

export function PluginFeatureHero({ id, lang }: { id: PluginId; lang: Lang }) {
  const artKind = id === 'casebook' ? 'report' : id === 'video-digest' ? 'study' : 'github';
  const title =
    id === 'casebook'
      ? lang === 'zh'
        ? '「我会一直视奸你，直到永远。」'
        : '“I will keep watching you. Forever.”'
      : id === 'video-digest'
        ? lang === 'zh'
          ? '四步拆透任意视频：先抓证，再选写法，分批出讲义。'
          : 'Break down any video in 4 clear steps: Grab, Pick Style, Draft & Export.'
        : lang === 'zh'
          ? '先处理评审，再看新项目：把杂乱动态折成暗色晨读手账。'
          : 'Clear reviews first, then browse picks: dark terminal dev morning brief.';

  const description =
    id === 'casebook'
      ? lang === 'zh'
        ? '只查本人 B站观看记录：按日/周/月/季/年分头抓取，没抓到的老实写「未知」，一次打包长图、网页、笔记和数据。'
        : 'Self-audit only: grabs your Bilibili watch logs across 5 periods, marks missing days honestly as Unknown, and exports 4 formats.'
      : id === 'video-digest'
        ? lang === 'zh'
          ? '先提字幕和关键帧，再选时间轴、逐段精读、思维导图或 Blender 实操（也可让 Agent 看完视频自动挑），同时出网页、笔记和长图。'
          : 'Captures captions and frames first, picks one of 4 note styles (or lets Agent decide), and builds HTML, Markdown & PNG together.'
        : lang === 'zh'
          ? '收件箱和待办采用色标概览，Agent 解读当前问题与项目进展。结合贡献热图、近期上游动态、官方完整日榜与主题精选。'
          : 'Compact issue and project cards with agent summaries, contribution calendar, recent upstream activity, full official daily rankings and curated picks.';

  const tags =
    id === 'casebook'
      ? lang === 'zh'
        ? ['5 种周期', '缺失写「未知」', '一次出 4 份']
        : ['5 Periods', 'Honest Gaps', '4 Formats']
      : id === 'video-digest'
        ? lang === 'zh'
          ? ['4 步清晰流程', '4 套写法预设', '支持本地 Blender 打分']
          : ['4-Step Flow', '4 Note Presets', 'Local Blender Gate']
        : lang === 'zh'
          ? ['PR 排队分拣', '52 周绿格热力', '关注动态与热榜']
          : ['PR Queue Triage', '52w Heatmap', 'Feed · Watched Activity'];

  const kickerNo = id === 'casebook' ? '01' : id === 'video-digest' ? '02' : '03';
  const kickerText =
    id === 'casebook'
      ? 'SCROLL CASEBOOK / BILIBILI DAILY'
      : id === 'video-digest'
        ? 'SCROLL CASEBOOK / STUDY'
        : 'SCROLL CASEBOOK / GITHUB DAILY';

  return (
    <section className="plugin-feature-hero" data-plugin-art={artKind}>
      <div className="plugin-feature-illustration">
        <OriginalPluginScene id={id} />
      </div>
      <div className="plugin-feature-copy">
        <p className="plugin-feature-kicker">
          <span>{kickerNo}</span>
          {kickerText}
        </p>
        <p className="plugin-feature-headline">{title}</p>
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
