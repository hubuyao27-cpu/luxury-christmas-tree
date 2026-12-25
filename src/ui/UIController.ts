import type { AudioEngine } from '../audio/AudioEngine';
import {
  serializeGreetingToHash,
  type GreetingState,
} from '../core/greetingHash';
import { isThemeId, type ThemeId, type ThemePreset } from '../core/themes';
import type { GestureController, GestureStatus } from '../gesture/GestureController';
import type { PolaroidItem } from '../scene/PolaroidGallery';
import type { SceneManager } from '../scene/SceneManager';

export interface UIControllerDeps {
  sceneManager: SceneManager;
  audioEngine: AudioEngine;
  gestureController: GestureController;
  initialGreeting: GreetingState;
}

/**
 * Safari fallback for `<dialog closedby="any">`: requires both pointerdown and pointerup
 * outside the dialog bounding box so drag-selections ending on the backdrop do not dismiss.
 */
function installClosedByFallback(): void {
  if ('closedBy' in HTMLDialogElement.prototype) return;

  const isOutside = (e: PointerEvent, dialog: HTMLDialogElement): boolean => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  for (const dialog of document.querySelectorAll<HTMLDialogElement>('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e, dialog)) {
        dialog.close();
      }
      pressedOutside = false;
    });
  }
}

export class UIController {
  private readonly sceneManager: SceneManager;
  private readonly audioEngine: AudioEngine;
  private readonly gestureController: GestureController;

  private greeting: GreetingState;
  private activePhotoId: string | null = null;
  private toastTimer: number | null = null;

  // DOM References
  private readonly heroTitle = document.getElementById('hero-title')!;
  private readonly heroSubtitle = document.getElementById('hero-subtitle')!;
  private readonly trackPill = document.getElementById('track-pill')!;
  private readonly trackName = document.getElementById('track-name')!;
  private readonly toastEl = document.getElementById('toast')!;
  private readonly dropOverlay = document.getElementById('drop-overlay')!;

  private readonly btnMorph = document.getElementById('btn-morph') as HTMLButtonElement;
  private readonly btnMorphLabel = document.getElementById('btn-morph-label')!;
  private readonly btnFirework = document.getElementById('btn-firework') as HTMLButtonElement;
  private readonly btnReplayIntro = document.getElementById('btn-replay-intro') as HTMLButtonElement;
  private readonly btnSkipIntro = document.getElementById('btn-skip-intro') as HTMLButtonElement;
  private readonly btnCameraPreset = document.getElementById('btn-camera-preset') as HTMLButtonElement;
  private readonly btnMusic = document.getElementById('btn-music') as HTMLButtonElement;
  private readonly btnMusicLabel = document.getElementById('btn-music-label')!;
  private readonly btnNextSong = document.getElementById('btn-next-song') as HTMLButtonElement;
  private readonly btnUploadPhoto = document.getElementById('btn-upload-photo') as HTMLButtonElement;
  private readonly btnUploadAudio = document.getElementById('btn-upload-audio') as HTMLButtonElement;
  private readonly btnGesture = document.getElementById('btn-gesture') as HTMLButtonElement;
  private readonly btnGestureLabel = document.getElementById('btn-gesture-label')!;
  private readonly btnGreeting = document.getElementById('btn-greeting') as HTMLButtonElement;
  private readonly btnPause = document.getElementById('btn-pause') as HTMLButtonElement;
  private readonly btnPauseIcon = document.getElementById('btn-pause-icon')!;
  private readonly btnPauseLabel = document.getElementById('btn-pause-label')!;
  private readonly btnZenMode = document.getElementById('btn-zen-mode') as HTMLButtonElement;
  private readonly btnRestoreHud = document.getElementById('btn-restore-hud') as HTMLButtonElement;
  private readonly btnResetView = document.getElementById('btn-reset-view') as HTMLButtonElement;

  private readonly inputPhotoFiles = document.getElementById('input-photo-files') as HTMLInputElement;
  private readonly inputAudioFile = document.getElementById('input-audio-file') as HTMLInputElement;
  private readonly gesturePip = document.getElementById('gesture-pip')!;
  private readonly gestureHint = document.getElementById('gesture-hint')!;

