import type { FinalSeat } from '@fourfall/rules';
import type { Ctx } from './table.js';
import { $, esc } from './ui.js';

export const AV_GAME = 'fourfall';

interface Hooks { get(): Ctx | null; act(a: object): void; render(): void; burst(text: string, delay?: number): void }
let H: Hooks;
let lastN = 0;
let shownLine = '';
let hover = -1;

export function reset() { lastN = 0; shownLine = ''; hover = -1; }

/** Colour-blind help: seat 0 discs carry a star, seat 1 discs a ring. */
const MARK = ['<svg viewBox="0 0 20 20"><path d="M10 2l2.4 5.3 5.6.6-4.2 3.8 1.2 5.6L10 14.5 5 17.3l1.2-5.6L2 7.9l5.6-.6z" fill="rgba(255,255,255,.85)"/></svg>', '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="5.5" fill="none" stroke="rgba(255,255,255,.85)" stroke-width="3"/></svg>'];

function disc(c: Ctx, seat: number, extra = '', style = '') {
  return `<span class="disc${extra}" style="--dc:${c.cols[seat]};${style}">${c.help ? MARK[seat] : ''}</span>`;
}

export function renderBoard(c: Ctx) {
  const { v } = c;
  const W = v.grid.length, Hh = v.grid[0].length;
  const host = $('#board');
  const box = host.getBoundingClientRect();
  const cs = Math.max(26, Math.floor(Math.min((box.width - 28) / W, (box.height - 70) / (Hh + 0.9), c.desk ? 92 : 72)));
  const drops = new Set(v.you?.drops ?? []), pops = new Set(v.you?.pops ?? []);
  const line = v.phase.k === 'roundEnd' ? v.phase.line : v.phase.k === 'over' && v.final ? lastLine(c) : [];
  const inLine = new Set(line.map(([x, y]) => `${x},${y}`));
  const fresh = v.last && v.last.n !== lastN ? v.last : null;
  let cells = '';
  for (let r = Hh - 1; r >= 0; r--) for (let col = 0; col < W; col++) {
    const s = v.grid[col][r];
    let d = '';
    if (s >= 0) {
      const isNew = fresh && !fresh.pop && fresh.col === col && fresh.row === r;
      const isSlide = fresh && fresh.pop && fresh.col === col;
      d = disc(c, s, (isNew ? ' fall' : isSlide ? ' slide' : '') + (inLine.has(`${col},${r}`) ? ' win' : ''), isNew ? `--fall:${Hh - r + 0.6}` : '');
    }
    cells += `<div class="hole${col === hover && drops.has(col) ? ' hov' : ''}" data-col="${col}">${d}</div>`;
  }
  const arrows = Array.from({ length: W }, (_, col) => `<button class="drop${drops.has(col) ? ' ok' : ''}" data-drop="${col}" ${drops.has(col) ? '' : 'disabled'} aria-label="Drop in column ${col + 1}">${drops.has(col) && c.me !== null ? disc(c, c.me, ' ghost') : ''}</button>`).join('');
  const popRow = v.rules.popOut ? `<div class="pops">${Array.from({ length: W }, (_, col) => `<button class="pop" data-pop="${col}" ${pops.has(col) ? '' : 'disabled'} aria-label="Pop out column ${col + 1}">${pops.has(col) ? 'POP' : ''}</button>`).join('')}</div>` : '';
  host.innerHTML = `<div class="ff" style="--cs:${cs}px;--w:${W};--h:${Hh}"><div class="arrows">${arrows}</div><div class="frame"><div class="grid">${cells}</div></div><div class="feet"><i></i><i></i></div>${popRow}</div>`;
  if (fresh) lastN = fresh.n;
  // Between games of a match.
  const pop = $('#pop');
  let html = '';
  if (v.phase.k === 'roundEnd') {
    const w = v.phase.winner, me = c.me;
    const ready = me !== null && v.phase.ready[me];
    html = `<div class="box"><b class="t">${w === null ? 'A draw!' : `${esc(c.nameOf(w))} ${w === me ? 'win' : 'wins'} game ${v.round}!`}</b>
      <p>${v.players.map((p, i) => `${esc(c.nameOf(i))} <b>${p.score}</b>`).join(' · ')} · first to ${v.rules.firstTo}</p>
      ${me === null ? '' : ready ? '<p class="note">Waiting for the other player…</p>' : '<button class="pri" data-next="1">Next game</button>'}</div>`;
    const key = `${v.round}`;
    if (w !== null && shownLine !== key) { shownLine = key; H.burst('FOUR IN A ROW!'); }
  }
  if (v.phase.k === 'over' && v.final && shownLine !== 'over') {
    shownLine = 'over';
    if (v.last && v.final.some(f => f.place === 1) && v.final[0].place !== v.final[1]?.place) H.burst('FOUR IN A ROW!');
  }
  if (pop.dataset.html !== html) { pop.innerHTML = html; pop.dataset.html = html; }
  pop.hidden = !html;
  $('#acts').innerHTML = '';
}

