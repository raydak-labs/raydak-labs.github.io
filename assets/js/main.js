import { createSmoke } from "./smoke.js";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

// Header: transparent on top of the page, then dark or light like the ground below it.
const header = $(".site-header");
const skies = $$(".evening");
const nights = $$(".evening, .morning, .night, .hero, .site-footer");
const paintHeader = () => {
  const line = header.offsetHeight / 2;
  const night = nights.some((el) => {
    const { top, bottom } = el.getBoundingClientRect();
    return top <= line && bottom > line;
  });
  header.toggleAttribute("data-solid", !night);
  header.toggleAttribute("data-night", night && scrollY > 40);
};
header.dataset.live = "";
// The button in the header keeps quiet while the opening picture shows the same one.
const opening = $(".hero .btn-lamp");
if (opening)
  new IntersectionObserver(
    ([{ isIntersecting }]) =>
      header.toggleAttribute("data-quiet", isIntersecting),
    { rootMargin: "-68px 0px 0px" },
  ).observe(opening);

// Page not found: GitHub Pages always answers with the German page. English addresses and
// browsers that prefer no German get the English one.
if ($(".notfound") && document.documentElement.lang === "de") {
  const english =
    location.pathname.startsWith("/en/") ||
    !navigator.languages.some((language) => language.startsWith("de"));
  if (english) location.replace("/en/404.html");
}
addEventListener("scroll", paintHeader, { passive: true });
paintHeader();

// The town: comes after everything else, so that the page itself is there first.
const stages = $$(".stage");
if (stages.length) {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const request = $(".request");
  const status = request.querySelector("[role=status]");
  const buttons = {
    ask: request.querySelector("[data-approve]"),
    done: request.querySelector("[data-fail]"),
  };
  let phase = "ask";
  let back = 0;
  // Say what is going on, and offer the button that fits.
  const say = (name, values = {}) => {
    status.textContent = request.dataset[name].replace(
      /{(\w+)}/g,
      (_, key) => values[key],
    );
    for (const [key, button] of Object.entries(buttons))
      button.hidden = key !== name;
  };
  const onEvent = (name, values) => {
    if (name === "block") return say("running", values);
    if (name === "outage" || name === "healed") {
      say(name);
      clearTimeout(back);
      if (name === "healed" && phase !== "running")
        back = setTimeout(() => say(phase), 6000);
      return;
    }
    phase = name;
    if (name !== "running") say(name);
  };

  // Harness: one job, with everything or with one part missing
  const outcome = $(".outcome");
  const choice = () => $(".lab input:checked");
  const showOutcome = () => {
    const { value, dataset } = choice();
    outcome.querySelector("h3").textContent =
      choice().nextElementSibling.textContent;
    outcome.querySelector("p").textContent = dataset.text;
    outcome.querySelector("small").textContent = dataset.note;
    outcome.toggleAttribute("data-broken", value !== "all");
  };
  if (choice().value !== "all") showOutcome();

  const start = {
    dusk(director) {
      phase = "rehearse";
      say(phase);
      director.opening();
    },
    night: (director) => director.job(choice().value),
    layers: (director) => director.takeApart(),
    dawn: (director) => director.rest(),
  };

  const load = async () => {
    const { createCity } = await import($("main").dataset.city);
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    const city = await createCity(canvas, {
      still,
      onEvent,
      stages: stages.map((element) => ({
        element,
        light: element.dataset.light,
        labels: [...element.querySelectorAll(".sign")],
        start: start[element.dataset.light],
      })),
    });
    if (!city) return;

    // The button goes away, so the focus needs a new place.
    const press = (button, action) =>
      button.addEventListener("click", () => {
        status.tabIndex = -1;
        status.focus({ preventScroll: true });
        action();
      });
    press(buttons.ask, () => city.approve());
    press(buttons.done, () => city.fail());
    $(".lab").addEventListener("change", () => city.job(choice().value));

    // The platform opens on the way in, and the layer in the middle of the window lights up.
    const model = $(".stage-layers");
    const layers = $$(".layers li");
    let lit = -1;
    const follow = () => {
      const { top, bottom } = model.getBoundingClientRect();
      if (bottom < 0 || top > innerHeight) return;
      city.spread(Math.min(1, Math.max(0, 1.25 - top / innerHeight / 0.6)));
      const line = innerHeight * (innerWidth < 960 ? 0.68 : 0.55);
      const next = layers.findLastIndex(
        (layer, i) => i === 0 || layer.getBoundingClientRect().top < line,
      );
      if (next === lit) return;
      lit = next;
      layers.forEach((layer, i) => layer.toggleAttribute("data-on", i === lit));
      city.light(lit);
    };
    addEventListener("scroll", follow, { passive: true });
    follow();
  };
  $(".lab").addEventListener("change", showOutcome);
  // Where the processor would have to draw everything, the still images stay until somebody does something.
  const hasCard = () => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "";
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return gl && !/swiftshader|llvmpipe|software|basic render/i.test(name);
  };
  const signs = ["pointermove", "pointerdown", "wheel", "scroll", "keydown"];
  const once = () => {
    for (const sign of signs) removeEventListener(sign, once);
    load().catch((error) => console.warn(error));
  };
  const begin = () => {
    if (hasCard()) return once();
    for (const sign of signs) addEventListener(sign, once, { passive: true });
  };
  const idle = window.requestIdleCallback ?? ((run) => setTimeout(run, 200));
  const wait = () => idle(begin, { timeout: 1500 });
  if (document.readyState === "complete") wait();
  else addEventListener("load", wait);
}

// Contact: browsers encode spaces in mailto forms as "+", which mail apps show literally.
$(".contact form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  const { subject, body } = form.elements;
  location.href = `${form.action}?subject=${encodeURIComponent(subject.value)}&body=${encodeURIComponent(body.value)}`;
  const hint = form.querySelector("small");
  hint.textContent = hint.dataset.fallback;
  form.querySelector(".copy").hidden = !navigator.clipboard || !body.value;
});

// Copy buttons take a fixed text, or what stands in the field they name.
for (const copy of $$("[data-copy]")) {
  const { copy: source, done } = copy.dataset;
  const field = document.getElementById(source);
  const label = copy.textContent;
  copy.hidden = Boolean(field) || !navigator.clipboard;
  copy.addEventListener("click", async () => {
    await navigator.clipboard.writeText(field ? field.value : source);
    copy.textContent = done;
    setTimeout(() => (copy.textContent = label), 2500);
  });
}

// Smoke: starts with the first pointer movement, so it costs nothing while the page loads.
const canvas = $("#smoke");
if (canvas) {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const tint = () => (dark.matches ? [0.72, 0.73, 1] : [0.34, 0.36, 0.9]);
  const sky = () => {
    const edges = skies.map((el) => el.getBoundingClientRect());
    const end = document.body.scrollHeight;
    return [
      edges[0].bottom + scrollY,
      edges.length > 1 ? edges.at(-1).top + scrollY : end,
    ];
  };
  const start = () => {
    if (still.matches) return;
    removeEventListener("pointermove", start);
    createSmoke(canvas, { tint, sky, still });
  };
  addEventListener("pointermove", start, { passive: true });
}
