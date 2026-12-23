# raydak Homepage

Source of [www.raydak.de](https://www.raydak.de): Hugo with Tailwind 4, in German and English, deployed to GitHub Pages on merge to `main`.

## Development

Requires [mise](https://mise.jdx.dev), [activated in your shell](https://mise.jdx.dev/getting-started.html).

```bash
mise install
pnpm install
pnpm dev          # http://localhost:1313, keeps running
```

`mise run check` runs the same Hugo build as CI.

## Where things are

| What                                    | Where                                                                                   |
| --------------------------------------- | --------------------------------------------------------------------------------------- |
| Texts of the home page, menu and footer | `data/de.yaml`, `data/en.yaml` (same structure, change both)                            |
| Blog posts, projects, legal pages       | `content/`, English translations as `*.en.md`                                           |
| Colours, light and dark                 | the variables at the top of `assets/css/styles.css`                                     |
| The town on the home page               | `assets/js/city.js` (cameras, pointer), `assets/js/city/` (plan, story, light, drawing) |
| Still images of the town                | `assets/images/city/`, rendered from the same code, see below                           |
| Smoke on the page not found             | `assets/js/smoke.js`                                                                    |
| Preview images for shared links         | `assets/images/og/`, one per language                                                   |
| Drawings of articles and projects       | `layouts/partials/drawing.html`, chosen with `drawing:` in the front matter             |

The town is drawn with WebGL2, without a library. Its still images come first and stay where the live one cannot run: without JavaScript or WebGL2, and without a graphics card until somebody scrolls, points or types. After a change to `assets/js/city.js` or `assets/js/city/`, render them again:

```bash
npx -y -p playwright playwright install chromium   # once
npx -y -p playwright node scripts/stills.mjs
```

Blog posts are written in English, live once under `/blog/` and carry `language: en` in their front matter.