  // Sliders
  private readonly rangeMorph = document.getElementById('range-morph') as HTMLInputElement;
  private readonly valMorph = document.getElementById('val-morph')!;
  private readonly rangeDensity = document.getElementById('range-density') as HTMLInputElement;
  private readonly valDensity = document.getElementById('val-density')!;
  private readonly rangeScale = document.getElementById('range-scale') as HTMLInputElement;
  private readonly valScale = document.getElementById('val-scale')!;
  private readonly rangeBloom = document.getElementById('range-bloom') as HTMLInputElement;
  private readonly valBloom = document.getElementById('val-bloom')!;
  private readonly rangeAurora = document.getElementById('range-aurora') as HTMLInputElement;
  private readonly valAurora = document.getElementById('val-aurora')!;
  private readonly toggleAutoFireworks = document.getElementById('toggle-auto-fireworks') as HTMLInputElement;
  private readonly rangeSnowDensity = document.getElementById('range-snow-density') as HTMLInputElement;
  private readonly valSnowDensity = document.getElementById('val-snow-density')!;
  private readonly rangeSnowSpeed = document.getElementById('range-snow-speed') as HTMLInputElement;
  private readonly valSnowSpeed = document.getElementById('val-snow-speed')!;
  private readonly rangeRotate = document.getElementById('range-rotate') as HTMLInputElement;
  private readonly valRotate = document.getElementById('val-rotate')!;

  // Dialogs
  private readonly greetingDialog = document.getElementById('greeting-dialog') as HTMLDialogElement;
  private readonly greetingForm = document.getElementById('greeting-form') as HTMLFormElement;
  private readonly fieldTitle = document.getElementById('field-title') as HTMLInputElement;
  private readonly fieldTo = document.getElementById('field-to') as HTMLInputElement;
  private readonly fieldFrom = document.getElementById('field-from') as HTMLInputElement;
  private readonly fieldMsg = document.getElementById('field-msg') as HTMLTextAreaElement;
  private readonly cardPreviewTo = document.getElementById('card-preview-to')!;
  private readonly cardPreviewMsg = document.getElementById('card-preview-msg')!;
  private readonly cardPreviewFrom = document.getElementById('card-preview-from')!;
  private readonly btnCopyShare = document.getElementById('btn-copy-share') as HTMLButtonElement;

  private readonly photoDialog = document.getElementById('photo-dialog') as HTMLDialogElement;
  private readonly photoPreviewImg = document.getElementById('photo-preview-img') as HTMLImageElement;
  private readonly photoCaptionForm = document.getElementById('photo-caption-form') as HTMLFormElement;
  private readonly fieldPhotoCaption = document.getElementById('field-photo-caption') as HTMLInputElement;
  private readonly btnDeletePhoto = document.getElementById('btn-delete-photo') as HTMLButtonElement;
  private readonly btnDownloadPhoto = document.getElementById('btn-download-photo') as HTMLAnchorElement;

  private readonly themeDots = Array.from(
    document.querySelectorAll<HTMLButtonElement>('.theme-dot'),
  );

  constructor(deps: UIControllerDeps) {
    this.sceneManager = deps.sceneManager;
    this.audioEngine = deps.audioEngine;
    this.gestureController = deps.gestureController;
    this.greeting = { ...deps.initialGreeting };

    installClosedByFallback();
    this.applyThemeVariables(this.sceneManager.getTheme());
    this.renderGreetingText();
    this.handleIntroState(this.sceneManager.isIntroPlaying(), !this.sceneManager.isIntroPlaying());
    this.bindEvents();
  }

  public handleIntroState(playing: boolean, hudVisible: boolean): void {
    document.body.classList.toggle('intro-hud-hidden', playing && !hudVisible);
    this.btnSkipIntro.hidden = !playing || hudVisible;
  }

