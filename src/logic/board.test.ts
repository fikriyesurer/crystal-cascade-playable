import { describe, it, expect } from 'vitest';
import { Board } from './board';
import { LEVELS } from '../config';

describe('Board', () => {
  it('random boards start without matches', () => {
    for (let s = 1; s < 50; s++) expect(Board.random(7, 8, 5, s).findRuns()).toHaveLength(0);
  });

  it('rejects swaps that make no match and leaves the board unchanged', () => {
    const b = Board.fromRows(['012', '120', '201'], 3);
    const before = b.toRows();
    expect(b.play({ x: 0, y: 0 }, { x: 1, y: 0 })).toEqual([]);
    expect(b.toRows()).toEqual(before);
  });

  it('a run of 4 creates a line gem where the player swapped', () => {
    const b = Board.fromRows(['3434', '0010', '3404'], 5);
    const steps = b.play({ x: 2, y: 1 }, { x: 2, y: 2 });
    expect(steps[0].created).toHaveLength(1);
    expect(steps[0].created[0].pos).toEqual({ x: 2, y: 1 });
    expect(steps[0].created[0].gem.special).toBe('h');
  });

  it('a run of 5 creates a rainbow gem', () => {
    const b = Board.fromRows(['34034', '00100', '34043'], 5);
    const steps = b.play({ x: 2, y: 0 }, { x: 2, y: 1 });
    expect(steps[0].created[0].gem.special).toBe('rainbow');
  });

  it('a line gem clears its whole row when matched', () => {
    // row 1 is 0 0 2 0 with a horizontal line gem at x=0; swapping the 0 above x=2 down completes the run
    const b = Board.fromRows(['1203', '0021', '3434'], 5);
    b.set(0, 1, { ...b.get(0, 1)!, special: 'h' });
    const st = b.play({ x: 2, y: 0 }, { x: 2, y: 1 });
    expect(st[0].lines).toEqual([{ pos: { x: 0, y: 1 }, dir: 'h' }]);
    expect(st[0].cleared.filter(c => c.pos.y === 1)).toHaveLength(4);
  });

  it('rainbow + gem clears every gem of that color', () => {
    const b = Board.fromRows(['0101', '*201', '1020'], 5);
    const steps = b.play({ x: 0, y: 1 }, { x: 0, y: 0 });
    const colors = steps[0].cleared.filter(c => c.gem.special !== 'rainbow').map(c => c.gem.color);
    expect(new Set(colors)).toEqual(new Set([0]));
    expect(colors).toHaveLength(5);
  });

  it('gravity leaves no holes', () => {
    const b = Board.random(7, 8, 5, 3);
    const h = b.findHint()!;
    b.play(h[0], h[1]);
    expect(b.cells.every(c => c !== null)).toBe(true);
    expect(b.findRuns()).toHaveLength(0);
  });

  it('both ad variants open with the scripted tutorial move', () => {
    for (const k of ['A', 'B'] as const) {
      const L = LEVELS[k], b = Board.fromRows(L.rows, 5);
      expect(b.findRuns()).toHaveLength(0);
      const [x1, y1, x2, y2] = L.tutorial;
      const st = b.play({ x: x1, y: y1 }, { x: x2, y: y2 });
      expect(st[0].created[0].gem.special).toBe(k === 'A' ? 'h' : 'rainbow');
    }
  });
});
