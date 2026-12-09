import { Board } from '../src/logic/board';
// search seeds for random boards, then stamp the scripted pattern, keep the first that is clean
function stamp(rows: string[], cells: [number, number, number][]) {
  const g = rows.map(r => [...r]); for (const [x, y, c] of cells) g[y][x] = String(c); return g.map(r => r.join(''));
}
function ok(rows: string[], move: [number, number, number, number], want: string) {
  const b = Board.fromRows(rows, 5, 7);
  if (b.findRuns().length) return false;
  const s = b.play({ x: move[0], y: move[1] }, { x: move[2], y: move[3] });
  return s.length > 0 && s[0].created.some(c => c.gem.special === want || (want === 'line' && (c.gem.special === 'h' || c.gem.special === 'v')));
}
for (const [name, cells, move, want] of [
  ['A', [[0, 5, 0], [1, 5, 0], [2, 5, 1], [3, 5, 0], [2, 6, 0]], [2, 5, 2, 6], 'h'],
  ['B', [[0, 4, 0], [1, 4, 0], [2, 4, 1], [3, 4, 0], [4, 4, 0], [2, 3, 0]], [2, 3, 2, 4], 'rainbow'],
] as const) {
  for (let seed = 1; seed < 5000; seed++) {
    const rows = stamp(Board.random(7, 8, 5, seed).toRows(), cells as any);
    if (ok(rows, move as any, want)) { console.log(name, seed, JSON.stringify(rows)); break; }
  }
}
