import { describe, expect, it } from 'vitest';
import {
  createSeededRandom,
  DEFAULT_TREE_CONFIG,
  generateGiftAnchors,
  generateOrnamentAnchors,
  generatePolaroidAnchors,
  sampleGalaxyPosition,
  sampleTreePosition,
  treeOuterRadius,
} from '../src/core/geometryMath';

describe('geometryMath', () => {
  it('computes a tapering conical silhouette from base to apex', () => {
    const rBottom = treeOuterRadius(0, DEFAULT_TREE_CONFIG);
    const rMid = treeOuterRadius(0.5, DEFAULT_TREE_CONFIG);
    const rTop = treeOuterRadius(1.0, DEFAULT_TREE_CONFIG);

    expect(rBottom).toBeGreaterThan(DEFAULT_TREE_CONFIG.baseRadius * 0.9);
    expect(rBottom).toBeGreaterThan(rMid);
    expect(rMid).toBeGreaterThan(rTop);
    expect(rTop).toBeCloseTo(0, 5);
  });

  it('samples finite tree positions within expected vertical and radial bounds', () => {
    const rand = createSeededRandom(42);
    for (const layer of [0, 1, 2] as const) {
      for (let i = 0; i < 400; i++) {
        const p = sampleTreePosition(layer, rand, DEFAULT_TREE_CONFIG);
        expect(Number.isFinite(p.x)).toBe(true);
        expect(Number.isFinite(p.y)).toBe(true);
        expect(Number.isFinite(p.z)).toBe(true);
        expect(p.y).toBeGreaterThanOrEqual(DEFAULT_TREE_CONFIG.yBottom - 0.5);
        expect(p.y).toBeLessThanOrEqual(DEFAULT_TREE_CONFIG.yBottom + DEFAULT_TREE_CONFIG.height + 0.5);
        const radial = Math.hypot(p.x, p.z);
        expect(radial).toBeLessThanOrEqual(DEFAULT_TREE_CONFIG.baseRadius * 1.35);
      }
    }
  });

  it('samples finite galaxy positions distributed widely in 3D space', () => {
    const rand = createSeededRandom(99);
    let maxRadius = 0;
    for (let i = 0; i < 500; i++) {
      const p = sampleGalaxyPosition(rand);
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
      expect(Number.isFinite(p.z)).toBe(true);
      maxRadius = Math.max(maxRadius, Math.hypot(p.x, p.z));
    }
    expect(maxRadius).toBeGreaterThan(15);
  });

  it('generates exact counts of ornament, gift, and polaroid dual anchors', () => {
    const ornaments = generateOrnamentAnchors(80);
    const gifts = generateGiftAnchors(20);
    const polaroids = generatePolaroidAnchors(6);

    expect(ornaments).toHaveLength(80);
    expect(gifts).toHaveLength(20);
    expect(polaroids).toHaveLength(6);

    // Every polaroid should sit outside the tree cone in tree mode and on the exhibition ring in galaxy mode
    for (const p of polaroids) {
      const gRadius = Math.hypot(p.galaxyPos.x, p.galaxyPos.z);
      expect(gRadius).toBeCloseTo(9.2, 3);
    }
  });
});
