import Phaser from 'phaser';
import { Board, Gem, Pos, Step } from '../logic/board';
import { COLS, ROWS, COLORS, GEM_KEYS, GEM_TINT, LEVEL, VARIANT, MAX_PLAY_SECONDS, HINT_AFTER } from '../config';
import { ad } from '../ads/adkit';
import { sfx, unlockAudio } from '../audio/sfx';
import { IMAGES } from '../assets';

const FONT = 'NB, Arial Black, sans-serif';
const CONFETTI_TINTS = [0xff4d8d, 0xffd23f, 0x3ddc84, 0x3d8bff, 0xb45cff, 0xff8a1f];
type State = 'wait' | 'intro' | 'play' | 'busy' | 'end';
type Img = Phaser.GameObjects.Image;
type Txt = Phaser.GameObjects.Text;
type Gfx = Phaser.GameObjects.Graphics;

/** Board, HUD, tutorial hand and end card. All sizes are device pixels; `cs` is one board cell. */
export class GameScene extends Phaser.Scene {
  private board!: Board;
  private sprites = new Map<number, Img>();
  private state: State = 'wait';
  private W = 0; private H = 0; private dpr = 1;
  private cs = 64; private bx = 0; private by = 0;
  private land = false;
  private logoSlot: { x: number; y: number; w: number } | null = null;

  private bg!: Img;
  private bokeh: Img[] = [];
  private fireflies!: Phaser.GameObjects.Particles.ParticleEmitter;
  private corners: Img[] = [];
  private boardG!: Gfx;
  private boardC!: Phaser.GameObjects.Container;
  private maskG!: Gfx;
  private fx!: Phaser.GameObjects.Container;
  private logo!: Img;
  private hookTxt?: Phaser.GameObjects.Container;
  private hud!: { g: Gfx; goalIcon: Img; goalTxt: Txt; goalLbl: Txt; movesTxt: Txt; movesLbl: Txt; ctaG: Gfx; ctaTxt: Txt; hit: Phaser.Geom.Rectangle };
  private hand!: Img;
  private handTween?: Phaser.Tweens.TweenChain;
  private glow: Img[] = [];
  private emitters: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  private spark!: Phaser.GameObjects.Particles.ParticleEmitter;
  private confetti!: Phaser.GameObjects.Particles.ParticleEmitter;
  private endLayer?: Phaser.GameObjects.Container;
  private shine?: { g: Gfx; w: number; h: number; t: number };

  private sel: Pos | null = null;
  private down: { p: Pos; x: number; y: number } | null = null;
  private moves = LEVEL.moves;
  private collected = 0;
  private firstTouchAt = -1;
  private idle = 0;
  private twinkle = 0;
  private interacted = false;

  constructor() { super('game'); }

  preload() { for (const [k, url] of Object.entries(IMAGES)) this.load.image(k, url); }

  create() {
    this.board = Board.fromRows(LEVEL.rows, COLORS, VARIANT === 'B' ? 11 : 7);
    this.bg = this.add.image(0, 0, 'bg_p');
    for (let i = 0; i < 6; i++) {
      const b = this.add.image(0, 0, 'dot').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.07 + Math.random() * 0.1);
      b.setData('seed', Math.random()); this.bokeh.push(b);
    }
    const kk = this.game.registry.get('dpr') || 1;
    this.fireflies = this.add.particles(0, 0, 'dot', {
      x: { min: 0, max: 1 }, y: 0, speedY: { min: -60 * kk, max: -20 * kk }, speedX: { min: -12 * kk, max: 12 * kk },
      scale: { min: 0.15 * kk, max: 0.45 * kk }, alpha: { start: 0, end: 0, ease: (t: number) => Math.sin(t * Math.PI) * 4 }, lifespan: { min: 4000, max: 7000 },
      tint: [0xffe7a0, 0xa8e8ff, 0xffb0f0], blendMode: 'ADD', frequency: 260, quantity: 1,
    });
    this.boardG = this.add.graphics();
    this.boardC = this.add.container(0, 0);
    this.maskG = this.make.graphics({}, false);
    this.boardC.setMask(this.maskG.createGeometryMask());
    this.fx = this.add.container(0, 0).setDepth(5);
    const k = this.game.registry.get('dpr') || 1;            // particle sizes/speeds are in device pixels
    this.emitters = GEM_TINT.map(t => this.add.particles(0, 0, 'dot', {
      speed: { min: 140 * k, max: 480 * k }, scale: { start: 0.5 * k, end: 0 }, alpha: { start: 1, end: 0 }, lifespan: { min: 320, max: 700 },
      tint: t, gravityY: 900 * k, emitting: false, blendMode: 'ADD',
    }).setDepth(6));
    this.spark = this.add.particles(0, 0, 'spark', {
      speed: { min: 40 * k, max: 300 * k }, scale: { start: 0.7 * k, end: 0 }, alpha: { start: 1, end: 0 }, lifespan: 600, rotate: { min: 0, max: 180 },
      emitting: false, blendMode: 'ADD',
    }).setDepth(60);
    this.confetti = this.add.particles(0, 0, 'confetti', {
      speedX: { min: -120 * k, max: 120 * k }, speedY: { min: 60 * k, max: 260 * k }, gravityY: 220 * k, lifespan: 4200,
      rotate: { start: 0, end: 900 }, scaleX: { start: 0.75 * k, end: 0.1 * k, ease: 'Sine.InOut' }, scaleY: 0.75 * k,
      tint: CONFETTI_TINTS, emitting: false,
    }).setDepth(140);
    this.logo = this.add.image(0, 0, 'logo').setDepth(20).setVisible(false);
    this.buildHud();
    this.hand = this.add.image(0, 0, 'hand').setOrigin(0.39, 0.07).setVisible(false).setDepth(80);

