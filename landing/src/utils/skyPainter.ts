/**
 * Sky backdrop for the workbench canvas.
 *
 * One continuous driver — the sun's altitude — feeds every visual: sky colour,
 * daylight / moonlight strength, and the arc positions of the sun and moon.
 * The canvas stays transparent and the veil is kept under 70% opacity so the
 * paper grain underneath still reads as "ink on paper" rather than a photo.
 *
 * Daylight window matches the product's own night-shift rule
 * (`isNightWindow`): 06:00 – 20:00 is day, the rest is night.
 */

const SUNRISE_HOUR = 6;
const SUNSET_HOUR = 20;
const DAY_SPAN_HOURS = SUNSET_HOUR - SUNRISE_HOUR;
const NIGHT_SPAN_HOURS = 24 - DAY_SPAN_HOURS;

/**
 * Horizon line and peak arc height, as a fraction of canvas height.
 * Deliberately kept in the top third: the robot lineup and slogan sit on open
 * sky, while the workbench cards below are opaque paper and would swallow the
 * sun / moon if the arc dipped into them.
 */
const HORIZON_Y = 0.3;
const SUN_ARC = 0.2;
const MOON_ARC = 0.17;

type Rgb = [number, number, number];

interface SkyStop {
  /** Sun altitude this palette belongs to, -1 (deep night) … 1 (noon). */
  alt: number;
  zenith: Rgb;
  mid: Rgb;
  horizon: Rgb;
  /** Opacity of the whole veil at this altitude. */
  veil: number;
}

/**
 * Muted, ink-friendly keyframes. Kept low-saturation on purpose: the page is
 * warm paper, so a saturated "realistic" sky would fight the art direction.
 */
const SKY_STOPS: SkyStop[] = [
  { alt: -1, zenith: [28, 34, 68], mid: [38, 46, 86], horizon: [50, 60, 106], veil: 0.52 },
  { alt: -0.45, zenith: [34, 41, 78], mid: [46, 55, 96], horizon: [62, 74, 120], veil: 0.52 },
  { alt: -0.16, zenith: [82, 84, 112], mid: [140, 104, 110], horizon: [178, 118, 104], veil: 0.56 },
  { alt: -0.04, zenith: [214, 176, 158], mid: [214, 150, 112], horizon: [230, 158, 100], veil: 0.64 },
  { alt: 0.12, zenith: [232, 206, 180], mid: [240, 192, 146], horizon: [242, 186, 120], veil: 0.56 },
  { alt: 0.45, zenith: [234, 230, 218], mid: [244, 236, 221], horizon: [248, 240, 226], veil: 0.46 },
  { alt: 1, zenith: [245, 242, 231], mid: [248, 243, 231], horizon: [250, 246, 238], veil: 0.4 },
];

