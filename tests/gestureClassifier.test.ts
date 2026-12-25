import { describe, expect, it } from 'vitest';
import {
  classifyHandLandmarks,
  GestureStabilizer,
  type Landmark3D,
} from '../src/gesture/gestureClassifier';

function makeBaseHand(): Landmark3D[] {
  const pts: Landmark3D[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
  pts[0] = { x: 0.5, y: 0.8 };  // wrist
  pts[1] = { x: 0.44, y: 0.74 };
  pts[2] = { x: 0.4, y: 0.68 }; // thumb MCP
  pts[3] = { x: 0.36, y: 0.62 };
  pts[4] = { x: 0.3, y: 0.56 }; // thumb tip

  // MCPs
  pts[5] = { x: 0.44, y: 0.6 };
  pts[9] = { x: 0.5, y: 0.58 };
  pts[13] = { x: 0.56, y: 0.6 };
  pts[17] = { x: 0.62, y: 0.64 };

  // PIPs
  pts[6] = { x: 0.43, y: 0.48 };
  pts[10] = { x: 0.5, y: 0.45 };
  pts[14] = { x: 0.57, y: 0.48 };
  pts[18] = { x: 0.64, y: 0.53 };

  // Extended tips
  pts[8] = { x: 0.42, y: 0.32 };
  pts[12] = { x: 0.5, y: 0.28 };
  pts[16] = { x: 0.58, y: 0.32 };
  pts[20] = { x: 0.66, y: 0.4 };
  return pts;
}

describe('gestureClassifier', () => {
  it('classifies an open palm with all fingers extended', () => {
    const hand = makeBaseHand();
    const res = classifyHandLandmarks(hand);
    expect(res.gesture).toBe('OPEN_PALM');
    expect(res.extendedFingers).toBe(5);
  });

  it('classifies a closed fist when all fingers curl toward the palm', () => {
    const hand = makeBaseHand();
    // Fold thumb & 4 fingertips close to palm/wrist
    hand[4] = { x: 0.52, y: 0.65 };
    hand[8] = { x: 0.45, y: 0.62 };
    hand[12] = { x: 0.5, y: 0.62 };
    hand[16] = { x: 0.55, y: 0.63 };
    hand[20] = { x: 0.6, y: 0.66 };

    const res = classifyHandLandmarks(hand);
    expect(res.gesture).toBe('CLOSED_FIST');
    expect(res.extendedFingers).toBeLessThanOrEqual(1);
  });

  it('classifies a pinch gesture when thumb tip and index tip touch', () => {
    const hand = makeBaseHand();
    hand[4] = { x: 0.43, y: 0.47 };
    hand[8] = { x: 0.44, y: 0.48 };

    const res = classifyHandLandmarks(hand);
    expect(res.gesture).toBe('PINCH');
    expect(res.pinchRatio).toBeLessThan(0.34);
  });

  it('debounces noisy single-frame gestures and enforces pinch cooldown', () => {
    const stabilizer = new GestureStabilizer(3, 1000);
    expect(stabilizer.update('OPEN_PALM', 100)).toBeNull();
    expect(stabilizer.update('OPEN_PALM', 120)).toBeNull();
    expect(stabilizer.update('OPEN_PALM', 140)).toBe('OPEN_PALM');
    // Holding the same gesture does not re-emit
    expect(stabilizer.update('OPEN_PALM', 160)).toBeNull();

    // Pinch emits once and respects cooldown
    expect(stabilizer.update('PINCH', 200)).toBeNull();
    expect(stabilizer.update('PINCH', 220)).toBeNull();
    expect(stabilizer.update('PINCH', 240)).toBe('PINCH');
    expect(stabilizer.update('PINCH', 500)).toBeNull();
    expect(stabilizer.update('PINCH', 1300)).toBe('PINCH');
  });
});
