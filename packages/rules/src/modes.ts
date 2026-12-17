import { bool, cleanName, oneOf, type BotLevel, type LadderInfo, type RuleField, type RuleSet } from './kit.js';

export const GAME_TITLE = 'Fourfall';

/** Table rules. The official game is a 7 x 6 grid, one game, no Pop Out; only that can be ranked. */
export interface Rules {
  /** Grid size: 7 wide x 6 tall (official) or 9 x 7. */
  grid: '7x6' | '9x7';
  /** Pop Out: on your turn you may take one of your own discs out of the bottom row instead of dropping. */
  popOut: boolean;
  /** Games needed to win the match: 1 (one game), 2 (best of 3) or 3 (best of 5). */
  firstTo: 1 | 2 | 3;
}
export interface TableSettings extends Rules { name: string; players: number; ranked: boolean }

export const OFFICIAL: Rules = { grid: '7x6', popOut: false, firstTo: 1 };
export const CASUAL_DEFAULT: Rules = { ...OFFICIAL, firstTo: 2 };
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 2;

export type LadderId = 'duel';
export const LADDERS: Record<LadderId, LadderInfo> = {
  duel: { label: 'Duel', desc: 'One on one', blurb: 'The classic 7 by 6 grid, one game.', color: '#d97706', min: 2, max: 2, quick: 2 },
};
export const PRESETS: Record<LadderId, { label: string; desc: string; players: number; rules: Rules }> = {
  duel: { label: 'Duel', desc: 'One on one', players: 2, rules: OFFICIAL },
};

export const RULE_SETS: RuleSet<Rules>[] = [
  { id: 'official', label: 'Official', blurb: '7 wide, 6 tall, one game. Can be ranked.', color: '#d97706', rules: OFFICIAL },
  { id: 'bo3', label: 'Best of 3', blurb: 'First to win two games. Starts swap each game.', color: '#7c3aed', rules: CASUAL_DEFAULT },
  { id: 'big', label: 'Big grid', blurb: '9 wide, 7 tall: more room to set traps.', color: '#0f766e', rules: { grid: '9x7', popOut: false, firstTo: 2 } },
  { id: 'pop', label: 'Pop Out', blurb: 'Drop a disc, or pop one of yours out of the bottom row.', color: '#be123c', rules: { grid: '7x6', popOut: true, firstTo: 2 } },
];
export const RULE_FIELDS: RuleField[] = [
  { k: 'firstTo', label: 'How long', opts: [[1, 'One game'], [2, 'Best of 3'], [3, 'Best of 5']] },
  { k: 'grid', label: 'Grid', opts: [['7x6', '7 wide x 6 tall (official)'], ['9x7', '9 wide x 7 tall']] },
  { k: 'popOut', label: 'Pop Out: take one of your own discs out of the bottom row instead of dropping' },
];

export const BOT_BLURB: Record<BotLevel, string> = {
  0: 'Easy: drops almost anywhere',
  1: 'Normal: takes wins, blocks yours',
  2: 'Hard: looks four moves ahead',
  3: 'Expert: looks seven moves ahead',
};

export function sanitizeRules(i: any): Rules {
  i = i ?? {};
  const f = Number(i.firstTo);
  return { grid: oneOf(i.grid, ['7x6', '9x7'] as const, '7x6'), popOut: bool(i.popOut, false), firstTo: f === 2 || f === 3 ? f : 1 };
}
export function sanitizeTable(input: any): TableSettings {
  return { ...sanitizeRules(input), name: cleanName(input?.name, 'My table'), players: 2, ranked: input?.ranked !== false };
}
export const isOfficial = (r: Rules) => r.grid === OFFICIAL.grid && r.popOut === OFFICIAL.popOut && r.firstTo === OFFICIAL.firstTo;
export function ladderFor(r: Rules & { players: number }): LadderId | null { return isOfficial(r) ? 'duel' : null; }

export const dims = (r: Pick<Rules, 'grid'>) => (r.grid === '9x7' ? { W: 9, H: 7 } : { W: 7, H: 6 });

export function rulesSummary(r: Rules): string[] {
  const { W, H } = dims(r);
  const out = [`A standing grid ${W} wide and ${H} tall. Take turns dropping a disc into a column; it falls to the lowest empty space.`];
  out.push('Four of your discs in a line (across, up and down, or diagonal) wins. A full grid with no line is a draw.');
  if (r.popOut) out.push('Pop Out: instead of dropping, you may take one of your own discs out of the bottom row. Everything above slides down. If that makes lines for both of you, you win.');
  out.push(r.firstTo === 1 ? 'One game.' : `First to win ${r.firstTo} games takes the match. The other player starts the next game.`);
  return out;
}