    this.scale.on('resize', () => this.layout());
    this.layout();
    for (const g of this.board.cells) if (g) this.spriteFor(g).setVisible(false);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', () => { this.down = null; });
    this.game.events.emit('scene-ready');
  }

  /** Called by main.ts once the ad is viewable. */
  begin() {
    if (this.state !== 'wait') return;
    this.state = 'intro';
    this.board.cells.forEach((g, i) => {
      if (!g) return;
      const s = this.sprites.get(g.id)!, x = i % COLS, y = Math.floor(i / COLS);
      s.setVisible(true); s.y = this.cy(y) - this.cs * (ROWS + 1);
      this.tweens.add({ targets: s, y: this.cy(y), duration: 560, delay: 250 + x * 40 + (ROWS - y) * 30, ease: 'Bounce.Out' });
    });
    this.showIntro();
    this.time.delayedCall(1900, () => { this.hideIntro(); this.state = 'play'; this.showHint(LEVEL.tutorial); });
  }

  // =============================================================== layout
  private cx(x: number) { return (x + 0.5) * this.cs; }
  private cy(y: number) { return (y + 0.5) * this.cs; }

  private layout() {
    this.dpr = this.game.registry.get('dpr') || 1;
    this.W = this.scale.width; this.H = this.scale.height;
    const ins = ad.insets(), d = this.dpr, W = this.W, H = this.H;
    const top = ins.top * d, bot = ins.bottom * d, left = ins.left * d, right = ins.right * d;
    const availH = H - top - bot;
    this.land = W > H * 1.05;
    if (this.land) {
      const availW = W - left - right;
      this.cs = Math.floor(Math.min(availW * 0.6 / (COLS + 0.85), availH * 0.92 / (ROWS + 0.85)));
      this.bx = Math.round(left + availW * 0.36 + (availW * 0.64 - this.cs * COLS) / 2);
      this.by = Math.round(top + (availH - this.cs * ROWS) / 2);
      const colW = availW * 0.3;
      this.logoSlot = { x: left + availW * 0.18, y: top + availH * 0.17, w: Math.min(colW * 0.95, this.cs * 3.6) };
    } else {
      // logo (tall phones only) + HUD row + board, centred together
      const tall = availH / W > 1.62;
      const rowsNeeded = ROWS + 2.1 + (tall ? 2.3 : 0);
      this.cs = Math.floor(Math.min(W * 0.96 / (COLS + 0.85), availH * 0.97 / rowsNeeded));   // + gold frame
      const cs = this.cs, total = cs * rowsNeeded;
      const y0 = top + (availH - total) / 2;
      this.logoSlot = tall ? { x: W / 2, y: y0 + cs * 1.05, w: Math.min(W * 0.62, cs * 4.6) } : null;
      this.bx = Math.round((W - cs * COLS) / 2);
      this.by = Math.round(y0 + (tall ? cs * 2.3 : 0) + cs * 2.1);
    }
    this.drawBg();
    this.drawBoard();
    this.boardC.setPosition(this.bx, this.by);
    this.fx.setPosition(this.bx, this.by);
    this.maskG.clear().fillStyle(0xffffff).fillRect(this.bx - this.cs * 0.12, this.by - 2, this.cs * (COLS + 0.24), this.cs * (ROWS + 0.3));
    this.board.cells.forEach((g, i) => {
      if (!g) return; const s = this.sprites.get(g.id); if (!s) return;
      s.setPosition(this.cx(i % COLS), this.cy(Math.floor(i / COLS))); this.sizeGem(s);
    });
    this.layoutHud(left);
    if (this.state !== 'intro' && this.state !== 'wait') this.placeLogo(false);
    this.hand.setDisplaySize(this.cs * 1.7, this.cs * 1.7);
    if (this.endLayer) this.buildEnd(this.endLayer.getData('win'), true);
  }

  private drawBg() {
    // the illustrated scene is scaled to cover the screen
    this.bg.setTexture(this.land ? 'bg_l' : 'bg_p');
    const k = Math.max(this.W / this.bg.width, this.H / this.bg.height);
    this.bg.setScale(k).setPosition(this.W / 2, this.H / 2);
    this.fireflies.updateConfig({ x: { min: 0, max: this.W }, y: { min: this.H * 0.45, max: this.H * 1.02 } });
    this.bokeh.forEach((b, i) => {
      const s = b.getData('seed') as number;
      b.setPosition(this.W * ((s * 7.31 + i * 0.137) % 1), this.H * ((s * 3.7 + i * 0.29) % 1)).setDisplaySize(this.cs * (1.5 + s * 2.6), this.cs * (1.5 + s * 2.6));
      b.setTint(GEM_TINT[i % GEM_TINT.length]);
    });
  }

  private drawBoard() {
    const g = this.boardG.clear(), cs = this.cs, pad = cs * 0.2, r = cs * 0.36;
    const x = this.bx - pad, y = this.by - pad, w = cs * COLS + pad * 2, h = cs * ROWS + pad * 2;
    this.goldFrame(g, x, y, w, h, r, cs * 0.12);
    g.fillGradientStyle(0x2a1366, 0x2a1366, 0x140834, 0x140834, 0.92).fillRoundedRect(x, y, w, h, r);
    g.lineStyle(Math.max(1, cs * 0.03), 0xffffff, 0.14).strokeRoundedRect(x + cs * 0.07, y + cs * 0.07, w - cs * 0.14, h - cs * 0.14, r * 0.8);
    for (let yy = 0; yy < ROWS; yy++) for (let xx = 0; xx < COLS; xx++) {
      const tx = this.bx + xx * cs + cs * 0.04, ty = this.by + yy * cs + cs * 0.04;
      g.fillStyle((xx + yy) % 2 ? 0x3a2a7c : 0x46348f, 0.8).fillRoundedRect(tx, ty, cs * 0.92, cs * 0.92, cs * 0.18);
      g.fillStyle(0xffffff, 0.06).fillRoundedRect(tx + cs * 0.06, ty + cs * 0.05, cs * 0.8, cs * 0.3, cs * 0.12);
    }
    // jewelled gold corners
    if (!this.corners.length) for (let i = 0; i < 4; i++) this.corners.push(this.add.image(0, 0, 'corner').setDepth(4));
    const cpos = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]];
    this.corners.forEach((c, i) => c.setPosition(cpos[i][0] + (i % 2 ? -1 : 1) * cs * 0.06, cpos[i][1] + (i < 2 ? 1 : -1) * cs * 0.06).setDisplaySize(cs * 0.95, cs * 0.95));
  }

  /** Layered gold border drawn outside the rectangle (x, y, w, h). */
  private goldFrame(g: Gfx, x: number, y: number, w: number, h: number, r: number, t: number) {
    g.fillStyle(0x000000, 0.4).fillRoundedRect(x - t, y - t + t * 1.2, w + t * 2, h + t * 2, r + t);
    g.fillStyle(0x7a3d00, 1).fillRoundedRect(x - t, y - t, w + t * 2, h + t * 2, r + t);
    g.fillGradientStyle(0xfff0a0, 0xfff0a0, 0xd98a00, 0xd98a00, 1).fillRoundedRect(x - t * 0.78, y - t * 0.78, w + t * 1.56, h + t * 1.56, r + t * 0.78);
    g.fillStyle(0xffd23f, 1).fillRoundedRect(x - t * 0.42, y - t * 0.42, w + t * 0.84, h + t * 0.84, r + t * 0.42);
    g.fillStyle(0x7a3d00, 1).fillRoundedRect(x - t * 0.14, y - t * 0.14, w + t * 0.28, h + t * 0.28, r + t * 0.14);
  }

  // =============================================================== gems
  private texFor(g: Gem) { return g.special === 'rainbow' ? 'rainbow' : GEM_KEYS[g.color] + (g.special === 'h' ? '_h' : g.special === 'v' ? '_v' : ''); }
  private sizeGem(s: Img) {
    const sp = s.getData('special');
    const k = sp && sp !== 'none' && sp !== 'rainbow' ? 1.12 : 0.9;     // special textures include their glow
    s.setDisplaySize(this.cs * k, this.cs * k); s.setData('base', s.scaleX);
  }
  private pulse(s: Img) {
    const b = s.getData('base') as number; s.setScale(b);
    this.tweens.add({ targets: s, scale: b * 1.07, duration: 560, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  }

  private spriteFor(g: Gem, x?: number, y?: number, popIn = false) {
    const s = this.add.image(0, 0, this.texFor(g));
    s.setData('special', g.special); this.boardC.add(s); this.sizeGem(s); this.sprites.set(g.id, s);
    if (x !== undefined && y !== undefined) s.setPosition(this.cx(x), this.cy(y));
    else { const i = this.board.cells.indexOf(g); s.setPosition(this.cx(i % COLS), this.cy(Math.floor(i / COLS))); }
    if (popIn) {
      const b = s.scaleX; s.setScale(0);
      this.tweens.add({ targets: s, scale: b, duration: 360, ease: 'Back.Out', easeParams: [2.2], onComplete: () => { if (g.special !== 'none' && s.active) this.pulse(s); } });
    } else if (g.special !== 'none') this.pulse(s);
    return s;
  }

  // =============================================================== HUD
  private card(g: Gfx, x: number, y: number, w: number, h: number) {
    const r = h * 0.3;
    this.goldFrame(g, x, y, w, h, r, h * 0.075);
    g.fillGradientStyle(0x5a2fc2, 0x5a2fc2, 0x2a1468, 0x2a1468, 1).fillRoundedRect(x, y, w, h, r);
    g.fillStyle(0xffffff, 0.12).fillRoundedRect(x + h * 0.08, y + h * 0.06, w - h * 0.16, h * 0.3, r * 0.6);
    g.fillStyle(0x140834, 0.7).fillRoundedRect(x + h * 0.1, y + h * 0.42, w - h * 0.2, h * 0.48, r * 0.6);
  }
  private button(g: Gfx, x: number, y: number, w: number, h: number, color: number) {
    const c = Phaser.Display.Color.IntegerToColor(color), dark = c.clone().darken(28).color, light = c.clone().lighten(18).color;
    const r = h / 2;
    g.fillStyle(0x000000, 0.3).fillRoundedRect(x, y + h * 0.12, w, h, r);
    g.fillStyle(dark, 1).fillRoundedRect(x, y + h * 0.06, w, h, r);
    g.fillStyle(color, 1).fillRoundedRect(x, y, w, h * 0.94, r);
    g.fillStyle(light, 1).fillRoundedRect(x + h * 0.14, y + h * 0.08, w - h * 0.28, h * 0.36, h * 0.18);
    g.lineStyle(Math.max(2, h * 0.05), 0xffffff, 0.55).strokeRoundedRect(x, y, w, h * 0.94, r);
  }
  private text(s: string, size = 32, color = '#ffffff', stroke = '#2a0f52') {
    return this.add.text(0, 0, s, { fontFamily: FONT, fontSize: Math.round(size) + 'px', color, stroke, strokeThickness: Math.max(2, Math.round(size * 0.17)) })
      .setOrigin(0.5).setShadow(0, Math.max(1, size * 0.07), 'rgba(0,0,0,0.4)', 0, true, true);
  }

  private buildHud() {
    const g = this.add.graphics().setDepth(10);
    const ctaG = this.add.graphics().setDepth(10);
    this.hud = {
      g, ctaG,
      goalIcon: this.add.image(0, 0, GEM_KEYS[LEVEL.goalColor]).setDepth(11),
      goalTxt: this.text(String(LEVEL.goalCount)).setDepth(11),
      goalLbl: this.text('GOAL', 16, '#ffd86b').setDepth(11),
      movesTxt: this.text(String(this.moves)).setDepth(11),
      movesLbl: this.text('MOVES', 16, '#ffd86b').setDepth(11),
      ctaTxt: this.text(VARIANT === 'B' ? 'FREE' : 'PLAY', 24, '#ffffff', '#1c5a2c').setDepth(11),
      hit: new Phaser.Geom.Rectangle(),
    };
  }

  private layoutHud(left: number) {
    const h = this.hud, cs = this.cs;
    let gx: number, gy: number, gw: number, mx: number, my: number, mw: number, ax: number, ay: number, aw: number;
    const ch = cs * 1.4;
    if (this.land) {
      const colX = left + (this.bx - left) * 0.5, w = Math.min((this.bx - left) * 0.78, cs * 3.4);
      gw = w; mw = w; aw = w;
      gx = colX - w / 2; mx = gx; ax = gx;
      gy = this.H * 0.38 - ch / 2; my = gy + ch * 1.22; ay = my + ch * 1.3;
    } else {
      const bw = cs * COLS, gap = cs * 0.16;
      gw = bw * 0.4; mw = bw * 0.27; aw = bw - gw - mw - gap * 2;
      gx = this.bx; mx = gx + gw + gap; ax = mx + mw + gap;
      gy = my = ay = this.by - cs * 0.32 - ch - cs * 0.5;   // clear gap above the gold frame
    }
    h.g.clear(); this.card(h.g, gx, gy, gw, ch); this.card(h.g, mx, my, mw, ch);
    const lblSize = ch * 0.22, valSize = ch * 0.4;
    h.goalLbl.setPosition(gx + gw / 2, gy + ch * 0.22).setFontSize(Math.round(lblSize)).setStroke('#2a0f52', lblSize * 0.22);
    h.movesLbl.setPosition(mx + mw / 2, my + ch * 0.22).setFontSize(Math.round(lblSize)).setStroke('#2a0f52', lblSize * 0.22);
    h.goalIcon.setDisplaySize(ch * 0.52, ch * 0.52).setPosition(gx + gw * 0.3, gy + ch * 0.66); h.goalIcon.setData('base', h.goalIcon.scaleX);
    h.goalTxt.setPosition(gx + gw * 0.64, gy + ch * 0.67).setFontSize(Math.round(valSize)).setStroke('#2a0f52', valSize * 0.18).setScale(1);
    h.movesTxt.setPosition(mx + mw / 2, my + ch * 0.67).setFontSize(Math.round(valSize)).setStroke('#2a0f52', valSize * 0.18).setScale(1);
    const bh = ch * 0.78, by = ay + (ch - bh) / 2;
    h.ctaG.clear(); this.button(h.ctaG, ax, by, aw, bh, LEVEL.ctaColor);
    h.ctaTxt.setPosition(ax + aw / 2, by + bh * 0.46).setFontSize(Math.round(bh * 0.4)).setStroke(VARIANT === 'B' ? '#7a3500' : '#1c5a2c', bh * 0.08);
    h.hit.setTo(ax, by, aw, bh);
    this.refreshCta();
  }

  private bump(o: Img | Txt, k = 1.35) {
    const base = (o.getData('base') as number) ?? 1;
    this.tweens.killTweensOf(o); o.setScale(base);
    this.tweens.add({ targets: o, scale: base * k, duration: 100, yoyo: true, ease: 'Quad.Out' });
  }
  private updateHud(what: '' | 'goal' | 'moves' = '') {
    const left = Math.max(0, LEVEL.goalCount - this.collected);
    this.hud.goalTxt.setText(left === 0 ? '✓' : String(left));
    this.hud.movesTxt.setText(String(this.moves));
    if (what === 'goal') { this.bump(this.hud.goalTxt); this.bump(this.hud.goalIcon, 1.2); }
    if (what === 'moves') this.bump(this.hud.movesTxt);
  }

  // =============================================================== intro, logo, hint
  private showIntro() {
    const L = this.logo, w = Math.min(this.W * 0.86, this.cs * 7);
    L.setVisible(true).setPosition(this.W / 2, this.by + this.cs * ROWS * 0.36).setDisplaySize(w, w * 250 / 760);
    const s = L.scaleX; L.setScale(s * 0.3).setAlpha(0);
    this.tweens.add({ targets: L, scale: s, alpha: 1, duration: 520, ease: 'Back.Out', easeParams: [2] });
    const c = this.add.container(this.W / 2, L.y + w * 0.24).setDepth(21);
    const t = this.text(LEVEL.hook, this.cs * 0.42), pw = t.width + this.cs * 0.9, ph = this.cs * 0.85;
    const g = this.add.graphics(); this.button(g, -pw / 2, -ph / 2, pw, ph, 0x6a35d6);
    c.add([g, t]); c.setScale(0); this.hookTxt = c;
    this.tweens.add({ targets: c, scale: 1, duration: 380, delay: 350, ease: 'Back.Out' });
  }
  private hideIntro() {
    const c = this.hookTxt; this.hookTxt = undefined;
    if (c) this.tweens.add({ targets: c, scale: 0, alpha: 0, duration: 220, ease: 'Back.In', onComplete: () => c.destroy() });
    this.placeLogo(true);
  }
  /** The logo lives in the free space above the HUD on tall phones / in the side column in landscape. */
  private placeLogo(animate: boolean) {
    const L = this.logo, slot = this.logoSlot;
    if (!slot) { if (animate) this.tweens.add({ targets: L, alpha: 0, scale: L.scaleX * 0.7, duration: 260, onComplete: () => L.setVisible(false) }); else L.setVisible(false); return; }
    const sc = slot.w / L.width;
    L.setVisible(true).setAlpha(1);
    if (animate) this.tweens.add({ targets: L, x: slot.x, y: slot.y, scale: sc, duration: 520, ease: 'Cubic.InOut' });
    else L.setPosition(slot.x, slot.y).setScale(sc);
  }

  private hintMove(): [number, number, number, number] | null {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (this.board.get(x, y)?.special !== 'rainbow') continue;
      const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => this.board.inside(a, b));
      const best = n.find(([a, b]) => this.board.colorAt(a, b) === LEVEL.goalColor) ?? n[0];
      return [x, y, best[0], best[1]];
    }
    const h = this.board.findHint(); return h ? [h[0].x, h[0].y, h[1].x, h[1].y] : null;
  }

  private showHint(m: [number, number, number, number] | null) {
    this.hideHint(); if (!m) return;
    const [x1, y1, x2, y2] = m;
    for (const [x, y] of [[x1, y1], [x2, y2]]) {
      const gl = this.add.image(this.cx(x), this.cy(y), 'dot').setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(this.cs * 1.6, this.cs * 1.6).setAlpha(0).setTint(0xfff2b0);
      this.boardC.addAt(gl, 0); this.glow.push(gl);
      this.tweens.add({ targets: gl, alpha: 0.7, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }
    const p1 = { x: this.bx + this.cx(x1), y: this.by + this.cy(y1) }, p2 = { x: this.bx + this.cx(x2), y: this.by + this.cy(y2) };
    const base = this.hand.scaleX;
    this.hand.setPosition(p1.x + this.cs * 0.2, p1.y + this.cs * 0.3).setVisible(true).setAlpha(0).setAngle(-8);
    this.handTween = this.tweens.chain({ targets: this.hand, loop: -1, loopDelay: 250, tweens: [
      { alpha: 1, x: p1.x, y: p1.y, duration: 260, ease: 'Quad.Out' },
      { scale: base * 0.84, angle: -2, duration: 140, ease: 'Quad.Out' },
      { x: p2.x, y: p2.y, duration: 560, ease: 'Sine.InOut' },
      { scale: base, angle: -8, duration: 160, ease: 'Back.Out' },
      { alpha: 0, duration: 220, delay: 180 },
      { x: p1.x + this.cs * 0.2, y: p1.y + this.cs * 0.3, duration: 1 },
    ] });
  }
  private hideHint() {
    this.handTween?.stop(); this.handTween = undefined;
    this.hand.setVisible(false).setAngle(0).setDisplaySize(this.cs * 1.7, this.cs * 1.7);
    this.glow.forEach(g => g.destroy()); this.glow = [];
  }

  // =============================================================== input
  private cellAt(p: Phaser.Input.Pointer): Pos | null {
    const x = Math.floor((p.x - this.bx) / this.cs), y = Math.floor((p.y - this.by) / this.cs);
    return this.board.inside(x, y) ? { x, y } : null;
  }
  private onDown(p: Phaser.Input.Pointer) {
    unlockAudio();
    if (this.state === 'end') { if (this.endLayer?.getData('ready')) this.cta(); return; }
    if (this.hud.hit.contains(p.x, p.y) && this.interacted) { this.cta(); return; }
    if (this.state !== 'play') return;
    const c = this.cellAt(p); if (!c) return;
    this.touch();
    if (this.sel && this.board.adjacent(this.sel, c)) { const a = this.sel; this.select(null); this.trySwap(a, c); return; }
    this.select(c);
    this.down = { p: c, x: p.x, y: p.y };
  }
  private onMove(p: Phaser.Input.Pointer) {
    if (!this.down || this.state !== 'play') return;
    const dx = p.x - this.down.x, dy = p.y - this.down.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < this.cs * 0.3) return;
    const a = this.down.p, b = Math.abs(dx) > Math.abs(dy) ? { x: a.x + Math.sign(dx), y: a.y } : { x: a.x, y: a.y + Math.sign(dy) };
    this.down = null; this.select(null);
    if (this.board.inside(b.x, b.y)) this.trySwap(a, b);
  }
  private touch() {
    this.idle = 0; this.hideHint();
    if (!this.interacted) { this.interacted = true; this.firstTouchAt = this.time.now; ad.gameplay(); this.refreshCta(); }
  }
  private select(c: Pos | null) {
    if (this.sel) {
      const s = this.spriteAt(this.sel), g = this.board.get(this.sel.x, this.sel.y);
      if (s) { this.tweens.killTweensOf(s); s.setScale(s.getData('base')).setAngle(0); if (g && g.special !== 'none') this.pulse(s); }
    }
    this.sel = c;
    if (c) {
      const s = this.spriteAt(c);
      if (s) { this.tweens.killTweensOf(s); s.setScale(s.getData('base')); this.tweens.add({ targets: s, scale: s.getData('base') * 1.14, duration: 260, yoyo: true, repeat: -1, ease: 'Sine.InOut' }); }
    }
  }
  private spriteAt(p: Pos) { const g = this.board.get(p.x, p.y); return g ? this.sprites.get(g.id) : undefined; }

  // =============================================================== moves
  private async trySwap(a: Pos, b: Pos) {
    const sa = this.spriteAt(a)!, sb = this.spriteAt(b)!;
    for (const s of [sa, sb]) { this.tweens.killTweensOf(s); s.setScale(s.getData('base')).setAngle(0); }
    sa.setDepth(1); this.boardC.bringToTop(sa);
    const lift = (s: Img) => this.tweens.add({ targets: s, scale: s.getData('base') * 1.15, duration: 90, yoyo: true, ease: 'Quad.Out' });
    if (!this.board.isValidSwap(a, b)) {
      this.state = 'busy'; sfx.bad(); ad.track('swap', { valid: false }); lift(sa);
      await this.tw({ targets: sa, x: this.cx(b.x), y: this.cy(b.y), duration: 130, ease: 'Sine.InOut' }, { targets: sb, x: this.cx(a.x), y: this.cy(a.y), duration: 130, ease: 'Sine.InOut' });
      await this.tw({ targets: sa, x: this.cx(a.x), y: this.cy(a.y), duration: 200, ease: 'Back.Out', easeParams: [2.5] }, { targets: sb, x: this.cx(b.x), y: this.cy(b.y), duration: 200, ease: 'Back.Out', easeParams: [2.5] });
      this.restorePulse(sa); this.restorePulse(sb);
      this.state = 'play'; return;
    }
    this.state = 'busy'; ad.gameplay(); ad.track('swap', { valid: true });
    this.moves--; this.updateHud('moves'); sfx.swap(); lift(sa);
    const steps = this.board.play(a, b);
    await this.tw({ targets: sa, x: this.cx(b.x), y: this.cy(b.y), duration: 170, ease: 'Sine.InOut' }, { targets: sb, x: this.cx(a.x), y: this.cy(a.y), duration: 170, ease: 'Sine.InOut' });
    this.restorePulse(sa); this.restorePulse(sb);
    for (let i = 0; i < steps.length; i++) await this.playStep(steps[i], i);
    this.afterMove();
  }
  private restorePulse(s: Img) { if (s.active && s.getData('special') !== 'none') { this.tweens.killTweensOf(s); this.pulse(s); } }

  private async playStep(st: Step, combo: number) {
    const cs = this.cs;
    for (const r of st.rainbows) {
      sfx.rainbow(); this.cameras.main.shake(320, 0.007);
      this.ring(this.cx(r.pos.x), this.cy(r.pos.y), 5, 0xffffff);
      for (const c of st.cleared) {
        if (c.pos.x === r.pos.x && c.pos.y === r.pos.y) continue;
        const len = Phaser.Math.Distance.Between(r.pos.x, r.pos.y, c.pos.x, c.pos.y) * cs;
        const ln = this.add.rectangle(this.cx(r.pos.x), this.cy(r.pos.y), len, cs * 0.12, c.gem.color >= 0 ? GEM_TINT[c.gem.color] : 0xffffff, 1).setOrigin(0, 0.5).setBlendMode(Phaser.BlendModes.ADD);
        ln.rotation = Math.atan2(c.pos.y - r.pos.y, c.pos.x - r.pos.x); ln.scaleX = 0; this.fx.add(ln);
        this.tweens.chain({ targets: ln, tweens: [{ scaleX: 1, duration: 180, ease: 'Quad.Out' }, { alpha: 0, scaleY: 0.2, duration: 300 }], onComplete: () => ln.destroy() });
      }
      await this.wait(300);
    }
    if (st.lines.length) {
      sfx.line(); this.cameras.main.shake(200, 0.005);
      for (const l of st.lines) {
        this.ring(this.cx(l.pos.x), this.cy(l.pos.y), 3, 0xfff2b0);
        const r = l.dir === 'h'
          ? this.add.rectangle(this.cx(l.pos.x), this.cy(l.pos.y), cs * COLS * 2, cs * 0.55, 0xfff6d0, 1)
          : this.add.rectangle(this.cx(l.pos.x), this.cy(l.pos.y), cs * 0.55, cs * ROWS * 2, 0xfff6d0, 1);
        r.setBlendMode(Phaser.BlendModes.ADD); if (l.dir === 'h') r.scaleX = 0.05; else r.scaleY = 0.05; this.fx.add(r);
        this.tweens.chain({ targets: r, tweens: [
          l.dir === 'h' ? { scaleX: 1, duration: 160, ease: 'Quad.Out' } : { scaleY: 1, duration: 160, ease: 'Quad.Out' },
          l.dir === 'h' ? { scaleY: 0.05, alpha: 0, duration: 260 } : { scaleX: 0.05, alpha: 0, duration: 260 },
        ], onComplete: () => r.destroy() });
      }
      await this.wait(90);
    }
    if (st.cleared.length) sfx.match(combo);
    let flown = 0, k = 0;
    for (const c of st.cleared) {
      const s = this.sprites.get(c.gem.id); if (!s) continue;
      this.sprites.delete(c.gem.id); this.tweens.killTweensOf(s);
      const wx = this.bx + s.x, wy = this.by + s.y;
      const delay = c.by === 'line' ? k++ * 18 : 0;
      this.time.delayedCall(delay, () => {
        if (c.gem.color >= 0) this.emitters[c.gem.color].explode(7, wx, wy);
        this.spark.explode(1, wx, wy);
        const fl = this.add.image(wx, wy, 'dot').setBlendMode(Phaser.BlendModes.ADD).setDepth(7).setDisplaySize(cs * 0.5, cs * 0.5);
        this.tweens.add({ targets: fl, scale: fl.scaleX * 3.2, alpha: 0, duration: 260, ease: 'Quad.Out', onComplete: () => fl.destroy() });
      });
      if (c.gem.color === LEVEL.goalColor && this.collected < LEVEL.goalCount) {
        this.collected++;
        if (flown < 12) this.flyToGoal(s, flown++, delay);
        else { this.popOut(s, delay); this.updateHud('goal'); }
      } else this.popOut(s, delay);
    }
    for (const c of st.created) {
      const s = this.spriteFor(c.gem, c.pos.x, c.pos.y, true);
      this.ring(s.x, s.y, 2.6, 0xffffff); this.spark.explode(12, this.bx + s.x, this.by + s.y); sfx.special();
      ad.track('special_created', c.gem.special);
    }
    if (combo >= 1 && st.cleared.length) this.comboText(combo);
    await this.wait(230);
    const tw: Phaser.Types.Tweens.TweenBuilderConfig[] = [];
    const land = (s: Img) => () => {
      if (!s.active || s.getData('special') !== 'none') return;
      const b = s.getData('base');
      this.tweens.add({ targets: s, scaleY: b * 0.84, scaleX: b * 1.1, duration: 70, yoyo: true, ease: 'Quad.Out', onComplete: () => s.setScale(b) });
    };
    for (const f of st.falls) {
      const s = this.sprites.get(f.id); if (!s) continue;
      tw.push({ targets: s, y: this.cy(f.to.y), duration: 140 + (f.to.y - f.from.y) * 45, delay: (ROWS - f.to.y) * 12, ease: 'Quad.In', onCompleteHook: land(s) } as any);
    }
    for (const sp of st.spawns) {
      const s = this.spriteFor(sp.gem, sp.to.x, sp.to.y - sp.rowsAbove);
      tw.push({ targets: s, y: this.cy(sp.to.y), duration: 140 + sp.rowsAbove * 45, delay: 40 + (ROWS - sp.to.y) * 12, ease: 'Quad.In', onCompleteHook: land(s) } as any);
    }
    await this.tw(...tw);
    await this.wait(90);
  }

  private popOut(s: Img, delay: number) {
    const b = s.scaleX;
    this.tweens.chain({ targets: s, tweens: [
      { scale: b * 1.28, duration: 90, delay, ease: 'Quad.Out' },
      { scale: 0, angle: 30, alpha: 0.4, duration: 150, ease: 'Back.In' },
    ], onComplete: () => s.destroy() });
  }
  private ring(x: number, y: number, size: number, tint: number) {
    const r = this.add.image(x, y, 'ring').setBlendMode(Phaser.BlendModes.ADD).setTint(tint).setDisplaySize(this.cs * 0.4, this.cs * 0.4);
    this.fx.add(r);
    this.tweens.add({ targets: r, scale: r.scaleX * size * 2.5, alpha: 0, duration: 420, ease: 'Cubic.Out', onComplete: () => r.destroy() });
  }

  private flyToGoal(s: Img, n: number, delay: number) {
    const icon = this.hud.goalIcon, from = new Phaser.Math.Vector2(this.bx + s.x, this.by + s.y);
    this.boardC.remove(s); this.add.existing(s); s.setPosition(from.x, from.y).setDepth(30).setAngle(0);
    const to = new Phaser.Math.Vector2(icon.x, icon.y), side = (n % 2 ? 1 : -1) * this.cs * (1 + Math.random() * 1.5);
    const mid = new Phaser.Math.Vector2((from.x + to.x) / 2 + side, Math.min(from.y, to.y) - this.cs * 0.8);
    const curve = new Phaser.Curves.QuadraticBezier(from, mid, to), o = { t: 0 }, sc = s.scaleX;
    this.tweens.add({ targets: s, scale: sc * 1.3, duration: 120, delay, ease: 'Quad.Out' });
    this.tweens.add({ targets: o, t: 1, duration: 560, delay: delay + 110 + n * 45, ease: 'Sine.In',
      onUpdate: () => { const p = curve.getPoint(o.t); s.setPosition(p.x, p.y).setScale(sc * (1.3 - o.t * 0.75)).setAngle(o.t * 200); },
      onComplete: () => { s.destroy(); sfx.collect(n); this.updateHud('goal'); this.spark.explode(4, to.x, to.y); } });
  }

  private comboText(combo: number) {
    const words = ['', 'GREAT!', 'AMAZING!', 'BRILLIANT!', 'UNSTOPPABLE!'];
    const colors = ['', '#7df0ff', '#ffe27a', '#ff9be0', '#ffffff'];
    const i = Math.min(combo, words.length - 1);
    const t = this.text(words[i], this.cs * 0.95, colors[i]).setDepth(35);
    t.setPosition(this.bx + this.cs * COLS / 2, this.by + this.cs * ROWS * 0.45).setScale(0.2).setAngle(-8);
    this.tweens.chain({ targets: t, tweens: [
      { scale: 1.15, angle: 3, duration: 220, ease: 'Back.Out', easeParams: [2.5] },
      { scale: 1, angle: 0, duration: 120 },
      { alpha: 0, y: t.y - this.cs * 0.8, scale: 0.9, duration: 320, delay: 420 },
    ], onComplete: () => t.destroy() });
  }

  private afterMove() {
    if (this.collected >= LEVEL.goalCount) { ad.track('goal_complete', { moves_left: this.moves }); this.finish(true); return; }
    if (this.moves <= 0) { ad.track('out_of_moves', { collected: this.collected }); this.finish(false); return; }
    if (this.firstTouchAt >= 0 && (this.time.now - this.firstTouchAt) / 1000 > MAX_PLAY_SECONDS) { this.finish(false); return; }
    if (!this.hintMove()) { this.reshuffle(); return; }
    this.state = 'play'; this.idle = 0;
  }
  private reshuffle() {
    for (const s of this.sprites.values()) s.destroy();
    this.sprites.clear();
    const fresh = Board.random(COLS, ROWS, COLORS, Math.floor(Math.random() * 9999));
    fresh.cells.forEach((g, i) => this.board.cells[i] = g);
    this.board.cells.forEach((g, i) => { if (g) this.spriteFor(g, i % COLS, Math.floor(i / COLS), true); });
    this.state = 'play';
  }

  // =============================================================== end card
  private finish(win: boolean) {
    if (this.state === 'end') return;
    this.state = 'end'; this.hideHint(); this.select(null);
    if (win) {
      sfx.win();
      for (let i = 0; i < 7; i++) this.time.delayedCall(i * 110, () => this.spark.explode(16, this.bx + Math.random() * this.cs * COLS, this.by + Math.random() * this.cs * ROWS));
    } else sfx.lose();
    this.time.delayedCall(win ? 850 : 450, () => this.buildEnd(win, false));
  }

  private buildEnd(win: boolean, relayout: boolean) {
    this.endLayer?.destroy(); this.shine = undefined;
    const c = this.add.container(0, 0).setDepth(100); c.setData('win', win); this.endLayer = c;
    const W = this.W, H = this.H;
    const u = Math.min(W / 420, H / 720) * (this.land ? 1.1 : 1);
    const cx = W / 2, cy = H / 2 + 20 * u, pw = 350 * u, ph = 440 * u, top = cy - ph / 2;
    const nStars = win ? 3 : this.collected >= LEVEL.goalCount * 0.6 ? 2 : 1;

    const dim = this.add.rectangle(cx, H / 2, W, H, 0x0a0322, 0.78);
    const rays = this.add.image(cx, top + 80 * u, 'rays').setDisplaySize(720 * u, 720 * u).setTint(win ? 0xffd86b : 0xb18cff).setAlpha(0.28).setBlendMode(Phaser.BlendModes.ADD);
    const panel = this.add.graphics();
    panel.fillStyle(0x000000, 0.4).fillRoundedRect(cx - pw / 2, top + 14 * u, pw, ph, 40 * u);
    panel.fillGradientStyle(0x7340e0, 0x7340e0, 0x2f1580, 0x2f1580, 1).fillRoundedRect(cx - pw / 2, top, pw, ph, 40 * u);
    panel.lineStyle(8 * u, 0xffd23f, 1).strokeRoundedRect(cx - pw / 2, top, pw, ph, 40 * u);
    panel.lineStyle(3 * u, 0xffffff, 0.35).strokeRoundedRect(cx - pw / 2 + 10 * u, top + 10 * u, pw - 20 * u, ph - 20 * u, 32 * u);
    panel.fillStyle(0x1a0a4d, 0.6).fillRoundedRect(cx - pw / 2 + 28 * u, top + 176 * u, pw - 56 * u, 100 * u, 26 * u);
    const ribbon = this.add.image(cx, top + 6 * u, 'ribbon').setDisplaySize(440 * u, 440 * u * 170 / 640);
    const head = this.add.image(cx, top - 2 * u, win ? 'txt_win' : 'txt_lose').setDisplaySize(250 * u, 250 * u * 120 / 620);
    const starPos = [[-96, 118, 64], [0, 98, 84], [96, 118, 64]];
    const starsOff = starPos.map(([x, y, s]) => this.add.image(cx + x * u, top + y * u, 'star_off').setDisplaySize(s * u * 1.25, s * u * 1.25).setAngle(x * 0.12));
    const gem = this.add.image(cx - 58 * u, top + 226 * u, GEM_KEYS[LEVEL.goalColor]).setDisplaySize(62 * u, 62 * u);
    const count = this.text(`${Math.min(this.collected, LEVEL.goalCount)}/${LEVEL.goalCount}`, 38 * u).setPosition(cx + 34 * u, top + 228 * u);
    const sub = this.text(win ? 'Can you beat the next 500 levels?' : `Only ${LEVEL.goalCount - this.collected} more! Try again in the app`, 17 * u).setPosition(cx, top + 304 * u);
    const btn = this.add.container(cx, top + ph - 70 * u);
    const bw = 280 * u, bh = 82 * u, bg = this.add.graphics(); this.button(bg, -bw / 2, -bh / 2, bw, bh, LEVEL.ctaColor);
    const sh = this.add.graphics(); this.shine = { g: sh, w: bw, h: bh * 0.94, t: 0 };
    const bt = this.text(LEVEL.cta, 36 * u, '#ffffff', VARIANT === 'B' ? '#7a3500' : '#1c5a2c').setPosition(0, -4 * u);
    btn.add([bg, sh, bt]);
    c.add([dim, rays, panel, ...starsOff, gem, count, sub, btn, ribbon, head]);

    const starsOn = starPos.slice(0, nStars).map(([x, y, s], i) => {
      const st = this.add.image(cx + x * u, top + y * u, 'star').setDisplaySize(s * u * 1.25, s * u * 1.25).setAngle(x * 0.12);
      st.setData('base', st.scaleX); c.add(st); return st;
    });
    this.tweens.add({ targets: rays, angle: 360, duration: 16000, repeat: -1 });
    if (relayout) { c.setData('ready', true); this.tweens.add({ targets: btn, scale: 1.06, duration: 560, yoyo: true, repeat: -1, ease: 'Sine.InOut' }); return; }

    // ---- entrance
    ad.end();
    this.hideHint();
    dim.setAlpha(0); this.tweens.add({ targets: dim, alpha: 0.78, duration: 300 });
    for (const o of [rays, panel, ...starsOff, gem, count, sub, btn, ribbon, head]) {
      const y = o.y; o.y = y + 90 * u; (o as any).setAlpha(0);
      this.tweens.add({ targets: o, y, alpha: o === rays ? 0.28 : 1, duration: 480, ease: 'Back.Out', easeParams: [1.4], delay: 60 });
    }
    const hs = head.scaleX, rs = ribbon.scaleX;
    head.setScale(hs * 0.3); ribbon.setScale(rs * 0.3);
    this.tweens.add({ targets: head, scale: hs, duration: 420, delay: 300, ease: 'Back.Out', easeParams: [2.4] });
    this.tweens.add({ targets: ribbon, scale: rs, duration: 420, delay: 260, ease: 'Back.Out', easeParams: [2.4] });
    starsOn.forEach((st, i) => {
      const b = st.getData('base'); st.setScale(b * 3).setAlpha(0);
      this.tweens.add({ targets: st, scale: b, alpha: 1, angle: st.angle + 360, duration: 420, delay: 700 + i * 300, ease: 'Back.Out',
        onStart: () => sfx.star(i),
        onComplete: () => { this.spark.explode(14, st.x, st.y); this.cameras.main.shake(90, 0.003); } });
    });
    if (win) {
      // confetti rains from the top edge
      for (let i = 0; i < 6; i++) this.time.delayedCall(600 + i * 260, () => { for (let k = 0; k < 7; k++) this.confetti.explode(1, Math.random() * W, -20); });
    }
    this.time.delayedCall(1300, () => {
      c.setData('ready', true);
      this.tweens.add({ targets: btn, scale: 1.07, duration: 560, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    });
    this.time.delayedCall(1900, () => {
      if (!this.endLayer) return;
      const hx = cx + 70 * u, hy = btn.y + 6 * u;
      this.hand.setVisible(true).setAlpha(1).setAngle(-10).setDepth(150).setDisplaySize(96 * u, 96 * u).setPosition(hx + 30 * u, hy + 40 * u);
      const b = this.hand.scaleX;
      this.handTween = this.tweens.chain({ targets: this.hand, loop: -1, tweens: [
        { x: hx, y: hy, duration: 380, ease: 'Quad.Out' },
        { scale: b * 0.85, duration: 120, yoyo: true, repeat: 1 },
        { x: hx + 30 * u, y: hy + 40 * u, duration: 380, delay: 400, ease: 'Quad.In' },
      ] });
    });
  }

  // =============================================================== CTA + loop
  private refreshCta() { const on = this.interacted && ad.canOpenStore(); this.hud.ctaG.setAlpha(on ? 1 : 0.55); this.hud.ctaTxt.setAlpha(on ? 1 : 0.7); }
  private cta() { if (!ad.canOpenStore()) return; sfx.click(); ad.openStore(); }

  update(_t: number, dms: number) {
    const dt = dms / 1000;
    this.bokeh.forEach((b, i) => { b.y -= dt * this.cs * (0.12 + (i % 4) * 0.05); if (b.y < -this.cs * 3) b.y = this.H + this.cs * 3; });
    if (this.state === 'play') {
      this.idle += dt;
      if (this.idle > HINT_AFTER && !this.hand.visible) this.showHint(this.hintMove());
      if (this.firstTouchAt >= 0 && (this.time.now - this.firstTouchAt) / 1000 > MAX_PLAY_SECONDS) this.finish(false);
    }
    if (this.state === 'play' || this.state === 'intro' || this.state === 'busy') {
      this.twinkle -= dt;
      if (this.twinkle < 0) {
        this.twinkle = 0.35 + Math.random() * 0.5;
        const s = [...this.sprites.values()][Math.floor(Math.random() * this.sprites.size)];
        if (s && s.visible) this.spark.explode(1, this.bx + s.x + this.cs * 0.18, this.by + s.y - this.cs * 0.2);
      }
    }
    if (this.shine) {
      // light sweep across the end-card button
      const sh = this.shine; sh.t = (sh.t + dt / 1.8) % 1;
      const x = -sh.w * 0.7 + sh.t * sh.w * 2.2, w = sh.h * 0.35, half = sh.w / 2 - sh.h * 0.35;
      sh.g.clear();
      if (x > -half && x < half) {
        const x0 = Math.max(-half, x - w), x1 = Math.min(half, x);
        sh.g.fillStyle(0xffffff, 0.35).fillPoints([new Phaser.Math.Vector2(x0, -sh.h / 2 + 4), new Phaser.Math.Vector2(x1, -sh.h / 2 + 4), new Phaser.Math.Vector2(x1 - w * 0.6, sh.h / 2 - 6), new Phaser.Math.Vector2(x0 - w * 0.6, sh.h / 2 - 6)], true);
      }
    }
  }

  // =============================================================== helpers
  private tw(...cfgs: Phaser.Types.Tweens.TweenBuilderConfig[]) {
    return new Promise<void>(res => {
      if (!cfgs.length) return res();
      let left = cfgs.length;
      for (const c of cfgs) {
        const hook = (c as any).onCompleteHook as (() => void) | undefined; delete (c as any).onCompleteHook;
        this.tweens.add({ ...c, onComplete: () => { hook?.(); if (--left === 0) res(); } });
      }
    });
  }
  private wait(ms: number) { return new Promise<void>(res => this.time.delayedCall(ms, res)); }
}
