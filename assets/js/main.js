import { createFog } from "./fog.js";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

// Menu: a native popover on small screens. Close it once a link was followed.
const menu = $("#menu");
menu.addEventListener("click", (event) => event.target.closest("a") && menu.matches(":popover-open") && menu.hidePopover());

// Header: transparent over the hero, then in the colours of the section below it.
const header = $(".site-header");
const zones = $$("[data-tone]");
const paintHeader = () => {
  const line = header.offsetHeight / 2;
  header.toggleAttribute("data-solid", scrollY > 24);
  const zone = zones.find((el) => {
    const { top, bottom } = el.getBoundingClientRect();
    return top <= line && bottom > line;
  });
  header.dataset.tone = zone ? zone.dataset.tone : "night";
};
addEventListener("scroll", paintHeader, { passive: true });
paintHeader();

// Night shift: tabs with arrow keys.
const tabs = $$("[role=tab]");
const openTab = (tab) => {
  for (const other of tabs) {
    const on = other === tab;
    other.setAttribute("aria-selected", on);
    other.tabIndex = on ? 0 : -1;
    const panel = document.getElementById(other.getAttribute("aria-controls"));
    panel.hidden = !on;
    panel.classList.toggle("play", on);
  }
};
tabs.forEach((tab, i) => {
  tab.addEventListener("click", () => openTab(tab));
  tab.addEventListener("keydown", (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = tabs[(i + step + tabs.length) % tabs.length];
    next.focus();
    openTab(next);
  });
});

// Harness: every part that is switched off shows what goes wrong without it.
let fog = null;
const harness = $(".harness");
if (harness) {
  const parts = [...harness.querySelectorAll("input")];
  const outcome = harness.querySelector(".outcome");
  const dial = harness.querySelector(".dial");
  harness.addEventListener("change", ({ target }) => {
    const off = parts.filter((part) => !part.checked);
    const shown = off.includes(target) ? target : off.at(-1);
    outcome.firstElementChild.textContent = (shown || outcome).dataset.title;
    outcome.lastElementChild.textContent = shown ? shown.dataset.fail : outcome.dataset.text;
    harness.toggleAttribute("data-broken", Boolean(shown));
    const segment = dial.querySelector(`[data-part="${target.dataset.part}"]`);
    segment.toggleAttribute("data-off", !target.checked);
    if (fog && !target.checked) {
      const box = segment.getBoundingClientRect();
      fog.puff((box.left + box.width / 2) / innerWidth, 1 - (box.top + box.height / 2) / innerHeight);
    }
  });
}

// Contact: browsers encode spaces in mailto forms as "+", which mail apps show literally.
$(".contact form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  const label = form.querySelector("label").textContent;
  const body = `${label}: ${form.body.value}`;
  location.href = `${form.action}?subject=${encodeURIComponent(form.subject.value)}&body=${encodeURIComponent(form.body.value ? body : "")}`;
});

// Fog: decoration, so it waits until the page is loaded and the browser has nothing better to do.
const canvas = $("#fog");
if (canvas) {
  const scenes = $$("[data-fog]");
  const valleys = $$("[data-valley]");
  let stops = [];
  let basins = [];
  const measure = () => {
    stops = scenes.map((el) => ({ top: el.offsetTop, color: el.dataset.fog.split(" ").map(Number) }));
    basins = valleys.map((el) => el.offsetTop + el.offsetHeight * 0.76);
  };
  const color = (y, height) => {
    const middle = y + height / 2;
    let result = stops[0].color;
    for (const { top, color: next } of stops) {
      const t = Math.min(1, Math.max(0, (middle - top) / 260));
      result = result.map((value, i) => value + (next[i] - value) * t);
    }
    return result;
  };
  // The fog lies in whichever valley is closest to the screen.
  const band = (y, height) => {
    const spots = basins.map((bottom) => 1 - (bottom - y) / height);
    const nearest = spots.reduce((a, b) => (Math.abs(a - 0.3) < Math.abs(b - 0.3) ? a : b));
    return [nearest, 0.14, 1.15];
  };
  const start = async () => {
    measure();
    new ResizeObserver(measure).observe(document.body);
    fog = await createFog(canvas, { color, band });
    if (fog) canvas.dataset.ready = "";
  };
  const idle = window.requestIdleCallback || ((callback) => setTimeout(callback, 200));
  const whenLoaded = () => idle(start, { timeout: 3000 });
  if (document.readyState === "complete") whenLoaded();
  else addEventListener("load", whenLoaded, { once: true });
}
