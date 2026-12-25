export interface Landmark3D {
  x: number;
  y: number;
  z?: number;
}

export type HandGestureType = 'OPEN_PALM' | 'CLOSED_FIST' | 'PINCH' | 'NEUTRAL';

export interface GestureClassification {
  gesture: HandGestureType;
  extendedFingers: number;
  pinchRatio: number;
  palmCenter: { x: number; y: number };
}

function dist2D(a: Landmark3D, b: Landmark3D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Scale-invariant classifier for MediaPipe 21-point hand landmarks.
 */
export function classifyHandLandmarks(landmarks: Landmark3D[]): GestureClassification {
  if (landmarks.length < 21) {
    return {
      gesture: 'NEUTRAL',
      extendedFingers: 0,
      pinchRatio: 1,
      palmCenter: { x: 0.5, y: 0.5 },
    };
  }

  const wrist = landmarks[0];
  const thumbTip = landmarks[4];
  const thumbMcp = landmarks[2];
  const indexMcp = landmarks[5];
  const indexTip = landmarks[8];
  const middleMcp = landmarks[9];
  const pinkyMcp = landmarks[17];

  const palmSize = Math.max(0.04, dist2D(wrist, middleMcp));
  const palmCenter = {
    x: (wrist.x + indexMcp.x + middleMcp.x + pinkyMcp.x) / 4,
    y: (wrist.y + indexMcp.y + middleMcp.y + pinkyMcp.y) / 4,
  };

  // Non-thumb fingers: compare tip-to-wrist vs pip-to-wrist distance
  const fingerPairs: Array<[number, number]> = [
    [8, 6],   // Index
    [12, 10], // Middle
    [16, 14], // Ring
    [20, 18], // Pinky
  ];

  let extendedFingers = 0;
  for (const [tipIdx, pipIdx] of fingerPairs) {
    const tipDist = dist2D(landmarks[tipIdx], wrist);
    const pipDist = dist2D(landmarks[pipIdx], wrist);
    if (tipDist > pipDist * 1.12) {
      extendedFingers++;
    }
  }

  // Thumb extension check relative to pinky MCP
  const thumbTipSpread = dist2D(thumbTip, pinkyMcp);
  const thumbBaseSpread = dist2D(thumbMcp, pinkyMcp);
  if (thumbTipSpread > thumbBaseSpread * 1.18) {
    extendedFingers++;
  }

  // Pinch detection: thumb tip very close to index tip, normalized by palm size
  const pinchRatio = dist2D(thumbTip, indexTip) / palmSize;

  let gesture: HandGestureType = 'NEUTRAL';
  if (pinchRatio < 0.34 && extendedFingers >= 2) {
    gesture = 'PINCH';
  } else if (extendedFingers >= 4) {
    gesture = 'OPEN_PALM';
  } else if (extendedFingers <= 1) {
    gesture = 'CLOSED_FIST';
  }

  return {
    gesture,
    extendedFingers,
    pinchRatio,
    palmCenter,
  };
}

/**
 * Temporal stabilizer that suppresses single-frame jitter and prevents pinch spam.
 */
export class GestureStabilizer {
  private candidate: HandGestureType = 'NEUTRAL';
  private streak = 0;
  private committed: HandGestureType = 'NEUTRAL';
  private lastPinchAt = -Infinity;

  constructor(
    private readonly requiredFrames = 5,
    private readonly pinchCooldownMs = 1100,
  ) {}

  public update(raw: HandGestureType, nowMs: number): HandGestureType | null {
    if (raw === this.candidate) {
      this.streak++;
    } else {
      this.candidate = raw;
      this.streak = 1;
    }

    if (this.streak < this.requiredFrames) {
      return null;
    }

    if (raw === 'PINCH') {
      if (nowMs - this.lastPinchAt >= this.pinchCooldownMs) {
        this.lastPinchAt = nowMs;
        this.committed = 'PINCH';
        return 'PINCH';
      }
      return null;
    }

    if (raw !== 'NEUTRAL' && raw !== this.committed) {
      this.committed = raw;
      return raw;
    }

    return null;
  }

  public reset(): void {
    this.candidate = 'NEUTRAL';
    this.streak = 0;
    this.committed = 'NEUTRAL';
  }
}
