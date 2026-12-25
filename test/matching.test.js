import assert from "node:assert/strict";
import { test } from "node:test";
import { applyStyles, bodyLines, compareOutline, paragraphAt } from "../src/matching.js";

const p = (text) => ({ text, level: 0 });
const h = (level, text) => ({ text, level });
const title = (text) => ({ text, level: 0, title: true });
const levels = (result) => result && result.map((x) => x.level).join("");
const lines = (known) => known.map((x) => x.text);
const e = (level, text) => ({ level, text });

const DOC = [h(1, "Alpha"), p("one"), h(3, "Twin"), p("two"), h(3, "Twin"), p("three"), p("Twin"), h(1, "Omega"), p("end")];

test("live text is split into the main text only", () => {
  const text = "\u0003One\ntwo\n\u0003 a note\n\u0003Running head\n";
  assert.deepEqual(bodyLines(text), ["One", "two"]);
  assert.equal(paragraphAt(text, 1), 0);
  assert.equal(paragraphAt(text, 4), 0);
  assert.equal(paragraphAt(text, 5), 1);
  assert.equal(paragraphAt(text, 8), 1);
  assert.equal(paragraphAt(text, 9), -1);
  assert.equal(paragraphAt(text, 12), -1);
  assert.equal(paragraphAt(text, NaN), -1);
  assert.deepEqual(bodyLines("\u0003\n"), [""]);
  assert.equal(paragraphAt("\u0003\n", 1), 0);
});

test("styles survive an unchanged document, including repeated titles", () => {
  assert.equal(levels(applyStyles(DOC, lines(DOC))), "103030010");
});

test("styles survive typing and new paragraphs", () => {
  const typed = lines(DOC);
  typed[3] = "two more words";
  assert.equal(levels(applyStyles(DOC, typed)), "103030010");
  typed.splice(4, 0, "a new paragraph", "");
  assert.equal(levels(applyStyles(DOC, typed)), "10300030010");
});

test("styles survive typing inside a heading", () => {
  const typed = lines(DOC);
  typed[0] = "Alpha and more";
  assert.equal(levels(applyStyles(DOC, typed)), "103030010");
});

test("a deleted heading, or one split in two, is uncertain", () => {
  assert.equal(applyStyles(DOC, lines(DOC).filter((_, i) => i !== 0)), null);
  assert.equal(applyStyles(DOC, ["Al", "pha", ...lines(DOC).slice(1)]), null);
});

test("deleting one of two neighbouring look-alikes is uncertain", () => {
  const known = [p("a"), p("Same"), h(2, "Same"), p("b")];
  assert.equal(applyStyles(known, ["a", "Same", "b"]), null);
});

test("stand-ins for notes, images and tables do not matter", () => {
  const known = [h(1, "Note here"), p("cell"), h(2, "After table")];
  assert.equal(levels(applyStyles(known, ["Note here#", "\u0010\u0012\u001Ccell", "\u0011After table"])), "102");
});

test("outline entries find their headings", () => {
  const paragraphs = applyStyles(DOC, lines(DOC));
  const all = compareOutline([e(0, "Alpha"), e(1, "Twin"), e(1, "Twin"), e(0, "Omega")], paragraphs);
  assert.deepEqual(all, { agrees: true, matches: [0, 2, 4, 7], missing: [] });
});

test("a title in the outline is matched but has no level", () => {
  const paragraphs = applyStyles([title("Book"), h(2, "Basics"), p("x"), h(5, "Deep")], ["Book", "Basics", "x", "Deep"]);
  const result = compareOutline([e(0, "Book"), e(0, "Basics"), e(1, "Deep")], paragraphs);
  assert.deepEqual(result, { agrees: true, matches: [0, 1, 3], missing: [] });
});

test("a heading removed from the outline is reported, and never shifts the others", () => {
  const paragraphs = applyStyles(DOC, lines(DOC));
  const noAlpha = compareOutline([e(1, "Twin"), e(1, "Twin"), e(0, "Omega")], paragraphs);
  assert.deepEqual(noAlpha, { agrees: true, matches: [2, 4, 7], missing: ["Alpha"] });
  // One of two identical entries is gone. Which one cannot be known, so neither is guessed.
  const oneTwin = compareOutline([e(0, "Alpha"), e(1, "Twin"), e(0, "Omega")], paragraphs);
  assert.deepEqual(oneTwin, { agrees: true, matches: [0, -1, 7], missing: ["Twin"] });
});

test("an outline that knows of a newer heading, or another level, disagrees", () => {
  const paragraphs = applyStyles(DOC, lines(DOC));
  const newer = compareOutline([e(0, "Alpha"), e(1, "New"), e(1, "Twin"), e(1, "Twin"), e(0, "Omega")], paragraphs);
  assert.equal(newer.agrees, false);
  // While they disagree, repeated titles are not guessed at.
  assert.deepEqual(newer.matches, [0, -1, -1, -1, 7]);
  const relevelled = compareOutline([e(0, "Alpha"), e(0, "Twin"), e(1, "Twin"), e(0, "Omega")], paragraphs);
  assert.equal(relevelled.agrees, false);
});

test("a large document is matched quickly", () => {
  const known = Array.from({ length: 20000 }, (_, i) => (i % 50 ? p(`text ${i % 997}`) : h(2, `Scene ${i % 4}`)));
  const typed = lines(known);
  typed.splice(9010, 1, "changed", "added");
  const started = performance.now();
  assert.ok(applyStyles(known, typed));
  assert.ok(performance.now() - started < 400);
});
