import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { THEMES, type ThemeId, type ThemePreset } from '../core/themes';
import { AuroraSkySystem } from './AuroraSkySystem';
import { EnergyRibbonSystem } from './EnergyRibbonSystem';
import { FireworkSystem } from './FireworkSystem';
import { IntroDirector } from './IntroDirector';
import { MagicFloorSystem } from './MagicFloorSystem';
import { MagicWandSystem } from './MagicWandSystem';
import { OrnamentSystem } from './OrnamentSystem';
import { PolaroidGallery, type PolaroidItem } from './PolaroidGallery';
import { SnowSystem } from './SnowSystem';
import { TreeParticleSystem } from './TreeParticleSystem';

export interface SceneTuningConfig {
  particleDensity: number;
  particleScale: number;
  bloomStrength: number;
  auroraIntensity: number;
  snowSpeed: number;
  snowDensity: number;
  autoRotateSpeed: number;
  autoFireworks: boolean;
}

export interface CameraPreset {
  id: string;
  name: string;
  pos: [number, number, number];
  lookAt: [number, number, number];
}

export const CAMERA_PRESETS: CameraPreset[] = [
  { id: 'hero', name: '经典全景', pos: [0, 0.85, 24.4], lookAt: [0, 0.2, 0] },
  { id: 'aurora-low', name: '仰望极光', pos: [2.4, -4.4, 17.8], lookAt: [0, 3.8, 0] },
  { id: 'closeup', name: '流光特写', pos: [7.8, 1.9, 11.4], lookAt: [0, 1.2, 0] },
  { id: 'overhead', name: '星河俯瞰', pos: [0, 15.8, 20.8], lookAt: [0, -0.6, 0] },
];

export interface SceneManagerOptions {
  container: HTMLElement;
  initialTheme: ThemeId;
  getAudioEnergy: () => number;
  onPolaroidClick: (item: PolaroidItem) => void;
  onFireworkBurst?: () => void;
  onIntroStateChange?: (playing: boolean, hudVisible: boolean) => void;
}

export class SceneManager {
  public readonly polaroids: PolaroidGallery;

  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly pmremGenerator: THREE.PMREMGenerator;
  private readonly envRenderTarget: THREE.WebGLRenderTarget;

  private readonly worldPivot = new THREE.Group();
  private readonly auroraSky: AuroraSkySystem;
  private readonly magicFloor: MagicFloorSystem;
  private readonly energyRibbons: EnergyRibbonSystem;
  private readonly particles: TreeParticleSystem;
  private readonly ornaments: OrnamentSystem;
  private readonly snow: SnowSystem;
  private readonly fireworks: FireworkSystem;
  private readonly magicWand: MagicWandSystem;
  private readonly introDirector: IntroDirector;

