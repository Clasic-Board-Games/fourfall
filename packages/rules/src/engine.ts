import { OK, fail, newSeed, type BotLevel, type FinalSeat, type LogLine, type PlayerInfo, type Result } from './kit.js';
import { dims, type LadderId, type Rules } from './modes.js';

/** cols[c][r]: row 0 is the bottom. -1 empty, else the seat (0 or 1). */
export type Grid = number[][];

export type Phase =
  | { k: 'turn' }
  | { k: 'roundEnd'; winner: number | null; line: [number, number][]; ready: boolean[] }
  | { k: 'over'; reason: string };

export type Action = { t: 'drop'; col: number } | { t: 'pop'; col: number } | { t: 'next' };

export interface Stats { drops: number; pops: number; gamesWon: number; blocks: number }

export interface GameState {
  rules: Rules;
  ladder: LadderId | null;
  players: (PlayerInfo & { score: number })[];
  grid: Grid;
  cur: number;
  /** Who started the current game (the other player starts the next one). */
  starter: number;
  phase: Phase;
  round: number;
  /** The last move, for the drop animation: column, row and kind. */
  last: { col: number; row: number; seat: number; pop: boolean; n: number } | null;
  moves: number;
  stats: Stats[];
  log: LogLine[];
  final: FinalSeat[] | null;
  seed: number;
  startedAt: number;
  endedAt: number | null;
}

export interface NewGame { rules: Rules; ladder?: LadderId | null; players: { id: string; name: string; bot: boolean; level: BotLevel }[]; seed?: number }

const emptyGrid = (r: Rules): Grid => { const { W, H } = dims(r); return Array.from({ length: W }, () => Array(H).fill(-1)); };

export function createGame(o: NewGame, now = Date.now()): GameState {
  const seed = o.seed ?? newSeed();
  const s: GameState = {
    rules: o.rules, ladder: o.ladder ?? null,
    players: o.players.map(p => ({ ...p, score: 0 })),
    grid: emptyGrid(o.rules), cur: 0, starter: seed % 2, phase: { k: 'turn' }, round: 1, last: null, moves: 0,
    stats: o.players.map(() => ({ drops: 0, pops: 0, gamesWon: 0, blocks: 0 })),
    log: [], final: null, seed, startedAt: now, endedAt: null,
  };
  s.cur = s.starter;
  say(s, -1, `Game 1. ${s.players[s.cur].name} drops first.`, now);
  return s;
}

function say(s: GameState, seat: number, text: string, at = Date.now()) {
  s.log.push({ at: Math.max(at, (s.log[s.log.length - 1]?.at ?? 0) + 1), seat, text });
  if (s.log.length > 200) s.log.shift();
}

export const height = (g: Grid, c: number) => { const i = g[c].indexOf(-1); return i < 0 ? g[c].length : i; };
export const canDrop = (g: Grid, c: number) => c >= 0 && c < g.length && g[c][g[c].length - 1] === -1;
export const canPop = (s: GameState, seat: number, c: number) => s.rules.popOut && c >= 0 && c < s.grid.length && s.grid[c][0] === seat;
export const full = (g: Grid) => g.every(col => col[col.length - 1] !== -1);

const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
/** The first line of four (or longer) for that seat, or null. */
export function lineFor(g: Grid, seat: number): [number, number][] | null {
  const W = g.length, H = g[0].length;
  for (let c = 0; c < W; c++) for (let r = 0; r < H; r++) {
    if (g[c][r] !== seat) continue;
    for (const [dc, dr] of DIRS) {
      const cells: [number, number][] = [];
      let x = c, y = r;
      while (x >= 0 && x < W && y >= 0 && y < H && g[x][y] === seat) { cells.push([x, y]); x += dc; y += dr; }
      if (cells.length >= 4) return cells;
    }
  }
  return null;
}

export function canAct(s: GameState, seat: number): boolean {
  if (s.phase.k === 'turn') return s.cur === seat;
  if (s.phase.k === 'roundEnd') return !s.phase.ready[seat];
  return false;
}

/** Does the disc at (c, r) complete a line of four for its owner? Faster than lineFor for the bots' search. */
export function winsThrough(g: Grid, c: number, r: number): boolean {
  const seat = g[c][r], W = g.length, H = g[0].length;
  for (const [dc, dr] of DIRS) {
    let n = 1;
    for (let x = c + dc, y = r + dr; x >= 0 && x < W && y >= 0 && y < H && g[x][y] === seat; x += dc, y += dr) n++;
    for (let x = c - dc, y = r - dr; x >= 0 && x < W && y >= 0 && y < H && g[x][y] === seat; x -= dc, y -= dr) n++;
    if (n >= 4) return true;
  }
  return false;
}

