export type DuckMood = 'cruise' | 'turbo' | 'honk' | 'night' | 'idle';

export interface StopMotionPose {
  frameIndex: number;
  wheelDeg: number;
  bodyTy: number;
  bodyScaleX: number;
  bodyScaleY: number;
  crestRotateDeg: number;
  leftFootDy: number;
  rightFootDy: number;
  handlebarTiltDeg: number;
  dustScale: number;
  dustOpacity: number;
  glintShift: number;
  claspDy: number;
}

export const TOTAL_STOP_MOTION_FRAMES = 8;

const KEYFRAME_TABLE: Omit<StopMotionPose, 'frameIndex' | 'glintShift' | 'claspDy'>[] = [
  {
    wheelDeg: 0,
    bodyTy: 0,
    bodyScaleX: 1,
    bodyScaleY: 1,
    crestRotateDeg: -2.2,
    leftFootDy: -3.2,
    rightFootDy: 3.2,
    handlebarTiltDeg: -1.4,
    dustScale: 0.72,
    dustOpacity: 0.85,
  },
  {
    wheelDeg: 45,
    bodyTy: -2.4,
    bodyScaleX: 0.98,
    bodyScaleY: 1.03,
    crestRotateDeg: 1.4,
    leftFootDy: -1.4,
    rightFootDy: 1.4,
    handlebarTiltDeg: 0.5,
    dustScale: 1.0,
    dustOpacity: 0.95,
  },
  {
    wheelDeg: 90,
    bodyTy: 0.8,
    bodyScaleX: 1.025,
    bodyScaleY: 0.97,
    crestRotateDeg: 3.1,
    leftFootDy: 2.2,
    rightFootDy: -2.2,
    handlebarTiltDeg: 1.6,
    dustScale: 1.18,
    dustOpacity: 0.6,
  },
  {
    wheelDeg: 135,
    bodyTy: -1.6,
    bodyScaleX: 0.99,
    bodyScaleY: 1.015,
    crestRotateDeg: 0.4,
    leftFootDy: 3.4,
    rightFootDy: -3.4,
    handlebarTiltDeg: 0.2,
    dustScale: 0.55,
    dustOpacity: 0.3,
  },
  {
    wheelDeg: 180,
    bodyTy: 0.2,
    bodyScaleX: 1.01,
    bodyScaleY: 0.99,
    crestRotateDeg: -2.8,
    leftFootDy: 2.8,
    rightFootDy: -2.8,
    handlebarTiltDeg: -1.1,
    dustScale: 0.8,
    dustOpacity: 0.88,
  },
  {
    wheelDeg: 225,
    bodyTy: -2.8,
    bodyScaleX: 0.975,
    bodyScaleY: 1.035,
    crestRotateDeg: -0.6,
    leftFootDy: 0.6,
    rightFootDy: -0.6,
    handlebarTiltDeg: 0.7,
    dustScale: 1.08,
    dustOpacity: 0.92,
  },
  {
    wheelDeg: 270,
    bodyTy: 1.1,
    bodyScaleX: 1.03,
    bodyScaleY: 0.965,
    crestRotateDeg: 2.8,
    leftFootDy: -2.1,
    rightFootDy: 2.1,
    handlebarTiltDeg: 1.5,
    dustScale: 1.24,
    dustOpacity: 0.52,
  },
  {
    wheelDeg: 315,
    bodyTy: -1.2,
    bodyScaleX: 0.995,
    bodyScaleY: 1.01,
    crestRotateDeg: -1.1,
    leftFootDy: -3.5,
    rightFootDy: 3.5,
    handlebarTiltDeg: -0.4,
    dustScale: 0.48,
    dustOpacity: 0.25,
  },
];

