// Decides when the counts can be trusted, and when Google's export must be fetched again. No browser code.
//
// The live text is always current but has no heading levels. The export has levels but lags a second
// or so behind. The outline is current but incomplete. A count is shown only when they agree.

import { chipCount } from "./chips.js";
import { applyStyles, bodyLines, compareOutline, paragraphAt } from "./matching.js";
import { analyse } from "./sections.js";

const RETRY_DELAYS = [700, 700, 700, 1000, 1500, 3000, 6000, 15000, 30000, 60000];
const STALE_LIMIT = 3500; // Unconfirmed counts are removed after this long.
const SETTLE_TIME = 2500; // An export fetched this long after the last change is taken at its word.
const SAVE_TIME = 6000; // Google saves a change within this long of its being made.
const CHIP_QUIET = 6000; // A chip can change without the text changing, so re-check this long after a save.
const AUDIT_QUIET = 5000; // Wait for a pause this long before a routine re-check...
const AUDIT_INTERVAL = 60000; // ...and do not re-check more often than this.

/**
 * @param {object} io
 * @param {(tab: string) => Promise<Array<{ text: string, level: number, title: boolean }>>} io.fetchExport
 * @param {() => Array<{ text: string, level: number }> | null} io.readOutline  null if there is no outline to read
 * @param {(state: { analysis: object, paragraphs: object[] } | null, caret: number) => void} io.render
 * @param {{ now: () => number, setTimeout: Function, clearTimeout: Function }} io.clock
 */
export function createTracker({ fetchExport, readOutline, render, clock }) {
  let tab = null;
  let text = null;
  let version = -1;
  let lines = [];
  let known = null; // Paragraphs with confirmed styles, for the text they were confirmed against.
  let shown = null;
  let caret = -1;
  let removed = new Set(); // Headings confirmed to be absent from the outline.
  let changedAt = -Infinity;
  let fetchedAt = -Infinity;
  let fetching = false;
  let attempts = 0;
  let generation = 0; // Increases when the tab changes, so that late replies are dropped.
  const timers = {};

  const later = (name, delay, action) => {
    clock.clearTimeout(timers[name]);
    timers[name] = clock.setTimeout(() => {
      delete timers[name];
      action();
    }, delay);
  };
  const cancel = (name) => {
    clock.clearTimeout(timers[name]);
    delete timers[name];
  };

  const draw = () => render(shown, caret);

  function clear() {
    shown = null;
    draw();
  }

  function accept(paragraphs) {
    known = paragraphs;
    shown = { paragraphs, analysis: analyse(paragraphs) };
    attempts = 0;
    cancel("retry");
    cancel("stale");
    draw();
  }

  function doubt() {
    if (!timers.stale && shown) {
      timers.stale = clock.setTimeout(() => {
        delete timers.stale;
        clear();
      }, STALE_LIMIT);
    }
    if (!timers.retry && !fetching) fetchNow();
  }

  function evaluate() {
    if (text === null) return;
    const paragraphs = known && applyStyles(known, lines);
    if (paragraphs) {
      const outline = readOutline();
      const result = outline && compareOutline(outline, paragraphs);
      if (!result || (result.agrees && result.missing.every((key) => removed.has(key)))) {
        accept(paragraphs);
        scheduleAudit();
        return;
      }
    }
    doubt();
  }

  function scheduleAudit() {
    if (changedAt <= fetchedAt) return;
    const now = clock.now();
    later("audit", Math.max(changedAt + AUDIT_QUIET, fetchedAt + AUDIT_INTERVAL) - now, fetchNow);
  }

  async function fetchNow() {
    if (fetching || text === null) return;
    fetching = true;
    cancel("audit");
    const mine = generation;
    const startedAt = clock.now();
    let blocks = null;
    try {
      blocks = await fetchExport(tab);
    } catch {
      // Offline, or the owner does not allow downloads. Treated like any other unconfirmed count.
    }
    fetching = false;
    if (mine !== generation) {
      doubt();
      return;
    }
    if (blocks && confirm(blocks, startedAt)) {
      fetchedAt = startedAt;
      scheduleAudit();
      return;
    }
    const delay = RETRY_DELAYS[Math.min(attempts, RETRY_DELAYS.length - 1)];
    attempts += 1;
    later("retry", delay, fetchNow);
    doubt();
  }

  function confirm(blocks, startedAt) {
    const paragraphs = applyStyles(blocks, lines);
    if (!paragraphs) return false;
    const outline = readOutline();
    const settled = startedAt - changedAt >= SETTLE_TIME;
    if (outline) {
      const result = compareOutline(outline, paragraphs);
      if (!result.agrees) return false;
      // A heading that has just left the outline may be one the export has not caught up with.
      if (!settled && !result.missing.every((key) => removed.has(key))) return false;
      removed = new Set(result.missing);
    } else if (!settled) {
      return false;
    }
    accept(paragraphs);
    return true;
  }

  return {
    /** New text, after a pause in typing. `offset` is the insertion point, or null if there is none. */
    onText(next) {
      if (next.tab !== tab) this.onTab(next.tab);
      const changed = next.text !== text;
      if (changed && text !== null) {
        changedAt = clock.now();
        attempts = 0;
      }
      ({ text, version } = next);
      if (changed) lines = bodyLines(text);
      caret = paragraphAt(text, next.offset);
      if (changed || !shown) evaluate();
      else draw();
    },

    /** The insertion point moved. Ignored if it belongs to text not yet received. */
    onCaret(next) {
      if (next.tab !== tab || next.version !== version || text === null) return;
      const moved = paragraphAt(text, next.offset);
      if (moved === caret) return;
      caret = moved;
      // While counts are in doubt, paragraph numbers may no longer match them.
      if (!shown || shown.paragraphs.length === lines.length || caret < 0) draw();
    },

    /** Google redrew its outline. */
    onOutline() {
      if (text === null) return;
      changedAt = clock.now();
      attempts = 0;
      evaluate();
    },

    /** Something was saved, but neither the text nor the outline changed: perhaps a paragraph's style. */
    onFormatting() {
      // Usually this is only the saving of a change that is already being dealt with.
      if (text === null) return;
      if (clock.now() - changedAt < SAVE_TIME) {
        if (lines.some((line) => chipCount(line) > 0)) later("chips", CHIP_QUIET, fetchNow);
        return;
      }
      changedAt = clock.now();
      attempts = 0;
      later("retry", SETTLE_TIME, fetchNow);
    },

    /** Another document tab was opened. */
    onTab(next) {
      generation += 1;
      tab = next;
      text = null;
      version = -1;
      known = null;
      caret = -1;
      removed = new Set();
      changedAt = -Infinity;
      fetchedAt = -Infinity;
      attempts = 0;
      Object.keys(timers).forEach(cancel);
      clear();
    },

    /** The text can no longer be read. */
    onLost() {
      this.onTab(null);
    },
  };
}
