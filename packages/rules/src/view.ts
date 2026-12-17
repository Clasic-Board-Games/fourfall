import type { FinalSeat, LogLine } from './kit.js';
import { canAct, canDrop, canPop, type GameState, type Grid, type Phase } from './engine.js';
import type { LadderId, Rules } from './modes.js';

export interface SeatView { id: string; name: string; bot: boolean; level: number; score: number }
export interface YourView { seat: number; canAct: boolean; drops: number[]; pops: number[] }

export interface GameView {
  rules: Rules;
  ladder: LadderId | null;
  players: SeatView[];
  you: YourView | null;
  grid: Grid;
  cur: number;
  phase: Phase;
  round: number;
  last: GameState['last'];
  log: LogLine[];
  final: FinalSeat[] | null;
}

/** Fourfall has no hidden information: everyone sees the whole grid. */
export function viewFor(s: GameState, seat: number | null): GameView {
  const W = s.grid.length;
  const turn = seat !== null && s.phase.k === 'turn' && s.cur === seat;
  return {
    rules: s.rules, ladder: s.ladder,
    players: s.players.map(p => ({ id: p.id, name: p.name, bot: p.bot, level: p.level, score: p.score })),
    you: seat === null ? null : {
      seat, canAct: canAct(s, seat),
      drops: turn ? Array.from({ length: W }, (_, c) => c).filter(c => canDrop(s.grid, c)) : [],
      pops: turn ? Array.from({ length: W }, (_, c) => c).filter(c => canPop(s, seat, c)) : [],
    },
    grid: s.grid.map(c => c.slice()), cur: s.cur, phase: s.phase, round: s.round, last: s.last,
    log: s.log.slice(-60), final: s.final,
  };
}
