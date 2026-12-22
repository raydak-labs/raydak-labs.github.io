# raydak-labs.github.io

The raydak GmbH website (www.raydak.de), in German: Hugo with Tailwind 4 and Alpine.js, on GitHub Pages.

## Verify

`mise run check` (a Hugo build) green before every commit. Visible changes: look at the page with `pnpm dev`.

## Stack

Presets: https://github.com/BlackDark/agent-presets (aligned 2026-12-22; read `stack/core.md` or the relevant preset when choosing a new library/pattern or when asked to align with presets — bump the date after aligning; do not fetch during routine edits).
Deviations:
- Hugo (via `hugo-bin`) and Alpine.js instead of the React stack: static content site.
- Prettier instead of Biome: go-template and Tailwind class-sorting plugins.
- No tests or type check: templates and content only; the build is the check.

## Every change

Same PR, only what the change touches: tests for the changed behaviour, docs and README that describe it.

## Boundaries

- A merge to `main` publishes the site.
- `sudo`, system packages, global installs: the user runs them; ask with what and why.
- No `.github/FUNDING.yml`: ask first.

## Git

- Conventional Commits. One topic per PR.

## Gotchas

- The first build after a clone misses CSS classes: `hugo_stats.json` does not exist yet. Build or restart `pnpm dev` once more.
