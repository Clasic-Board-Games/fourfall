import type { BotLevel } from './kit.js';
import { canDrop, canPop, height, winsThrough, type Action, type GameState, type Grid } from './engine.js';

/** Search depth per level. Easy mostly plays at random. */
const DEPTH: Record<BotLevel, number> = { 0: 0, 1: 1, 2: 4, 3: 7 };

function order(W: number) { const mid = (W - 1) / 2; return Array.from({ length: W }, (_, i) => i).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid)); }

/** Score a window of four for `me`: lines with room to grow are worth more. */
function evaluate(g: Grid, me: number): number {
  const W = g.length, H = g[0].length, op = 1 - me;
  let sc = 0;
  const mid = Math.floor(W / 2);
  for (let r = 0; r < H; r++) { if (g[mid][r] === me) sc += 3; else if (g[mid][r] === op) sc -= 3; }
  const win = (cells: number[]) => {
    let m = 0, o = 0, e = 0;
    for (const v of cells) { if (v === me) m++; else if (v === op) o++; else e++; }
    if (m && o) return 0;
    if (m === 3 && e === 1) return 5; if (m === 2 && e === 2) return 2;
    if (o === 3 && e === 1) return -6; if (o === 2 && e === 2) return -2;
    return 0;
  };
  for (let c = 0; c < W; c++) for (let r = 0; r < H; r++) {
    if (c + 3 < W) sc += win([g[c][r], g[c + 1][r], g[c + 2][r], g[c + 3][r]]);
    if (r + 3 < H) sc += win([g[c][r], g[c][r + 1], g[c][r + 2], g[c][r + 3]]);
    if (c + 3 < W && r + 3 < H) sc += win([g[c][r], g[c + 1][r + 1], g[c + 2][r + 2], g[c + 3][r + 3]]);
    if (c + 3 < W && r - 3 >= 0) sc += win([g[c][r], g[c + 1][r - 1], g[c + 2][r - 2], g[c + 3][r - 3]]);
  }
  return sc;
}

function negamax(g: Grid, depth: number, alpha: number, beta: number, seat: number, me: number, cols: number[]): number {
  let any = false;
  for (const c of cols) {
    if (!canDrop(g, c)) continue;
    any = true;
    const r = height(g, c);
    g[c][r] = seat;
    const won = winsThrough(g, c, r);
    let v: number;
    if (won) v = 100000 + depth;
    else if (depth <= 1) v = evaluate(g, seat);
    else v = -negamax(g, depth - 1, -beta, -alpha, 1 - seat, me, cols);
    g[c][r] = -1;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return any ? alpha : 0;
}

/** The bot's move for this seat, or null if it has nothing to do. */
export function botAction(s: GameState, level: BotLevel, seat = s.cur, rnd: () => number = Math.random): Action | null {
  if (s.phase.k === 'roundEnd') return s.phase.ready[seat] ? null : { t: 'next' };
  if (s.phase.k !== 'turn' || s.cur !== seat) return null;
  const g = s.grid.map(c => c.slice()), W = g.length, cols = order(W).filter(c => canDrop(g, c));
  const op = 1 - seat;
  if (!cols.length) {
    const p = Array.from({ length: W }, (_, i) => i).find(c => canPop(s, seat, c));
    return p === undefined ? null : { t: 'pop', col: p };
  }
  const winAt = (who: number) => cols.find(c => { const r = height(g, c); g[c][r] = who; const w = winsThrough(g, c, r); g[c][r] = -1; return w; });
  if (level === 0) {
    // Easy: takes a win it sees half the time, otherwise anywhere (a little towards the middle).
    const w = winAt(seat);
    if (w !== undefined && rnd() < 0.5) return { t: 'drop', col: w };
    const b = winAt(op);
    if (b !== undefined && rnd() < 0.3) return { t: 'drop', col: b };
    return { t: 'drop', col: cols[Math.floor(rnd() * rnd() * cols.length)] };
  }
  const w = winAt(seat);
  if (w !== undefined) return { t: 'drop', col: w };
  const b = winAt(op);
  if (b !== undefined) return { t: 'drop', col: b };
  const depth = DEPTH[level];
  let best = -Infinity, choice = cols[0];
  for (const c of cols) {
    const r = height(g, c);
    g[c][r] = seat;
    // Never hand the other player a win right on top.
    let v = depth <= 1 ? evaluate(g, seat) : -negamax(g, depth - 1, -Infinity, Infinity, op, seat, order(W));
    if (r + 1 < g[c].length) { g[c][r + 1] = op; if (winsThrough(g, c, r + 1)) v -= 50000; g[c][r + 1] = -1; }
    g[c][r] = -1;
    v += rnd() * (level === 1 ? 4 : 0.5);
    if (v > best) { best = v; choice = c; }
  }
  return { t: 'drop', col: choice };
}
