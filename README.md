# Fourfall

A drop-four-in-a-row game for two, with an original name and look. Discs fall into a standing grid; the first
player with four of their colour in a line (across, up or diagonal) wins. A full grid with no line is a draw.

* **Ranked**: official rules (7 wide, 6 tall, one game). One ladder: Duel.
* **Casual**: best of 3 or 5, a big 9 x 7 grid, and Pop Out (instead of dropping, take one of your own discs out of
  the bottom row and everything above it slides down).

* Bots at four levels (Easy, Normal, Hard, Expert), lobby, quick match, create table, spectators, chat and LiveKit
  voice. Plays on phones and computers (side panel with players, chat and log on wide screens). Works with the
  launcher's couch mode: a paired TV watches from a spectator seat (`#tv=1`), friends can watch (`#watch=`), and a
  dropped player's seat is saved for 5 minutes before a bot covers it.

## Layout

| Package | What |
| --- | --- |
| `packages/rules` | Pure TypeScript rules engine, bots and per-seat views (tests in `test/`). |
| `packages/server` | Colyseus server: lobby, tables, bots, signed results to the launcher, voice tokens. Also serves the built client. |
| `packages/client` | Vite + plain TypeScript client: lobby, create table, board, rankings, profile. |
| `packages/launcher-mock` | A small dev launcher (sign-in, settings, OpenSkill ratings) for local play. |

The launcher contract is in [`docs/launcher-sync.md`](docs/launcher-sync.md). In production the game runs as its own
container behind the launcher at `/play/fourfall/` (see the launcher repo's `games/fourfall/`).

## Develop

```bash
npm install
npm run dev      # dev launcher :4000, game server :2567, client :5173 (dev name sign-in)
npm test         # rules + server tests
npm run build
```

Docker: `docker build -f deploy/Dockerfile --build-arg VITE_BASE=/play/fourfall/ .`
