// Renders the still images of the town (assets/images/city) with the code that draws the live one.
// Run it after a change to assets/js/city: npx -y -p playwright node scripts/stills.mjs
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { delimiter, join } from "node:path";

// npx puts packages next to its own binaries, not into this project.
const places = process.env.PATH.split(delimiter)
  .filter((path) => path.endsWith(".bin"))
  .map((path) => join(path, ".."));
const require = createRequire(import.meta.url);
const { chromium } = require(
  require.resolve("playwright", { paths: [process.cwd(), ...places] }),
);

const root = new URL("../assets/", import.meta.url);
const HOST = "http://stills.local/";

// light, camera, width, height, density, and what the town does
const STILLS = {
  "dusk-phone": ["dusk", "tall", 480, 780, 1.5, "quiet"],
  "dusk-tall": ["dusk", "tall", 1000, 950, 1.1, "quiet"],
  "dusk-wide": ["dusk", "wide", 1920, 900, 1, "quiet"],
  "layers-tall": ["layers", "tall", 640, 640, 1.6, "takeApart"],
  "night-tall": ["night", "tall", 960, 420, 1.2, "quiet"],
  "night-wide": ["night", "wide", 1920, 860, 1, "quiet"],
  "dawn-tall": ["dawn", "tall", 780, 740, 1.2, "rest"],
  "dawn-wide": ["dawn", "wide", 1920, 640, 1, "rest"],
  platform: [
    "dusk",
    "wide",
    960,
    600,
    1.25,
    "quiet",
    {
      at: [15, 1, -5],
      yaw: -0.12,
      pitch: 0.5,
      distance: 62,
      lens: 0.36,
      shift: [0, 0],
    },
  ],
  agent: [
    "night",
    "wide",
    960,
    600,
    1.25,
    "quiet",
    {
      at: [-19.5, 0, 11],
      yaw: 0.35,
      pitch: 0.42,
      distance: 52,
      lens: 0.36,
      shift: [0, 0.05],
    },
  ],
};

const page = (still) => `<!doctype html>
<style>body { margin: 0; background: #10112e } .stage, canvas { display: block; width: 100vw; height: 100vh }</style>
<div class="stage"></div>
<script type="module">
  import { CAMERAS, createCity } from "./js/city.js";
  const [light, camera, , , , order, own] = ${JSON.stringify(still)};
  CAMERAS[light].wide = CAMERAS[light].tall = own ?? CAMERAS[light][camera];
  const start = (director) => {
    director[order]();
    if (light === "layers") director.spread(1);
  };
  await createCity(document.createElement("canvas"), {
    still: matchMedia("(prefers-reduced-motion: reduce)"),
    stages: [{ element: document.querySelector(".stage"), light, labels: [], start }],
    onEvent() {},
  });
</script>`;

const browser = await chromium.launch({
  args: [
    "--use-gl=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
  ],
});
await mkdir(new URL("images/city/", root), { recursive: true });
for (const [name, still] of Object.entries(STILLS)) {
  const [, , width, height, density] = still;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: density,
    reducedMotion: "reduce",
  });
  const tab = await context.newPage();
  tab.on("pageerror", (error) => console.error(name, error.message));
  await tab.route("**/*", async (route) => {
    const path = new URL(route.request().url()).pathname.slice(1);
    if (!path)
      return route.fulfill({ contentType: "text/html", body: page(still) });
    const body = await readFile(new URL(path, root)).catch(() => null);
    return body
      ? route.fulfill({ contentType: "text/javascript", body })
      : route.abort();
  });
  await tab.goto(HOST);
  await tab.waitForSelector(".stage[data-live]");
  await tab.waitForTimeout(500);
  const shot = (await tab.screenshot()).toString("base64");
  // The browser is also the image converter.
  const webp = await tab.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), {
      width: image.width,
      height: image.height,
    });
    canvas.getContext("2d").drawImage(image, 0, 0);
    return canvas.toDataURL("image/webp", 0.72).split(",")[1];
  }, shot);
  const data = Buffer.from(webp, "base64");
  await writeFile(new URL(`images/city/${name}.webp`, root), data);
  console.log(name, Math.round(data.length / 1024), "kB");
  await context.close();
}
await browser.close();
