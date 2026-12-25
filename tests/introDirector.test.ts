import { describe, expect, it, vi } from 'vitest';
import {
  EPIC_INTRO_DURATION_SEC,
  evaluateIntroTimeline,
  IntroDirector,
} from '../src/scene/IntroDirector';

describe('IntroDirector 6.5s Cosmic Genesis timeline', () => {
  it('starts dispersed in deep space with hidden HUD at t = 0s', () => {
    const s0 = evaluateIntroTimeline(0);
    expect(s0.active).toBe(true);
    expect(s0.particleConverge).toBe(0);
    expect(s0.ornamentReveal).toBe(0);
    expect(s0.ribbonReveal).toBe(0);
    expect(s0.starIgnition).toBe(0);
    expect(s0.shockwave).toBe(0);
    expect(s0.hudVisible).toBe(false);
  });

  it('progresses monotonically through spiral convergence, star ignition, and shockwave', () => {
    const sMid = evaluateIntroTimeline(2.8);
    const sStar = evaluateIntroTimeline(5.1);
    const sDone = evaluateIntroTimeline(EPIC_INTRO_DURATION_SEC);

    // Mid-convergence: particles actively pulling into tree while star has not ignited yet
    expect(sMid.particleConverge).toBeGreaterThan(0.2);
    expect(sMid.particleConverge).toBeLessThan(0.9);
    expect(sMid.starIgnition).toBe(0);
    expect(sMid.hudVisible).toBe(false);

    // Star ignition & shockwave expansion phase
    expect(sStar.particleConverge).toBe(1);
    expect(sStar.starIgnition).toBeGreaterThan(0.5);
    expect(sStar.shockwave).toBeGreaterThan(0);
    expect(sStar.shockwave).toBeLessThan(1);

    // Completed hero state
    expect(sDone.active).toBe(false);
    expect(sDone.particleConverge).toBe(1);
    expect(sDone.ornamentReveal).toBe(1);
    expect(sDone.ribbonReveal).toBe(1);
    expect(sDone.starIgnition).toBe(1);
    expect(sDone.shockwave).toBe(0);
    expect(sDone.hudVisible).toBe(true);
  });

  it('fires celebration firework once, reveals HUD, and supports skip and replay', () => {
    const onHud = vi.fn();
    const onFirework = vi.fn();
    const onComplete = vi.fn();

    const director = new IntroDirector({
      onHudVisibilityChange: onHud,
      onCelebrationFirework: onFirework,
      onIntroComplete: onComplete,
    });

    director.start(false);
    expect(onHud).toHaveBeenLastCalledWith(false);
    expect(director.isActive()).toBe(true);

    // Advance in 0.5s increments across full 6.5s timeline
    for (let i = 0; i < 14; i++) {
      director.update(0.5);
    }

    expect(director.isActive()).toBe(false);
    expect(onFirework).toHaveBeenCalledTimes(1);
    expect(onHud).toHaveBeenLastCalledWith(true);
    expect(onComplete).toHaveBeenCalledTimes(1);

    // Replay resets active state and hides HUD again
    director.replay();
    expect(director.isActive()).toBe(true);
    expect(onHud).toHaveBeenLastCalledWith(false);

    // Skip immediately completes and reveals HUD
    director.skip();
    expect(director.isActive()).toBe(false);
    expect(onHud).toHaveBeenLastCalledWith(true);
  });
});
