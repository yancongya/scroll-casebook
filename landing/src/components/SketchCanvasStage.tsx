import { useEffect, useRef } from 'react';
import p5 from 'p5';
import { PluginId } from '../data/casebookData';

export interface DragVisualState {
  kind: 'plugin' | 'period' | 'video-preset' | 'github-preset' | 'wechat-period' | 'wechat-mode' | 'format';
  pluginId?: PluginId;
  dockSide?: 'left' | 'right' | 'top' | 'bottom';
  x: number;
  y: number;
  overDropZone: boolean;
  proximity?: number;
  snapDockOffset?: { x: number; y: number } | null;
  snapBayWidth?: number;
  snapBayHeight?: number;
  /** Cable has exceeded its reach: draw a snapped stub + recoiling coil instead of a live cord. */
  cordSnapped?: boolean;
  /** 0 → relaxed cord, 1 → fully strained, about to give way. */
  cordStrain?: number;
}

import { AgentId, AgentTaskPhase } from '../utils/agentPipeline';

export interface AgentVisualState {
  agentId: AgentId;
  phase: AgentTaskPhase;
  color: string;
}

export interface SketchCanvasStageProps {
  activePlugins: PluginId[];
  generatingPlugins?: PluginId[];
  artifactBurstNonce?: number;
  isRunning: boolean;
  speedMode: '1x' | '60x';
  simulatedMinutes: number;
  pulseNonce: number;
  dragVisual: DragVisualState | null;
  agentVisual?: AgentVisualState;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

interface Packet {
  t: number;
  speed: number;
  route: 'in' | 'out' | 'agent';
  pluginId?: PluginId;
  color: string;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
  mode: 'plug' | 'unplug';
}

export function SketchCanvasStage({
  activePlugins,
  generatingPlugins = [],
  artifactBurstNonce = 0,
  isRunning,
  speedMode,
  simulatedMinutes,
  pulseNonce,
  dragVisual,
  agentVisual,
  containerRef,
}: SketchCanvasStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    activePlugins,
    generatingPlugins,
    artifactBurstNonce,
    isRunning,
    speedMode,
    simulatedMinutes,
    pulseNonce,
    dragVisual,
    agentVisual,
  });

  useEffect(() => {
    stateRef.current = {
      activePlugins,
      generatingPlugins,
      artifactBurstNonce,
      isRunning,
      speedMode,
      simulatedMinutes,
      pulseNonce,
      dragVisual,
      agentVisual,
    };
  }, [
    activePlugins,
    generatingPlugins,
    artifactBurstNonce,
    isRunning,
    speedMode,
    simulatedMinutes,
    pulseNonce,
    dragVisual,
    agentVisual,
  ]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let instance: p5 | null = null;
    let observer: ResizeObserver | null = null;
    let visibilityObserver: IntersectionObserver | null = null;

    const sketch = (p: p5) => {
      const packets: Packet[] = [];
      const sparks: Spark[] = [];
      const shockwaves: Shockwave[] = [];
      const prevMountedSet = new Set<PluginId>(stateRef.current.activePlugins);
      const recoilEnergy: Record<PluginId, number> = {
        casebook: 0,
        'video-digest': 0,
        'github-daily': 0,
        'wechat-summary': 0,
      };
      // -1 = cable intact; >= 0 = frames since the cable snapped
      const cordSnapT: Record<PluginId, number> = {
        casebook: -1,
        'video-digest': -1,
        'github-daily': -1,
        'wechat-summary': -1,
      };
      let lastPulse = stateRef.current.pulseNonce;
      let lastArtifactBurst = stateRef.current.artifactBurstNonce;
      let conduitDraw = prefersReducedMotion ? 1 : 0;

      const spawnBurst = (cx: number, cy: number, color: string, count = 12) => {
        for (let i = 0; i < count; i++) {
          const angle = (Math.PI * 2 * i) / count + p.random(-0.25, 0.25);
          const spd = p.random(1.5, 4.4);
          sparks.push({
            x: cx,
            y: cy,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd,
            life: 0,
            maxLife: p.random(20, 34),
            color,
          });
        }
      };

      const drawWobblyCurve = (
        x1: number,
        y1: number,
        cx1: number,
        cy1: number,
        cx2: number,
        cy2: number,
        x2: number,
        y2: number,
        boilStep: number,
        seedOffset: number,
        dashed = false,
        wobbleAmp = 4.4,
        vibAmp = 0
      ) => {
        const steps = 20;
        const pts: { x: number; y: number }[] = [];
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const bx = p.bezierPoint(x1, cx1, cx2, x2, t);
          const by = p.bezierPoint(y1, cy1, cy2, y2, t);
          const edgeDamp = Math.sin(t * Math.PI);
          const wobble = prefersReducedMotion
            ? 0
            : (p.noise(i * 0.45 + seedOffset, boilStep * 0.35) - 0.5) * wobbleAmp * edgeDamp;
          const vib =
            prefersReducedMotion || vibAmp <= 0
              ? 0
              : Math.sin(p.frameCount * 0.9 + i * 1.45 + seedOffset) * vibAmp * edgeDamp;
          pts.push({ x: bx + wobble * 0.4 + vib * 0.25, y: by + wobble + vib });
        }

        if (dashed) {
          for (let i = 0; i < pts.length - 1; i += 2) {
            p.line(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
          }
        } else {
          p.noFill();
          p.beginShape();
          for (const pt of pts) {
            p.vertex(pt.x, pt.y);
          }
          p.endShape();
        }
      };

      const drawPlugConnector = (
        plugX: number,
        plugY: number,
        dir: 1 | -1,
        mounted: boolean,
        accent: string,
        extendPx = 0,
        vertical = false
      ) => {
        p.push();
        p.translate(plugX, plugY);
        if (vertical) {
          p.rotate((dir === 1 ? 1 : -1) * (Math.PI / 2));
        } else {
          p.scale(dir, 1);
        }

        p.stroke('#1C1B18');
        p.strokeWeight(1.8);
        p.fill(mounted ? accent : '#FAF6EE');
        p.rect(extendPx, -6, 11, 4, 1);
        p.rect(extendPx, 2, 11, 4, 1);

        if (mounted || extendPx > 2.5) {
          p.noFill();
          p.stroke(mounted ? '#D94322' : accent);
          p.strokeWeight(2);
          p.line(-3 + extendPx * 0.5, -10, 7 + extendPx, -7);
          p.line(-3 + extendPx * 0.5, 10, 7 + extendPx, 7);
        }
        p.pop();
      };

      const drawSnappedCord = (
        cardX: number,
        cardY: number,
        cx1: number,
        cy1: number,
        cx2: number,
        cy2: number,
        coreX: number,
        coreY: number,
        accent: string,
        snapT: number
      ) => {
        const progress = Math.min(1, snapT / 30);
        const remaining = 1 - Math.pow(progress, 0.55);
        const wobble = Math.sin(snapT * 1.3) * 12 * (1 - progress);
        const shake = Math.sin(snapT * 2.1) * 2.2 * (1 - progress);

        // Ripped plug stub on the cartridge side
        p.push();
        p.stroke('#1C1B18');
        p.strokeWeight(1.8);
        p.fill('#FFFDF8');
        p.rect(cardX - 5, cardY - 7, 10, 14, 2);
        p.stroke(accent);
        p.strokeWeight(1.6);
        p.line(cardX - 2, cardY - 4, cardX + 4, cardY - 6 + shake);
        p.line(cardX - 2, cardY + 4, cardX + 4, cardY + 5 - shake);
        p.pop();

        // Recoiling cord: only the stretch still anchored to the Core survives
        if (remaining > 0.03) {
          const pts: { x: number; y: number }[] = [];
          for (let i = 0; i <= 16; i++) {
            const s = 1 - remaining + (remaining * i) / 16;
            const bx = p.bezierPoint(cardX, cx1, cx2, coreX, s);
            const by = p.bezierPoint(cardY, cy1, cy2, coreY, s);
            pts.push({
              x: bx + wobble * Math.sin(s * Math.PI) * 0.4,
              y: by + wobble * Math.sin(s * Math.PI),
            });
          }
          p.push();
          p.noFill();
          p.stroke(accent);
          p.strokeWeight(2.1);
          p.beginShape();
          for (const pt of pts) p.vertex(pt.x, pt.y);
          p.endShape();

          // Curled spring coil at the loose end
          const tip = pts[0];
          p.strokeWeight(1.6);
          for (let k = 0; k < 3; k++) {
            p.ellipse(tip.x + 1.5 + k * 4.2, tip.y, 9 - k * 1.6, 11.5 - k * 1.8);
          }
          p.pop();
        }

        // Break flash: two-frame white star at the bite point
        if (snapT < 5) {
          const flash = 1 - snapT / 5;
          p.push();
          p.stroke(255, 253, 248, Math.round(235 * flash));
          p.strokeWeight(2.4);
          const fx = (cardX + coreX) * 0.5;
          const fy = (cardY + coreY) * 0.5;
          p.line(fx - 9, fy, fx + 9, fy);
          p.line(fx, fy - 9, fx, fy + 9);
          p.pop();
        }

        // Core socket torn-open marker
        p.push();
        p.stroke('#D94322');
        p.strokeWeight(2);
        p.noFill();
        p.line(coreX - 6, coreY - 7, coreX - 10, coreY - 12);
        p.line(coreX - 6, coreY + 7, coreX - 10, coreY + 12);
        p.fill('#D94322');
        p.noStroke();
        p.circle(coreX - 3, coreY, 3.2);
        p.pop();
      };

      const drawUsbPortReceptacle = (
        portX: number,
        portY: number,
        side: 'left' | 'right' | 'top' | 'bottom',
        mounted: boolean,
        accent: string,
        highlight = false
      ) => {
        p.push();
        p.translate(portX, portY);
        const angle =
          side === 'left'
            ? 0
            : side === 'right'
              ? Math.PI
              : side === 'top'
                ? Math.PI / 2
                : -Math.PI / 2;
        p.rotate(angle);

        // Recessed Core USB Port housing bracket on the Core wall
        p.stroke(highlight ? '#D94322' : '#1C1B18');
        p.strokeWeight(highlight ? 2.2 : 1.7);
        p.fill(mounted ? '#FFFDF8' : '#FAF6EE');
        p.rect(-4, -17, 10, 34, 2);

        // Inner contact pin dots inside the USB receptacle
        p.noStroke();
        p.fill(mounted ? accent : '#8C8578');
        for (const py of [-9, -3, 3, 9]) {
          p.circle(1, py, mounted ? 2.8 : 2.1);
        }

        if (mounted || highlight) {
          p.noFill();
          p.stroke(highlight ? '#D94322' : accent);
          p.strokeWeight(1.8);
          p.line(-7, -19, -3, -15);
          p.line(-7, 19, -3, 15);
        }
        p.pop();
      };

      const drawMagneticSnapBay = (
        centerX: number,
        centerY: number,
        width: number,
        height: number,
        side: 'left' | 'right' | 'top' | 'bottom' = 'left'
      ) => {
        p.push();
        const pulse = prefersReducedMotion ? 0 : Math.sin(p.frameCount * 0.32) * 2.5;
        const left = centerX - width * 0.5 - pulse * 0.5;
        const top = centerY - height * 0.5 - pulse * 0.5;
        const w = width + pulse;
        const h = height + pulse;

        const fillCol = p.color('#D94322');
        fillCol.setAlpha(24);
        p.noStroke();
        p.fill(fillCol);
        p.rect(left, top, w, h, 10);

        p.stroke('#D94322');
        p.strokeWeight(2);
        const corner = 14;
        p.line(left, top + corner, left, top);
        p.line(left, top, left + corner, top);
        p.line(left + w - corner, top, left + w, top);
        p.line(left + w, top, left + w, top + corner);
        p.line(left, top + h - corner, left, top + h);
        p.line(left, top + h, left + corner, top + h);
        p.line(left + w - corner, top + h, left + w, top + h);
        p.line(left + w, top + h, left + w, top + h - corner);
        p.pop();
      };

      const drawDropReticle = (
        rx: number,
        ry: number,
        rw: number,
        rh: number,
        over: boolean
      ) => {
        const pulse = prefersReducedMotion ? 0 : Math.sin(p.frameCount * 0.24) * 3;
        const pad = 8 + (over ? 2 : pulse);
        const leg = 18;
        const left = rx - pad;
        const right = rx + rw + pad;
        const top = ry - pad;
        const bottom = ry + rh + pad;

        p.push();
        p.noFill();
        p.stroke(over ? '#D94322' : '#1C1B18');
        p.strokeWeight(over ? 3 : 2);

        // 4 hand-drawn corner brackets
        p.line(left, top + leg, left, top);
        p.line(left, top, left + leg, top);

        p.line(right - leg, top, right, top);
        p.line(right, top, right, top + leg);

        p.line(left, bottom - leg, left, bottom);
        p.line(left, bottom, left + leg, bottom);

        p.line(right - leg, bottom, right, bottom);
        p.line(right, bottom, right, bottom - leg);

        if (over) {
          const fillCol = p.color('#D94322');
          fillCol.setAlpha(18);
          p.noStroke();
          p.fill(fillCol);
          p.rect(left, top, right - left, bottom - top, 12);
        }
        p.pop();
      };

      p.setup = () => {
        const w = host.clientWidth || 1200;
        const h = host.clientHeight || 680;
        const canvas = p.createCanvas(w, h);
        canvas.style('display', 'block');
        p.frameRate(30);
      };

      p.mousePressed = () => {
        if (p.mouseX >= 0 && p.mouseX <= p.width && p.mouseY >= 0 && p.mouseY <= p.height) {
          spawnBurst(p.mouseX, p.mouseY, '#D94322', 8);
        }
      };

      p.draw = () => {
        p.clear();
        const st = stateRef.current;
        const boilStep = Math.floor(p.frameCount / 5);

        // The day/night sky lives in its own full-viewport layer (SkyBackdrop),
        // so this canvas only carries workbench linework.

        if (st.pulseNonce !== lastPulse) {
          lastPulse = st.pulseNonce;
          const containerEl = containerRef.current;
          const gearboxEl = containerEl?.querySelector('[data-mechanical-gearbox]');
          if (containerEl && gearboxEl) {
            const cRect = containerEl.getBoundingClientRect();
            const gRect = gearboxEl.getBoundingClientRect();
            spawnBurst(
              gRect.left - cRect.left + gRect.width * 0.5,
              gRect.top - cRect.top + gRect.height * 0.5,
              '#D94322',
              16
            );
          }
        }

        if (st.artifactBurstNonce !== lastArtifactBurst) {
          lastArtifactBurst = st.artifactBurstNonce;
          const containerEl = containerRef.current;
          if (containerEl) {
            const cRect = containerEl.getBoundingClientRect();
            const targets =
              st.generatingPlugins.length > 0 ? st.generatingPlugins : st.activePlugins;
            targets.forEach((pid) => {
              const trayEl =
                containerEl.querySelector(`[data-artifact-tray="${pid}"]`) ??
                containerEl.querySelector(`[data-socket-plugin="${pid}"]`);
              if (trayEl) {
                const tRect = trayEl.getBoundingClientRect();
                const bx = tRect.left - cRect.left + tRect.width * 0.5;
                const by = tRect.top - cRect.top + tRect.height * 0.5;
                spawnBurst(bx, by, '#1D6F42', 14);
                shockwaves.push({
                  x: bx,
                  y: by,
                  r: 8,
                  maxR: 46,
                  life: 0,
                  maxLife: 18,
                  color: '#1D6F42',
                  mode: 'plug',
                });
              }
            });
          }
        }

        const containerEl = containerRef.current;
        if (!containerEl) return;
        const cRect = containerEl.getBoundingClientRect();
        const hubEl = containerEl.querySelector('[data-drop-zone="skills-core"]');

        if (!hubEl) return;
        const hubRect = hubEl.getBoundingClientRect();

        const hubLeftX = hubRect.left - cRect.left;
        const hubRightX = hubRect.right - cRect.left;
        const hubCenterX = hubLeftX + hubRect.width * 0.5;
        const hubCenterY = hubRect.top - cRect.top + hubRect.height * 0.5;
        const agentEl = containerEl.querySelector('[data-agent-bar]');
        const agentRect = agentEl?.getBoundingClientRect();

        // 1. Subtle drafting dimension crosshairs on open paper behind centered core
        const guideCol = p.color('#1C1B18');
        guideCol.setAlpha(24);
        p.stroke(guideCol);
        p.strokeWeight(1);
        const topCrossEnd = agentRect ? agentRect.top - cRect.top - 8 : hubRect.top - cRect.top - 10;
        if (topCrossEnd > 14) {
          p.line(hubCenterX, 12, hubCenterX, topCrossEnd);
        }
        p.line(hubCenterX, hubRect.bottom - cRect.top + 10, hubCenterX, p.height - 12);
        p.line(18, hubCenterY, hubLeftX - 16, hubCenterY);
        p.line(hubRightX + 16, hubCenterY, p.width - 18, hubCenterY);

        // 1b. Active Character Drafting Halo + Vertical Conduit -> Top of Skills Core
        const activeCharEl = containerEl.querySelector('[data-agent-active="true"]');
        if (activeCharEl && st.agentVisual) {
          const acRect = activeCharEl.getBoundingClientRect();
          const acCenterX = acRect.left - cRect.left + acRect.width * 0.5;
          const acTopY = acRect.top - cRect.top + acRect.height * 0.42;
          const agColor = st.agentVisual.color || '#D94322';
          const phase = st.agentVisual.phase;
          const isAgentActive =
            phase === 'installing' || phase === 'dispatching' || phase === 'running';

          p.push();
          const ringCol = p.color(agColor);
          ringCol.setAlpha(isAgentActive ? 175 : 75);
          p.noFill();
          p.stroke(ringCol);
          p.strokeWeight(isAgentActive ? 2.2 : 1.5);
          const pulseR = isAgentActive && !prefersReducedMotion ? Math.sin(p.frameCount * 0.4) * 3 : 0;
          const haloD = 64 + pulseR;
          for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
            p.arc(acCenterX, acTopY, haloD, haloD, a, a + Math.PI / 11);
          }
          p.pop();

          if (isAgentActive && !prefersReducedMotion && p.frameCount % 16 === 0) {
            spawnBurst(acCenterX, acTopY + 18, agColor, 5);
          }
        }

        if (agentRect && st.agentVisual) {
          const agBottomY = agentRect.bottom - cRect.top + 2;
          const agCenterX = agentRect.left - cRect.left + agentRect.width * 0.5;
          const coreTopY = hubRect.top - cRect.top;
          const phase = st.agentVisual.phase;
          const agColor = st.agentVisual.color || '#D94322';
          const isAgentActive =
            phase === 'installing' || phase === 'dispatching' || phase === 'running';

          if (coreTopY > agBottomY + 6) {
            conduitDraw = prefersReducedMotion ? 1 : Math.min(1, conduitDraw + 0.055);
            const curEndX = p.lerp(agCenterX, hubCenterX, conduitDraw);
            const curEndY = p.lerp(agBottomY, coreTopY, conduitDraw);
            const midY = (agBottomY + curEndY) * 0.5;
            const sway = isAgentActive && !prefersReducedMotion ? Math.sin(p.frameCount * 0.55) * 6 : 0;
            if (conduitDraw > 0.85) {
              drawPlugConnector(hubCenterX, coreTopY, -1, true, agColor, isAgentActive ? 3 : 0, true);
            }
            p.stroke(isAgentActive ? agColor : '#1C1B18');
            p.strokeWeight(isAgentActive ? 2.6 : 2);
            drawWobblyCurve(
              agCenterX,
              agBottomY,
              agCenterX + sway,
              midY - 4,
              curEndX - sway,
              midY + 4,
              curEndX,
              curEndY,
              boilStep,
              77,
              false,
              isAgentActive ? 5.2 : 3.2,
              isAgentActive ? 3 : 0
            );

            if (!prefersReducedMotion && (isAgentActive || p.frameCount % 64 === 0)) {
              if (packets.length < 22) {
                packets.push({
                  t: 0,
                  speed: isAgentActive ? 0.055 : 0.022,
                  route: 'agent',
                  color: phase === 'installing' ? '#B45309' : agColor,
                });
              }
            }

            for (let k = packets.length - 1; k >= 0; k--) {
              const pkt = packets[k];
              if (pkt.route === 'agent') {
                pkt.t += pkt.speed;
                if (pkt.t >= 1) {
                  packets.splice(k, 1);
                  if (!prefersReducedMotion) {
                    spawnBurst(hubCenterX, coreTopY, pkt.color, isAgentActive ? 7 : 3);
                  }
                } else {
                  const px = p.bezierPoint(agCenterX, agCenterX + sway, hubCenterX - sway, hubCenterX, pkt.t);
                  const py = p.bezierPoint(agBottomY, midY - 4, midY + 4, coreTopY, pkt.t);
                  p.fill(pkt.color);
                  p.stroke('#1C1B18');
                  p.strokeWeight(1.3);
                  p.circle(px, py, isAgentActive ? 9 : 7);
                }
              }
            }
          }
        }

        // 2. Dynamic 2D Physical Plugs & Ink Conduits (four hot-swappable plugins)
        const isHorizontal =
          p.width >= 1024 && containerEl.getAttribute('data-plugin-layout') !== 'tray';
        const pluginConfigs: { id: PluginId; defaultSide: 'left' | 'right' | 'top' | 'bottom'; color: string }[] = [
          { id: 'casebook', defaultSide: 'left', color: '#D94322' },
          { id: 'video-digest', defaultSide: 'left', color: '#235789' },
          { id: 'github-daily', defaultSide: 'left', color: '#1D6F42' },
          { id: 'wechat-summary', defaultSide: 'right', color: '#20775D' },
        ];

        const hubTopY = hubRect.top - cRect.top;
        const hubBottomY = hubRect.bottom - cRect.top;
        const hubHalfW = Math.max(1, hubRect.width * 0.5);
        const hubHalfH = Math.max(1, hubRect.height * 0.5);

        pluginConfigs.forEach((cfg, idx) => {
          const cardEl = containerEl.querySelector(`[data-socket-plugin="${cfg.id}"]`);
          if (!cardEl) return;
          const cardRect = cardEl.getBoundingClientRect();
          const mounted = st.activePlugins.includes(cfg.id);

          const isDragged = Boolean(
            st.dragVisual?.kind === 'plugin' && st.dragVisual.pluginId === cfg.id
          );
          const cordSnapped = isDragged && Boolean(st.dragVisual?.cordSnapped);

          const cardLeft = cardRect.left - cRect.left;
          const cardRight = cardRect.right - cRect.left;
          const cardTop = cardRect.top - cRect.top;
          const cardBottom = cardRect.bottom - cRect.top;
          const cardCenterX = cardLeft + cardRect.width * 0.5;
          const cardCenterY = cardTop + cardRect.height * 0.5;

          const attrSide = cardEl.getAttribute('data-usb-dock-side') as
            | 'left'
            | 'right'
            | 'top'
            | 'bottom'
            | null;
          const normX = (cardCenterX - hubCenterX) / hubHalfW;
          const normY = (cardCenterY - hubCenterY) / hubHalfH;
          const resolvedSide: 'left' | 'right' | 'top' | 'bottom' = isHorizontal
            ? attrSide ?? (Math.abs(normX) >= Math.abs(normY) ? (normX < 0 ? 'left' : 'right') : normY >= 0 ? 'bottom' : 'top')
            : 'bottom';

          const connectVertical = resolvedSide === 'top' || resolvedSide === 'bottom';
          const onLeft = resolvedSide === 'left';
          const onBottom = resolvedSide === 'bottom';

          let startX: number;
          let startY: number;
          let endX: number;
          let endY: number;

          if (!isHorizontal) {
            // Mobile / portrait tray sits below Core: connect neatly from USB top stub up to Core bottom wall
            startX = cardCenterX;
            startY = cardTop;
            endX = Math.max(hubLeftX + 42, Math.min(hubRightX - 42, cardCenterX));
            endY = hubBottomY;
          } else if (connectVertical) {
            startX = cardCenterX;
            startY = onBottom ? cardTop : cardBottom;
            endX = Math.max(hubLeftX + 44, Math.min(hubRightX - 44, cardCenterX));
            endY = onBottom ? hubBottomY : hubTopY;
          } else {
            startX = onLeft ? cardRight : cardLeft;
            startY = Math.max(cardTop + 16, Math.min(cardBottom - 16, cardTop + 24));
            endX = onLeft ? hubLeftX : hubRightX;
            endY = Math.max(hubTopY + 34, Math.min(hubBottomY - 34, startY));
          }

          // Trigger plug / unplug shockwaves & recoil FX when mount state changes
          const wasMountedBefore = prevMountedSet.has(cfg.id);
          if (mounted !== wasMountedBefore) {
            if (mounted) {
              prevMountedSet.add(cfg.id);
              recoilEnergy[cfg.id] = 1;
              spawnBurst(endX, endY, cfg.color, 22);
              shockwaves.push({
                x: endX,
                y: endY,
                r: 8,
                maxR: 56,
                life: 0,
                maxLife: 24,
                color: cfg.color,
                mode: 'plug',
              });
            } else {
              prevMountedSet.delete(cfg.id);
              recoilEnergy[cfg.id] = -1;
              spawnBurst(endX, endY, '#1C1B18', 16);
              shockwaves.push({
                x: endX,
                y: endY,
                r: 10,
                maxR: 44,
                life: 0,
                maxLife: 20,
                color: '#5A554C',
                mode: 'unplug',
              });
            }
          }

          if (cordSnapped && cordSnapT[cfg.id] < 0) {
            cordSnapT[cfg.id] = 0;
            const breakX = (startX + endX) * 0.5;
            const breakY = (startY + endY) * 0.5;
            if (!prefersReducedMotion) {
              spawnBurst(breakX, breakY, cfg.color, 18);
              shockwaves.push({
                x: endX,
                y: endY,
                r: 8,
                maxR: 44,
                life: 0,
                maxLife: 16,
                color: '#D94322',
                mode: 'unplug',
              });
            }
            recoilEnergy[cfg.id] = -1.2;
          } else if (!cordSnapped && cordSnapT[cfg.id] >= 0) {
            cordSnapT[cfg.id] = -1;
          }

          recoilEnergy[cfg.id] *= 0.86;
          const edgeDist = Math.hypot(endX - startX, endY - startY);
          const dragProx = isDragged
            ? Math.max(0.08, Math.min(1, st.dragVisual?.proximity ?? 1 - edgeDist / 250))
            : 0;
          const cordStrain = isDragged
            ? Math.max(0, Math.min(1, st.dragVisual?.cordStrain ?? 0))
            : 0;

          const activeRecoil = recoilEnergy[cfg.id];
          const vibCurveBow = isDragged
            ? Math.sin(p.frameCount * (0.28 + dragProx * 0.5) + idx) * (4 + dragProx * 12)
            : activeRecoil * Math.sin(p.frameCount * 0.7) * 10;

          const cx1 = connectVertical
            ? startX + vibCurveBow * 0.45
            : startX + (endX - startX) * 0.48;
          const cy1 = connectVertical
            ? startY + (endY - startY) * 0.48
            : startY + vibCurveBow * 0.45;
          const cx2 = connectVertical
            ? endX - vibCurveBow * 0.45
            : startX + (endX - startX) * 0.52;
          const cy2 = connectVertical
            ? startY + (endY - startY) * 0.52
            : endY - vibCurveBow * 0.45;

          const wireWobbleAmp = isDragged ? 3 + cordStrain * 7 : 2.2;
          const wireVibAmp = isDragged ? cordStrain * 7 : 0;
          const isGenerating = st.generatingPlugins.includes(cfg.id);

          // Draw Core USB Port Receptacle whenever mounted OR approaching in magnetic snap range
          if (isHorizontal && (mounted || (isDragged && dragProx > 0.2))) {
            drawUsbPortReceptacle(
              endX,
              endY,
              resolvedSide,
              mounted && !cordSnapped,
              cfg.color,
              Boolean(isDragged && st.dragVisual?.overDropZone)
            );
          } else if (!isHorizontal) {
            drawUsbPortReceptacle(endX, endY, 'bottom', mounted, cfg.color, false);
          }

          if (cordSnapped) {
            drawSnappedCord(
              startX,
              startY,
              cx1,
              cy1,
              cx2,
              cy2,
              endX,
              endY,
              cfg.color,
              cordSnapT[cfg.id] < 0 ? 0 : cordSnapT[cfg.id]
            );
          } else if (mounted) {
            // Only draw a visible tether if pulled away from flush dock (damping pull) or on portrait tray
            const showSeamTether = !isHorizontal || edgeDist > 16 || cordStrain > 0.04;
            if (showSeamTether) {
              const cordBase = isGenerating ? '#1D6F42' : '#1C1B18';
              const cordBlend = cordStrain > 0.04 && !prefersReducedMotion ? Math.min(1, cordStrain * 1.15) : 0;
              if (cordBlend > 0) {
                p.stroke(p.lerpColor(p.color(cordBase), p.color('#D94322'), cordBlend));
              } else {
                p.stroke(cordBase);
              }
              p.strokeWeight(isDragged || isGenerating ? 2.4 : 1.8);
              drawWobblyCurve(
                startX,
                startY,
                cx1,
                cy1,
                cx2,
                cy2,
                endX,
                endY,
                boilStep,
                idx * 11,
                false,
                wireWobbleAmp,
                wireVibAmp
              );
            } else if (isGenerating && !prefersReducedMotion && p.frameCount % 6 === 0) {
              spawnBurst(endX, endY, '#1D6F42', 4);
            }

            // Bus energy packets: travel cleanly through the USB port seam
            if (!prefersReducedMotion && (st.isRunning || p.frameCount % 44 === idx * 16)) {
              if (packets.length < 22) {
                packets.push({
                  t: 0,
                  speed: st.isRunning ? 0.05 : 0.025,
                  route: 'in',
                  pluginId: cfg.id,
                  color: cfg.color,
                });
              }
            }

            if (!prefersReducedMotion && isGenerating && p.frameCount % 9 === idx * 4) {
              if (packets.length < 28) {
                packets.push({
                  t: 0,
                  speed: 0.08,
                  route: 'out',
                  pluginId: cfg.id,
                  color: '#1D6F42',
                });
              }
            }
          } else if (isDragged && dragProx > 0.18) {
            // Unmounted USB approaching Core: crisp dashed alignment guide into target USB slot
            const ghostStroke = p.color(st.dragVisual?.overDropZone ? '#D94322' : cfg.color);
            ghostStroke.setAlpha(Math.round(115 + dragProx * 125));
            p.stroke(ghostStroke);
            p.strokeWeight(2);
            drawWobblyCurve(
              startX,
              startY,
              cx1,
              cy1,
              cx2,
              cy2,
              endX,
              endY,
              boilStep,
              idx * 11,
              true,
              3,
              0
            );
          }

          for (let k = packets.length - 1; k >= 0; k--) {
            const pkt = packets[k];
            if (pkt.route === 'in' && pkt.pluginId === cfg.id) {
              pkt.t += pkt.speed;
              if (pkt.t >= 1) {
                packets.splice(k, 1);
                if (!prefersReducedMotion) {
                  spawnBurst(endX, endY, pkt.color, 3);
                }
              } else {
                const px = p.bezierPoint(startX, cx1, cx2, endX, pkt.t);
                const py = p.bezierPoint(startY, cy1, cy2, endY, pkt.t);
                p.fill(pkt.color);
                p.stroke('#1C1B18');
                p.strokeWeight(1.2);
                p.circle(px, py, 7);
              }
            } else if (pkt.route === 'out' && pkt.pluginId === cfg.id) {
              pkt.t += pkt.speed;
              if (pkt.t >= 1) {
                packets.splice(k, 1);
                if (!prefersReducedMotion) {
                  spawnBurst(startX, startY, '#1D6F42', 5);
                }
              } else {
                const px = p.bezierPoint(endX, cx2, cx1, startX, pkt.t);
                const py = p.bezierPoint(endY, cy2, cy1, startY, pkt.t);
                p.push();
                p.translate(px, py);
                p.rotate(Math.sin(pkt.t * Math.PI * 2) * 0.2);
                p.fill('#FFFDF8');
                p.stroke('#1D6F42');
                p.strokeWeight(1.8);
                p.rect(-5, -6, 10, 12, 2);
                p.stroke(cfg.color);
                p.strokeWeight(1.3);
                p.line(-2.5, -2, 2.5, -2);
                p.line(-2.5, 2, 2, 2);
                p.pop();
              }
            }
          }

          if (cordSnapT[cfg.id] >= 0) cordSnapT[cfg.id] += 1;
        });

        // 5. Active Drag-and-Drop Feedback:
        //    - USB Plugins: Compact USB Snap Bay Silhouette + Directional Core Reticle
        //    - Preset Stamps: Dashed targeting arc + Core reticle
        if (st.dragVisual) {
          drawDropReticle(
            hubLeftX,
            hubRect.top - cRect.top,
            hubRect.width,
            hubRect.height,
            st.dragVisual.overDropZone
          );

          if (st.dragVisual.kind === 'plugin') {
            if (st.dragVisual.overDropZone && st.dragVisual.snapDockOffset) {
              const side = st.dragVisual.dockSide ?? 'left';
              const isVert = side === 'top' || side === 'bottom';
              drawMagneticSnapBay(
                cRect.width * 0.5 + st.dragVisual.snapDockOffset.x,
                cRect.height * 0.5 + st.dragVisual.snapDockOffset.y,
                st.dragVisual.snapBayWidth ?? (isVert ? 64 : 142),
                st.dragVisual.snapBayHeight ?? (isVert ? 126 : 48),
                side
              );
            }
          } else {
            const dragLocalX = st.dragVisual.x - cRect.left;
            const dragLocalY = st.dragVisual.y - cRect.top;

            p.stroke('#D94322');
            p.strokeWeight(2);
            drawWobblyCurve(
              dragLocalX,
              dragLocalY,
              (dragLocalX + hubCenterX) * 0.5,
              dragLocalY - 24,
              (dragLocalX + hubCenterX) * 0.5,
              hubCenterY - 24,
              hubCenterX,
              hubCenterY,
              boilStep,
              99,
              true
            );

            p.fill('#D94322');
            p.noStroke();
            p.circle(hubCenterX, hubCenterY, 9);
          }
        }

        // 6. Plug / Unplug Radial Shockwaves & Ink sparks
        for (let i = shockwaves.length - 1; i >= 0; i--) {
          const sw = shockwaves[i];
          sw.life += 1;
          if (sw.life >= sw.maxLife) {
            shockwaves.splice(i, 1);
            continue;
          }
          const t = sw.life / sw.maxLife;
          const rad = p.lerp(sw.r, sw.maxR, 1 - Math.pow(1 - t, 2));
          const col = p.color(sw.color);
          col.setAlpha((1 - t) * 210);
          p.noFill();
          p.stroke(col);
          p.strokeWeight(sw.mode === 'plug' ? 2.6 : 1.8);
          if (sw.mode === 'unplug') {
            for (let a = 0; a < Math.PI * 2; a += Math.PI / 5) {
              p.arc(sw.x, sw.y, rad * 2, rad * 2, a, a + Math.PI / 10);
            }
          } else {
            p.circle(sw.x, sw.y, rad * 2);
          }
        }

        for (let i = sparks.length - 1; i >= 0; i--) {
          const sp = sparks[i];
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.vx *= 0.92;
          sp.vy *= 0.92;
          sp.life += 1;
          if (sp.life >= sp.maxLife) {
            sparks.splice(i, 1);
            continue;
          }
          const alpha = (1 - sp.life / sp.maxLife) * 255;
          const col = p.color(sp.color);
          col.setAlpha(alpha);
          p.stroke(col);
          p.strokeWeight(1.8);
          p.line(sp.x, sp.y, sp.x - sp.vx * 2.4, sp.y - sp.vy * 2.4);
        }
      };
    };

    instance = new p5(sketch, host);

    let resizeTimer: number | null = null;
    observer = new ResizeObserver(() => {
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (instance && host) {
          instance.resizeCanvas(host.clientWidth || 1200, host.clientHeight || 680);
        }
      }, 45);
    });
    observer.observe(host);

    visibilityObserver = new IntersectionObserver(
      (entries) => {
        if (!instance) return;
        const visible = entries[0]?.isIntersecting ?? true;
        if (visible) {
          instance.loop();
        } else {
          instance.noLoop();
        }
      },
      { threshold: 0.05 }
    );
    visibilityObserver.observe(host);

    return () => {
      if (resizeTimer) window.clearTimeout(resizeTimer);
      observer?.disconnect();
      visibilityObserver?.disconnect();
      instance?.remove();
    };
  }, [containerRef]);

  return (
    <div
      ref={hostRef}
      data-testid="p5-sketch-stage"
      aria-hidden="true"
      className="pointer-events-auto absolute inset-0 z-0 overflow-hidden"
    />
  );
}
