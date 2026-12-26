import assert from "node:assert/strict";
import { test } from "node:test";
import { analyse } from "../src/sections.js";

// A real document's live text and heading levels, with the figure Google Docs gave when the text
// beneath each heading was selected. A section also includes its own heading, given separately here.
// Recorded 25 December 2026. "#" is how a footnote reference appears.
test("every section matches Google's own count", () => {
  const text =
    "Opening words before any heading.\nAlpha\nOne two three four five.\nBeta\nSix seven eight.\nGamma\n" +
    "Nine ten.\nTwin\nFirst twin body.\nTwin\nSecond twin body here.\nTwin ZEBRA#\n\nDeep four\nDeep five\n" +
    "Deep six\nWord\n\u0010\u0012\u001Ccell one\n\u001Ccell two\n\u0011Omega\n" +
    "Closing well-known text \u2014 it\u2019s 3.14 and/or done.\n\u00A0\nLeft\tright";
  const levels = "01030203030234560001000";
  const lines = text.split("\n");
  assert.equal(lines.length, levels.length);

  const result = analyse(lines.map((line, i) => ({ text: line, level: Number(levels[i]) })));
  assert.equal(result.headingZero, 5);
  const beneath = [34, 3, 11, 3, 4, 11, 9, 7, 5, 12];
  const headings = [1, 1, 1, 1, 1, 2, 2, 2, 2, 1];
  assert.deepEqual(result.headings.map(({ count }) => count), beneath.map((count, i) => count + headings[i]));
});