/** Would this seat have a winning drop in column c right now? Used to count blocks. */
function winsAt(g: Grid, seat: number, c: number) {
  if (!canDrop(g, c)) return false;
  const r = height(g, c);
  g[c][r] = seat;
  const w = !!lineFor(g, seat);
  g[c][r] = -1;
  return w;
}

export function apply(s: GameState, seat: number, a: Action, now = Date.now()): Result {
  if (!a || typeof a !== 'object') return fail('Bad move');
  if (s.phase.k === 'over') return fail('The game is over');
  if (a.t === 'next') {
    if (s.phase.k !== 'roundEnd') return fail('Not now');
    s.phase.ready[seat] = true;
    if (s.phase.ready.every(Boolean)) nextGame(s, now);
    return OK;
  }
  if (s.phase.k !== 'turn') return fail('Wait for the next game');
  if (s.cur !== seat) return fail('It is not your turn');
  const c = Math.floor(Number((a as any).col));
  const g = s.grid, other = 1 - seat;
  if (a.t === 'drop') {
    if (!canDrop(g, c)) return fail('That column is full');
    if (winsAt(g, other, c)) s.stats[seat].blocks++;
    const r = height(g, c);
    g[c][r] = seat;
    s.last = { col: c, row: r, seat, pop: false, n: ++s.moves };
    s.stats[seat].drops++;
  } else if (a.t === 'pop') {
    if (!canPop(s, seat, c)) return fail(s.rules.popOut ? 'You can only pop out your own disc from the bottom row' : 'Pop Out is off at this table');
    g[c].shift(); g[c].push(-1);
    s.last = { col: c, row: 0, seat, pop: true, n: ++s.moves };
    s.stats[seat].pops++;
    say(s, seat, `${s.players[seat].name} popped a disc out of column ${c + 1}.`, now);
  } else return fail('Unknown move');
  const mine = lineFor(g, seat), theirs = lineFor(g, other);
  if (mine) return endGame(s, seat, mine, now);
  if (theirs) return endGame(s, other, theirs, now); // a pop can only finish the other player's line
  const cap = g.length * g[0].length * 4; // Pop Out can go round in circles: call it a draw after a long while
  if ((full(g) && !(s.rules.popOut && g.some(col => col[0] === other))) || s.moves >= cap * s.round) return endGame(s, null, [], now);
  s.cur = other;
  return OK;
}

function endGame(s: GameState, winner: number | null, line: [number, number][], now: number): Result {
  if (winner !== null) {
    s.players[winner].score++;
    s.stats[winner].gamesWon++;
    say(s, winner, `${s.players[winner].name} got four in a row!`, now);
  } else say(s, -1, 'The grid is full. A draw.', now);
  const champ = s.players.findIndex(p => p.score >= s.rules.firstTo);
  if (champ >= 0) { finish(s, s.rules.firstTo === 1 ? `${s.players[champ].name} got four in a row` : `${s.players[champ].name} won the match ${s.players[champ].score}–${s.players[1 - champ].score}`, now); return OK; }
  if (s.rules.firstTo === 1 && winner === null) { finish(s, 'A draw: the grid filled up', now); return OK; }
  s.phase = { k: 'roundEnd', winner, line, ready: s.players.map(() => false) };
  return OK;
}

function nextGame(s: GameState, now: number) {
  s.round++;
  s.grid = emptyGrid(s.rules);
  s.starter = 1 - s.starter;
  s.cur = s.starter;
  s.last = null;
  s.phase = { k: 'turn' };
  say(s, -1, `Game ${s.round}. ${s.players[s.cur].name} drops first.`, now);
}

/** End the match. Higher score wins; equal scores share first place. */
export function finish(s: GameState, reason: string, now = Date.now()) {
  const [a, b] = s.players;
  s.final = a.score === b.score
    ? [{ seat: 0, place: 1, total: a.score }, { seat: 1, place: 1, total: b.score }]
    : a.score > b.score ? [{ seat: 0, place: 1, total: a.score }, { seat: 1, place: 2, total: b.score }] : [{ seat: 1, place: 1, total: b.score }, { seat: 0, place: 2, total: a.score }];
  s.phase = { k: 'over', reason };
  s.endedAt = now;
  say(s, -1, reason + '.', now);
}

/** Extra numbers for the launcher, per seat. */
export function seatStats(s: GameState, seat: number): Record<string, number> {
  const st = s.stats[seat];
  return { gamesWon: st.gamesWon, discs: st.drops, pops: st.pops, blocks: st.blocks };
}
