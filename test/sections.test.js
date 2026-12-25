import assert from "node:assert/strict";
import { test } from "node:test";
import { analyse, containingSections, pillCounts } from "../src/sections.js";
import { outlineSuffix, pillText } from "../src/wording.js";

const copy = (words) => ({ level: 0, text: Array(words).fill("word").join(" ") });
const h = (level, text) => ({ level, text });
const counts = (paragraphs) => analyse(paragraphs).headings.map((heading) => heading.count);
const pill = (paragraphs, caret) => pillText(pillCounts(analyse(paragraphs), caret));

const NESTED = [
  h(1, "Chapter 7"), copy(500),
  h(2, "The Workshop"), copy(300),
  h(3, "The Letter"), copy(200),
  h(2, "The Airship"), copy(400),
  h(1, "Chapter 8"), copy(100),
];

const SKIPPED = [h(1, "Alpha"), copy(100), h(3, "Beta"), copy(50), h(2, "Gamma"), copy(70)];

test("9.1 nested headings", () => {
  assert.deepEqual(counts(NESTED), [1406, 502, 200, 400, 100]);
});

test("5.2 pill wording, by insertion point", () => {
  assert.equal(pill(NESTED, 1), "§ 1,406 words");
  assert.equal(pill(NESTED, 3), "§ 1,406 › 502 words");
  assert.equal(pill(NESTED, 5), "§ 1,406 › 502 › 200 words");
  assert.equal(pill(NESTED, 7), "§ 1,406 › 400 words");
  assert.equal(pill(NESTED, 9), "§ 100 words");
});

test("9.2 skipped levels", () => {
  assert.deepEqual(counts(SKIPPED), [222, 50, 70]);
  assert.equal(pill(SKIPPED, 1), "§ 222 words");
  assert.equal(pill(SKIPPED, 3), "§ 222 › 50 words");
  assert.equal(pill(SKIPPED, 5), "§ 222 › 70 words");
});

test("ten chapters, all Heading 3", () => {
  const book = Array.from({ length: 10 }, (_, i) => [h(3, `Chapter ${i + 1}`), copy(i * 10)]).flat();
  assert.deepEqual(counts(book), [0, 10, 20, 30, 40, 50, 60, 70, 80, 90]);
  assert.equal(pill(book, 5), "§ 20 words");
});

test("a Heading 1 ends a Heading 3 section", () => {
  const doc = [h(3, "Three"), copy(5), h(1, "One"), copy(7)];
  assert.deepEqual(counts(doc), [5, 7]);
  assert.equal(pill(doc, 3), "§ 7 words");
});

test("text before the first heading", () => {
  const doc = [copy(80), copy(5), h(2, "Start"), copy(9)];
  assert.equal(pill(doc, 0), "§ 85 words");
  assert.equal(pill(doc, 1), "§ 85 words");
  assert.equal(pill(doc, 3), "§ 9 words");
});

test("no headings, and an empty document", () => {
  assert.equal(pill([copy(10), copy(20)], 1), "§ 30 words");
  assert.equal(pill([h(0, "")], 0), "§ 0 words");
});

test("repeated titles keep their own counts", () => {
  assert.deepEqual(counts([h(1, "Twin"), copy(3), h(1, "Twin"), copy(4)]), [3, 4]);
});

test("blank headings are ignored", () => {
  // Google counts a lone no-break space as a word, so that paragraph adds one to the section.
  for (const [blank, expected] of [["", 7], ["   ", 7], ["\u0011", 7], ["\u00A0", 8]]) {
    const doc = [h(2, "Real"), copy(3), h(1, blank), copy(4)];
    assert.deepEqual(counts(doc), [expected], JSON.stringify(blank));
    assert.equal(pill(doc, 2), `§ ${expected} words`);
  }
});

test("a heading followed at once by one of the same level", () => {
  const doc = [h(1, "Empty"), h(1, "Next"), copy(1)];
  assert.deepEqual(counts(doc), [0, 1]);
  assert.equal(outlineSuffix(0), " · 0 words");
  assert.equal(pill(doc, 0), "§ 0 words");
  assert.equal(pill(doc, 2), "§ 1 word");
});

test("5.3 wording", () => {
  assert.equal(outlineSuffix(1), " · 1 word");
  assert.equal(outlineSuffix(2140), " · 2,140 words");
  assert.equal(pillText([1406, 1]), "§ 1,406 › 1 word");
  assert.equal(pillText([1, 0]), "§ 1 › 0 words");
});

test("an insertion point inside a heading belongs to that heading", () => {
  assert.equal(pill(NESTED, 4), "§ 1,406 › 502 › 200 words");
  assert.equal(pill(NESTED, 0), "§ 1,406 words");
});

// An independent, deliberately naive reading of section 3, compared on random documents.
test("matches a literal reading of the definitions", () => {
  let seed = 1;
  const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let run = 0; run < 500; run += 1) {
    const doc = Array.from({ length: random(25) + 1 }, () => {
      const level = random(2) ? random(7) : 0;
      return { level, text: random(8) ? Array(random(4) + (level ? 1 : 0)).fill("w").join(" ") : "" };
    });
    const real = doc.flatMap((p, i) => (p.level && p.text ? [i] : []));
    const words = (a, b) => doc.slice(a, b).reduce((n, p) => n + p.text.split(" ").filter(Boolean).length, 0);
    const end = (i) => real.find((j) => j > i && doc[j].level <= doc[i].level) ?? doc.length;

    const result = analyse(doc);
    assert.deepEqual(result.headings.map((x) => [x.paragraph, x.count]), real.map((i) => [i, words(i + 1, end(i))]));
    assert.equal(result.headingZero, words(0, real[0] ?? doc.length));

    const caret = random(doc.length);
    const inside = real.filter((i) => i <= caret && caret < end(i));
    assert.deepEqual(containingSections(result, caret).map((i) => result.headings[i].paragraph), inside);
  }
});

test("150,000 words are analysed quickly", () => {
  const doc = Array.from({ length: 300 }, (_, i) => [h((i % 3) + 1, `Part ${i}`), ...Array(5).fill(copy(100))]).flat();
  const started = performance.now();
  analyse(doc);
  assert.ok(performance.now() - started < 250);
});