export interface SkyState {
  /** Sun altitude, -1 … 1. The single driver behind every other value. */
  sunAlt: number;
  /** 0 … 1 daylight strength. */
  daylight: number;
  /** 0 … 1 moon visibility. */
  moonlight: number;
  sunX: number;
  sunY: number;
  moonX: number;
  moonY: number;
  isDay: boolean;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep01 = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

export function computeSkyState(minutesOfDay: number): SkyState {
  const normalized = ((minutesOfDay % 1440) + 1440) % 1440;
  const hour = normalized / 60;
  const isDay = hour >= SUNRISE_HOUR && hour < SUNSET_HOUR;

  let dayProgress: number;
  let nightProgress: number;
  let sunAlt: number;

  if (isDay) {
    dayProgress = (hour - SUNRISE_HOUR) / DAY_SPAN_HOURS;
    nightProgress = 1;
    sunAlt = Math.sin(dayProgress * Math.PI);
  } else {
    const sinceSunset = (hour - SUNSET_HOUR + 24) % 24;
    nightProgress = sinceSunset / NIGHT_SPAN_HOURS;
    dayProgress = 0;
    sunAlt = -Math.sin(nightProgress * Math.PI);
  }

  const arc = Math.sin(dayProgress * Math.PI);
  const moonArc = Math.sin(nightProgress * Math.PI);

  return {
    sunAlt,
    daylight: smoothstep01(sunAlt / 0.16),
    moonlight: smoothstep01(-sunAlt / 0.16),
    sunX: 0.07 + dayProgress * 0.86,
    sunY: HORIZON_Y - arc * SUN_ARC,
    moonX: 0.1 + nightProgress * 0.8,
    moonY: HORIZON_Y - moonArc * MOON_ARC,
    isDay,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function paletteAt(alt: number) {
  const stops = SKY_STOPS;
  if (alt <= stops[0].alt) return stops[0];
  if (alt >= stops[stops.length - 1].alt) return stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i += 1) {
    const lo = stops[i];
    const hi = stops[i + 1];
    if (alt >= lo.alt && alt <= hi.alt) {
      const t = (alt - lo.alt) / (hi.alt - lo.alt);
      return {
        alt,
        zenith: lerpRgb(lo.zenith, hi.zenith, t),
        mid: lerpRgb(lo.mid, hi.mid, t),
        horizon: lerpRgb(lo.horizon, hi.horizon, t),
        veil: lerp(lo.veil, hi.veil, t),
      };
    }
  }
  return stops[stops.length - 1];
}

function rgba(c: Rgb, alpha: number): string {
  return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${alpha.toFixed(3)})`;
}

/** Reused offscreen buffer so the crescent bite never punches a hole in the sky. */
let moonBuffer: HTMLCanvasElement | null = null;

function drawMoon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  alpha: number
): void {
  if (typeof document === 'undefined' || alpha <= 0.004) return;

  // 2x oversample keeps the crescent edge crisp under the p5 pixel-density scale.
  const size = Math.ceil(radius * 4);
  if (!moonBuffer) moonBuffer = document.createElement('canvas');
  if (moonBuffer.width !== size || moonBuffer.height !== size) {
    moonBuffer.width = size;
    moonBuffer.height = size;
  }
  const mctx = moonBuffer.getContext('2d');
  if (!mctx) return;

  mctx.setTransform(1, 0, 0, 1, 0, 0);
  mctx.clearRect(0, 0, size, size);
  const c = size / 2;
  mctx.fillStyle = '#F3EBD8';
  mctx.beginPath();
  mctx.arc(c, c, size * 0.5 - 1, 0, Math.PI * 2);
  mctx.fill();

  // Offset bite → crescent. Ratio is fixed so the phase reads as a clean waning moon.
  mctx.globalCompositeOperation = 'destination-out';
  mctx.beginPath();
  mctx.arc(c - size * 0.155, c - size * 0.075, size * 0.46, 0, Math.PI * 2);
  mctx.fill();
  mctx.globalCompositeOperation = 'source-over';

  ctx.globalAlpha = clamp01(alpha);
  ctx.drawImage(moonBuffer, cx - radius, cy - radius, radius * 2, radius * 2);
  ctx.globalAlpha = 1;
}

/**
 * Paints the sky veil, sun glow/disc and crescent moon onto a transparent
 * canvas. Call right after clearing, before any workbench linework.
 */
export function drawSkyLayer(
  ctx: CanvasRenderingContext2D,
  state: SkyState,
  width: number,
  height: number
): void {
  if (width <= 0 || height <= 0) return;

  const palette = paletteAt(state.sunAlt);
  const fadeBottom = height * 0.84;

  ctx.save();

  const veil = ctx.createLinearGradient(0, 0, 0, fadeBottom);
  veil.addColorStop(0, rgba(palette.zenith, palette.veil));
  // The warm/cool band is pulled up on purpose: on this page the robot lineup
  // and slogan sit in the top third, so the horizon colour has to reach them or
  // golden hour stays hidden behind the workbench cards.
  veil.addColorStop(0.22, rgba(palette.mid, palette.veil * 0.96));
  veil.addColorStop(0.44, rgba(palette.horizon, palette.veil * 0.86));
  veil.addColorStop(0.68, rgba(palette.horizon, palette.veil * 0.42));
  veil.addColorStop(1, rgba(palette.horizon, 0));
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, width, fadeBottom);

  if (state.daylight > 0.004) {
    const cx = state.sunX * width;
    const cy = state.sunY * height;
    const nearHorizon = 1 - clamp01(state.sunAlt);
    const radius = 13 + nearHorizon * 9;
    const glowRadius = radius * 4.6;

    const glow = ctx.createRadialGradient(cx, cy, radius * 0.35, cx, cy, glowRadius);
    glow.addColorStop(0, `rgba(255, 226, 176, ${(0.5 * state.daylight).toFixed(3)})`);
    glow.addColorStop(0.42, `rgba(248, 196, 132, ${(0.2 * state.daylight).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(248, 196, 132, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - glowRadius, cy - glowRadius, glowRadius * 2, glowRadius * 2);

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = rgba([240, 173, 96], 0.88 * state.daylight);
    ctx.fill();
  }

  if (state.moonlight > 0.004) {
    drawMoon(ctx, state.moonX * width, state.moonY * height, 12, state.moonlight * 0.92);
  }

  ctx.restore();
}
