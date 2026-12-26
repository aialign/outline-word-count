// Joins the parts together inside a Google Docs page.
import { documentPath, isBeingCreated } from "../address.js";
import { createTracker } from "../tracker.js";
import { fetchExport } from "./export.js";
import { drawOutline, readOutline, watchOutline } from "./outline.js";
import { drawPill } from "./pill.js";
import { getDisplay, onDisplayChange } from "./settings.js";

const SAVE_PAUSE = 800;
const ADDRESS_POLL = 200;

export async function start() {
  if (!(await documentReady())) return;

  let display = await getDisplay();
  let state = null;
  let caret = -1;

  const showOutline = () => drawOutline(display === "pill" ? null : state);
  const showPill = () => drawPill(display === "outline" ? null : state, caret);

  const tracker = createTracker({
    fetchExport,
    readOutline,
    render(nextState, nextCaret) {
      const changed = nextState !== state;
      state = nextState;
      caret = nextCaret;
      if (changed) showOutline();
      showPill();
    },
    clock: {
      now: () => performance.now(),
      setTimeout: (action, delay) => setTimeout(action, delay),
      clearTimeout: (timer) => clearTimeout(timer),
    },
  });

  onDisplayChange((next) => {
    display = next;
    showOutline();
    showPill();
  });

  const on = (type, listener) =>
    document.addEventListener(`outline-word-count:${type}`, (event) => listener(JSON.parse(event.detail)));
  on("text", (detail) => tracker.onText(detail));
  on("caret", (detail) => tracker.onCaret(detail));
  on("tab", ({ tab }) => tracker.onTab(tab));
  on("lost", () => tracker.onLost());

  watchOutline(showOutline, () => tracker.onOutline());
  watchSaving(() => tracker.onFormatting());

  document.dispatchEvent(new CustomEvent("outline-word-count:hello"));
}

/** Waits for a new document to be given its own address. False if this page is not a document at all. */
async function documentReady() {
  if (!documentPath(location.pathname) && !isBeingCreated(location.pathname)) return false;
  while (!documentPath(location.pathname)) await new Promise((done) => setTimeout(done, ADDRESS_POLL));
  return true;
}

/** Google's "Saving…" badge is the only sign of a change that alters neither the text nor the outline. */
function watchSaving(saved) {
  let timer;
  let watched = null;
  const observer = new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(saved, SAVE_PAUSE);
  });
  const attach = () => {
    const badge = document.querySelector("#docs-save-indicator-badge");
    if (!badge || badge === watched) return;
    observer.disconnect();
    watched = badge;
    observer.observe(badge, { subtree: true, childList: true, characterData: true });
  };
  attach();
  setInterval(attach, 1000);
}
