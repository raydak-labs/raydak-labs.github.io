# raydak Homepage

Source of [www.raydak.de](https://www.raydak.de): Hugo with Tailwind 4 and Alpine.js, deployed to GitHub Pages on merge to `main`.

## Development

Requires [mise](https://mise.jdx.dev), [activated in your shell](https://mise.jdx.dev/getting-started.html).

```bash
mise install
pnpm install
pnpm dev          # http://localhost:1313, keeps running
```

`mise run check` runs the same Hugo build as CI.

On the first run after a clone some styles are missing, because Tailwind reads `hugo_stats.json`, which Hugo only writes during a build. Restart `pnpm dev` once.
