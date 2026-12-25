import './styles/main.css';
import { AudioEngine } from './audio/AudioEngine';
import { parseGreetingFromHash } from './core/greetingHash';
import { GestureController } from './gesture/GestureController';
import { SceneManager } from './scene/SceneManager';
import { UIController } from './ui/UIController';

function bootstrap(): void {
  const container = document.getElementById('scene-root');
  if (!container) {
    throw new Error('Missing #scene-root mount element');
  }

  const initialGreeting = parseGreetingFromHash(window.location.hash);
  const audioEngine = new AudioEngine();

  let uiController: UIController | null = null;

  const sceneManager = new SceneManager({
    container,
    initialTheme: initialGreeting.theme,
    getAudioEnergy: () => audioEngine.getBeatEnergy(),
    onPolaroidClick: (item) => {
      uiController?.openPhotoModal(item);
    },
    onFireworkBurst: () => {
      audioEngine.playFireworkChime();
    },
    onIntroStateChange: (playing, hudVisible) => {
      uiController?.handleIntroState(playing, hudVisible);
    },
  });

  const videoEl = document.getElementById('gesture-video') as HTMLVideoElement;
  const overlayCanvas = document.getElementById('gesture-canvas') as HTMLCanvasElement;

  const gestureController = new GestureController({
    videoElement: videoEl,
    overlayCanvas,
    onStatusChange: (status, detail) => {
      uiController?.handleGestureStatus(status, detail);
    },
    onGestureAction: (gesture) => {
      if (gesture === 'OPEN_PALM') {
        sceneManager.setMorphTarget(1);
        uiController?.syncMorphUI(1);
        uiController?.showToast('手势识别：张手散落星河 ✦', 1600);
      } else if (gesture === 'CLOSED_FIST') {
        sceneManager.setMorphTarget(0);
        uiController?.syncMorphUI(0);
        uiController?.showToast('手势识别：握拳聚拢成树 🎄', 1600);
      } else if (gesture === 'PINCH') {
        const nextItem = sceneManager.polaroids.getNextItem();
        if (nextItem) {
          sceneManager.focusPolaroid(nextItem.id);
          uiController?.showToast(`手势捏合：聚焦回忆「${nextItem.caption}」`, 1800);
        }
      }
    },
    onHandMove: (dx, dy) => {
      sceneManager.applyGestureDelta(dx, dy);
    },
  });

  uiController = new UIController({
    sceneManager,
    audioEngine,
    gestureController,
    initialGreeting,
  });

  window.addEventListener('beforeunload', () => {
    gestureController.dispose();
    audioEngine.dispose();
    sceneManager.dispose();
  });
}

bootstrap();
