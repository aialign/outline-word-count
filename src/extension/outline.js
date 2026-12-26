// Reads Google Docs' outline and adds counts to it: one for each heading, and the total for the current tab.
//
// The counts are drawn by CSS from an attribute (see display.css). Nothing is inserted into Google's
// outline, so its entries still work as before and a count can never appear twice.

import { compareOutline } from "../matching.js";
import { outlineSuffix } from "../wording.js";

const ATTRIBUTE = "data-outline-word-count";
const TITLE = ".navigation-item-content";

/** Google keeps an entry in the page for every document tab. This is the current one. */
function currentTab() {
  const tab = new URLSearchParams(location.search).get("tab") ?? "t.0";
  return document.getElementById(`chapter-container-${tab === "t.0" ? "" : tab}`);
}

/** The current tab's name. Subtabs are nested inside the entry, so only its own row is searched. */
const tabLabel = () =>
  currentTab()?.querySelector(":scope > .chapter-item > .chapter-item-label-and-buttons-container .chapter-label-container");

/** The current tab's outline, folded or not. */
function currentList() {
  const container = currentTab();
  if (container) return container.querySelector(":scope > .chapter-item .navigation-item-list");
  const lists = document.querySelectorAll(".navigation-item-list");
  return lists.length === 1 ? lists[0] : null;
}

const titles = () => {
  const list = currentList();
  return list && [...list.querySelectorAll(TITLE)];
};

const describe = (title) => ({
  text: title.textContent,
  level: Number(title.className.match(/navigation-item-level-(\d)/)?.[1] ?? 0),
});

export function readOutline() {
  return titles()?.map(describe) ?? null;
}

export function drawOutline(state) {
  const labels = new Map();
  const tab = state && tabLabel();
  if (tab) labels.set(tab, outlineSuffix(state.analysis.total));
  const elements = (state && titles()) ?? [];
  if (elements.length > 0) {
    const counts = new Map(state.analysis.headings.map(({ paragraph, count }) => [paragraph, count]));
    compareOutline(elements.map(describe), state.paragraphs).matches.forEach((paragraph, i) => {
      if (counts.has(paragraph)) labels.set(elements[i].parentElement, outlineSuffix(counts.get(paragraph)));
    });
  }
  for (const old of document.querySelectorAll(`[${ATTRIBUTE}]`)) {
    if (!labels.has(old)) old.removeAttribute(ATTRIBUTE);
  }
  for (const [element, label] of labels) {
    if (element.getAttribute(ATTRIBUTE) !== label) element.setAttribute(ATTRIBUTE, label);
  }
}

/** Calls back when the outline's entries change. Runs before the browser paints, so counts do not flicker. */
export function watchOutline(redraw, changed) {
  let watched = null;
  let last = "";
  const signature = () => JSON.stringify(readOutline());
  const observer = new MutationObserver(() => {
    redraw();
    const next = signature();
    if (next === last) return;
    last = next;
    changed();
  });
  const attach = () => {
    const outline = document.querySelector(".left-sidebar-container") ?? document.querySelector(".navigation-widget");
    if (!outline || outline === watched) return;
    observer.disconnect();
    watched = outline;
    last = signature();
    observer.observe(outline, { subtree: true, childList: true, characterData: true });
    redraw();
    changed();
  };
  attach();
  setInterval(attach, 1000);
}
