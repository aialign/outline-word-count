import assert from "node:assert/strict";
import { test } from "node:test";
import { fillChips, readChips } from "../src/chips.js";
import { applyStyles, compareOutline } from "../src/matching.js";
import { countWords } from "../src/words.js";

// Recorded in Google Docs on 26 December 2026: an equation, a drop-down and a date.
const LIVE = " bb\u001Ax+y\u001Ecc  dd \uE909 ee \uE909 ff";
const EXPORTED = "\u00A0bb\u0000cc \u00A0dd \u0000Not started\u0000\u00A0ee \u000024 Dec 2026\u0000\u00A0ff";

test("a real paragraph matches Google's count", () => {
  const chips = readChips(LIVE, EXPORTED);
  assert.deepEqual(chips.map((x) => x.trim()), ["Not started", "24 Dec 2026"]);
  assert.equal(countWords(fillChips(LIVE, chips)), 12);

  // Google's figure stayed the same with the spaces around "ee" removed.
  const touching = LIVE.replace(" ee ", "ee");
  assert.equal(countWords(fillChips(touching, readChips(touching, EXPORTED.replace("\u00A0ee ", "ee")))), 12);
});

test("chips at the edges, touching text, and touching each other", () => {
  assert.deepEqual(readChips("\uE909", "Not started"), ["Not started"]);
  assert.deepEqual(readChips("a\uE909b", "a\u0000Not started\u0000b"), ["Not started"]);
  assert.deepEqual(readChips("\uE909\uE909", "Not started\u000024 Dec 2026"), ["Not started", "24 Dec 2026"]);
  assert.equal(readChips("\uE909\uE909", "Not started24 Dec 2026"), null, "no telling where one ends");
});

test("text that does not fit is refused", () => {
  for (const [live, exported] of [["a \uE909 b", "a b"], ["a \uE909 b", "x y b"], ["\uE909", ""], ["a\uE909b\uE909c", "aXc"]]) {
    assert.equal(readChips(live, exported), null, JSON.stringify([live, exported]));
  }
});

test("a long paragraph of chips that does not fit is refused quickly", () => {
  const live = Array(200).fill("\uE909").join(", ") + "!";
  const started = performance.now();
  assert.equal(readChips(live, "a, ".repeat(20000)), null);
  assert.ok(performance.now() - started < 200);
});

test("a heading that contains a chip matches its outline entry", () => {
  const known = [{ text: "Notes 24 Dec 2026", level: 1 }, { text: "aa", level: 0 }];
  const paragraphs = applyStyles(known, ["Notes \uE909", "aa"]);
  assert.equal(paragraphs[0].level, 1);
  assert.deepEqual(compareOutline([{ text: "Notes 24 Dec 2026", level: 0 }], paragraphs).matches, [0]);
});
