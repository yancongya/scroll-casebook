// Synthesized mechanical foley effects via Web Audio API (zero external asset fetches)

let sharedCtx: AudioContext | null = null;
/** Global mute flag: every synthesized cue bails out early when true. */
let soundMuted = false;

export function setSoundMuted(muted: boolean): void {
  soundMuted = muted;
}

export function isSoundMuted(): boolean {
  return soundMuted;
}

function getAudioContext(): AudioContext | null {
  if (soundMuted) return null;
  if (typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;

  if (!sharedCtx) {
    sharedCtx = new AudioCtor();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {
      // Ignore autoplay errors outside user gesture
    });
  }
  return sharedCtx;
}

/** Crisp two-stage mechanical socket latch + spring thump */
export function playPlugSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Stage 1: Heavy mechanical socket seating thump
  const thump = ctx.createOscillator();
  const thumpGain = ctx.createGain();
  thump.type = 'triangle';
  thump.frequency.setValueAtTime(165, now);
  thump.frequency.exponentialRampToValueAtTime(68, now + 0.09);
  thumpGain.gain.setValueAtTime(0.22, now);
  thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
  thump.connect(thumpGain);
  thumpGain.connect(ctx.destination);
  thump.start(now);
  thump.stop(now + 0.12);

  // Stage 2: Crisp copper-prong lock click
  const click = ctx.createOscillator();
  const clickGain = ctx.createGain();
  click.type = 'square';
  click.frequency.setValueAtTime(880, now + 0.028);
  click.frequency.exponentialRampToValueAtTime(1420, now + 0.068);
  clickGain.gain.setValueAtTime(0.08, now + 0.028);
  clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
  click.connect(clickGain);
  clickGain.connect(ctx.destination);
  click.start(now + 0.028);
  click.stop(now + 0.08);
}

/**
 * Heavy structural seating when the 6-module shared scaffold finishes building:
 * low bolted base thud + three ascending ratchet notches + a final bolt-lock tick.
 * Deliberately unlike `playPlugSound` (single socket thump + one copper click).
 */
export function playScaffoldBuiltSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Bolted base plate sub thud
  const sub = ctx.createOscillator();
  const subGain = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(92, now);
  sub.frequency.exponentialRampToValueAtTime(52, now + 0.16);
  subGain.gain.setValueAtTime(0.2, now);
  subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
  sub.connect(subGain);
  subGain.connect(ctx.destination);
  sub.start(now);
  sub.stop(now + 0.21);

  // Three ratchet notches as module clamps seat in
  [0, 0.075, 0.15].forEach((offset, idx) => {
    const notch = ctx.createOscillator();
    const notchGain = ctx.createGain();
    notch.type = 'square';
    const baseFreq = 300 + idx * 120;
    notch.frequency.setValueAtTime(baseFreq, now + offset);
    notch.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + offset + 0.04);
    notchGain.gain.setValueAtTime(0.055, now + offset);
    notchGain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.05);
    notch.connect(notchGain);
    notchGain.connect(ctx.destination);
    notch.start(now + offset);
    notch.stop(now + offset + 0.055);
  });

  // Final bolt-lock tick (ascending, brighter than a socket click)
  const lock = ctx.createOscillator();
  const lockGain = ctx.createGain();
  lock.type = 'triangle';
  lock.frequency.setValueAtTime(720, now + 0.21);
  lock.frequency.exponentialRampToValueAtTime(1180, now + 0.25);
  lockGain.gain.setValueAtTime(0.06, now + 0.21);
  lockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
  lock.connect(lockGain);
  lockGain.connect(ctx.destination);
  lock.start(now + 0.21);
  lock.stop(now + 0.29);
}

/** Spring release + downward pneumatic unplug pop */
export function playUnplugSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const pop = ctx.createOscillator();
  const popGain = ctx.createGain();
  pop.type = 'sine';
  pop.frequency.setValueAtTime(390, now);
  pop.frequency.exponentialRampToValueAtTime(110, now + 0.12);
  popGain.gain.setValueAtTime(0.18, now);
  popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
  pop.connect(popGain);
  popGain.connect(ctx.destination);
  pop.start(now);
  pop.stop(now + 0.14);

  const latch = ctx.createOscillator();
  const latchGain = ctx.createGain();
  latch.type = 'triangle';
  latch.frequency.setValueAtTime(520, now);
  latch.frequency.exponentialRampToValueAtTime(210, now + 0.045);
  latchGain.gain.setValueAtTime(0.09, now);
  latchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
  latch.connect(latchGain);
  latchGain.connect(ctx.destination);
  latch.start(now);
  latch.stop(now + 0.055);
}

