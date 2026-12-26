import assert from "node:assert/strict";
import { test } from "node:test";
import { pillCounts } from "../src/sections.js";
import { createTracker } from "../src/tracker.js";

// A stand-in for Google Docs: live text and outline at once, an export that lags, and a clock we control.
function simulate(paragraphs, { lag = 1500, hidden = [], refuse = false, outline = true } = {}) {
  let now = 0;
  let timers = [];
  const history = [{ at: -Infinity, paragraphs }];
  const sim = { fetches: 0, frames: [], refuse, hidden, version: 0, tab: "t.0", caret: 1 };
  const current = () => history.at(-1).paragraphs;

  const clock = {
    now: () => now,
    setTimeout: (action, delay) => {
      const timer = { at: now + Math.max(0, delay), action };
      timers.push(timer);
      return timer;
    },
    clearTimeout: (timer) => (timers = timers.filter((other) => other !== timer)),
  };
  sim.wait = async (ms) => {
    const end = now + ms;
    for (;;) {
      for (let i = 0; i < 10; i += 1) await null;
      const next = timers.filter((timer) => timer.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      clock.clearTimeout(next);
      now = next.at;
      next.action();
    }
    now = end;
  };

  sim.tracker = createTracker({
    clock,
    fetchExport: async () => {
      sim.fetches += 1;
      const seen = history.findLast((entry) => entry.at + lag <= now || entry.at === -Infinity).paragraphs;
      await new Promise((done) => clock.setTimeout(done, 300));
      if (sim.refuse) throw new Error("refused");
      return seen.map(({ text, level, shows }) => ({ title: false, level, text: shows ?? text }));
    },
    readOutline: () =>
      outline
        ? current().filter((x) => x.level && x.text && !sim.hidden.includes(x.text)).map(({ text, level }) => ({ text, level }))
        : null,
    render: (state, caret) => {
      const pill = state && caret >= 0 ? pillCounts(state.analysis, caret).join(">") : null;
      const counts = state && Object.fromEntries(state.analysis.headings.map((x) => [x.text, x.count]));
      sim.frames.push({ at: now, pill, counts });
    },
  });
  sim.send = () => {
    sim.version += 1;
    const text = `\u0003${current().map((x) => x.text).join("\n")}\n`;
    const offset = 1 + current().slice(0, sim.caret).reduce((n, x) => n + x.text.length + 1, 0);
    sim.tracker.onText({ tab: sim.tab, version: sim.version, text, offset });
  };
  sim.edit = (next, { outlineChanged = false } = {}) => {
    history.push({ at: now, paragraphs: next });
    if (outlineChanged) sim.tracker.onOutline();
    sim.send();
  };
  sim.now = () => sim.frames.at(-1);
  return sim;
}

const h = (level, text) => ({ level, text });
const p = (text) => ({ level: 0, text });
const DOC = [h(1, "One"), p("a b c"), h(2, "Sub"), p("d e"), h(1, "Two"), p("f")];

async function opened(options) {
  const sim = simulate(DOC, options);
  sim.send();
  await sim.wait(1000);
  assert.deepEqual(sim.now().counts, { One: 7, Sub: 3, Two: 2 });
  return sim;
}

test("counts appear after opening, with one fetch", async () => {
  const sim = await opened();
  assert.equal(sim.now().pill, "7>9");
  await sim.wait(120000);
  assert.equal(sim.fetches, 1);
});

test("typing is counted at once, without a fetch", async () => {
  const sim = await opened();
  const next = DOC.with(1, p("a b c more words"));
  sim.edit(next);
  assert.equal(sim.now().counts.One, 9);
  assert.equal(sim.fetches, 1);
  sim.edit(next.toSpliced(2, 0, p("another paragraph")));
  assert.equal(sim.now().counts.One, 11);
  assert.equal(sim.fetches, 1);
});

test("a new heading is counted once the export has caught up, never with the old levels", async () => {
  const sim = await opened();
  const start = sim.frames.length;
  sim.edit(DOC.with(3, h(1, "d e")), { outlineChanged: true });
  await sim.wait(6000);
  assert.deepEqual(sim.now().counts, { One: 5, Sub: 1, "d e": 2, Two: 2 });
  for (const frame of sim.frames.slice(start)) {
    if (frame.counts && !("d e" in frame.counts)) assert.equal(frame.counts.One, 7);
  }
});

test("a heading's level changes", async () => {
  const sim = await opened();
  sim.edit(DOC.with(2, h(1, "Sub")), { outlineChanged: true });
  await sim.wait(3000);
  assert.deepEqual(sim.now().counts, { One: 4, Sub: 3, Two: 2 });
});

test("a heading made into normal text is not mistaken for one removed from the outline", async () => {
  const sim = await opened();
  sim.edit(DOC.with(2, p("Sub")), { outlineChanged: true });
  await sim.wait(8000);
  assert.deepEqual(sim.now().counts, { One: 7, Two: 2 });
});

test("Google saving a change does not postpone its confirmation", async () => {
  const sim = await opened();
  const start = sim.frames.length;
  sim.edit(DOC.with(2, p("Sub")), { outlineChanged: true });
  for (let i = 0; i < 6; i += 1) {
    await sim.wait(500);
    sim.tracker.onFormatting();
  }
  assert.deepEqual(sim.now().counts, { One: 7, Two: 2 });
  assert.ok(sim.frames.slice(start).every((frame) => frame.counts !== null), "counts never disappear");
});

test("removing a heading from the outline does not make the counts disappear", async () => {
  const sim = await opened();
  const start = sim.frames.length;
  sim.hidden = ["Sub"];
  sim.tracker.onOutline();
  await sim.wait(10000);
  assert.ok(sim.frames.slice(start).every((frame) => frame.counts !== null));
});

test("a heading removed from the outline still counts as a section", async () => {
  const sim = await opened();
  sim.hidden = ["Sub"];
  sim.tracker.onOutline();
  await sim.wait(8000);
  assert.deepEqual(sim.now().counts, { One: 7, Sub: 3, Two: 2 });
});

test("a level changed on a heading that is not in the outline", async () => {
  const sim = await opened({ hidden: ["Sub"] });
  sim.edit(DOC.with(2, h(1, "Sub")));
  sim.tracker.onFormatting();
  await sim.wait(6000);
  assert.deepEqual(sim.now().counts, { One: 4, Sub: 3, Two: 2 });
});

test("unconfirmed counts are removed, and return when they can be trusted", async () => {
  const sim = await opened();
  sim.refuse = true;
  sim.edit(DOC.with(3, h(1, "d e")), { outlineChanged: true });
  await sim.wait(3600);
  assert.equal(sim.now().counts, null);
  assert.equal(sim.now().pill, null);
  sim.refuse = false;
  await sim.wait(60000);
  assert.equal(sim.now().counts.One, 5);
});

test("a refused export shows nothing, and is not asked for endlessly", async () => {
  const sim = simulate(DOC, { refuse: true });
  sim.send();
  await sim.wait(600000);
  assert.ok(sim.frames.every((frame) => frame.counts === null));
  assert.ok(sim.fetches < 25, `${sim.fetches} fetches`);
});

test("switching tabs clears everything at once and drops late replies", async () => {
  const sim = simulate(DOC);
  sim.send();
  await sim.wait(100);
  sim.tab = "t.1";
  sim.tracker.onTab("t.1");
  assert.equal(sim.now().counts, null);
  await sim.wait(1000);
  assert.equal(sim.now().counts, null);
  sim.send();
  await sim.wait(2000);
  assert.ok(sim.now().counts);
});

test("the insertion point moves the pill, and leaving the main text hides it", async () => {
  const sim = await opened();
  const text = `\u0003${DOC.map((x) => x.text).join("\n")}\n\u0003note\n`;
  sim.version += 1;
  sim.tracker.onText({ tab: "t.0", version: sim.version, text, offset: 1 });
  const move = (offset) => sim.tracker.onCaret({ tab: "t.0", version: sim.version, offset });
  move(text.indexOf("d e"));
  assert.equal(sim.now().pill, "3>7>9");
  move(text.indexOf("note"));
  assert.equal(sim.now().pill, null);
  move(text.indexOf("Two"));
  assert.equal(sim.now().pill, "2>9");
  move(null);
  assert.equal(sim.now().pill, null);
});

test("no outline to read: the export alone is enough once settled", async () => {
  const sim = await opened({ outline: false });
  sim.edit(DOC.with(1, p("a")));
  await sim.wait(10000);
  assert.equal(sim.now().counts.One, 5);
});

// `shows` is what the export says; the live text has only a placeholder for each chip.
const chip = (text, shows, level = 0) => ({ level, text, shows });
const CHIPS = [h(1, "One"), chip("due \uE909 ok", "due 24 Dec 2026 ok"), h(1, "Two"), chip("\uE909", "Not started"), chip("\uE909", "Done")];

test("smart chips count the words they show", async () => {
  const sim = simulate(CHIPS);
  sim.send();
  await sim.wait(1000);
  assert.deepEqual(sim.now().counts, { One: 6, Two: 4 });
  sim.edit(CHIPS.with(1, chip("due \uE909 ok then", "due 24 Dec 2026 ok then")));
  assert.deepEqual(sim.now().counts, { One: 7, Two: 4 }, "typing beside a chip needs no fetch");
  assert.equal(sim.fetches, 1);
});

test("a new chip is counted once the export has its words, and never guessed", async () => {
  const sim = simulate(DOC);
  sim.send();
  await sim.wait(1000);
  const start = sim.frames.length;
  sim.edit(DOC.with(1, chip("a b c \uE909", "a b c 24 Dec 2026")));
  await sim.wait(4000);
  assert.equal(sim.now().counts.One, 10);
  for (const frame of sim.frames.slice(start)) assert.ok([7, 10].includes(frame.counts?.One));
});

test("a chip's choice changes, which leaves the live text the same", async () => {
  for (const pause of [20000, 0]) {
    const sim = simulate(CHIPS);
    sim.send();
    await sim.wait(1000);
    sim.edit(CHIPS.with(1, chip("due \uE909 ok then", "due 24 Dec 2026 ok then")));
    await sim.wait(pause);
    sim.edit(CHIPS.with(3, chip("\uE909", "Waiting for a reply")).with(1, chip("due \uE909 ok then", "due 24 Dec 2026 ok then")));
    sim.tracker.onFormatting();
    await sim.wait(10000);
    assert.equal(sim.now().counts.Two, 6, `${pause} ms after typing`);
  }
});

test("removing one of several identical chips is confirmed first", async () => {
  const sim = simulate(CHIPS);
  sim.send();
  await sim.wait(1000);
  sim.edit(CHIPS.toSpliced(3, 1));
  await sim.wait(5000);
  assert.equal(sim.now().counts.Two, 2);
  assert.ok(sim.frames.every((frame) => !frame.counts || [4, 2].includes(frame.counts.Two)));
});

test("a chip whose words cannot be found: nothing is shown", async () => {
  const sim = simulate([h(1, "One"), chip("due \uE909", "due")]);
  sim.send();
  await sim.wait(60000);
  assert.ok(sim.frames.every((frame) => frame.counts === null));
});

test("a new document: nothing to count at first, then a total without any headings", async () => {
  const sim = simulate([p("")]);
  sim.caret = 0;
  sim.send();
  await sim.wait(1000);
  sim.edit([p("Once upon a time")]);
  await sim.wait(3000);
  assert.equal(sim.now().pill, "4");
  assert.deepEqual(sim.now().counts, {});
});
