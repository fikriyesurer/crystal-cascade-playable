/**
 * Match-3 rules, independent of rendering so they can be unit tested.
 * Coordinates: x = column (0 left), y = row (0 top). Gravity pulls towards larger y.
 */
export type Special = 'none' | 'h' | 'v' | 'rainbow';
export interface Gem { color: number; special: Special; id: number }
export interface Pos { x: number; y: number }
export interface Created { pos: Pos; gem: Gem }
export interface Fall { id: number; from: Pos; to: Pos }
export interface Spawn { gem: Gem; to: Pos; rowsAbove: number }
/** One resolution wave: what got cleared, which specials were born, how gems fell and what was added. */
export interface Step {
  cleared: { pos: Pos; gem: Gem; by: 'match' | 'line' | 'rainbow' }[];
  created: Created[];
  lines: { pos: Pos; dir: 'h' | 'v' }[];
  rainbows: { pos: Pos; color: number }[];
  falls: Fall[];
  spawns: Spawn[];
}

/** Small deterministic PRNG so a given seed always produces the same refills. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export class Board {
  readonly cells: (Gem | null)[];
  private nextId = 1;
  constructor(readonly w: number, readonly h: number, readonly colors: number, private rand: () => number) {
    this.cells = new Array(w * h).fill(null);
  }

  /** Builds a board from rows of digits (top row first). Digits are colors; 'H','V' line specials, '*' rainbow. */
  static fromRows(rows: string[], colors: number, seed = 1): Board {
    const b = new Board(rows[0].length, rows.length, colors, rng(seed));
    rows.forEach((r, y) => [...r].forEach((c, x) => {
      if (c === '*') b.set(x, y, b.make(-1, 'rainbow'));
      else if (/[0-9]/.test(c)) b.set(x, y, b.make(+c, 'none'));
    }));
    return b;
  }

  /** Random board with no ready-made matches. */
  static random(w: number, h: number, colors: number, seed = 1): Board {
    const b = new Board(w, h, colors, rng(seed));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let c: number;
      do { c = Math.floor(b.rand() * colors); } while (
        (x >= 2 && b.colorAt(x - 1, y) === c && b.colorAt(x - 2, y) === c) ||
        (y >= 2 && b.colorAt(x, y - 1) === c && b.colorAt(x, y - 2) === c));
      b.set(x, y, b.make(c, 'none'));
    }
    return b;
  }

  make(color: number, special: Special): Gem { return { color, special, id: this.nextId++ }; }
  inside(x: number, y: number) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  get(x: number, y: number): Gem | null { return this.inside(x, y) ? this.cells[y * this.w + x] : null; }
  set(x: number, y: number, g: Gem | null) { this.cells[y * this.w + x] = g; }
  colorAt(x: number, y: number) { const g = this.get(x, y); return g && g.special !== 'rainbow' ? g.color : -1; }
  adjacent(a: Pos, b: Pos) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1; }

  private swapCells(a: Pos, b: Pos) {
    const t = this.get(a.x, a.y); this.set(a.x, a.y, this.get(b.x, b.y)); this.set(b.x, b.y, t);
  }

  /** Runs of 3+ in both directions. */
  findRuns(): { cells: Pos[]; dir: 'h' | 'v' }[] {
    const runs: { cells: Pos[]; dir: 'h' | 'v' }[] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w;) {
        const c = this.colorAt(x, y); let n = 1;
        while (c >= 0 && this.colorAt(x + n, y) === c) n++;
        if (c >= 0 && n >= 3) runs.push({ dir: 'h', cells: Array.from({ length: n }, (_, i) => ({ x: x + i, y })) });
        x += n;
      }
    }
    for (let x = 0; x < this.w; x++) {
      for (let y = 0; y < this.h;) {
        const c = this.colorAt(x, y); let n = 1;
        while (c >= 0 && this.colorAt(x, y + n) === c) n++;
        if (c >= 0 && n >= 3) runs.push({ dir: 'v', cells: Array.from({ length: n }, (_, i) => ({ x, y: y + i })) });
        y += n;
      }
    }
    return runs;
  }

  /** A swap is legal if it makes a run or involves a rainbow gem. */
  isValidSwap(a: Pos, b: Pos): boolean {
    if (!this.adjacent(a, b)) return false;
    const ga = this.get(a.x, a.y), gb = this.get(b.x, b.y);
    if (!ga || !gb) return false;
    if (ga.special === 'rainbow' || gb.special === 'rainbow') return true;
    this.swapCells(a, b); const ok = this.findRuns().length > 0; this.swapCells(a, b);
    return ok;
  }

  /** First legal move found, preferring moves that create specials (used for the hint hand). */
  findHint(): [Pos, Pos] | null {
    let best: [Pos, Pos] | null = null, bestLen = 0;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const a = { x, y }, b = { x: x + dx, y: y + dy };
        if (!this.inside(b.x, b.y) || !this.isValidSwap(a, b)) continue;
        this.swapCells(a, b);
        const len = Math.max(0, ...this.findRuns().map(r => r.cells.length));
        this.swapCells(a, b);
        if (len > bestLen) { bestLen = len; best = [a, b]; }
      }
    }
    return best;
  }

  /** Swaps two gems and resolves everything that follows. Returns [] if the swap was not legal (board unchanged). */
  play(a: Pos, b: Pos): Step[] {
    if (!this.isValidSwap(a, b)) return [];
    this.swapCells(a, b);
    const steps: Step[] = [];
    const ga = this.get(b.x, b.y)!, gb = this.get(a.x, a.y)!;   // after the swap: ga now sits at b
    if (ga.special === 'rainbow' || gb.special === 'rainbow') {
      const rb = ga.special === 'rainbow' ? b : a, other = ga.special === 'rainbow' ? gb : ga;
      steps.push(this.rainbowStep(rb, other));
    }
    let swapPos: Pos[] = [a, b];
    for (let guard = 0; guard < 40; guard++) {
      const s = this.matchStep(swapPos);
      if (!s) break;
      steps.push(s); swapPos = [];
    }
    return steps;
  }

  private emptyStep(): Step { return { cleared: [], created: [], lines: [], rainbows: [], falls: [], spawns: [] }; }

  private rainbowStep(rb: Pos, other: Gem): Step {
    const st = this.emptyStep();
    // rainbow + rainbow clears the board; rainbow + gem clears every gem of that color
    const target = other.special === 'rainbow' ? -2 : other.color;
    st.rainbows.push({ pos: rb, color: target });
    const kill = new Map<string, Pos>();
    kill.set(rb.x + ',' + rb.y, rb);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const g = this.get(x, y);
      if (g && (target === -2 || g.color === target)) kill.set(x + ',' + y, { x, y });
    }
    this.clearAndCollapse(st, [...kill.values()], 'rainbow', new Set());
    return st;
  }

  private matchStep(swapPos: Pos[]): Step | null {
    const runs = this.findRuns();
    if (!runs.length) return null;
    const st = this.emptyStep();
    const toClear = new Map<string, Pos>();
    const keep = new Set<string>();
    for (const r of runs) for (const p of r.cells) toClear.set(p.x + ',' + p.y, p);
    // runs of 4 make a line gem, runs of 5+ a rainbow; it is born where the player swapped if possible
    for (const r of runs) {
      if (r.cells.length < 4) continue;
      const at = r.cells.find(p => swapPos.some(s => s.x === p.x && s.y === p.y)) ?? r.cells[Math.floor((r.cells.length - 1) / 2)];
      const k = at.x + ',' + at.y;
      if (keep.has(k)) continue;
      const src = this.get(at.x, at.y)!;
      const gem = r.cells.length >= 5 ? this.make(-1, 'rainbow') : this.make(src.color, r.dir === 'h' ? 'h' : 'v');
      st.created.push({ pos: at, gem });
      keep.add(k);
    }
    this.clearAndCollapse(st, [...toClear.values()], 'match', keep);
    return st;
  }

  /** Clears cells (chaining line specials), places newly created specials, applies gravity and refills. */
  private clearAndCollapse(st: Step, initial: Pos[], by: 'match' | 'rainbow', keep: Set<string>) {
    const queue = [...initial], seen = new Set<string>();
    const createdAt = new Map(st.created.map(c => [c.pos.x + ',' + c.pos.y, c.gem]));
    while (queue.length) {
      const p = queue.shift()!, k = p.x + ',' + p.y;
      if (seen.has(k)) continue; seen.add(k);
      const g = this.get(p.x, p.y); if (!g) continue;
      st.cleared.push({ pos: p, gem: g, by: initial.includes(p) ? by : 'line' });
      if (g.special === 'h' || g.special === 'v') {
        st.lines.push({ pos: p, dir: g.special });
        for (let i = 0; i < (g.special === 'h' ? this.w : this.h); i++) {
          const q = g.special === 'h' ? { x: i, y: p.y } : { x: p.x, y: i };
          if (!keep.has(q.x + ',' + q.y)) queue.push(q);
        }
      }
    }
    for (const c of st.cleared) this.set(c.pos.x, c.pos.y, null);
    for (const [k, gem] of createdAt) { const [x, y] = k.split(',').map(Number); this.set(x, y, gem); }
    // gravity + refill, column by column
    for (let x = 0; x < this.w; x++) {
      let write = this.h - 1;
      for (let y = this.h - 1; y >= 0; y--) {
        const g = this.get(x, y); if (!g) continue;
        if (y !== write) { this.set(x, write, g); this.set(x, y, null); st.falls.push({ id: g.id, from: { x, y }, to: { x, y: write } }); }
        write--;
      }
      for (let y = write, n = 1; y >= 0; y--, n++) {
        const gem = this.make(Math.floor(this.rand() * this.colors), 'none');
        this.set(x, y, gem); st.spawns.push({ gem, to: { x, y }, rowsAbove: write + 1 });
      }
    }
  }

  /** Text dump, handy in tests: digits = colors, H/V line gems, * rainbow. */
  toRows(): string[] {
    return Array.from({ length: this.h }, (_, y) => Array.from({ length: this.w }, (_, x) => {
      const g = this.get(x, y); if (!g) return '.';
      return g.special === 'rainbow' ? '*' : g.special === 'h' ? 'H' : g.special === 'v' ? 'V' : String(g.color);
    }).join(''));
  }
}
