import { createSmoke } from "./smoke.js";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

// Menu: a native popover on small screens. Close it once a link was followed.
const menu = $("#menu");
menu.addEventListener("click", (event) => {
  if (event.target.closest("a") && menu.matches(":popover-open"))
    menu.hidePopover();
});

// Header: transparent on top of the page, then dark or light like the ground below it.
const header = $(".site-header");
const skies = $$(".evening");
const nights = [...skies, ...$$(".night"), $(".site-footer")];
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
// On a phone the header button waits until the same button in the hero is gone.
const heroButton = $(".hero .btn-light");
if (heroButton) {
  new IntersectionObserver(([entry]) => {
    header.toggleAttribute("data-quiet", entry.isIntersecting);
  }).observe(heroButton);
}
addEventListener("scroll", paintHeader, { passive: true });
paintHeader();

// Sample runs: tabs with arrow keys, and an approval that can be given.
const tabs = $$("[role=tab]");
const openTab = (tab) => {
  for (const other of tabs) {
    const on = other === tab;
    other.setAttribute("aria-selected", on);
    other.tabIndex = on ? 0 : -1;
    const panel = document.getElementById(other.getAttribute("aria-controls"));
    panel.hidden = !on;
    panel.toggleAttribute("data-play", on);
  }
};
tabs.forEach((tab, i) => {
  tab.addEventListener("click", () => openTab(tab));
  tab.addEventListener("keydown", (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[
      event.key
    ];
    if (!step) return;
    event.preventDefault();
    const next = tabs[(i + step + tabs.length) % tabs.length];
    next.focus();
    openTab(next);
  });
});
for (const ask of $$(".ask")) {
  ask.querySelector("button").addEventListener("click", (event) => {
    const status = ask.querySelector("span");
    status.textContent = ask.dataset.done;
    status.tabIndex = -1; // the button goes away, so the focus needs a new place
    status.focus();
    event.target.remove();
  });
}

// Harness: every part that is switched off shows what goes wrong without it.
const harness = $(".harness");
harness?.addEventListener("change", ({ target }) => {
  const outcome = harness.querySelector(".outcome p");
  const inputs = [...harness.querySelectorAll("input")];
  const off = inputs.filter((input) => !input.checked);
  const shown = off.includes(target) ? target : off.at(-1);
  const { title, text } = (shown || outcome).dataset;
  outcome.querySelector("b").textContent = title;
  outcome.querySelector("span").textContent = text;
  outcome.toggleAttribute("data-broken", Boolean(shown));
  for (const row of [".outcome li", ".houses g"]) {
    harness.querySelectorAll(row).forEach((part, i) => {
      part.toggleAttribute("data-off", !inputs[i].checked);
    });
  }
});

// Contact: browsers encode spaces in mailto forms as "+", which mail apps show literally.
$(".contact form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  const { subject, body } = form.elements;
  location.href = `${form.action}?subject=${encodeURIComponent(subject.value)}&body=${encodeURIComponent(body.value)}`;
  const hint = form.querySelector("small");
  hint.textContent = hint.dataset.fallback;
});

const copy = $("[data-copy]");
if (copy && navigator.clipboard) {
  copy.hidden = false;
  copy.addEventListener("click", async () => {
    await navigator.clipboard.writeText(copy.dataset.copy);
    copy.textContent = copy.dataset.done;
  });
}

// Smoke: starts with the first pointer movement, so it costs nothing while the page loads.
const canvas = $("#smoke");
if (canvas && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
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
  addEventListener("pointermove", () => createSmoke(canvas, { tint, sky }), {
    once: true,
    passive: true,
  });
}
