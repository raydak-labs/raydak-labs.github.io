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
// On a phone the header button stays away while the page itself shows the same button.
const inView = new Set();
const sameButton = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries)
    inView[isIntersecting ? "add" : "delete"](target);
  header.toggleAttribute("data-quiet", inView.size > 0);
});
for (const button of $$(".hero .btn-light, .contact form"))
  sameButton.observe(button);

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
    ask.dataset.given = "";
    status.tabIndex = -1; // the button goes away, so the focus needs a new place
    status.focus();
    event.target.remove();
  });
}

// Harness: every part that is switched off shows what goes wrong without it.
const harness = $(".harness");
if (harness) {
  const card = harness.querySelector(".outcome");
  const status = card.querySelector("p");
  const reset = card.querySelector("button");
  const inputs = [...harness.querySelectorAll("input")];
  const TOOLS = 1; // without tools nothing else can happen, so that comes first

  const describe = (off, latest) => {
    if (!off.length) return status.dataset;
    if (off.length === inputs.length) {
      const [title, text] = card.dataset.none.split("|");
      return { title, text };
    }
    const names = off.map((input) => input.dataset.name);
    const list = [names.slice(0, -1).join(", "), names.at(-1)]
      .filter(Boolean)
      .join(` ${card.dataset.and} `);
    const cause = [inputs[TOOLS], latest, off.at(-1)].find((input) =>
      off.includes(input),
    );
    return {
      title:
        (off.length === 1 && off[0].dataset.title) ||
        `${card.dataset.without} ${list}.`,
      text: cause.dataset.text,
    };
  };
  const update = (latest) => {
    const off = inputs.filter((input) => !input.checked);
    const { title, text } = describe(off, latest);
    status.querySelector("b").textContent = title;
    status.querySelector("span").textContent = text;
    status.toggleAttribute("data-broken", off.length > 0);
    reset.hidden = !off.length;
    harness.querySelectorAll(".houses g").forEach((house, i) => {
      house.toggleAttribute("data-off", !inputs[i].checked);
    });
    harness.querySelectorAll(".outcome li").forEach((step, i) => {
      const { needs = i } = step.dataset;
      step.toggleAttribute(
        "data-off",
        !inputs[i].checked || !inputs[needs].checked,
      );
    });
  };
  harness.addEventListener("change", ({ target }) => update(target));
  reset.addEventListener("click", () => {
    for (const input of inputs) input.checked = true;
    update();
    inputs[0].focus({ preventScroll: true }); // the button goes away
  });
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
