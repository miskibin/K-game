# One Crown Left

The game used to be called Kaptury. The repository, the Render service, saved data and the protocol of the installed game keep the old name on purpose.

Browser game for two to four players. Read README.md for commands and DECISIONS.md for the reasons behind the rules.

- By default work only on the stronghold mode (`Siege`), unless the user says otherwise. See @AGENTS.md.
- Secrecy comes first: `Sim.view()` in `shared/sim.ts` is the only way data reaches a player. Any new field needs a check in `tests/secrecy.test.ts`.
- `shared/` and `server/` run directly in Node with type stripping: no enums, no parameter properties, and imports end in `.ts`.
- Hooded figures must stay identical for every role, in mesh, movement, sound and data.
- Two modes: `Sim` (hoods) and `Siege` (stronghold) in `shared/siege.ts`. Map values are live bindings that change between matches: read them inside functions, never at module level.
- A side is a kingdom (0–3), a team is who it plays with. Never write `1 - side`: ask `sim.friend()`, `foesOf()` or, on the page, `game.friend()` and `game.rivals()`. `Summary.winner` is a team.
- Three or four kingdoms play on lands of their own: `glen` and `crown` for both, `mire` and `wells` for three, `market` and `bells` for four. For two, `gorge` is uneven and has no villages, so `HAMLETS` and `FIELDS` may be empty; `cherry` has no iron and `fen` no stone, so `ORES` and `ROCKS` may be empty too. `OPEN` tells the stronghold lands from the others. `choice(n)` lists the stronghold lands for `n` kingdoms; the host picks one at the table.
- `barn`, `depot` and `armory` are the houses for goods (`STORES`). No kingdom starts with one, so tests that need them add them with `tests/houses.ts`.
- A match runs in one of three places: the server (`Room.sim`), a worker of the page (solo, `client/src/desk.ts`) or the host's worker (`Room.far` and `Engine`). In `Room` ask `core`, not `sim`, for what all of them have.
- `desktop/` is the installed game. A tag `v*` releases it; Render must then run the same `shared/`, or the two refuse to play together.
- The game runs on Render (service `kaptury`). A push does not deploy by itself; a manual deploy does, and it ends running matches.
- `shared/trail.ts` holds the skirmishes of the trail. `Room.trek` fixes the terms of such a match; nobody can change them, and a rematch keeps the castles. What wins a skirmish of the second chapter is a `Deed` (`shared/deeds.ts`), kept by `Siege.pledge()`; `node scripts/trail.ts [first] [seeds] [grades] [last]` plays them.
- `stage` in `client/src/main.ts` is empty until the first match starts: the menu has only a picture behind it.
- The hooded mode is an experiment: it shows only when it is switched on in the settings.
- Balance numbers live only in `shared/config.ts`, except what a single skirmish gives, which is in `shared/trail.ts`. After changing rules run `npm test` and `npm run balance`.
- Player-facing text is written in Polish inside `tr()` or `table()`, and its English goes to `client/src/en.ts`; `tests/lang.test.ts` checks both. Polish is the default. Code and comments are English.
- Visual reference: `reference/dolina.png`.
- Never generate music or sound effects with ElevenLabs (or any other generator). Use what is already in `client/public/audio`. Only voice lines may be generated, and only when the user asks for them.
- No Claude Code footers in commits or pull requests.