  private readonly ambientLight: THREE.AmbientLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly tmpCursorLocal = new THREE.Vector3();
  private readonly skyPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 9.5);
  private readonly skyHit = new THREE.Vector3();
  private pointerDownPos = { x: 0, y: 0 };

  private theme: ThemePreset;
  private readonly getAudioEnergy: () => number;
  private readonly onPolaroidClick: (item: PolaroidItem) => void;
  private readonly onIntroStateChange?: (playing: boolean, hudVisible: boolean) => void;

  private morphTarget = 0;
  private morphCurrent = 0;
  private paused = false;
  private reducedMotion = false;
  private elapsed = 0;
  private lastTimestamp = 0;
  private rafId = 0;

  private config: SceneTuningConfig;
  private cameraPresetIndex = 0;
  private cameraTweenTarget: { pos: THREE.Vector3; lookAt: THREE.Vector3 } | null = null;
  private introCameraControlled = true;
  private gestureVelocityYaw = 0;
  private gestureVelocityPitch = 0;

  private readonly handleResizeBound: () => void;
  private readonly handlePointerMoveBound: (e: PointerEvent) => void;
  private readonly handlePointerLeaveBound: () => void;
  private readonly handlePointerDownBound: (e: PointerEvent) => void;
  private readonly handlePointerUpBound: (e: PointerEvent) => void;
  private readonly handleDoubleClickBound: (e: MouseEvent) => void;
  private readonly motionMediaQuery: MediaQueryList;
  private readonly handleMotionChangeBound: () => void;

  constructor(options: SceneManagerOptions) {
    this.container = options.container;
    this.theme = THEMES[options.initialTheme];
    this.getAudioEnergy = options.getAudioEnergy;
    this.onPolaroidClick = options.onPolaroidClick;
    this.onIntroStateChange = options.onIntroStateChange;

    this.motionMediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.motionMediaQuery.matches;

    this.config = {
      particleDensity: 1.0,
      particleScale: 1.0,
      bloomStrength: this.theme.bloom.strength,
      auroraIntensity: 1.0,
      snowSpeed: 1.0,
      snowDensity: 0.78,
      autoRotateSpeed: 0.34,
      autoFireworks: false,
    };

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(
      this.container.clientWidth || window.innerWidth,
      this.container.clientHeight || window.innerHeight,
    );
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.container.appendChild(this.renderer.domElement);

    // Scene & Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.theme.backgroundHex);
    this.scene.fog = new THREE.FogExp2(this.theme.fogHex, 0.0135);

    // Metallic Reflections Environment
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;

    // Camera
    const aspect =
      (this.container.clientWidth || window.innerWidth) /
      Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 220);
    this.camera.position.set(0, 0.85, 24.4);

    // OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 46;
    this.controls.maxPolarAngle = Math.PI * 0.78;
    this.controls.target.set(0, 0.2, 0);

    // Lights
    this.ambientLight = new THREE.AmbientLight(this.theme.ambientLight, 0.9);
    this.keyLight = new THREE.DirectionalLight(this.theme.keyLight, 2.2);
    this.keyLight.position.set(10, 16, 12);
    this.rimLight = new THREE.DirectionalLight(this.theme.rimLight, 1.45);
    this.rimLight.position.set(-12, 8, -14);
    this.scene.add(this.ambientLight, this.keyLight, this.rimLight);

    // 3D Subsystems (V1 + V2 Cinematic VFX)
    this.auroraSky = new AuroraSkySystem(this.theme);
    this.magicFloor = new MagicFloorSystem(this.theme, 320);
    this.energyRibbons = new EnergyRibbonSystem(this.theme);
    this.particles = new TreeParticleSystem(this.theme, 42000);
    this.ornaments = new OrnamentSystem(this.theme);
    this.polaroids = new PolaroidGallery();
    this.snow = new SnowSystem(this.theme, 2400);
    this.fireworks = new FireworkSystem(this.theme, options.onFireworkBurst);
    this.magicWand = new MagicWandSystem(this.theme);

    this.worldPivot.add(
      this.particles.points,
      this.energyRibbons.group,
      this.ornaments.group,
      this.polaroids.group,
    );
    this.scene.add(
      this.auroraSky.group,
      this.magicFloor.group,
      this.worldPivot,
      this.snow.points,
      this.fireworks.group,
      this.magicWand.points,
    );

    // Post-processing Pipeline (UnrealBloomPass + OutputPass)
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      this.theme.bloom.strength,
      this.theme.bloom.radius,
      this.theme.bloom.threshold,
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // 6.5s Epic Slow-Motion Cosmic Genesis Intro Director
    this.introDirector = new IntroDirector({
      onHudVisibilityChange: (visible) => {
        this.onIntroStateChange?.(this.introDirector.isActive(), visible);
      },
      onCelebrationFirework: () => {
        this.fireworks.launchSalvo();
      },
      onIntroComplete: () => {
        this.introCameraControlled = false;
        this.onIntroStateChange?.(false, true);
      },
    });
    this.introDirector.start(this.reducedMotion);
    this.introCameraControlled = !this.reducedMotion;
    if (this.introCameraControlled) {
      this.camera.position.set(10.5, 5.8, 39.0);
      this.controls.target.set(0, 0.8, 0);
    }

    // Events
    this.handleResizeBound = this.handleResize.bind(this);
    this.handlePointerMoveBound = this.handlePointerMove.bind(this);
    this.handlePointerLeaveBound = this.handlePointerLeave.bind(this);
    this.handlePointerDownBound = this.handlePointerDown.bind(this);
    this.handlePointerUpBound = this.handlePointerUp.bind(this);
    this.handleDoubleClickBound = this.handleDoubleClick.bind(this);
    this.handleMotionChangeBound = () => {
      this.reducedMotion = this.motionMediaQuery.matches;
    };

    window.addEventListener('resize', this.handleResizeBound);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMoveBound);
    this.renderer.domElement.addEventListener('pointerleave', this.handlePointerLeaveBound);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDownBound);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUpBound);
    this.renderer.domElement.addEventListener('dblclick', this.handleDoubleClickBound);
    this.motionMediaQuery.addEventListener('change', this.handleMotionChangeBound);

    this.lastTimestamp = performance.now();
    this.animate(this.lastTimestamp);
  }

  public getTheme(): ThemePreset {
    return this.theme;
  }

  public getConfig(): SceneTuningConfig {
    return { ...this.config };
  }

  public getMorphTarget(): number {
    return this.morphTarget;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public isIntroPlaying(): boolean {
    return this.introDirector.isActive();
  }

  public setMorphTarget(target: number): void {
    this.morphTarget = Math.max(0, Math.min(1, target));
  }

  public toggleMorph(): number {
    if (this.introDirector.isActive()) {
      this.skipIntro();
    }
    this.morphTarget = this.morphTarget < 0.5 ? 1 : 0;
    return this.morphTarget;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public replayIntro(): void {
    this.paused = false;
    this.morphTarget = 0;
    this.morphCurrent = 0;
    this.cameraTweenTarget = null;
    this.cameraPresetIndex = 0;
    this.introCameraControlled = true;
    this.introDirector.replay();
    this.onIntroStateChange?.(true, false);
  }

  public skipIntro(): void {
    this.introCameraControlled = false;
    this.introDirector.skip();
    this.resetCamera();
  }

  public launchFirework(salvo = false): void {
    if (salvo) {
      this.fireworks.launchSalvo();
    } else {
      this.fireworks.launch();
    }
  }

  public cycleCameraPreset(): CameraPreset {
    this.introCameraControlled = false;
    this.cameraPresetIndex = (this.cameraPresetIndex + 1) % CAMERA_PRESETS.length;
    const preset = CAMERA_PRESETS[this.cameraPresetIndex];
    this.cameraTweenTarget = {
      pos: new THREE.Vector3(...preset.pos),
      lookAt: new THREE.Vector3(...preset.lookAt),
    };
    return preset;
  }

  public getCurrentCameraPreset(): CameraPreset {
    return CAMERA_PRESETS[this.cameraPresetIndex];
  }

  public applyTheme(themeId: ThemeId): ThemePreset {
    const preset = THEMES[themeId];
    this.theme = preset;
    this.scene.background = new THREE.Color(preset.backgroundHex);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(preset.fogHex);
    }
    this.ambientLight.color.set(preset.ambientLight);
    this.keyLight.color.set(preset.keyLight);
    this.rimLight.color.set(preset.rimLight);

    this.auroraSky.applyTheme(preset);
    this.magicFloor.applyTheme(preset);
    this.energyRibbons.applyTheme(preset);
    this.particles.applyTheme(preset);
    this.ornaments.applyTheme(preset);
    this.snow.applyTheme(preset);
    this.fireworks.applyTheme(preset);
    this.magicWand.applyTheme(preset);

    this.config.bloomStrength = preset.bloom.strength;
    this.bloomPass.strength = preset.bloom.strength;
    this.bloomPass.radius = preset.bloom.radius;
    this.bloomPass.threshold = preset.bloom.threshold;
    return preset;
  }

  public updateConfig(partial: Partial<SceneTuningConfig>): void {
    this.config = { ...this.config, ...partial };
    if (partial.particleDensity !== undefined) {
      this.particles.setDensity(partial.particleDensity);
    }
    if (partial.particleScale !== undefined) {
      this.particles.setPointScale(partial.particleScale);
    }
    if (partial.bloomStrength !== undefined) {
      this.bloomPass.strength = partial.bloomStrength;
    }
    if (partial.auroraIntensity !== undefined) {
      this.auroraSky.setAuroraIntensity(partial.auroraIntensity);
    }
    if (partial.snowSpeed !== undefined) {
      this.snow.setSpeed(partial.snowSpeed);
    }
    if (partial.snowDensity !== undefined) {
      this.snow.setDensity(partial.snowDensity);
    }
    if (partial.autoFireworks !== undefined) {
      this.fireworks.setAutoShow(partial.autoFireworks);
    }
  }

  public applyGestureDelta(dx: number, dy: number): void {
    this.gestureVelocityYaw += dx * 2.2;
    this.gestureVelocityPitch += dy * 1.4;
  }

  public focusPolaroid(id: string): void {
    this.introCameraControlled = false;
    const worldPos = this.polaroids.getWorldPosition(id);
    if (!worldPos) return;
    const radial = new THREE.Vector3(worldPos.x, 0, worldPos.z).normalize();
    const camPos = worldPos.clone().addScaledVector(radial, 6.4);
    camPos.y = worldPos.y + 0.45;
    this.cameraTweenTarget = {
      pos: camPos,
      lookAt: worldPos.clone(),
    };
  }

  public resetCamera(): void {
    this.introCameraControlled = false;
    this.cameraPresetIndex = 0;
    const hero = CAMERA_PRESETS[0];
    this.cameraTweenTarget = {
      pos: new THREE.Vector3(...hero.pos),
      lookAt: new THREE.Vector3(...hero.lookAt),
    };
  }

  private handleResize(): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);

    this.auroraSky.setPixelRatio(dpr);
    this.magicFloor.setPixelRatio(dpr);
    this.particles.setPixelRatio(dpr);
    this.snow.setPixelRatio(dpr);
    this.fireworks.setPixelRatio(dpr);
    this.magicWand.setPixelRatio(dpr);
  }

  private updateNdc(event: MouseEvent | PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerMove(event: PointerEvent): void {
    this.updateNdc(event);
    this.magicWand.onPointerMove(this.pointerNdc, this.camera, this.reducedMotion);
    const hit = this.polaroids.pick(this.pointerNdc, this.camera, this.raycaster);
    this.polaroids.setHovered(hit?.id ?? null);
    this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
  }

  private handlePointerLeave(): void {
    this.magicWand.onPointerLeave();
    this.polaroids.setHovered(null);
  }

  private handlePointerDown(event: PointerEvent): void {
    this.cameraTweenTarget = null;
    this.introCameraControlled = false;
    this.pointerDownPos = { x: event.clientX, y: event.clientY };
  }

  private handlePointerUp(event: PointerEvent): void {
    const dist = Math.hypot(
      event.clientX - this.pointerDownPos.x,
      event.clientY - this.pointerDownPos.y,
    );
    if (dist > 6) return;
    this.updateNdc(event);
    const hit = this.polaroids.pick(this.pointerNdc, this.camera, this.raycaster);
    if (hit) {
      this.onPolaroidClick(hit);
    }
  }

  private handleDoubleClick(event: MouseEvent): void {
    this.updateNdc(event);
    const hit = this.polaroids.pick(this.pointerNdc, this.camera, this.raycaster);
    if (hit) return;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    if (this.raycaster.ray.intersectPlane(this.skyPlane, this.skyHit)) {
      this.fireworks.launch(this.skyHit);
    } else {
      this.fireworks.launch();
    }
  }

  private animate(now: number): void {
    this.rafId = requestAnimationFrame((ts) => this.animate(ts));
    const rawDt = Math.max(0, (now - this.lastTimestamp) / 1000);
    const clockDt = Math.min(0.25, rawDt);
    const dt = Math.min(0.05, rawDt);
    this.lastTimestamp = now;

    // 1. Update 6.5s Cosmic Genesis Intro Timeline on real wall-clock pace
    const intro = this.paused ? this.introDirector.getState() : this.introDirector.update(clockDt);

    // 2. Smooth morph interpolation
    const morphRate = 1 - Math.exp(-clockDt * 2.4);
    this.morphCurrent += (this.morphTarget - this.morphCurrent) * morphRate;

    const audioEnergy = this.paused ? 0 : this.getAudioEnergy();
    const motionFactor = this.reducedMotion ? 0.2 : 1.0;

    if (!this.paused) {
      this.elapsed += clockDt;
      // Slightly faster celestial spin during particle convergence, settling gently into auto-rotate
      const introSpinBoost = intro.active ? (1 - intro.particleConverge) * 0.42 : 0;
      this.worldPivot.rotation.y +=
        clockDt * (this.config.autoRotateSpeed + introSpinBoost) * motionFactor +
        this.gestureVelocityYaw * clockDt;
      this.camera.position.y = THREE.MathUtils.clamp(
        this.camera.position.y + this.gestureVelocityPitch * clockDt * 8,
        -6,
        18,
      );
      this.gestureVelocityYaw *= Math.exp(-clockDt * 5.0);
      this.gestureVelocityPitch *= Math.exp(-clockDt * 5.0);

      // Sub-step firework & wand physics cleanly if a frame hiccups
      const subSteps = Math.max(1, Math.min(5, Math.ceil(clockDt / 0.045)));
      const subDt = clockDt / subSteps;
      for (let s = 0; s < subSteps; s++) {
        this.fireworks.update(subDt, this.reducedMotion);
      }
      this.magicWand.update(dt);
    }

    // 3. Cinematic camera dolly during Cosmic Genesis Intro (yields immediately if user drags)
    if (intro.active && this.introCameraControlled) {
      const cp = intro.cameraProgress;
      const sweepAngle = (1 - cp) * 0.58;
      const dist = THREE.MathUtils.lerp(40.0, 24.4, cp);
      const y = THREE.MathUtils.lerp(6.2, 0.85, cp);
      this.camera.position.set(Math.sin(sweepAngle) * dist, y, Math.cos(sweepAngle) * dist);
      this.controls.target.set(0, THREE.MathUtils.lerp(0.9, 0.2, cp), 0);
    } else if (this.cameraTweenTarget) {
      const k = 1 - Math.exp(-clockDt * 3.8);
      this.camera.position.lerp(this.cameraTweenTarget.pos, k);
      this.controls.target.lerp(this.cameraTweenTarget.lookAt, k);
      if (
        this.camera.position.distanceTo(this.cameraTweenTarget.pos) < 0.08 &&
        this.controls.target.distanceTo(this.cameraTweenTarget.lookAt) < 0.08
      ) {
        this.cameraTweenTarget = null;
      }
    }

    // Transform world-space wand cursor into rotating tree's local space for GPU repulsion
    this.worldPivot.updateMatrixWorld();
    this.tmpCursorLocal.copy(this.magicWand.getCursorWorldPos());
    this.worldPivot.worldToLocal(this.tmpCursorLocal);

    // 4. Update all visual shader subsystems
    this.auroraSky.update(this.elapsed, this.paused ? 0 : clockDt, this.reducedMotion);
    this.magicFloor.update(
      this.elapsed,
      this.morphCurrent,
      intro.floorReveal,
      intro.atmosphereReveal,
      intro.shockwave,
      audioEnergy,
      this.reducedMotion,
    );
    this.energyRibbons.update(
      this.elapsed,
      this.morphCurrent,
      intro.ribbonReveal,
      audioEnergy,
      this.reducedMotion,
    );
    this.particles.update(
      this.elapsed,
      this.morphCurrent,
      intro.particleConverge,
      audioEnergy,
      this.reducedMotion,
      this.tmpCursorLocal,
      this.magicWand.getCursorStrength(),
    );
    this.ornaments.update(
      this.elapsed,
      this.morphCurrent,
      intro.ornamentReveal,
      intro.starIgnition,
      intro.shockwave,
      audioEnergy,
      this.reducedMotion,
    );
    this.polaroids.update(
      this.elapsed,
      this.morphCurrent,
      intro.ornamentReveal,
      this.reducedMotion,
    );
    this.snow.update(this.elapsed, this.reducedMotion);

    // Subtle music + star ignition bloom surge
    const ignitionBloomBoost = intro.shockwave > 0 ? Math.sin(intro.shockwave * Math.PI) * 0.24 : 0;
    this.bloomPass.strength =
      this.config.bloomStrength + audioEnergy * 0.24 * motionFactor + ignitionBloomBoost;

    this.controls.update();
    this.composer.render();
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResizeBound);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMoveBound);
    this.renderer.domElement.removeEventListener('pointerleave', this.handlePointerLeaveBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDownBound);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUpBound);
    this.renderer.domElement.removeEventListener('dblclick', this.handleDoubleClickBound);
    this.motionMediaQuery.removeEventListener('change', this.handleMotionChangeBound);

    this.auroraSky.dispose();
    this.magicFloor.dispose();
    this.energyRibbons.dispose();
    this.particles.dispose();
    this.ornaments.dispose();
    this.polaroids.dispose();
    this.snow.dispose();
    this.fireworks.dispose();
    this.magicWand.dispose();
    this.controls.dispose();
    this.composer.dispose();
    this.envRenderTarget.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