/**
 * Nylon cable snap + spring recoil twang when a plugin is dragged past the
 * cord's max reach: short high transient, then a damped low twang.
 */
export function playCableSnapSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Stage 1: taut cable snap (fast noise-ish square transient)
  const snap = ctx.createOscillator();
  const snapGain = ctx.createGain();
  snap.type = 'square';
  snap.frequency.setValueAtTime(1680, now);
  snap.frequency.exponentialRampToValueAtTime(520, now + 0.035);
  snapGain.gain.setValueAtTime(0.07, now);
  snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
  snap.connect(snapGain);
  snapGain.connect(ctx.destination);
  snap.start(now);
  snap.stop(now + 0.055);

  // Stage 2: spring whip-back with two decaying pitch bounces
  const twang = ctx.createOscillator();
  const twangGain = ctx.createGain();
  twang.type = 'triangle';
  twang.frequency.setValueAtTime(248, now + 0.03);
  twang.frequency.exponentialRampToValueAtTime(146, now + 0.14);
  twang.frequency.setValueAtTime(188, now + 0.16);
  twang.frequency.exponentialRampToValueAtTime(96, now + 0.3);
  twangGain.gain.setValueAtTime(0.001, now + 0.03);
  twangGain.gain.linearRampToValueAtTime(0.15, now + 0.05);
  twangGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
  twang.connect(twangGain);
  twangGain.connect(ctx.destination);
  twang.start(now + 0.03);
  twang.stop(now + 0.33);
}

/** Subtle magnetic relay detent click when nearing Core adsorption zone */
export function playMagneticTick(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const tick = ctx.createOscillator();
  const tickGain = ctx.createGain();
  tick.type = 'sine';
  tick.frequency.setValueAtTime(660, now);
  tick.frequency.exponentialRampToValueAtTime(920, now + 0.02);
  tickGain.gain.setValueAtTime(0.045, now);
  tickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
  tick.connect(tickGain);
  tickGain.connect(ctx.destination);
  tick.start(now);
  tick.stop(now + 0.03);
}

/**
 * Progressive rising mechanical tension ratchet while holding inside the
 * disconnect time-threshold interval (`progress` in [0, 1]).
 */
export function playDisconnectThresholdTick(progress: number): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const t = Math.max(0, Math.min(1, progress));
  const now = ctx.currentTime;
  const baseFreq = 310 + t * 430;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(baseFreq, now);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + 0.038);
  gain.gain.setValueAtTime(0.055 + t * 0.035, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.05);

  const click = ctx.createOscillator();
  const clickGain = ctx.createGain();
  click.type = 'square';
  click.frequency.setValueAtTime(1080 + t * 540, now);
  clickGain.gain.setValueAtTime(0.022 + t * 0.018, now);
  clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
  click.connect(clickGain);
  clickGain.connect(ctx.destination);
  click.start(now);
  click.stop(now + 0.026);
}

/**
 * Ascending electromagnetic alignment pulse while holding an unmounted USB
 * inside Core's connect time-threshold interval (`progress` in [0, 1]).
 */
export function playConnectThresholdTick(progress: number): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const t = Math.max(0, Math.min(1, progress));
  const now = ctx.currentTime;
  const baseFreq = 460 + t * 460;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(baseFreq, now);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.12, now + 0.042);
  gain.gain.setValueAtTime(0.05 + t * 0.035, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.052);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.058);
}

/** Crisp two-note magnetic lock-ready confirmation once connect hold hits 100%. */
export function playConnectReadyChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [783.99, 1046.5].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + idx * 0.045);
    gain.gain.setValueAtTime(0.07, now + idx * 0.045);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.045);
    osc.stop(now + idx * 0.045 + 0.12);
  });
}

