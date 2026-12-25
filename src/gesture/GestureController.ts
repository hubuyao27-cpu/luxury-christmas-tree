import {
  classifyHandLandmarks,
  GestureStabilizer,
  type HandGestureType,
  type Landmark3D,
} from './gestureClassifier';

export type GestureStatus = 'off' | 'loading' | 'active' | 'error';

export interface GestureControllerOptions {
  videoElement: HTMLVideoElement;
  overlayCanvas: HTMLCanvasElement;
  onStatusChange: (status: GestureStatus, detail: string) => void;
  onGestureAction: (gesture: HandGestureType) => void;
  onHandMove: (dx: number, dy: number) => void;
}

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const MEDIAPIPE_WASM_ROOT =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export class GestureController {
  private readonly options: GestureControllerOptions;
  private readonly stabilizer = new GestureStabilizer(5, 1100);

  private active = false;
  private loading = false;
  private stream: MediaStream | null = null;
  private landmarker: {
    detectForVideo: (video: HTMLVideoElement, timestampMs: number) => { landmarks?: Landmark3D[][] };
    close?: () => void;
  } | null = null;

  private rafId = 0;
  private lastVideoTime = -1;
  private prevPalm: { x: number; y: number } | null = null;

  constructor(options: GestureControllerOptions) {
    this.options = options;
  }

  public isActive(): boolean {
    return this.active;
  }

  public async toggle(): Promise<boolean> {
    if (this.active || this.loading) {
      this.stop();
      return false;
    }
    return this.start();
  }

  public async start(): Promise<boolean> {
    if (this.active || this.loading) return true;
    if (!navigator.mediaDevices?.getUserMedia) {
      this.options.onStatusChange('error', '当前浏览器不支持摄像头接口，请使用鼠标拖拽交互');
      return false;
    }

    this.loading = true;
    this.options.onStatusChange('loading', '正在按需加载 MediaPipe 手势模型...');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
        audio: false,
      });
      this.stream = stream;
      this.options.videoElement.srcObject = stream;
      await this.options.videoElement.play();

      if (!this.landmarker) {
        const vision = await import('@mediapipe/tasks-vision');
        const fileset = await vision.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_ROOT);
        this.landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: HAND_MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.55,
        });
      }

      this.loading = false;
      this.active = true;
      this.prevPalm = null;
      this.stabilizer.reset();
      this.options.onStatusChange('active', '手势已开启：张手星河 · 握拳成树 · 捏合切图');
      this.loop();
      return true;
    } catch (err) {
      this.stop();
      const message =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? '摄像头权限未授予，已自动保持鼠标与键盘交互模式'
          : '手势模型或摄像头初始化失败（可能离线或无摄像头设备）';
      this.options.onStatusChange('error', message);
      return false;
    }
  }

  public stop(): void {
    this.loading = false;
    this.active = false;
    cancelAnimationFrame(this.rafId);
    this.prevPalm = null;
    this.stabilizer.reset();

    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    this.options.videoElement.srcObject = null;

    const ctx = this.options.overlayCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, this.options.overlayCanvas.width, this.options.overlayCanvas.height);
    }
    this.options.onStatusChange('off', '手势控制已关闭');
  }

  private loop(): void {
    if (!this.active) return;
    this.rafId = requestAnimationFrame(() => this.loop());

    const video = this.options.videoElement;
    if (!this.landmarker || video.readyState < 2) return;
    if (video.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = video.currentTime;

    const nowMs = performance.now();
    const result = this.landmarker.detectForVideo(video, nowMs);
    const hands = result.landmarks ?? [];

    this.drawOverlay(hands[0]);

    if (hands.length === 0) {
      this.prevPalm = null;
      return;
    }

    const classified = classifyHandLandmarks(hands[0]);
    const triggered = this.stabilizer.update(classified.gesture, nowMs);
    if (triggered) {
      this.options.onGestureAction(triggered);
    }

    if (this.prevPalm) {
      const dx = (classified.palmCenter.x - this.prevPalm.x) * -1; // Mirrored camera feel
      const dy = classified.palmCenter.y - this.prevPalm.y;
      if (Math.hypot(dx, dy) > 0.004 && Math.hypot(dx, dy) < 0.25) {
        this.options.onHandMove(dx, dy);
      }
    }
    this.prevPalm = classified.palmCenter;
  }

  private drawOverlay(landmarks?: Landmark3D[]): void {
    const canvas = this.options.overlayCanvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!landmarks) return;

    ctx.strokeStyle = 'rgba(231, 194, 111, 0.85)';
    ctx.lineWidth = 2;
    for (const [a, b] of HAND_CONNECTIONS) {
      const p1 = landmarks[a];
      const p2 = landmarks[b];
      ctx.beginPath();
      ctx.moveTo((1 - p1.x) * canvas.width, p1.y * canvas.height);
      ctx.lineTo((1 - p2.x) * canvas.width, p2.y * canvas.height);
      ctx.stroke();
    }

    ctx.fillStyle = '#fff5d1';
    for (const p of landmarks) {
      ctx.beginPath();
      ctx.arc((1 - p.x) * canvas.width, p.y * canvas.height, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  public dispose(): void {
    this.stop();
    this.landmarker?.close?.();
    this.landmarker = null;
  }
}
