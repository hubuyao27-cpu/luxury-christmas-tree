export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface DualTransform {
  treePos: Vec3;
  galaxyPos: Vec3;
  treeYaw: number;
  scale: number;
  colorIndex: number;
  phase: number;
}

export interface TreeGeometryConfig {
  height: number;
  baseRadius: number;
  yBottom: number;
  tiers: number;
  ribbonTurns: number;
}

export const DEFAULT_TREE_CONFIG: TreeGeometryConfig = {
  height: 14.0,
  baseRadius: 5.2,
  yBottom: -6.4,
  tiers: 8,
  ribbonTurns: 6.5,
};

/**
 * Deterministic PRNG (Mulberry32) so tests and procedural layouts are reproducible.
 */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Computes the outer radius envelope of a multi-tiered spruce Christmas tree
 * at normalized height t in [0, 1] (0 = bottom skirt, 1 = apex).
 */
export function treeOuterRadius(
  t: number,
  config: TreeGeometryConfig = DEFAULT_TREE_CONFIG,
): number {
  const clamped = Math.max(0, Math.min(1, t));
  const baseEnvelope = config.baseRadius * Math.pow(1 - clamped, 0.84);
  const tierPos = (clamped * config.tiers) % 1;
  // Smooth pine tier flare: wider at bottom of each bough layer, tucked in toward the top
  const tierFlare = 1 + 0.16 * (1 - tierPos) * (1 - clamped * 0.55);
  return baseEnvelope * tierFlare;
}

/**
 * Samples a single particle position on the Christmas tree.
 * layer: 0 = foliage needle, 1 = golden spiral ribbon, 2 = outer twinkle star
 */
export function sampleTreePosition(
  layer: 0 | 1 | 2,
  rand: () => number,
  config: TreeGeometryConfig = DEFAULT_TREE_CONFIG,
): Vec3 {
  if (layer === 1) {
    // Golden spiral garland wrapping smoothly around the outer silhouette
    const t = Math.pow(rand(), 0.92);
    const angle = t * Math.PI * 2 * config.ribbonTurns + (rand() - 0.5) * 0.22;
    const radius = treeOuterRadius(t, config) + 0.14 + (rand() - 0.5) * 0.18;
    const y = config.yBottom + t * config.height + (rand() - 0.5) * 0.14;
    return {
      x: Math.cos(angle) * radius,
      y,
      z: Math.sin(angle) * radius,
    };
  }

  if (layer === 2) {
    // Bright starlight tips perched near the outer branch perimeter
    const t = 1 - Math.sqrt(rand());
    const angle = rand() * Math.PI * 2;
    const outer = treeOuterRadius(t, config);
    const radius = outer * (0.92 + rand() * 0.16);
    const y = config.yBottom + t * config.height;
    return {
      x: Math.cos(angle) * radius,
      y,
      z: Math.sin(angle) * radius,
    };
  }

  // Layer 0: lush foliage needles (weighted toward lower wider cone for uniform surface density)
  const t = 1 - Math.pow(rand(), 0.58);
  const angle = rand() * Math.PI * 2;
  const outer = treeOuterRadius(t, config);
  const isOuterShell = rand() < 0.74;
  const radialFactor = isOuterShell
    ? 0.72 + 0.28 * Math.sqrt(rand())
    : 0.18 + 0.54 * Math.sqrt(rand());
  const radius = outer * radialFactor;
  const droop = -0.18 * radialFactor * (1 - t);
  const y = config.yBottom + t * config.height + droop;

  return {
    x: Math.cos(angle) * radius,
    y,
    z: Math.sin(angle) * radius,
  };
}

/**
 * Samples a single particle position in the 3-arm spiral galaxy / nebula chaos state.
 */
export function sampleGalaxyPosition(rand: () => number): Vec3 {
  const inSpiralDisk = rand() < 0.72;
  if (inSpiralDisk) {
    const arms = 3;
    const armIndex = Math.floor(rand() * arms);
    const radius = 3.2 + Math.pow(rand(), 0.75) * 18.5;
    const spinAngle = radius * 0.42;
    const armAngle = (armIndex / arms) * Math.PI * 2;
    const spread = (rand() - 0.5) * (0.55 + 1.8 / (radius * 0.25 + 1));
    const angle = armAngle + spinAngle + spread;
    // Box-Muller approximate vertical thickness tapered at outer rim
    const u1 = Math.max(1e-6, rand());
    const u2 = rand();
    const gauss = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const thickness = Math.max(0.45, 2.2 - radius * 0.08);
    const y = gauss * thickness * 0.75;
    return {
      x: Math.cos(angle) * radius,
      y,
      z: Math.sin(angle) * radius,
    };
  }

  // Ambient cosmic halo sphere
  const u = rand();
  const v = rand();
  const theta = u * Math.PI * 2;
  const phi = Math.acos(2 * v - 1);
  const r = 10 + Math.pow(rand(), 0.65) * 16;
  return {
    x: r * Math.sin(phi) * Math.cos(theta),
    y: r * Math.cos(phi) * 0.72,
    z: r * Math.sin(phi) * Math.sin(theta),
  };
}