/** Soft descending elastic recoil / magnetic disengage when aborting a hold early. */
export function playThresholdAbortSound(mode: 'connect' | 'disconnect'): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = mode === 'disconnect' ? 'triangle' : 'sine';
  osc.frequency.setValueAtTime(mode === 'disconnect' ? 410 : 540, now);
  osc.frequency.exponentialRampToValueAtTime(mode === 'disconnect' ? 185 : 275, now + 0.065);
  gain.gain.setValueAtTime(0.06, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.072);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.078);
}

/** Tactile ink-stamp thud when pressing/dropping a preset seal */
export function playStampSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(240, now);
  osc.frequency.exponentialRampToValueAtTime(95, now + 0.055);
  gain.gain.setValueAtTime(0.11, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.065);
}

/** Playful two-syllable duck quack + crisp trike bell when interacting with the IP mascot */
export function playDuckHonkSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  // Quack chirp 1 & 2
  [0, 0.095].forEach((offset, idx) => {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    const baseFreq = idx === 0 ? 390 : 455;
    osc.frequency.setValueAtTime(baseFreq, now + offset);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.68, now + offset + 0.068);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150, now + offset);
    filter.Q.setValueAtTime(3.2, now + offset);

    gain.gain.setValueAtTime(0.001, now + offset);
    gain.gain.linearRampToValueAtTime(0.14, now + offset + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.075);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.08);
  });

  // Crisp metallic trike bell ping
  const bell = ctx.createOscillator();
  const bellGain = ctx.createGain();
  bell.type = 'sine';
  bell.frequency.setValueAtTime(1960, now + 0.16);
  bellGain.gain.setValueAtTime(0.06, now + 0.16);
  bellGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
  bell.connect(bellGain);
  bellGain.connect(ctx.destination);
  bell.start(now + 0.16);
  bell.stop(now + 0.31);
}

/** Crisp stop-motion frame shutter tick when stepping cels */
export function playStepClickSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(1120, now);
  osc.frequency.exponentialRampToValueAtTime(420, now + 0.025);
  gain.gain.setValueAtTime(0.05, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.032);
}

/** Upward pneumatic relay pulse when Agent dispatches CLI packet into Core */
export function playDispatchSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [360, 540, 760].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + i * 0.045);
    gain.gain.setValueAtTime(0.08, now + i * 0.045);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.075);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.045);
    osc.stop(now + i * 0.045 + 0.08);
  });
}

/** Warm two-tone ink-stamp confirmation bell on task or install completion */
export function playDoneChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [587.33, 880].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + i * 0.08);
    gain.gain.setValueAtTime(0.09, now + i * 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.08);
    osc.stop(now + i * 0.08 + 0.24);
  });
}

let unlockHooked = false;

/** Unlock Web Audio on first user interaction so replay/entrance audio always plays cleanly */
export function installAudioGestureUnlock(): void {
  if (typeof window === 'undefined' || unlockHooked) return;
  unlockHooked = true;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {
        // Ignore
      });
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

function runIfAudioLive(fn: (ctx: AudioContext) => void): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'running') {
    fn(ctx);
    return;
  }
  const requestedAt = performance.now();
  ctx
    .resume()
    .then(() => {
      if (ctx.state === 'running' && performance.now() - requestedAt < 180) {
        fn(ctx);
      }
    })
    .catch(() => {
      // Blocked by browser autoplay policy before user gesture; do not queue stale audio
    });
}

/** Playful rising spring-boot chime when the centered middle robot loads in */
export function playIntroLeadSound(): void {
  runIfAudioLive((ctx) => {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  });
}

const INTRO_HOP_NOTES = [440, 523.25, 587.33, 659.25, 783.99];

/** Crisp marimba-like pop when each wing robot hops into the lineup */
export function playIntroPopSound(slotIndex: number): void {
  runIfAudioLive((ctx) => {
    const now = ctx.currentTime;
    const baseFreq = INTRO_HOP_NOTES[Math.max(0, Math.min(INTRO_HOP_NOTES.length - 1, slotIndex))];
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 0.85, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.045);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  });
}

/** Gentle two-note sparkle chord when the Slogan and command bar appear */
export function playIntroSloganChime(): void {
  runIfAudioLive((ctx) => {
    const now = ctx.currentTime;
    [523.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.06, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.19);
    });
  });
}

