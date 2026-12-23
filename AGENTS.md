# raydak-labs.github.io

The raydak GmbH website (www.raydak.de), in German (`/`) and English (`/en/`): Hugo with Tailwind 4, on GitHub Pages.

## Verify

`mise run check` (a Hugo build) green before every commit. Visible changes: look at the page with `pnpm dev`.

## Stack

Presets: https://github.com/BlackDark/agent-presets (aligned 2026-12-22; read `stack/core.md` or the relevant preset when choosing a new library/pattern or when asked to align with presets — bump the date after aligning; do not fetch during routine edits).
Deviations:
- Hugo (via `hugo-bin`) and a few lines of plain JavaScript instead of the React stack: static content site.
- Prettier instead of Biome: go-template and Tailwind class-sorting plugins.
- No tests or type check: templates and content only; the build is the check.

## Every change

Same PR, only what the change touches: the docs and README that describe it. Texts change in both languages: `data/de.yaml` and `data/en.yaml` have the same structure.

## Boundaries

- A merge to `main` publishes the site.
- `sudo`, system packages, global installs: the user runs them; ask with what and why.
- No `.github/FUNDING.yml`: ask first.

## Git

- Conventional Commits. One topic per PR.

## Gotchas

- Do not name a component class like a Tailwind utility (`table`, `ring`): Tailwind generates the utility as well, and it wins.
- Overrides for `.prose` stand outside the CSS layers, because the typography plugin's rules sit in a later layer.
