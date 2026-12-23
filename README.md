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

| What                                    | Where                                                                       |
| --------------------------------------- | --------------------------------------------------------------------------- |
| Texts of the home page, menu and footer | `data/de.yaml`, `data/en.yaml` (same structure, change both)                |
| Blog posts, projects, legal pages       | `content/`, English translations as `*.en.md`                               |
| Colours, light and dark                 | the variables at the top of `assets/css/styles.css`                         |
| Smoke behind the pointer                | `assets/js/smoke.js`                                                        |
| Preview images for shared links         | `assets/images/og/`, one per language                                       |
| Drawings of articles and projects       | `layouts/partials/drawing.html`, chosen with `drawing:` in the front matter |

Blog posts are written in English, live once under `/blog/` and carry `language: en` in their front matter.
