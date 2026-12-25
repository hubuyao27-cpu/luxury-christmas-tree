export interface IntroFrameState {
  /** Whether the intro sequence is still actively playing */
  active: boolean;
  /** Elapsed time clamped to [0, durationSec] */
  elapsedSec: number;
  /** 0..1 overall progress */
  progress: number;
  /** 0..1 wave convergence progress for tree particles (bottom-to-top staggered in shader) */
  particleConverge: number;
  /** 0..1 staggered reveal for baubles, gifts, and Polaroids */
  ornamentReveal: number;
  /** 0..1 bottom-to-top growth for volumetric 3D energy ribbons */
  ribbonReveal: number;
  /** 0..1 floor magic starlight astrolabe ignition */
  floorReveal: number;
  /** 0..1 star topper ignition + volumetric starburst flare */
  starIgnition: number;
  /** 0..1 expanding 3D shockwave ring from star apex + floor ripple */
  shockwave: number;
  /** 0..1 camera dolly & orbit progress from deep space to hero view */
  cameraProgress: number;
  /** 0..1 snowfall & rising fireflies atmosphere ramp */
  atmosphereReveal: number;
  /** True once HUD should gracefully reveal */
  hudVisible: boolean;
}

export const EPIC_INTRO_DURATION_SEC = 6.5;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutQuart(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
}

/**
 * Pure evaluator for the 6.5-second Epic Slow-Motion Cosmic Genesis Intro.
 *
 * Timeline:
 * - 0.0s .. 1.2s : Deep cosmic starfield & Aurora contemplation, slow camera dolly-in
 * - 1.0s .. 4.6s : Gravitational spiral convergence from base to apex
 * - 2.4s .. 5.2s : Ornaments, gifts, Polaroids fly in; 3D energy ribbons climb upward
 * - 4.6s .. 6.2s : Apex star topper ignites with volumetric flare + 3D shockwave ring
 * - 5.2s .. 6.5s : Celebratory sky firework, HUD fades in, settles into hero view
 */
export function evaluateIntroTimeline(
  elapsedSec: number,
  durationSec = EPIC_INTRO_DURATION_SEC,
): IntroFrameState {
  const clamped = Math.max(0, Math.min(durationSec, elapsedSec));
  const scale = durationSec / EPIC_INTRO_DURATION_SEC;
  const t = clamped / Math.max(1e-5, scale); // Normalized to 6.5s reference clock

  const finished = clamped >= durationSec;
  if (finished) {
    return {
      active: false,
      elapsedSec: durationSec,
      progress: 1,
      particleConverge: 1,
      ornamentReveal: 1,
      ribbonReveal: 1,
      floorReveal: 1,
      starIgnition: 1,
      shockwave: 0,
      cameraProgress: 1,
      atmosphereReveal: 1,
      hudVisible: true,
    };
  }

  return {
    active: true,
    elapsedSec: clamped,
    progress: clamped / durationSec,
    particleConverge: smoothstep(0.95, 4.75, t),
    ornamentReveal: smoothstep(2.35, 5.05, t),
    ribbonReveal: smoothstep(2.85, 5.25, t),
    floorReveal: easeOutCubic(clamp01(t / 2.2)),
    starIgnition: smoothstep(4.55, 5.45, t),
    shockwave: t >= 4.7 && t <= 6.35 ? clamp01((t - 4.7) / 1.65) : 0,
    cameraProgress: easeInOutQuart(clamp01(t / 5.9)),
    atmosphereReveal: smoothstep(0.4, 3.8, t),
    hudVisible: t >= 5.15,
  };
}

export interface IntroDirectorCallbacks {
  onHudVisibilityChange: (visible: boolean) => void;
  onCelebrationFirework: () => void;
  onIntroComplete: () => void;
}

export class IntroDirector {
  private elapsed = 0;
  private active = true;
  private hudRevealed = false;
  private fireworkFired = false;
  private readonly durationSec: number;
  private readonly callbacks: IntroDirectorCallbacks;

  constructor(callbacks: IntroDirectorCallbacks, durationSec = EPIC_INTRO_DURATION_SEC) {
    this.callbacks = callbacks;
    this.durationSec = durationSec;
  }

  public start(reducedMotion = false): IntroFrameState {
    if (reducedMotion) {
      return this.skip();
    }
    this.elapsed = 0;
    this.active = true;
    this.hudRevealed = false;
    this.fireworkFired = false;
    this.callbacks.onHudVisibilityChange(false);
    return evaluateIntroTimeline(0, this.durationSec);
  }

  public replay(): IntroFrameState {
    return this.start(false);
  }

  public skip(): IntroFrameState {
    this.elapsed = this.durationSec;
    this.active = false;
    if (!this.hudRevealed) {
      this.hudRevealed = true;
      this.callbacks.onHudVisibilityChange(true);
    }
    this.fireworkFired = true;
    this.callbacks.onIntroComplete();
    return evaluateIntroTimeline(this.durationSec, this.durationSec);
  }

  public isActive(): boolean {
    return this.active;
  }

  public getState(): IntroFrameState {
    return evaluateIntroTimeline(this.elapsed, this.durationSec);
  }

  public update(dt: number): IntroFrameState {
    if (!this.active) {
      return evaluateIntroTimeline(this.durationSec, this.durationSec);
    }

    this.elapsed = Math.min(this.durationSec, this.elapsed + Math.max(0, dt));
    const state = evaluateIntroTimeline(this.elapsed, this.durationSec);

    if (!this.hudRevealed && state.hudVisible) {
      this.hudRevealed = true;
      this.callbacks.onHudVisibilityChange(true);
    }

    // Trigger celebratory firework right after apex star shockwave blooms
    const normalizedT = (this.elapsed / this.durationSec) * EPIC_INTRO_DURATION_SEC;
    if (!this.fireworkFired && normalizedT >= 5.25) {
      this.fireworkFired = true;
      this.callbacks.onCelebrationFirework();
    }

    if (!state.active) {
      this.active = false;
      this.callbacks.onIntroComplete();
    }

    return state;
  }
}
