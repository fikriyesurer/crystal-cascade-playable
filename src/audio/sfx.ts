/** Sound effects: short recorded samples (Kenney Interface Sounds, CC0), decoded once on the first touch. */
import swap from '../assets/sfx/swap.mp3'; import bad from '../assets/sfx/bad.mp3';
import gem1 from '../assets/sfx/gem1.mp3'; import gem2 from '../assets/sfx/gem2.mp3'; import gem3 from '../assets/sfx/gem3.mp3'; import gem4 from '../assets/sfx/gem4.mp3';
import special from '../assets/sfx/special.mp3'; import shatter from '../assets/sfx/shatter.mp3'; import whoosh from '../assets/sfx/whoosh.mp3';
import sweep from '../assets/sfx/sweep.mp3'; import chime from '../assets/sfx/chime.mp3'; import collect from '../assets/sfx/collect.mp3';
import click from '../assets/sfx/click.mp3'; import star from '../assets/sfx/star.mp3'; import win from '../assets/sfx/win.mp3'; import lose from '../assets/sfx/lose.mp3';

const FILES: Record<string, string> = { swap, bad, gem1, gem2, gem3, gem4, special, shatter, whoosh, sweep, chime, collect, click, star, win, lose };
const buffers: Record<string, AudioBuffer> = {};
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

/** data:audio/mpeg;base64,... -> ArrayBuffer (no network request) */
function bytes(dataUrl: string) {
  const b = atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u.buffer;
}

export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
  const AC = window.AudioContext || (window as any).webkitAudioContext;
  if (!AC) return;
  ctx = new AC(); window.AC = ctx;          // AdKit suspends / resumes this context with the ad lifecycle
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ctx.destination);
  for (const [k, url] of Object.entries(FILES)) {
    ctx.decodeAudioData(bytes(url), b => { buffers[k] = b; }, () => {});
  }
}
export function setMuted(m: boolean) { muted = m; if (master) master.gain.value = m ? 0 : 0.8; }

function play(name: string, vol = 1, rate = 1, delay = 0) {
  const b = buffers[name]; if (!ctx || !master || !b) return;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol;
  s.connect(g); g.connect(master); s.start(ctx.currentTime + delay);
}
const GEMS = ['gem1', 'gem2', 'gem3', 'gem4'];

export const sfx = {
  swap() { play('swap', 0.7); },
  bad() { play('bad', 0.8); },
  /** each cascade step sounds a little higher */
  match(combo: number) { play(GEMS[combo % GEMS.length], 0.9, 1 + Math.min(combo, 6) * 0.08); },
  special() { play('special', 0.8, 1.05); },
  line() { play('whoosh', 0.7); play('shatter', 0.9, 1.1, 0.04); },
  rainbow() { play('sweep', 0.8); play('shatter', 0.9, 0.9, 0.12); play('chime', 0.6, 1.2, 0.2); },
  collect(i: number) { play('collect', 0.45, 1 + Math.min(i, 12) * 0.05); },
  click() { play('click', 0.9); },
  star(i: number) { play('star', 0.9, 1 + i * 0.12); },
  win() { play('win', 0.9); play('chime', 0.8, 1.25, 0.3); },
  lose() { play('lose', 0.8); },
};
