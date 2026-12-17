import { useEffect, useRef } from 'react';
import { computeSkyState, drawSkyLayer } from '../utils/skyPainter';

interface SkyBackdropProps {
  simulatedMinutes: number;
  /** Gated on a finished install: the intro stage stays on plain paper. */
  active: boolean;
}

const FRAME_MS = 33; // ~30fps is plenty for a slow sky
const FOLLOW = 0.12; // damping toward the target minute

/**
 * Full-viewport day/night backdrop.
 *
 * Sits under every page layer so the paper cards read as sheets floating over
 * the sky. The canvas stays transparent and the veil tops out around 66%, so
 * the page's paper tone still shows through — daylight warms it, night cools it.
 */
export function SkyBackdrop({ simulatedMinutes, active }: SkyBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetRef = useRef(simulatedMinutes);

  useEffect(() => {
    targetRef.current = simulatedMinutes;
  }, [simulatedMinutes]);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let frameId = 0;
    let lastPaint = 0;
    let smoothAngle: number | null = null;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, canvas.clientWidth);
      const h = Math.max(1, canvas.clientHeight);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const loop = (now: number) => {
      frameId = window.requestAnimationFrame(loop);
      if (now - lastPaint < FRAME_MS) return;
      lastPaint = now;

      const w = canvas.clientWidth;
      const h = canvas.clientHeight;

      // Shortest-arc follow: the fast gear can jump a chunk of minutes per tick,
      // and a plain lerp across the 24:00 wrap would send the sun backwards.
      const targetAngle = (targetRef.current / 1440) * Math.PI * 2;
      if (smoothAngle === null) smoothAngle = targetAngle;
      const delta = Math.atan2(
        Math.sin(targetAngle - smoothAngle),
        Math.cos(targetAngle - smoothAngle)
      );
      smoothAngle += prefersReducedMotion ? delta : delta * FOLLOW;
      const minutes = ((((smoothAngle / (Math.PI * 2)) * 1440) % 1440) + 1440) % 1440;

      ctx.clearRect(0, 0, w, h);
      drawSkyLayer(ctx, computeSkyState(minutes), w, h);
    };

    frameId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
    };
  }, [active]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-sky-backdrop={active ? 'on' : 'off'}
      className={`pointer-events-none fixed inset-0 z-0 h-full w-full transition-opacity duration-[1400ms] ease-out ${
        active ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}
