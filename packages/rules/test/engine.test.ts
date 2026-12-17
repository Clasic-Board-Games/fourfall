import { describe, expect, it } from 'vitest';
import { CASUAL_DEFAULT, OFFICIAL, apply, botAction, createGame, ladderFor, lineFor, rng, sanitizeTable, viewFor, type BotLevel, type GameState, type Rules } from '../src/index.js';

const game = (rules: Partial<Rules> = {}, levels: BotLevel[] = [2, 2], seed = 4) =>
  createGame({ rules: { ...OFFICIAL, ...rules }, players: levels.map((l, i) => ({ id: `p${i}`, name: `P${i}`, bot: true, level: l })), seed });

function playOut(s: GameState, r = rng(1)) {
  for (let i = 0; i < 2000 && s.phase.k !== 'over'; i++) {
    const seat = s.phase.k === 'roundEnd' ? s.phase.ready.findIndex(x => !x) : s.cur;
    if (seat < 0) throw new Error('nobody can act');
    const a = botAction(s, s.players[seat].level, seat, r)!;
    expect(apply(s, seat, a)).toEqual({ ok: true });
  }
  expect(s.phase.k).toBe('over');
  return s;
}

describe('rules', () => {
  it('only the official table is ranked', () => {
    expect(ladderFor({ ...OFFICIAL, players: 2 })).toBe('duel');
    expect(ladderFor({ ...CASUAL_DEFAULT, players: 2 })).toBeNull();
    expect(sanitizeTable({ grid: 'huge', firstTo: 9, players: 7 })).toMatchObject({ grid: '7x6', firstTo: 1, players: 2 });
  });
  it('discs fall to the bottom and turns alternate', () => {
    const s = game();
    const a = s.cur;
    expect(apply(s, 1 - a, { t: 'drop', col: 3 }).ok).toBe(false);
    expect(apply(s, a, { t: 'drop', col: 3 })).toEqual({ ok: true });
    expect(s.grid[3][0]).toBe(a);
    expect(apply(s, 1 - a, { t: 'drop', col: 3 })).toEqual({ ok: true });
    expect(s.grid[3][1]).toBe(1 - a);
    expect(s.cur).toBe(a);
  });
  it('finds lines across, up and both diagonals', () => {
    const s = game();
    const g = s.grid;
    for (let c = 0; c < 4; c++) g[c][0] = 1;
    expect(lineFor(g, 1)).toHaveLength(4);
    const t = game();
    for (let i = 0; i < 4; i++) t.grid[i][i] = 0;
    expect(lineFor(t.grid, 0)).toHaveLength(4);
    const u = game();
    for (let i = 0; i < 4; i++) u.grid[5 - i][i] = 1;
    expect(lineFor(u.grid, 1)).toHaveLength(4);
    expect(lineFor(u.grid, 0)).toBeNull();
  });
  it('a full column refuses more discs', () => {
    const s = game();
    for (let r = 0; r < 6; r++) s.grid[0][r] = r % 2;
    expect(apply(s, s.cur, { t: 'drop', col: 0 }).ok).toBe(false);
  });
  it('wins a one-game match with four in a row', () => {
    const s = game({}, [0, 0]);
    const a = s.cur, b = 1 - a;
    for (let i = 0; i < 3; i++) { apply(s, a, { t: 'drop', col: 0 }); apply(s, b, { t: 'drop', col: 1 }); }
    apply(s, a, { t: 'drop', col: 0 });
    expect(s.phase.k).toBe('over');
    expect(s.final!.find(f => f.place === 1)!.seat).toBe(a);
  });
  it('Pop Out takes your own bottom disc and slides the column down', () => {
    const s = game({ popOut: true });
    const a = s.cur, b = 1 - a;
    apply(s, a, { t: 'drop', col: 2 }); apply(s, b, { t: 'drop', col: 2 });
    expect(apply(s, a, { t: 'pop', col: 2 })).toEqual({ ok: true });
    expect(s.grid[2][0]).toBe(b);
    expect(s.grid[2][1]).toBe(-1);
    expect(apply(s, b, { t: 'pop', col: 2 })).toEqual({ ok: true });
    const n = game();
    apply(n, n.cur, { t: 'drop', col: 1 });
    expect(apply(n, n.cur, { t: "pop", col: 1 }).ok).toBe(false);
  });
  it('a best-of-3 match waits for both players between games and swaps who starts', () => {
    const s = game({ firstTo: 2 }, [0, 0]);
    const a = s.cur, b = 1 - a;
    for (let i = 0; i < 3; i++) { apply(s, a, { t: 'drop', col: 0 }); apply(s, b, { t: 'drop', col: 1 }); }
    apply(s, a, { t: 'drop', col: 0 });
    expect(s.phase.k).toBe('roundEnd');
    expect(s.players[a].score).toBe(1);
    (s.phase as any).ready = [false, false];
    apply(s, 0, { t: 'next' });
    expect(s.phase.k).toBe('roundEnd');
    apply(s, 1, { t: 'next' });
    expect(s.phase.k).toBe('turn');
    expect(s.cur).toBe(b);
    expect(s.grid.flat().every(x => x === -1)).toBe(true);
  });
  it('bots finish every kind of table', { timeout: 30000 }, () => {
    for (const r of [OFFICIAL, CASUAL_DEFAULT, { grid: '9x7' as const, popOut: false, firstTo: 2 as const }, { grid: '7x6' as const, popOut: true, firstTo: 3 as const }])
      for (const lv of [[0, 3], [1, 2], [3, 3]] as BotLevel[][]) playOut(game(r, lv, 11));
  });
  it('the Expert bot beats the Easy bot nearly always', { timeout: 30000 }, () => {
    let wins = 0;
    for (let i = 0; i < 10; i++) { const s = playOut(game({}, [3, 0], 100 + i), rng(i)); if (s.final!.find(f => f.seat === 0)!.place === 1 && s.players[0].score === 1) wins++; }
    expect(wins).toBeGreaterThanOrEqual(9);
  });
  it('the view shows the playable columns only on your turn', () => {
    const s = game();
    const v = viewFor(s, s.cur), w = viewFor(s, 1 - s.cur);
    expect(v.you!.drops).toHaveLength(7);
    expect(w.you!.drops).toHaveLength(0);
    expect(viewFor(s, null).you).toBeNull();
  });
});
