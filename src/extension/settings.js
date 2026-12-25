import { browser } from "./browser.js";

const KEY = "display";

export const DISPLAYS = [
  { id: "outline", title: "Show word count in outline" },
  { id: "pill", title: "Show floating count" },
  { id: "both", title: "Show both" },
];
const DEFAULT = "both";

const valid = (value) => (DISPLAYS.some(({ id }) => id === value) ? value : DEFAULT);

export async function getDisplay() {
  return valid((await browser.storage.local.get(KEY))[KEY]);
}

export async function setDisplay(value) {
  await browser.storage.local.set({ [KEY]: valid(value) });
}

export function onDisplayChange(listener) {
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[KEY]) listener(valid(changes[KEY].newValue));
  });
}
