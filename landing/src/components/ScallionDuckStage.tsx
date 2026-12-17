import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Lang, PluginId } from '../data/casebookData';
import { playDuckHonkSound, playStepClickSound } from '../utils/soundFx';
import {
  GearZone,
  getGearTrainState,
  getStopMotionIntervalMs,
  getStopMotionPose,
  resolveDuckMood,
  TOTAL_STOP_MOTION_FRAMES,
} from '../utils/stopMotionMascot';

export type PanelMode = 'install' | 'run' | 'turbo';

interface ScallionDuckStageProps {
  lang: Lang;
  activePlugins: PluginId[];
  speedMode: '1x' | '60x';
  isRunning: boolean;
  isNight: boolean;
  clockStr: string;
  simulatedMinutes: number;
  mascotForm?: 'commander' | 'tricycle';
  externalTurbo?: boolean;
  externalBubbleText?: string | null;
  standbyEmpty?: boolean;
  onBoostPulse: () => void;
  mode: PanelMode;
  onCycleMode: () => void;
}

const COMMANDER_QUOTES_ZH = [
  '脚手架已通电 · 四插件共有底座就绪',
  '白天就刷五分钟，晚上脚本准点递案卷',
  'CLI 采证 → Cron 提审 → 图表出庭',
  '电脑已关机，24h 云端哨兵继续盯梢中',
];

const COMMANDER_QUOTES_EN = [
  '“I will watch you forever.” (Self-audit only!)',
  'Swore five minutes? Pipeline files the docket tonight',
  'CLI evidence → Cron docket → charts take the stand',
  'Laptop sleeps · cloud patrol keeps running 24/7',
];

const QUOTES_ZH = [
  '涡轮咬合：60x 视奸流水线全速出图中',
  '一次出四份：PNG 发私聊，HTML 离线点着玩',
  'claim → 发送 → commit，绝不半夜刷屏骚扰',
  '只读快照 ≠ 编造时长，没采到老实写「未知」',
];

const QUOTES_EN = [
  'Turbo ON: 60x self-audit pipeline full speed',
  '4 formats in one run: PNG, HTML, MD & JSON',
  'Idempotent claim → send → commit, zero spam',
  'Read-only snapshots · missing days stay Unknown',
];

function buildGearPath(cx: number, cy: number, outerR: number, teeth: number): string {
  const innerR = outerR * 0.77;
  const pts: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2;
    const a1 = ((i + 0.18) / teeth) * Math.PI * 2;
    const a2 = ((i + 0.48) / teeth) * Math.PI * 2;
    const a3 = ((i + 0.68) / teeth) * Math.PI * 2;
    pts.push(
      `${i === 0 ? 'M' : 'L'} ${(cx + Math.cos(a0) * innerR).toFixed(1)} ${(cy + Math.sin(a0) * innerR).toFixed(1)}`,
      `L ${(cx + Math.cos(a1) * outerR).toFixed(1)} ${(cy + Math.sin(a1) * outerR).toFixed(1)}`,
      `L ${(cx + Math.cos(a2) * outerR).toFixed(1)} ${(cy + Math.sin(a2) * outerR).toFixed(1)}`,
      `L ${(cx + Math.cos(a3) * innerR).toFixed(1)} ${(cy + Math.sin(a3) * innerR).toFixed(1)}`
    );
  }
  return `${pts.join(' ')} Z`;
}

