# Working on One Crown Left

- **Only the stronghold mode (`Siege`, "twierdza") matters by default.** Features, bots, balance, performance and looks are worked on there, unless the user says otherwise.
- The hooded mode (`Sim`) stays in the game and has to keep working: its tests must pass, but it gets no new work or tuning unasked. `Siege` is built on `Sim`, so shared code still serves both.
- Everything else about the project is in `CLAUDE.md`.
- Add every new model and visually distinct upgrade to the match renderer and to `client/src/gallery.ts` (`/gallery.html`). Show moving parts and staffed workplaces in use. Inspect the result from multiple angles and at gameplay distance, including entries, exits and full work cycles. Check hands, tools, feet, props and other workers for clipping.
- For every new gameplay building, upgrade or unit, implement how Siege bots obtain and use it, including prerequisites, costs and staffing. Verify in a reproducible simulation that a bot actually builds, upgrades, recruits or uses it as intended. A type entry or a benchmark in which it never appears is insufficient. Report the scenario and outcome.