/**
 * Generates golden-angle distributed ornament anchors on the tree silhouette
 * plus corresponding orbital coordinates for galaxy mode.
 */
export function generateOrnamentAnchors(
  count: number,
  seed = 2026,
  config: TreeGeometryConfig = DEFAULT_TREE_CONFIG,
): DualTransform[] {
  const rand = createSeededRandom(seed);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const anchors: DualTransform[] = [];

  for (let i = 0; i < count; i++) {
    const frac = (i + 0.5) / count;
    // Concentrate slightly more ornaments toward lower wider tiers
    const t = 0.06 + (1 - Math.sqrt(1 - frac)) * 0.86;
    const angle = i * goldenAngle + (rand() - 0.5) * 0.14;
    const r = treeOuterRadius(t, config) * (0.94 + rand() * 0.08);
    const y = config.yBottom + t * config.height;

    const gAngle = angle * 1.35;
    const gRadius = 6.5 + rand() * 11.5;
    const gY = (rand() - 0.5) * 7.5;

    anchors.push({
      treePos: {
        x: Math.cos(angle) * r,
        y,
        z: Math.sin(angle) * r,
      },
      galaxyPos: {
        x: Math.cos(gAngle) * gRadius,
        y: gY,
        z: Math.sin(gAngle) * gRadius,
      },
      treeYaw: angle,
      scale: 0.72 + rand() * 0.56,
      colorIndex: i,
      phase: rand() * Math.PI * 2,
    });
  }

  return anchors;
}

/**
 * Generates gift box anchors arranged neatly around the tree skirt.
 */
export function generateGiftAnchors(
  count: number,
  seed = 1225,
  config: TreeGeometryConfig = DEFAULT_TREE_CONFIG,
): DualTransform[] {
  const rand = createSeededRandom(seed);
  const anchors: DualTransform[] = [];

  for (let i = 0; i < count; i++) {
    const ring = i % 2;
    const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.28;
    const radius = config.baseRadius * (ring === 0 ? 0.56 + rand() * 0.26 : 0.84 + rand() * 0.28);
    const scale = 0.65 + rand() * 0.58;
    const y = config.yBottom - 0.35 + scale * 0.42;

    const gAngle = angle + 1.2;
    const gRadius = 9.5 + rand() * 8.5;
    const gY = -4.5 + rand() * 9.0;

    anchors.push({
      treePos: {
        x: Math.cos(angle) * radius,
        y,
        z: Math.sin(angle) * radius,
      },
      galaxyPos: {
        x: Math.cos(gAngle) * gRadius,
        y: gY,
        z: Math.sin(gAngle) * gRadius,
      },
      treeYaw: rand() * Math.PI * 2,
      scale,
      colorIndex: i,
      phase: rand() * Math.PI * 2,
    });
  }

  return anchors;
}

/**
 * Generates evenly spaced spiral anchors around the tree for Polaroid photo cards,
 * and an elegant floating exhibition ring in Galaxy mode.
 */
export function generatePolaroidAnchors(
  count: number,
  config: TreeGeometryConfig = DEFAULT_TREE_CONFIG,
): DualTransform[] {
  const anchors: DualTransform[] = [];
  if (count <= 0) return anchors;

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const frac = (i + 0.5) / count;
    const t = 0.14 + frac * 0.66;
    const angle = i * goldenAngle * 1.45 + 0.4;
    const r = treeOuterRadius(t, config) + 0.72;
    const y = config.yBottom + t * config.height;

    const gAngle = (i / count) * Math.PI * 2;
    const gRadius = 9.2;
    const gY = Math.sin(gAngle * 2) * 1.65;

    anchors.push({
      treePos: {
        x: Math.cos(angle) * r,
        y,
        z: Math.sin(angle) * r,
      },
      galaxyPos: {
        x: Math.cos(gAngle) * gRadius,
        y: gY,
        z: Math.sin(gAngle) * gRadius,
      },
      treeYaw: Math.atan2(Math.cos(angle) * r, Math.sin(angle) * r),
      scale: 1,
      colorIndex: i,
      phase: (i / Math.max(1, count)) * Math.PI * 2,
    });
  }

  return anchors;
}