export function ScallionDuckStage({
  lang,
  activePlugins,
  speedMode,
  isRunning,
  isNight,
  simulatedMinutes,
  mascotForm = 'commander',
  externalTurbo = false,
  externalBubbleText = null,
  standbyEmpty = false,
  onBoostPulse,
  mode,
  onCycleMode,
}: ScallionDuckStageProps) {
  const uid = useId().replace(/:/g, '');
  const leekGradId = `leek-grad-${uid}`;
  const leekCmdGradId = `leek-cmd-${uid}`;
  const lensClipL = `lens-l-${uid}`;
  const lensClipR = `lens-r-${uid}`;
  const headlampGradId = `headlamp-${uid}`;

  const [frame, setFrame] = useState(0);
  const turboActive = mode === 'turbo';
  const [honking, setHonking] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [duckHovered, setDuckHovered] = useState(false);
  const [hoveredGear, setHoveredGear] = useState<GearZone | null>(null);
  const [steerX, setSteerX] = useState(0);
  const [quoteIdx, setQuoteIdx] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const honkTimerRef = useRef<number | null>(null);

  const mountedCount = activePlugins.length;
  const isTurboEffective = turboActive || externalTurbo;
  const mood = resolveDuckMood({
    mountedCount,
    boosted: isTurboEffective,
    honking,
    speedMode,
    isNight,
    isRunning,
  });

  const intervalMs = getStopMotionIntervalMs(mood);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      setFrame((f) => (f + 1) % TOTAL_STOP_MOTION_FRAMES);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [intervalMs]);

  useEffect(() => {
    return () => {
      if (honkTimerRef.current) window.clearTimeout(honkTimerRef.current);
    };
  }, []);

  const pose = useMemo(() => getStopMotionPose(frame, mood), [frame, mood]);

  const hasCasebook = activePlugins.includes('casebook');
  const hasVideo = activePlugins.includes('video-digest');

  const gearTrain = useMemo(
    () =>
      getGearTrainState({
        pose,
        mood,
        steerX,
        hoveredGear,
        hasCasebook,
        hasVideo,
      }),
    [pose, mood, steerX, hoveredGear, hasCasebook, hasVideo]
  );

  const handleToggleTurboMode = () => {
    onCycleMode();
  };

  // React to external mode changes (header dial) with the same honk / step feedback
  const boostPulseRef = useRef(onBoostPulse);
  const prevModeRef = useRef<PanelMode>(mode);
  useEffect(() => {
    boostPulseRef.current = onBoostPulse;
  }, [onBoostPulse]);

  useEffect(() => {
    const prev = prevModeRef.current;
    prevModeRef.current = mode;
    if (mode === 'turbo' && prev !== 'turbo') {
      if (honkTimerRef.current) window.clearTimeout(honkTimerRef.current);
      playDuckHonkSound();
      setQuoteIdx((idx) => (idx + 1) % QUOTES_ZH.length);
      setHonking(true);
      setFrame((f) => (f + 1) % TOTAL_STOP_MOTION_FRAMES);
      boostPulseRef.current();
      honkTimerRef.current = window.setTimeout(() => setHonking(false), 780);
    } else if (mode !== 'turbo' && prev === 'turbo') {
      playStepClickSound();
      setHonking(false);
    }
  }, [mode]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const norm = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    setSteerX(Math.max(-44, Math.min(44, Math.round(norm * 42))));
  };

  const mainFlywheelPath = useMemo(() => buildGearPath(0, 0, 28, 12), []);
  const leftGearPath = useMemo(() => buildGearPath(0, 0, 20, 9), []);
  const rightGearPath = useMemo(() => buildGearPath(0, 0, 21, 9), []);
  const cronPinionPath = useMemo(() => buildGearPath(0, 0, 13, 7), []);
  const dynoRollerPath = useMemo(() => buildGearPath(0, 0, 8.5, 8), []);

  // When hovering a gear directly, lean duck gently toward that gear zone
  const effectiveSteerX =
    hoveredGear === 'left'
      ? Math.min(steerX, -28)
      : hoveredGear === 'right'
        ? Math.max(steerX, 28)
        : steerX;

  const isTricycle = mascotForm === 'tricycle';
  const duckBaseX = isTricycle
    ? 240 + effectiveSteerX
    : 240 + Math.round(effectiveSteerX * 0.24);
  const wheelieDeg = mood === 'turbo' ? -6.5 : honking ? -4 : effectiveSteerX * 0.08;
  const headLeanDeg = Number((effectiveSteerX * 0.08).toFixed(2));
  const dashOffset = -(pose.frameIndex * (mood === 'turbo' ? 14 : 9));

  const hourAngleDeg = (((simulatedMinutes / 60) % 12) / 12) * 360 - 90;
  const minAngleDeg = ((simulatedMinutes % 60) / 60) * 360 - 90;

  let bubbleText = '';
  if (externalBubbleText) {
    bubbleText = externalBubbleText;
  } else if (turboActive) {
    bubbleText = isTricycle
      ? lang === 'zh'
        ? QUOTES_ZH[quoteIdx]
        : QUOTES_EN[quoteIdx]
      : lang === 'zh'
        ? COMMANDER_QUOTES_ZH[quoteIdx]
        : COMMANDER_QUOTES_EN[quoteIdx];
  } else if (duckHovered) {
    bubbleText =
      lang === 'zh' ? '挤压齿轮组！扭矩向两侧溢出中' : 'Squeezing gears! Torque spike!';
  } else if (hoveredGear === 'left') {
    bubbleText =
      lang === 'zh'
        ? hasCasebook
          ? 'B站日报齿轮组：只读快照 → 5 周期四件套出庭'
          : '左侧空闲插槽：拖入「B站日报」开始自我视奸'
        : hasCasebook
          ? 'Bili Daily gear: snapshots → 5-period bundle'
          : 'Left bay idle · plug Bili Daily in';
  } else if (hoveredGear === 'right') {
    bubbleText =
      lang === 'zh'
        ? hasVideo
          ? '视频总结齿轮组：字幕/ASR/OCR → 切片笔记'
          : '右侧空闲插槽：拖入「视频总结」拯救收藏夹'
        : hasVideo
          ? 'Digest gear: captions/ASR/OCR → notes'
          : 'Right bay idle · plug Video Digest in';
  } else if (hoveredGear === 'center') {
    bubbleText =
      lang === 'zh'
        ? '共有飞轮：一套脚手架喂饱三条流水线 · 点我加速'
        : 'Shared flywheel: one scaffold, three skills · Click turbo';
  } else if (standbyEmpty) {
    bubbleText =
      lang === 'zh'
        ? '脚手架尚未通电 · 点上方「模拟安装」唤醒流水线'
        : 'Scaffold standby · Click Install above!';
  } else if (mountedCount === 0) {
    bubbleText = lang === 'zh' ? '插槽空着呢 · 把技能卡拖进核心开工' : 'Plug a skill card to start!';
  } else {
    bubbleText =
      lang === 'zh' ? '悬停角色挤齿轮 · 移向左右看各条流水线' : 'Hover center to squeeze gears · Click turbo';
  }

  const showBubble =
    hovered || duckHovered || hoveredGear !== null || honking || turboActive || Boolean(externalBubbleText);

  const modeStatusText =
    mode === 'install'
      ? lang === 'zh'
        ? '安装态'
        : 'INSTALL'
      : isTurboEffective
    ? isTricycle
      ? lang === 'zh'
        ? '涡轮全速'
        : 'TURBO ON'
      : lang === 'zh'
        ? '推演全速'
        : 'OVERDRIVE'
    : mood === 'honk'
      ? isTricycle
        ? lang === 'zh'
          ? '嘎！出发'
          : 'QUACK!'
        : lang === 'zh'
          ? '计划通!'
          : 'KEIKAKU!'
      : mood === 'night'
        ? lang === 'zh'
          ? '夜灯巡逻'
          : 'NIGHT'
        : standbyEmpty
          ? lang === 'zh'
            ? '司令待命'
            : 'STANDBY'
          : isTricycle
            ? lang === 'zh'
              ? '定格巡航'
              : 'CRUISE'
            : lang === 'zh'
              ? '定格监工'
              : 'ONLINE';

  const beltStrokeColor = isTurboEffective
    ? '#D94322'
    : gearTrain.engagedZone === 'left' && hasCasebook
      ? '#D94322'
      : gearTrain.engagedZone === 'right' && hasVideo
        ? '#235789'
        : '#1C1B18';

  const glassesGlowFill = isTurboEffective || honking ? '#FFFFFF' : '#F8FAFC';

  // Hovering the center character squashes it elastically and physically squeezes gears outward
  const leftGearX = duckHovered ? 82 : 104;
  const leftGearY = duckHovered ? 112 : 104;
  const flywheelX = duckHovered ? 123 : 150;
  const flywheelY = duckHovered ? 94 : 88;
  const rightGearX = duckHovered ? 392 : 368;
  const rightGearY = duckHovered ? 108 : 100;
  const cronPinionX = duckHovered ? 421 : 399;
  const cronPinionY = duckHovered ? 82 : 78;
  const gearSqueezeTransition = 'transform 240ms cubic-bezier(0.22, 1.35, 0.36, 1)';
  const gearScale = duckHovered ? 0.92 : 1;
  const sparkMidX = (leftGearX + flywheelX) / 2;
  const sparkMidY = (leftGearY + flywheelY) / 2;

  return (
    <div
      ref={stageRef}
      onClick={handleToggleTurboMode}
      onPointerMove={handlePointerMove}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => {
        setHovered(false);
        setDuckHovered(false);
        setHoveredGear(null);
        setSteerX(0);
      }}
      className="relative h-full w-full cursor-pointer select-none overflow-hidden rounded-lg"
    >
      {/* Full-Stage Interactive Stop-Motion SVG (Adaptive Scaling via xMidYMid meet) */}
      <svg
        viewBox="0 0 480 184"
        preserveAspectRatio="xMidYMid meet"
        className="h-full w-full block"
        role="img"
        aria-label={
          isTricycle
            ? lang === 'zh'
              ? '刷案簿共有脚手架与双插件齿轮联动演示舞台'
              : 'Shared CLI scaffold and coupled plugin gear stage'
            : lang === 'zh'
              ? '刷案簿共有脚手架待命与定格齿轮动画舞台'
              : 'Shared CLI scaffold standby gear stage'
        }
      >
        <defs>
          {/* Authentic Leek/Scallion Vertical Gradient fading right above eyebrows into pure Duck White */}
          <linearGradient id={leekGradId} x1="0" y1="-54" x2="0" y2="4" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D4F358" />
            <stop offset="52%" stopColor="#BFE949" />
            <stop offset="78%" stopColor="#E5F9A8" />
            <stop offset="100%" stopColor="#FFFFFF" />
          </linearGradient>

          {/* Commander Crest Gradient */}
          <linearGradient id={leekCmdGradId} x1="0" y1="-72" x2="0" y2="-16" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#CCE854" />
            <stop offset="48%" stopColor="#B8DC47" />
            <stop offset="80%" stopColor="#EBF8BA" />
            <stop offset="100%" stopColor="#FFFFFF" />
          </linearGradient>

          <clipPath id={lensClipL}>
            <path d="M -21 -8 L -4 -6 L -5 6 C -11 8, -19 6, -21 -8 Z" />
          </clipPath>
          <clipPath id={lensClipR}>
            <path d="M 21 -8 L 4 -6 L 5 6 C 11 8, 19 6, 21 -8 Z" />
          </clipPath>

          <linearGradient id={headlampGradId} x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#FDE047" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#FDE047" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Background Blueprint Construction Guides */}
        <g data-blueprint-part="axis" opacity="0.2" stroke="#1C1B18" strokeWidth="1" strokeDasharray="3 4">
          <line x1="20" y1="98" x2="460" y2="98" />
          <line x1="240" y1="12" x2="240" y2="174" />
        </g>

        {/* COUPLED MECHANICAL DRIVE BELTS & CHAIN LINKING DUCK DYNO ROLLERS TO GEARS */}
        <g data-blueprint-part="belt">
          {/* Lower Belt Span: Flexes dynamically when hovering center character squeezes gears outward */}
          <path
            d={`M ${leftGearX} ${leftGearY} L ${flywheelX} ${flywheelY} L ${rightGearX} ${rightGearY} L 296 161 L 204 161 Z`}
            fill="none"
            stroke={duckHovered ? '#D94322' : beltStrokeColor}
            strokeWidth={turboActive || duckHovered ? '2.1' : '1.5'}
            strokeDasharray="6 4"
            strokeDashoffset={dashOffset}
            opacity={turboActive || duckHovered ? 0.88 : 0.48}
          />

          {/* Live Torque Force Line connecting engaged wheel dyno up to active gear! */}
          {(hovered || duckHovered || hoveredGear !== null || turboActive) && (
            <path
              d={
                gearTrain.engagedZone === 'left'
                  ? `M ${duckBaseX - 20} 150 Q 150 144 ${leftGearX} ${leftGearY}`
                  : gearTrain.engagedZone === 'right'
                    ? `M ${duckBaseX + 20} 150 Q 320 144 ${rightGearX} ${rightGearY}`
                    : `M ${duckBaseX - 18} 150 Q 176 132 ${flywheelX} ${flywheelY}`
              }
              fill="none"
              stroke={
                gearTrain.engagedZone === 'right'
                  ? '#235789'
                  : '#D94322'
              }
              strokeWidth="2.1"
              strokeDasharray="4 4"
              strokeDashoffset={dashOffset}
              opacity="0.82"
            />
          )}

          {/* Outward squeeze shockwave arcs when hovering center mascot */}
          {duckHovered && (
            <g stroke="#D94322" strokeWidth="1.8" strokeLinecap="round" fill="none" opacity="0.85">
              <path d="M 168 82 Q 160 98 168 114" />
              <path d="M 160 88 Q 154 98 160 108" />
              <path d="M 326 82 Q 334 98 326 114" />
              <path d="M 334 88 Q 340 98 334 108" />
            </g>
          )}
        </g>

        {/* INTERACTIVE MESHED GEAR TRAIN (Responds to Hover, Duck Squeeze, Steering, & Turbo Toggle!) */}
        <g>
          {/* Left Bay Sprocket (Casebook / report) — Physically Meshed with Center Flywheel! */}
          <g
            data-blueprint-part="left-gear"
            data-gear-zone="left"
            style={{ transition: gearSqueezeTransition }}
            transform={`translate(${leftGearX}, ${leftGearY}) scale(${gearScale})`}
            className="cursor-pointer"
            onPointerEnter={() => setHoveredGear('left')}
            onPointerLeave={() => setHoveredGear(null)}
          >
            {(gearTrain.engagedZone === 'left' || hoveredGear === 'left' || duckHovered) && (
              <circle
                cx="0"
                cy="0"
                r="25"
                fill="none"
                stroke="#D94322"
                strokeWidth="1.4"
                strokeDasharray="3 3"
                opacity="0.85"
              />
            )}
            <g transform={`rotate(${gearTrain.leftGearDeg})`}>
              <path
                d={leftGearPath}
                fill={hasCasebook ? '#FDE4DC' : '#EFE9DA'}
                stroke={hoveredGear === 'left' || duckHovered ? '#D94322' : '#1C1B18'}
                strokeWidth={hoveredGear === 'left' || duckHovered ? '2' : '1.6'}
              />
              <circle cx="0" cy="0" r="9" fill="#FAF6EE" stroke="#1C1B18" strokeWidth="1.2" />
              <line x1="-8" y1="0" x2="8" y2="0" stroke="#1C1B18" strokeWidth="1.1" />
              <circle cx="0" cy="0" r="3.4" fill={hasCasebook ? '#D94322' : '#8C8578'} />
            </g>
          </g>

          {/* Center-Left Main Flywheel (Shared Core Power Hub) — Meshes Teeth-to-Teeth with Left Gear */}
          <g
            data-blueprint-part="center-gear"
            data-gear-zone="center"
            style={{ transition: gearSqueezeTransition }}
            transform={`translate(${flywheelX}, ${flywheelY}) scale(${duckHovered ? 0.93 : 1})`}
            className="cursor-pointer"
            onPointerEnter={() => setHoveredGear('center')}
            onPointerLeave={() => setHoveredGear(null)}
          >
            {(gearTrain.engagedZone === 'center' || hoveredGear === 'center' || turboActive || duckHovered) && (
              <circle
                cx="0"
                cy="0"
                r="33"
                fill="none"
                stroke={turboActive || duckHovered ? '#D94322' : '#1C1B18'}
                strokeWidth="1.3"
                strokeDasharray="4 3"
                opacity={turboActive || duckHovered ? '0.85' : '0.45'}
              />
            )}
            <g transform={`rotate(${gearTrain.flywheelDeg})`}>
              <path
                d={mainFlywheelPath}
                fill={turboActive || duckHovered ? '#FFF1E8' : '#F4EEE1'}
                stroke={hoveredGear === 'center' || turboActive || duckHovered ? '#D94322' : '#1C1B18'}
                strokeWidth={hoveredGear === 'center' || duckHovered ? '2.1' : '1.6'}
              />
              <circle cx="0" cy="0" r="12.5" fill="#FAF6EE" stroke="#1C1B18" strokeWidth="1.3" />
              <line x1="-12" y1="0" x2="12" y2="0" stroke="#1C1B18" strokeWidth="1.2" />
              <line x1="0" y1="-12" x2="0" y2="12" stroke="#1C1B18" strokeWidth="1.2" />
              <circle cx="0" cy="0" r="4" fill="#D94322" />
            </g>
          </g>

          {/* Meshing Tooth Contact Spark between Left Gear & Main Flywheel */}
          {(gearTrain.isPowerStroke || turboActive || duckHovered || hoveredGear === 'left' || hoveredGear === 'center') &&
            (hasCasebook || duckHovered) && (
              <g style={{ transition: gearSqueezeTransition }} transform={`translate(${sparkMidX}, ${sparkMidY})`}>
                <line x1="-4" y1="-4" x2="4" y2="4" stroke="#D94322" strokeWidth="1.6" strokeLinecap="round" />
                <line x1="-4" y1="4" x2="4" y2="-4" stroke="#D94322" strokeWidth="1.6" strokeLinecap="round" />
              </g>
            )}

          {/* Right Bay Gear (Video Digest / study) — Belt-Driven & Meshes with Cron Pinion */}
          <g
            data-blueprint-part="right-gear"
            data-gear-zone="right"
            style={{ transition: gearSqueezeTransition }}
            transform={`translate(${rightGearX}, ${rightGearY}) scale(${gearScale})`}
            className="cursor-pointer"
            onPointerEnter={() => setHoveredGear('right')}
            onPointerLeave={() => setHoveredGear(null)}
          >
            {(gearTrain.engagedZone === 'right' || hoveredGear === 'right' || duckHovered) && (
              <circle
                cx="0"
                cy="0"
                r="26"
                fill="none"
                stroke="#235789"
                strokeWidth="1.4"
                strokeDasharray="3 3"
                opacity="0.85"
              />
            )}
            <g transform={`rotate(${gearTrain.rightGearDeg})`}>
              <path
                d={rightGearPath}
                fill={hasVideo ? '#DCE8F5' : '#EFE9DA'}
                stroke={hoveredGear === 'right' || duckHovered ? '#235789' : '#1C1B18'}
                strokeWidth={hoveredGear === 'right' || duckHovered ? '2' : '1.6'}
              />
              <circle cx="0" cy="0" r="9.5" fill="#FAF6EE" stroke="#1C1B18" strokeWidth="1.2" />
              <line x1="0" y1="-9" x2="0" y2="9" stroke="#1C1B18" strokeWidth="1.1" />
              <circle cx="0" cy="0" r="3.4" fill={hasVideo ? '#235789' : '#8C8578'} />
            </g>
          </g>

          {/* Right gear meshes directly into the Cron Escapement Pinion below */}
        </g>

        {/* Cron Escapement Pinion & Right-Side Bot.dot Analog Dial */}
        <g
          data-blueprint-part="pinion"
          style={{ transition: gearSqueezeTransition }}
          transform={`translate(${cronPinionX}, ${cronPinionY}) rotate(${gearTrain.cronPinionDeg})`}
          opacity="0.9"
        >
          <path d={cronPinionPath} fill="#F4EEE1" stroke="#1C1B18" strokeWidth="1.4" />
          <circle cx="0" cy="0" r="4.5" fill="#FFFDF8" stroke="#1C1B18" strokeWidth="1.1" />
        </g>

        <g data-blueprint-part="dial" transform="translate(432, 54)">
          {isNight && <circle cx="0" cy="0" r="24" fill="#FDE8C8" opacity="0.55" />}
          <circle
            cx="0"
            cy="0"
            r="17"
            fill="#FFFDF8"
            stroke={isNight ? '#B45309' : turboActive ? '#D94322' : '#1C1B18'}
            strokeWidth="1.6"
          />
          <line
            x1="-9"
            y1="5"
            x2="-15"
            y2="9"
            stroke="#D94322"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <line
            x1="0"
            y1="0"
            x2={(Math.cos((hourAngleDeg * Math.PI) / 180) * 8).toFixed(1)}
            y2={(Math.sin((hourAngleDeg * Math.PI) / 180) * 8).toFixed(1)}
            stroke="#1C1B18"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <line
            x1="0"
            y1="0"
            x2={(Math.cos((minAngleDeg * Math.PI) / 180) * 12.5).toFixed(1)}
            y2={(Math.sin((minAngleDeg * Math.PI) / 180) * 12.5).toFixed(1)}
            stroke="#D94322"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <circle cx="0" cy="0" r="2.2" fill="#1C1B18" />
        </g>

        {/* Under-Wheel Conveyor Track + Spinning Dyno Idler Rollers (Driven Directly by Duck Tires!) */}
        <g data-blueprint-part="track">
          <line data-blueprint-trace pathLength="1" x1="24" y1="158" x2="456" y2="158" stroke="#1C1B18" strokeWidth="1.8" />
          {/* Moving Conveyor Gear Rack Ticks */}
          <line
            x1="30"
            y1="162"
            x2="450"
            y2="162"
            stroke={turboActive ? '#D94322' : '#1C1B18'}
            strokeWidth="2.4"
            strokeDasharray="4 6"
            strokeDashoffset={dashOffset}
            opacity={turboActive ? 0.72 : 0.42}
          />
          {/* Spinning Under-Wheel Dyno Pulleys */}
          {[204, 250, 296].map((rx) => (
            <g key={rx} transform={`translate(${rx}, 166) rotate(${gearTrain.dynoRollerDeg})`}>
              <path
                d={dynoRollerPath}
                fill="#FAF6EE"
                stroke={turboActive ? '#D94322' : '#1C1B18'}
                strokeWidth="1.3"
              />
              <circle cx="0" cy="0" r="2.5" fill={turboActive ? '#D94322' : '#1C1B18'} />
            </g>
          ))}

          {/* Stop-Motion Speed Lines when cruising/turbo */}
          {mood !== 'idle' && (
            <g
              stroke={mood === 'turbo' ? '#D94322' : '#5A554C'}
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity={mood === 'turbo' ? 0.88 : 0.45}
            >
              <line
                x1={duckBaseX + 48 + (pose.frameIndex % 2) * 6}
                y1="124"
                x2={duckBaseX + 74 + (pose.frameIndex % 2) * 8}
                y2="124"
              />
              <line
                x1={duckBaseX + 54 - (pose.frameIndex % 2) * 4}
                y1="138"
                x2={duckBaseX + 86}
                y2="138"
              />
            </g>
          )}
        </g>

        {/* HERO MASCOT: DUAL STOP-MOTION SCALLION DUCK (Commander pre-install -> Untouched Original Tricycle post-install!) */}
        <g
          data-blueprint-part="driver"
          data-duck-mascot="true"
          data-duck-hovered={duckHovered ? 'true' : 'false'}
          data-mascot-form={mascotForm}
          data-turbo-active={turboActive ? 'true' : 'false'}
          role="button"
          tabIndex={0}
          aria-pressed={turboActive}
          aria-label={
            lang === 'zh'
              ? turboActive
                ? '点击切换回 1x 标准巡逻模式'
                : '点击开启流水线涡轮加速模式'
              : turboActive
                ? 'Click to exit Turbo Mode'
                : 'Click to enter Pipeline Turbo Mode'
          }
          onPointerEnter={() => setDuckHovered(true)}
          onPointerLeave={() => setDuckHovered(false)}
          onClick={(e) => {
            e.stopPropagation();
            handleToggleTurboMode();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleToggleTurboMode();
            }
          }}
          style={{ transition: gearSqueezeTransition }}
          transform={`translate(${duckBaseX}, ${isTricycle ? 90 : 102}) scale(${duckHovered ? 1.11 : 1}, ${duckHovered ? 0.9 : 1})`}
          className="cursor-pointer focus:outline-none"
        >
          {/* Generous invisible hit area locked strictly to mascot bounds */}
          <rect
            x={isTricycle ? -52 : -78}
            y={isTricycle ? -66 : -84}
            width={isTricycle ? 104 : 156}
            height={isTricycle ? 142 : 156}
            fill="rgba(0,0,0,0)"
            pointerEvents="all"
          />

          {!isTricycle ? (
            /* === GENDO-POSE COMMANDER SCALLION DUCK (Standby / Installing Overseer) === */
            <g>
              {isNight && (
                <polygon points="-24,-10 -150,-40 -150,34" fill={`url(#${headlampGradId})`} />
              )}
              {(isTurboEffective || honking) && (
                <g stroke="#D94322" strokeWidth="1.7" strokeLinecap="round" opacity="0.82">
                  <line x1={-66 - (pose.frameIndex % 2) * 5} y1="-22" x2="-46" y2="-16" />
                  <line x1={66 + (pose.frameIndex % 2) * 5} y1="-22" x2="46" y2="-16" />
                  <line x1={-72 - (pose.frameIndex % 2) * 4} y1="6" x2="-54" y2="8" />
                  <line x1={72 + (pose.frameIndex % 2) * 4} y1="6" x2="54" y2="8" />
                </g>
              )}
              <g
                transform={`translate(0, ${pose.bodyTy * 0.65}) rotate(${headLeanDeg}, 0, 56) scale(${pose.bodyScaleX}, ${pose.bodyScaleY})`}
              >
                {/* Dark Suit Jacket Shoulders */}
                <path
                  d="M -72 64 C -68 38, -56 26, -34 21 L -20 18 L 20 18 L 34 21 C 56 26, 68 38, 72 64 Z"
                  fill="#252D2C"
                  stroke="#1C1B18"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
                <path d="M -22 19 L 0 58 L 22 19 Z" fill="#EFECE4" stroke="#1C1B18" strokeWidth="1.8" />
                <path d="M -5 28 L 5 28 L 9 64 L -9 64 Z" fill="#7B3439" stroke="#1C1B18" strokeWidth="1.7" />
                <path d="M -38 20 L -21 20 L -27 42 L -46 34 Z" fill="#2E3736" stroke="#1C1B18" strokeWidth="2" strokeLinejoin="round" />
                <path d="M 38 20 L 21 20 L 27 42 L 46 34 Z" fill="#2E3736" stroke="#1C1B18" strokeWidth="2" strokeLinejoin="round" />
                <polygon points="13,34 22,29 24,39 14,42" fill="#2F5946" stroke="#D4B254" strokeWidth="1.7" strokeLinejoin="round" />

                {/* 3-Frond Scallion Crest + Pure White Head */}
                <g transform={`rotate(${pose.crestRotateDeg * 0.6}, 0, -4)`}>
                  <path d="M 20 -58 L 36 -51 L 23 -16 Z" fill="#A6D442" stroke="#1C1B18" strokeWidth="2.2" strokeLinejoin="round" />
                  <path
                    d="M -27 -16 C -29 -32, -33 -52, -36 -66 L -15 -65 C -12 -50, -10 -34, -8 -20 C -5 -36, -1 -56, 5 -72 L 32 -61 C 27 -40, 22 -24, 21 -12 C 25 2, 31 18, 33 27 L -33 27 C -31 18, -28 2, -27 -16 Z"
                    fill={`url(#${leekCmdGradId})`}
                    stroke="#1C1B18"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  <path
                    d="M -32 -63 L -22 -63 C -19 -46, -17 -32, -16 -22 L -25 -22 C -27 -35, -30 -49, -32 -63 Z"
                    fill="#7B9B2E"
                    opacity="0.22"
                  />
                  <ellipse cx="-21" cy="5.5" rx="6.2" ry="3.4" fill="#FF85A6" opacity="0.92" />
                  <ellipse cx="21" cy="5.5" rx="6.2" ry="3.4" fill="#FF85A6" opacity="0.92" />
                  <path d="M -13 8 C -13 0, 13 0, 13 8 C 13 13, -13 13, -13 8 Z" fill="#FFE05B" stroke="#1C1B18" strokeWidth="2.1" strokeLinejoin="round" />
                  <path d="M -21 -13.5 L -5 -8" stroke="#1C1B18" strokeWidth="2.5" strokeLinecap="round" />
                  <path d="M 21 -13.5 L 5 -8" stroke="#1C1B18" strokeWidth="2.5" strokeLinecap="round" />

                  <g>
                    <path d="M -26 -9 L -21 -8 M 26 -9 L 21 -8 M -4 -6.5 Q 0 -8 4 -6.5" stroke="#1C1B18" strokeWidth="2" strokeLinecap="round" fill="none" />
                    <path d="M -21 -8 L -4 -6 L -5 6 C -11 8, -19 6, -21 -8 Z" fill={glassesGlowFill} stroke="#1C1B18" strokeWidth="2.1" strokeLinejoin="round" />
                    <path d="M 21 -8 L 4 -6 L 5 6 C 11 8, 19 6, 21 -8 Z" fill={glassesGlowFill} stroke="#1C1B18" strokeWidth="2.1" strokeLinejoin="round" />
                    <g clipPath={`url(#${lensClipL})`}>
                      <polygon
                        points={`${pose.glintShift - 18},-12 ${pose.glintShift - 9},-12 ${pose.glintShift - 17},10 ${pose.glintShift - 26},10`}
                        fill={isTurboEffective ? '#FFE5B4' : '#DCE8F5'}
                        opacity="0.85"
                      />
                    </g>
                    <g clipPath={`url(#${lensClipR})`}>
                      <polygon
                        points={`${pose.glintShift + 6},-12 ${pose.glintShift + 15},-12 ${pose.glintShift + 7},10 ${pose.glintShift - 2},10`}
                        fill={isTurboEffective ? '#FFE5B4' : '#DCE8F5'}
                        opacity="0.85"
                      />
                    </g>
                    {(isTurboEffective || honking || pose.frameIndex % 4 === 1) && (
                      <g transform="translate(-17, -6)">
                        <line x1="-5" y1="0" x2="5" y2="0" stroke={isTurboEffective ? '#D94322' : '#1C1B18'} strokeWidth="1.5" strokeLinecap="round" />
                        <line x1="0" y1="-5" x2="0" y2="5" stroke={isTurboEffective ? '#D94322' : '#1C1B18'} strokeWidth="1.5" strokeLinecap="round" />
                      </g>
                    )}
                  </g>
                </g>

                {/* Emerald & Gold Cuffs + Clasped White Gloves */}
                <g transform={`translate(0, ${pose.claspDy})`}>
                  <path d="M -68 64 L -50 26 L -34 32 L -42 64 Z" fill="#252D2C" stroke="#1C1B18" strokeWidth="2.2" strokeLinejoin="round" />
                  <path d="M 68 64 L 50 26 L 34 32 L 42 64 Z" fill="#252D2C" stroke="#1C1B18" strokeWidth="2.2" strokeLinejoin="round" />
                  <path d="M -52 28 L -40 20 L -34 34 L -45 42 Z" fill="#2F5946" stroke="#D4B254" strokeWidth="2.1" strokeLinejoin="round" />
                  <path d="M 52 28 L 40 20 L 34 34 L 45 42 Z" fill="#2F5946" stroke="#D4B254" strokeWidth="2.1" strokeLinejoin="round" />
                  <path d="M -41 21 L -28 17 L -24 31 L -36 35 Z" fill="#5F493C" stroke="#1C1B18" strokeWidth="2" strokeLinejoin="round" />
                  <path d="M 41 21 L 28 17 L 24 31 L 36 35 Z" fill="#5F493C" stroke="#1C1B18" strokeWidth="2" strokeLinejoin="round" />
                  <path d="M -31 19 C -24 11, -12 8, -2 11 L 4 28 C -8 33, -24 34, -30 28 Z" fill="#FFFFFF" stroke="#1C1B18" strokeWidth="2.1" strokeLinejoin="round" />
                  <path d="M 31 19 C 24 11, 12 8, 2 11 L -4 28 C 8 33, 24 34, 30 28 Z" fill="#F7F5EE" stroke="#1C1B18" strokeWidth="2.1" strokeLinejoin="round" />
                  <rect x="-15" y="10" width="24" height="5.5" rx="2.7" fill="#FFFFFF" stroke="#1C1B18" strokeWidth="1.9" />
                  <rect x="-13" y="15.5" width="26" height="5.5" rx="2.7" fill="#FFFFFF" stroke="#1C1B18" strokeWidth="1.9" />
                  <rect x="-14" y="21" width="26" height="5.5" rx="2.7" fill="#F8F6F0" stroke="#1C1B18" strokeWidth="1.9" />
                  <rect x="-10" y="26.2" width="20" height="5" rx="2.5" fill="#EDEAE0" stroke="#1C1B18" strokeWidth="1.8" />
                </g>
              </g>
            </g>
          ) : (
            /* === ORIGINAL TRICYCLE SCALLION DUCK (100% Untouched Original Proportions!) === */
            <>

          {/* Night Lamp Cone when Night Patrol */}
          {isNight && (
            <polygon points="-24,38 -156,12 -156,74" fill={`url(#${headlampGradId})`} />
          )}

          {/* Ground Shadow under trike */}
          <ellipse
            cx="2"
            cy="68"
            rx={mood === 'turbo' ? 31 : 35}
            ry="4.2"
            fill="#1C1B18"
            opacity="0.14"
          />

          {/* Trailing Stop-Motion Dust Puff Clouds behind rear wheel */}
          {pose.dustOpacity > 0 && (
            <g
              transform={`translate(46, 56) scale(${pose.dustScale})`}
              opacity={pose.dustOpacity}
            >
              <circle
                cx="0"
                cy="0"
                r="5.5"
                fill={mood === 'turbo' ? '#FDE4DC' : '#FAF6EE'}
                stroke={mood === 'turbo' ? '#D94322' : '#5A554C'}
                strokeWidth="1.4"
              />
              <circle
                cx="8"
                cy="-4"
                r="3.8"
                fill={mood === 'turbo' ? '#FFE5B4' : '#FFFDF8'}
                stroke={mood === 'turbo' ? '#D94322' : '#5A554C'}
                strokeWidth="1.2"
              />
            </g>
          )}

          {/* Whole Trike + Duck Rig (Squash, Bounce, & Wheelie Tilt) */}
          <g
            transform={`translate(0, ${pose.bodyTy}) rotate(${wheelieDeg}, 14, 58) scale(${pose.bodyScaleX}, ${pose.bodyScaleY})`}
          >
            {/* 1. Rear Small Trike Wheel + Orange Frame Deck */}
            <g transform="translate(33, 55)">
              <circle cx="0" cy="0" r="8.5" fill="#4A4A4D" stroke="#1C1B18" strokeWidth="2.2" />
              <circle cx="0" cy="0" r="4.2" fill="#707076" />
              <g transform={`rotate(${pose.wheelDeg})`}>
                <line x1="-5" y1="0" x2="5" y2="0" stroke="#1C1B18" strokeWidth="1.2" />
              </g>
            </g>

            {/* Orange Scooter Deck Body */}
            <path
              d="M -21 44 L 31 46 C 35 46, 37 51, 33 54 L 18 56 L -12 53 Z"
              fill="#FF9F1C"
              stroke="#1C1B18"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />

            {/* Left Back Cyan Pedal + Webbed Duck Foot (Behind Front Wheel) */}
            <g transform={`translate(-31, ${51 + pose.leftFootDy * 0.55})`}>
              <rect
                x="-6"
                y="3"
                width="11"
                height="4"
                rx="1.8"
                fill="#66D7FA"
                stroke="#1C1B18"
                strokeWidth="1.5"
              />
              <path
                d="M -7 3 C -9 -2, 2 -4, 4 3 Z"
                fill="#FF9F1C"
                stroke="#1C1B18"
                strokeWidth="1.8"
              />
            </g>

            {/* 2. Tall Scallion / Leek Crest + Chubby Duck Body */}
            <g transform={`translate(-2, -16) rotate(${pose.crestRotateDeg}, 0, 26)`}>
              {/* Back Peek-a-boo Green Leek Frond */}
              <path
                d="M 14 -38 L 31 -32 L 18 8 Z"
                fill="#A8D843"
                stroke="#1C1B18"
                strokeWidth="2.3"
                strokeLinejoin="round"
              />

              {/* Main Scallion Crest + Duck Silhouette */}
              <path
                d="M -18 -2 C -20 -18, -24 -36, -27 -48 L -11 -47 C -8 -33, -7 -20, -6 -8 C -4 -22, -2 -40, 2 -54 L 28 -44 C 24 -25, 19 -12, 16 2 C 20 18, 22 36, 22 46 L 31 39 C 28 50, 22 57, 13 60 C -4 62, -20 60, -24 53 C -26 42, -23 20, -18 -2 Z"
                fill={`url(#${leekGradId})`}
                stroke="#1C1B18"
                strokeWidth="2.6"
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {/* Subtle Paper Belly Shading */}
              <path
                d="M 15 24 C 18 35, 16 49, 10 54 C 14 48, 15 36, 13 24 Z"
                fill="#E8E4DA"
                opacity="0.6"
              />

              {/* Expressive Face Group */}
              <g>
                {/* Rosy Pink Cheeks */}
                <ellipse cx="-16" cy="14" rx="5.2" ry="3.1" fill="#FF84A6" opacity="0.9" />
                <ellipse cx="14" cy="14.5" rx="5.2" ry="3.1" fill="#FF84A6" opacity="0.9" />

                {/* Eyes & Brows per Mood */}
                {mood === 'honk' ? (
                  <g stroke="#1C1B18" strokeWidth="2.2" strokeLinecap="round" fill="none">
                    <path d="M -14 9 Q -10 3, -6 9" />
                    <path d="M 5 9 Q 9 3, 13 9" />
                  </g>
                ) : mood === 'turbo' ? (
                  <g stroke="#1C1B18" strokeWidth="2.2" strokeLinecap="round" fill="none">
                    <path d="M -14 4 L -7 7 L -13 10" />
                    <path d="M 12 4 L 5 7 L 11 10" />
                  </g>
                ) : mood === 'night' ? (
                  <g>
                    <line
                      x1="-14"
                      y1="3"
                      x2="-6"
                      y2="5.5"
                      stroke="#1C1B18"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <line
                      x1="13"
                      y1="3"
                      x2="5"
                      y2="5.5"
                      stroke="#1C1B18"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <ellipse cx="-10" cy="8.5" rx="3.4" ry="1.8" fill="#1C1B18" />
                    <ellipse cx="8.5" cy="8.5" rx="3.4" ry="1.8" fill="#1C1B18" />
                  </g>
                ) : (
                  <g>
                    {/* Determined brows */}
                    <line
                      x1="-14"
                      y1="2.5"
                      x2="-6"
                      y2="5"
                      stroke="#1C1B18"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <line
                      x1="13"
                      y1="2.5"
                      x2="5"
                      y2="5"
                      stroke="#1C1B18"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <ellipse cx="-9.5" cy="8.2" rx="3.2" ry="2.4" fill="#1C1B18" />
                    <ellipse cx="8" cy="8.2" rx="3.2" ry="2.4" fill="#1C1B18" />
                    <circle cx="-10.5" cy="7.5" r="0.85" fill="#FFFDF8" />
                    <circle cx="7" cy="7.5" r="0.85" fill="#FFFDF8" />
                  </g>
                )}

                {/* Plump Yellow Duck Bill + Signature Puffed Cheek Arc */}
                <path
                  d={
                    honking
                      ? 'M -14 17 C -14 9, 4 9, 5 17 C 4 25, -14 25, -14 17 Z'
                      : 'M -14 17 C -14 10, 4 10, 5 17 C 5 22, -14 23, -14 17 Z'
                  }
                  fill="#FFE05B"
                  stroke="#1C1B18"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
                {!honking && (
                  <path
                    d="M -10 21 Q -4.5 25, 1 21"
                    fill="#ECA928"
                    stroke="#1C1B18"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                )}
                {honking && (
                  <ellipse
                    cx="-4.5"
                    cy="20"
                    rx="4.2"
                    ry="2.4"
                    fill="#D94322"
                    stroke="#1C1B18"
                    strokeWidth="1.4"
                  />
                )}
                {/* Puffed Cheek Crease (`)`) */}
                <path
                  d="M 5 11.5 C 11 14, 11 21, 4.5 24"
                  fill="none"
                  stroke="#1C1B18"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </g>
            </g>

            {/* Left Back Wing Reaching Handlebar */}
            <path
              d="M -21 15 C -33 17, -42 25, -36 28 C -29 29, -22 25, -18 22 Z"
              fill="#FFFFFF"
              stroke="#1C1B18"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />

            {/* 3. Steering Column & Cyan/Yellow Handlebars */}
            <g transform={`translate(-22, 26) rotate(${pose.handlebarTiltDeg})`}>
              <rect
                x="-3.8"
                y="0"
                width="7.6"
                height="24"
                rx="2"
                fill="#FFE227"
                stroke="#1C1B18"
                strokeWidth="2.2"
              />
              <rect
                x="-19"
                y="-3.5"
                width="36"
                height="7.5"
                rx="3.6"
                fill="#FFE227"
                stroke="#1C1B18"
                strokeWidth="2.2"
              />
              <rect
                x="-21"
                y="-3.5"
                width="10"
                height="7.5"
                rx="3.4"
                fill="#66D7FA"
                stroke="#1C1B18"
                strokeWidth="2"
              />
              <rect
                x="9"
                y="-3.5"
                width="10"
                height="7.5"
                rx="3.4"
                fill="#66D7FA"
                stroke="#1C1B18"
                strokeWidth="2"
              />
            </g>

            {/* Right Front Wing Holding Handlebar */}
            <path
              d="M -2 12 C -12 18, -14 26, -6 29 C 1 30, 6 22, 4 14 Z"
              fill="#FFFFFF"
              stroke="#1C1B18"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />

            {/* 4. Big Front Wheel + Orange Fork + Front Foot & Pedal */}
            <g transform="translate(-21, 51)">
              <circle cx="0" cy="0" r="15.5" fill="#4B4B4E" stroke="#1C1B18" strokeWidth="2.5" />
              <circle cx="0" cy="0" r="8.2" fill="#6F7076" />
              <g transform={`rotate(${pose.wheelDeg})`}>
                <line x1="-11" y1="0" x2="11" y2="0" stroke="#2D2D30" strokeWidth="1.8" />
                <line x1="0" y1="-11" x2="0" y2="11" stroke="#2D2D30" strokeWidth="1.8" />
                <circle cx="0" cy="-12.5" r="1.4" fill="#FAF6EE" />
              </g>
              <circle cx="0" cy="0" r="3" fill="#FF9F1C" stroke="#1C1B18" strokeWidth="1.4" />
            </g>

            {/* Orange Fork Hood */}
            <path
              d="M -27 42 C -22 39, -15 41, -13 46 L -28 47 Z"
              fill="#FF9F1C"
              stroke="#1C1B18"
              strokeWidth="2.1"
              strokeLinejoin="round"
            />

            {/* Front Right Orange Duck Foot + Cyan Pedal */}
            <g transform={`translate(-14, ${53 + pose.rightFootDy})`}>
              <rect
                x="-6"
                y="4"
                width="13"
                height="4.5"
                rx="2"
                fill="#66D7FA"
                stroke="#1C1B18"
                strokeWidth="1.6"
              />
              <path
                d="M -5 4 C -4 -2, 3 -3, 7 4 Z"
                fill="#FF9F1C"
                stroke="#1C1B18"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </g>
          </g>
            </>
          )}

        </g>

        {/* Speech Bubble Overlay (outside mascot hitbox & bounded clear of Cron Clock x=415) */}
        {showBubble && (
          <g data-blueprint-part="callout"
            transform={`translate(${duckBaseX + (duckBaseX > 230 ? -178 : 26)}, ${isTricycle ? 46 : 36})`}
            className="pointer-events-none"
          >
            <rect
              x="0"
              y="0"
              width="156"
              height="24"
              rx="6"
              fill="#FFFDF8"
              stroke={turboActive ? '#D94322' : '#1C1B18'}
              strokeWidth="1.6"
            />
            {duckBaseX > 230 ? (
              <>
                <path
                  d="M 142 24 L 150 30 L 148 24 Z"
                  fill="#FFFDF8"
                  stroke={turboActive ? '#D94322' : '#1C1B18'}
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <line x1="142" y1="24" x2="148" y2="24" stroke="#FFFDF8" strokeWidth="2.2" />
              </>
            ) : (
              <>
                <path
                  d="M 8 24 L 2 30 L 16 24 Z"
                  fill="#FFFDF8"
                  stroke={turboActive ? '#D94322' : '#1C1B18'}
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <line x1="8" y1="24" x2="15" y2="24" stroke="#FFFDF8" strokeWidth="2.2" />
              </>
            )}
            <text
              x="78"
              y="15.5"
              textAnchor="middle"
              className={`text-[9.5px] font-bold ${turboActive ? 'fill-[#D94322]' : 'fill-[#1C1B18]'}`}
            >
              {bubbleText}
            </text>
          </g>
        )}
      </svg>

      {/* Clean Unboxed Top-Left Interactive Mode Status & Direct Hint (No Corner Controls!) */}
      <div className="pointer-events-none absolute top-1.5 left-2.5 flex items-center gap-2 text-[10px] font-semibold text-[#5A554C]">
        <span className="font-mono font-bold text-[#D94322]">{modeStatusText}</span>
        <span className="hidden sm:inline" aria-hidden="true">
          ·
        </span>
        <span className="hidden sm:inline">
          {isTricycle
            ? turboActive
              ? lang === 'zh'
                ? '涡轮联动中 · 再点恢复巡航'
                : 'Turbo coupled · Click to cruise'
              : lang === 'zh'
                ? '悬停角色挤压齿轮 · 点击切换涡轮'
                : 'Hover to squeeze gears · Click to toggle Turbo'
            : turboActive
              ? lang === 'zh'
                ? '推演模式中 · 再点恢复待命'
                : 'Overdrive active · Click to rest'
              : lang === 'zh'
                ? '悬停角色挤压齿轮 · 点击切换推演'
                : 'Hover to squeeze gears · Click for Overdrive'}
        </span>
      </div>
    </div>
  );
}
