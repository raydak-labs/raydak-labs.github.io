# raydak Homepage

Source of [www.raydak.de](https://www.raydak.de): Hugo with Tailwind 4 and Alpine.js, deployed to GitHub Pages on merge to `main`.

## Development

Requires [mise](https://mise.jdx.dev).

```bash
mise install
pnpm install
pnpm dev          # http://localhost:1313
mise run check    # Hugo build, same as CI
```

On the first run after a clone some styles are missing, because Tailwind reads `hugo_stats.json`, which Hugo only writes during a build. Restart `pnpm dev` once.