/** On the final board, find the winning line again for the highlight. */
function lastLine(c: Ctx): [number, number][] {
  const g = c.v.grid, W = g.length, Hh = g[0].length;
  for (const seat of [0, 1]) for (let x = 0; x < W; x++) for (let y = 0; y < Hh; y++) {
    if (g[x][y] !== seat) continue;
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const cells: [number, number][] = [];
      let a = x, b = y;
      while (a >= 0 && a < W && b >= 0 && b < Hh && g[a][b] === seat) { cells.push([a, b]); a += dx; b += dy; }
      if (cells.length >= 4) return cells;
    }
  }
  return [];
}

export function turnText(c: Ctx) {
  const { v, me } = c;
  if (v.phase.k === 'roundEnd') return `GAME ${v.round} OVER`;
  if (me === null) return `${v.players[v.cur].name.toUpperCase()}'S TURN`;
  if (v.cur !== me) return `${v.players[v.cur].name.toUpperCase()} IS THINKING`;
  return v.rules.popOut && v.you?.pops.length ? 'YOUR TURN: DROP OR POP' : 'YOUR TURN: PICK A COLUMN';
}

export function seatNote(c: Ctx, i: number) {
  const { v } = c;
  return v.rules.firstTo > 1 ? `${v.players[i].score} of ${v.rules.firstTo} wins` : i === v.cur && v.phase.k === 'turn' ? 'to move' : '';
}

export function scoreHtml(c: Ctx) {
  const { v } = c;
  return `<span>${v.ladder ? 'Ranked · Duel' : 'Casual'}</span><b>${v.rules.firstTo === 1 ? 'One game' : `Game ${v.round} · first to ${v.rules.firstTo}`}</b>`;
}

export function resultCols(c: Ctx) {
  return { head: ['Games won'], cells: (seat: number) => [String(c.v.players[seat].score)] };
}

export function resultTitle(c: Ctx): string | undefined {
  const f = c.v.final as FinalSeat[];
  if (f.length === 2 && f[0].place === f[1].place) return 'A draw!';
  return undefined;
}

export function initBoard(h: Hooks) {
  H = h;
  const host = $('#board');
  host.addEventListener('click', e => {
    const t = e.target as HTMLElement;
    const c = H.get();
    if (!c?.myTurn) return;
    const nx = t.closest<HTMLElement>('[data-next]');
    if (nx) return;
    const p = t.closest<HTMLElement>('[data-pop]');
    if (p) { H.act({ t: 'pop', col: +p.dataset.pop! }); return; }
    const d = t.closest<HTMLElement>('[data-drop],[data-col]');
    if (d) {
      const col = +(d.dataset.drop ?? d.dataset.col!);
      if (c.v.you?.drops.includes(col)) H.act({ t: 'drop', col });
    }
  });
  host.addEventListener('pointerover', e => {
    const d = (e.target as HTMLElement).closest<HTMLElement>('[data-drop],[data-col]');
    const col = d ? +(d.dataset.drop ?? d.dataset.col!) : -1;
    if (col !== hover) { hover = col; host.querySelectorAll('.hole').forEach(x => x.classList.toggle('hov', +(x as HTMLElement).dataset.col! === col && !!H.get()?.v.you?.drops.includes(col))); host.querySelectorAll('.drop').forEach(x => x.classList.toggle('hov', +(x as HTMLElement).dataset.drop! === col)); }
  });
  $('#pop').addEventListener('click', e => { if ((e.target as HTMLElement).closest('[data-next]')) H.act({ t: 'next' }); });
  document.addEventListener('keydown', e => {
    if (!$('#play').classList.contains('on') || (e.target as HTMLElement).closest('input,textarea')) return;
    const n = Number(e.key);
    const c = H.get();
    if (c?.myTurn && n >= 1 && n <= c.v.grid.length && c.v.you?.drops.includes(n - 1)) H.act({ t: 'drop', col: n - 1 });
  });
}
