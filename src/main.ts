import Phaser from 'phaser';
import { GameScene } from './scenes/GameScene';
import { ad, STORE } from './ads/adkit';
import { VARIANT } from './config';
import './style.css';

const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
const size = () => ({ w: Math.max(1, Math.round(innerWidth * dpr)), h: Math.max(1, Math.round(innerHeight * dpr)) });

const game = new Phaser.Game({
  type: Phaser.AUTO,                      // WebGL, falls back to Canvas on old devices
  parent: 'app',
  width: size().w, height: size().h,
  backgroundColor: '#1a0b3d',
  scale: { mode: Phaser.Scale.NONE },
  banner: false,
  audio: { noAudio: true },               // Phaser audio is off; effects are played with WebAudio in src/audio/sfx.ts
  scene: [GameScene],
});
game.registry.set('dpr', dpr);

function fit() {
  const s = size();
  game.scale.resize(s.w, s.h);
  game.canvas.style.width = innerWidth + 'px'; game.canvas.style.height = innerHeight + 'px';
}
addEventListener('resize', fit);

let ready = false, started = false;
const scene = () => game.scene.getScene('game') as GameScene;
const tryBegin = () => { if (ready && started) scene().begin(); };
game.events.once('scene-ready', () => { ready = true; fit(); tryBegin(); });

document.fonts?.load('40px NB').finally(() => {
  ad.track('variant', VARIANT);
  ad.init({
    store: STORE,
    onStart: () => { started = true; tryBegin(); },
    onPause: () => game.loop.sleep(),
    onResume: () => game.loop.wake(),
  });
});

// QA hook for the automated tests; the ad build step strips it from release files
(window as any).__dbg = game;