export function getStopMotionPose(frame: number, mood: DuckMood): StopMotionPose {
  const normalized = ((Math.floor(frame) % TOTAL_STOP_MOTION_FRAMES) + TOTAL_STOP_MOTION_FRAMES) % TOTAL_STOP_MOTION_FRAMES;
  const base = KEYFRAME_TABLE[normalized];
  const amp = mood === 'turbo' ? 1.45 : mood === 'honk' ? 1.3 : mood === 'idle' ? 0.35 : 1;
  const glintShift = [-14, -6, 2, 10, 18, -10, -2, 8][normalized];
  const claspDy = Number((base.bodyTy * (mood === 'turbo' ? -0.9 : -0.45)).toFixed(2));

  return {
    frameIndex: normalized,
    wheelDeg: base.wheelDeg,
    bodyTy: Number((base.bodyTy * amp).toFixed(2)),
    bodyScaleX: base.bodyScaleX,
    bodyScaleY: base.bodyScaleY,
    crestRotateDeg: Number((base.crestRotateDeg * amp).toFixed(2)),
    leftFootDy: Number((base.leftFootDy * (mood === 'idle' ? 0.2 : 1)).toFixed(2)),
    rightFootDy: Number((base.rightFootDy * (mood === 'idle' ? 0.2 : 1)).toFixed(2)),
    handlebarTiltDeg: Number((base.handlebarTiltDeg * amp).toFixed(2)),
    dustScale: mood === 'idle' ? 0 : base.dustScale,
    dustOpacity: mood === 'idle' ? 0 : base.dustOpacity,
    glintShift,
    claspDy,
  };
}

export function resolveDuckMood(params: {
  mountedCount: number;
  boosted: boolean;
  honking: boolean;
  speedMode: '1x' | '60x';
  isNight: boolean;
  isRunning: boolean;
}): DuckMood {
  if (params.honking) return 'honk';
  if (params.boosted || params.isRunning || params.speedMode === '60x') return 'turbo';
  if (params.mountedCount === 0) return 'idle';
  if (params.isNight) return 'night';
  return 'cruise';
}

export function getStopMotionIntervalMs(mood: DuckMood): number {
  if (mood === 'turbo') return 64; // Snappy ~15.6 fps turbo cel cadence
  if (mood === 'honk') return 82;
  if (mood === 'idle') return 210; // Gentle breathing idle cel cadence
  return 108; // Classic ~9.2 fps tactile stop-motion cadence
}

export type GearZone = 'left' | 'center' | 'right';

export interface GearTrainState {
  engagedZone: GearZone;
  flywheelDeg: number;
  leftGearDeg: number;
  rightGearDeg: number;
  cronPinionDeg: number;
  dynoRollerDeg: number;
  isPowerStroke: boolean;
}

export function getEngagedGearZone(
  steerX: number,
  hoveredGear: GearZone | null
): GearZone {
  if (hoveredGear) return hoveredGear;
  if (steerX <= -14) return 'left';
  if (steerX >= 14) return 'right';
  return 'center';
}

export function getGearTrainState(params: {
  pose: StopMotionPose;
  mood: DuckMood;
  steerX: number;
  hoveredGear: GearZone | null;
  hasCasebook: boolean;
  hasVideo: boolean;
}): GearTrainState {
  const engagedZone = getEngagedGearZone(params.steerX, params.hoveredGear);
  const speedMul =
    params.mood === 'turbo'
      ? 1.5
      : params.mood === 'honk'
        ? 1.25
        : params.mood === 'idle'
          ? 0.25
          : 1;
  const baseDeg = params.pose.wheelDeg * speedMul;
  const isPowerStroke = params.pose.frameIndex === 1 || params.pose.frameIndex === 5;

  return {
    engagedZone,
    flywheelDeg: Number((baseDeg * 0.65).toFixed(1)),
    // Meshes directly with 12-tooth center flywheel -> counter-rotates at 12/9 (1.333x)
    leftGearDeg: params.hasCasebook ? Number((-baseDeg * 0.65 * (12 / 9)).toFixed(1)) : 0,
    // Belt-driven right gear accelerates when hovered or steered toward it
    rightGearDeg: params.hasVideo
      ? Number((baseDeg * (engagedZone === 'right' ? 1.15 : 0.85) + 18).toFixed(1))
      : 0,
    // Cron escapement pinion meshes directly with right gear
    cronPinionDeg: Number((-baseDeg * 1.35).toFixed(1)),
    dynoRollerDeg: Number((-baseDeg * 1.4).toFixed(1)),
    isPowerStroke,
  };
}