  public showToast(message: string, durationMs = 2800): void {
    this.toastEl.textContent = message;
    this.toastEl.hidden = false;
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.hidden = true;
    }, durationMs);
  }

  public syncMorphUI(target: number): void {
    const isGalaxy = target >= 0.5;
    this.btnMorphLabel.textContent = isGalaxy ? '聚拢成树' : '星河散落';
    this.btnMorph.classList.toggle('is-active', isGalaxy);
    this.rangeMorph.value = target.toFixed(2);
    this.valMorph.textContent = `${Math.round(target * 100)}%`;
  }

  public handleGestureStatus(status: GestureStatus, detail: string): void {
    this.gesturePip.hidden = status !== 'active';
    this.btnGesture.classList.toggle('is-active', status === 'active');
    this.btnGestureLabel.textContent =
      status === 'loading' ? '加载模型...' : status === 'active' ? '关闭手势' : '手势控制';
    this.gestureHint.textContent = detail;
    if (status === 'error' || status === 'active') {
      this.showToast(detail, 3400);
    }
  }

  public openPhotoModal(item: PolaroidItem): void {
    this.activePhotoId = item.id;
    this.photoPreviewImg.src = item.previewDataUrl;
    this.fieldPhotoCaption.value = item.caption;
    this.btnDownloadPhoto.href = item.previewDataUrl;
    this.btnDownloadPhoto.download = `${item.caption.replace(/\s+/g, '-') || 'christmas-polaroid'}.png`;
    this.sceneManager.focusPolaroid(item.id);
    if (!this.photoDialog.open) {
      this.photoDialog.showModal();
    }
  }

  private applyThemeVariables(preset: ThemePreset): void {
    const root = document.documentElement;
    root.style.setProperty('--accent', preset.cssAccent);
    root.style.setProperty('--accent-soft', preset.cssAccentSoft);
    root.style.setProperty('--surface', preset.cssSurface);
    document.body.style.background = preset.backgroundHex;

    for (const dot of this.themeDots) {
      dot.classList.toggle('is-active', dot.dataset.theme === preset.id);
    }
    this.rangeBloom.value = preset.bloom.strength.toFixed(2);
    this.valBloom.textContent = preset.bloom.strength.toFixed(2);
  }

  private switchTheme(themeId: ThemeId): void {
    const preset = this.sceneManager.applyTheme(themeId);
    this.greeting.theme = themeId;
    this.applyThemeVariables(preset);
    this.showToast(`已切换主题：${preset.name}`);
  }

  private renderGreetingText(): void {
    this.heroTitle.textContent = this.greeting.title;
    this.heroSubtitle.textContent = `To: ${this.greeting.to} · ${this.greeting.from}`;
    this.cardPreviewTo.textContent = `Dear ${this.greeting.to},`;
    this.cardPreviewMsg.textContent = this.greeting.message;
    this.cardPreviewFrom.textContent = `—— ${this.greeting.from}`;

    this.fieldTitle.value = this.greeting.title;
    this.fieldTo.value = this.greeting.to;
    this.fieldFrom.value = this.greeting.from;
    this.fieldMsg.value = this.greeting.message;
  }

  private toggleZenMode(force?: boolean): void {
    const next = force ?? !document.body.classList.contains('zen-mode');
    document.body.classList.toggle('zen-mode', next);
    this.btnRestoreHud.hidden = !next;
  }

  private bindEvents(): void {
    // Morph toggle
    this.btnMorph.addEventListener('click', () => {
      const next = this.sceneManager.toggleMorph();
      this.syncMorphUI(next);
    });

    // Firework Salvo
    this.btnFirework.addEventListener('click', () => {
      this.sceneManager.launchFirework(true);
    });

    // Replay / Skip Cosmic Genesis Intro
    this.btnReplayIntro.addEventListener('click', () => {
      this.syncMorphUI(0);
      this.btnCameraPreset.textContent = '运镜 · 经典全景';
      this.sceneManager.replayIntro();
    });

    this.btnSkipIntro.addEventListener('click', () => {
      this.sceneManager.skipIntro();
    });

    // Cinematic Camera Presets
    this.btnCameraPreset.addEventListener('click', () => {
      const preset = this.sceneManager.cycleCameraPreset();
      this.btnCameraPreset.textContent = `运镜 · ${preset.name}`;
      this.showToast(`切换电影运镜：${preset.name}`, 1800);
    });

    // Theme dots
    for (const dot of this.themeDots) {
      dot.addEventListener('click', () => {
        const id = dot.dataset.theme ?? '';
        if (isThemeId(id)) this.switchTheme(id);
      });
    }

    // Music play / pause / next
    this.btnMusic.addEventListener('click', async () => {
      const playing = await this.audioEngine.togglePlay();
      this.btnMusic.classList.toggle('is-active', playing);
      this.btnMusicLabel.textContent = playing ? '暂停音乐' : '圣诞音乐';
      this.trackName.textContent = this.audioEngine.getCurrentTrackName();
      this.trackPill.hidden = !playing;
      if (playing) {
        this.showToast(`正在演奏：${this.audioEngine.getCurrentTrackName()}`);
      }
    });

    this.btnNextSong.addEventListener('click', () => {
      const name = this.audioEngine.nextSong();
      this.trackName.textContent = name;
      this.showToast(`切换曲目：${name}`);
    });

    this.btnUploadAudio.addEventListener('click', () => this.inputAudioFile.click());
    this.inputAudioFile.addEventListener('change', async () => {
      const file = this.inputAudioFile.files?.[0];
      if (!file) return;
      try {
        const title = await this.audioEngine.loadCustomAudioFile(file);
        this.btnMusic.classList.add('is-active');
        this.btnMusicLabel.textContent = '暂停音乐';
        this.trackName.textContent = title;
        this.trackPill.hidden = false;
        this.showToast(`已载入自定义音轨：${title}`);
      } catch {
        this.showToast('音频文件解析失败，请尝试 MP3 或 WAV 格式');
      } finally {
        this.inputAudioFile.value = '';
      }
    });

    // Photo Upload & Drag-and-Drop
    this.btnUploadPhoto.addEventListener('click', () => this.inputPhotoFiles.click());
    this.inputPhotoFiles.addEventListener('change', async () => {
      if (!this.inputPhotoFiles.files?.length) return;
      await this.handlePhotoFiles(this.inputPhotoFiles.files);
      this.inputPhotoFiles.value = '';
    });

    let dragDepth = 0;
    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragDepth++;
      this.dropOverlay.hidden = false;
    });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) this.dropOverlay.hidden = true;
    });
    window.addEventListener('drop', async (e) => {
      e.preventDefault();
      dragDepth = 0;
      this.dropOverlay.hidden = true;
      if (e.dataTransfer?.files?.length) {
        await this.handlePhotoFiles(e.dataTransfer.files);
      }
    });

    // Gesture toggle
    this.btnGesture.addEventListener('click', () => {
      void this.gestureController.toggle();
    });

    // Pause / Resume animation (WCAG 2.2.2)
    this.btnPause.addEventListener('click', () => {
      const nextPaused = !this.sceneManager.isPaused();
      this.sceneManager.setPaused(nextPaused);
      this.btnPauseIcon.textContent = nextPaused ? '▶' : '⏸';
      this.btnPauseLabel.textContent = nextPaused ? '继续动画' : '暂停动画';
    });

    // Zen mode
    this.btnZenMode.addEventListener('click', () => this.toggleZenMode(true));
    this.btnRestoreHud.addEventListener('click', () => this.toggleZenMode(false));

    // Tuning Sliders
    this.rangeMorph.addEventListener('input', () => {
      const v = Number(this.rangeMorph.value);
      this.sceneManager.setMorphTarget(v);
      this.syncMorphUI(v);
    });
    this.rangeDensity.addEventListener('input', () => {
      const v = Number(this.rangeDensity.value);
      this.sceneManager.updateConfig({ particleDensity: v });
      this.valDensity.textContent = `${Math.round(v * 100)}%`;
    });
    this.rangeScale.addEventListener('input', () => {
      const v = Number(this.rangeScale.value);
      this.sceneManager.updateConfig({ particleScale: v });
      this.valScale.textContent = `${v.toFixed(2)}x`;
    });
    this.rangeBloom.addEventListener('input', () => {
      const v = Number(this.rangeBloom.value);
      this.sceneManager.updateConfig({ bloomStrength: v });
      this.valBloom.textContent = v.toFixed(2);
    });
    this.rangeAurora.addEventListener('input', () => {
      const v = Number(this.rangeAurora.value);
      this.sceneManager.updateConfig({ auroraIntensity: v });
      this.valAurora.textContent = `${Math.round(v * 100)}%`;
    });
    this.toggleAutoFireworks.addEventListener('change', () => {
      const enabled = this.toggleAutoFireworks.checked;
      this.sceneManager.updateConfig({ autoFireworks: enabled });
      this.showToast(enabled ? '已开启自动夜空烟花秀 🎆' : '已关闭自动夜空烟花秀');
    });
    this.rangeSnowDensity.addEventListener('input', () => {
      const v = Number(this.rangeSnowDensity.value);
      this.sceneManager.updateConfig({ snowDensity: v });
      this.valSnowDensity.textContent = `${Math.round(v * 100)}%`;
    });
    this.rangeSnowSpeed.addEventListener('input', () => {
      const v = Number(this.rangeSnowSpeed.value);
      this.sceneManager.updateConfig({ snowSpeed: v });
      this.valSnowSpeed.textContent = `${v.toFixed(1)}x`;
    });
    this.rangeRotate.addEventListener('input', () => {
      const v = Number(this.rangeRotate.value);
      this.sceneManager.updateConfig({ autoRotateSpeed: v });
      this.valRotate.textContent = v.toFixed(2);
    });

    this.btnResetView.addEventListener('click', () => {
      const preset = this.sceneManager.getTheme();
      this.sceneManager.setMorphTarget(0);
      this.syncMorphUI(0);
      this.sceneManager.updateConfig({
        particleDensity: 1,
        particleScale: 1,
        bloomStrength: preset.bloom.strength,
        auroraIntensity: 1,
        snowDensity: 0.78,
        snowSpeed: 1,
        autoRotateSpeed: 0.34,
        autoFireworks: false,
      });
      this.rangeDensity.value = '1';
      this.valDensity.textContent = '100%';
      this.rangeScale.value = '1';
      this.valScale.textContent = '1.0x';
      this.rangeBloom.value = preset.bloom.strength.toFixed(2);
      this.valBloom.textContent = preset.bloom.strength.toFixed(2);
      this.rangeAurora.value = '1';
      this.valAurora.textContent = '100%';
      this.toggleAutoFireworks.checked = false;
      this.rangeSnowDensity.value = '0.78';
      this.valSnowDensity.textContent = '78%';
      this.rangeSnowSpeed.value = '1';
      this.valSnowSpeed.textContent = '1.0x';
      this.rangeRotate.value = '0.34';
      this.valRotate.textContent = '0.34';
      this.btnCameraPreset.textContent = '运镜 · 经典全景';
      this.sceneManager.resetCamera();
      this.showToast('已恢复默认视角与光影参数');
    });

    // Greeting Dialog
    this.btnGreeting.addEventListener('click', () => {
      this.renderGreetingText();
      this.greetingDialog.showModal();
    });

    const syncLivePreview = () => {
      this.cardPreviewTo.textContent = `Dear ${this.fieldTo.value.trim() || this.greeting.to},`;
      this.cardPreviewMsg.textContent = this.fieldMsg.value.trim() || this.greeting.message;
      this.cardPreviewFrom.textContent = `—— ${this.fieldFrom.value.trim() || this.greeting.from}`;
    };
    this.fieldTo.addEventListener('input', syncLivePreview);
    this.fieldMsg.addEventListener('input', syncLivePreview);
    this.fieldFrom.addEventListener('input', syncLivePreview);

    this.greetingForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.greeting = {
        title: this.fieldTitle.value.trim() || this.greeting.title,
        to: this.fieldTo.value.trim() || this.greeting.to,
        from: this.fieldFrom.value.trim() || this.greeting.from,
        message: this.fieldMsg.value.trim() || this.greeting.message,
        theme: this.sceneManager.getTheme().id,
      };
      this.renderGreetingText();
      history.replaceState(null, '', serializeGreetingToHash(this.greeting));
      this.greetingDialog.close();
      this.showToast('祝福卡片已更新');
    });

    this.btnCopyShare.addEventListener('click', async () => {
      const snapshot: GreetingState = {
        title: this.fieldTitle.value.trim() || this.greeting.title,
        to: this.fieldTo.value.trim() || this.greeting.to,
        from: this.fieldFrom.value.trim() || this.greeting.from,
        message: this.fieldMsg.value.trim() || this.greeting.message,
        theme: this.sceneManager.getTheme().id,
      };
      const shareHash = serializeGreetingToHash(snapshot);
      history.replaceState(null, '', shareHash);
      const url = `${window.location.origin}${window.location.pathname}${shareHash}`;
      try {
        await navigator.clipboard.writeText(url);
        this.showToast('专属祝福分享链接已复制到剪贴板');
      } catch {
        this.showToast('链接已更新至浏览器地址栏，可直接复制分享');
      }
    });

    // Photo Lightbox Dialog
    this.photoCaptionForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!this.activePhotoId) return;
      const updated = this.sceneManager.polaroids.updateCaption(
        this.activePhotoId,
        this.fieldPhotoCaption.value,
      );
      if (updated) {
        this.photoPreviewImg.src = updated.previewDataUrl;
        this.btnDownloadPhoto.href = updated.previewDataUrl;
        this.showToast('拍立得寄语已更新');
      }
      this.photoDialog.close();
    });

    this.btnDeletePhoto.addEventListener('click', () => {
      if (!this.activePhotoId) return;
      const ok = this.sceneManager.polaroids.removePhoto(this.activePhotoId);
      if (ok) {
        this.photoDialog.close();
        this.showToast('已从圣诞树移出该拍立得');
      } else {
        this.showToast('至少保留 1 张拍立得作为树上纪念');
      }
    });

    this.photoDialog.addEventListener('close', () => {
      this.photoDialog.returnValue = '';
      this.activePhotoId = null;
    });

    this.greetingDialog.addEventListener('close', () => {
      this.greetingDialog.returnValue = '';
    });

    // Keyboard shortcuts (ignored while typing inside inputs or when modal is open)
    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        this.greetingDialog.open ||
        this.photoDialog.open;
      if (isEditing) return;

      if (e.code === 'Space') {
        e.preventDefault();
        const next = this.sceneManager.toggleMorph();
        this.syncMorphUI(next);
      } else if (e.key === 'm' || e.key === 'M') {
        this.btnMusic.click();
      } else if (e.key === 'f' || e.key === 'F') {
        this.sceneManager.launchFirework(true);
      } else if (e.key === 'r' || e.key === 'R') {
        this.btnReplayIntro.click();
      } else if (e.key === 'v' || e.key === 'V') {
        this.btnCameraPreset.click();
      } else if (e.key === 'h' || e.key === 'H') {
        this.toggleZenMode();
      } else if (e.key === '1') {
        this.switchTheme('emerald-gold');
      } else if (e.key === '2') {
        this.switchTheme('aurora-ice');
      } else if (e.key === '3') {
        this.switchTheme('classic-warm');
      }
    });
  }

  private async handlePhotoFiles(files: FileList | File[]): Promise<void> {
    const added = await this.sceneManager.polaroids.addPhotosFromFiles(files);
    if (added.length > 0) {
      this.showToast(`已将 ${added.length} 张照片制成拍立得挂上圣诞树`);
      this.sceneManager.focusPolaroid(added[0].id);
    } else {
      this.showToast('未检测到有效图片文件（支持 JPG / PNG / WebP）');
    }
  }
}
