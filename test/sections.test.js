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

test("nested headings", () => {
  assert.deepEqual(counts(NESTED), [1408, 504, 202, 402, 102]);
  assert.equal(analyse(NESTED).total, 1510);
});

test("pill wording, by insertion point", () => {
  assert.equal(pill(NESTED, 1), "1,408 of 1,510 words");
  assert.equal(pill(NESTED, 3), "504 of 1,408 of 1,510 words");
  assert.equal(pill(NESTED, 5), "202 of 504 of 1,408 of 1,510 words");
  assert.equal(pill(NESTED, 7), "402 of 1,408 of 1,510 words");
  assert.equal(pill(NESTED, 9), "102 of 1,510 words");
  assert.equal(pill([copy(85), ...NESTED], 0), "85 of 1,595 words");
});

test("skipped levels", () => {
  assert.deepEqual(counts(SKIPPED), [223, 51, 71]);
  assert.equal(pill(SKIPPED, 1), "223 words");
  assert.equal(pill(SKIPPED, 3), "51 of 223 words");
  assert.equal(pill(SKIPPED, 5), "71 of 223 words");
});

test("ten chapters, all Heading 3", () => {
  const book = Array.from({ length: 10 }, (_, i) => [h(3, `Chapter ${i + 1}`), copy(i * 10)]).flat();
  assert.deepEqual(counts(book), [2, 12, 22, 32, 42, 52, 62, 72, 82, 92]);
  assert.equal(pill(book, 5), "22 of 470 words");
});

test("a Heading 1 ends a Heading 3 section", () => {
  const doc = [h(3, "Three"), copy(5), h(1, "One"), copy(7)];
  assert.deepEqual(counts(doc), [6, 8]);
  assert.equal(pill(doc, 3), "8 of 14 words");
});

test("text before the first heading", () => {
  const doc = [copy(80), copy(5), h(2, "Start"), copy(9)];
  assert.equal(pill(doc, 0), "85 of 95 words");
  assert.equal(pill(doc, 1), "85 of 95 words");
  assert.equal(pill(doc, 3), "10 of 95 words");
});

test("no headings, and an empty document", () => {
  assert.equal(pill([copy(10), copy(20)], 1), "30 words");
  assert.equal(analyse([copy(10), copy(20)]).total, 30);
  assert.equal(pill([h(0, "")], 0), "0 words");
});

test("repeated titles keep their own counts", () => {
  assert.deepEqual(counts([h(1, "Twin"), copy(3), h(1, "Twin"), copy(4)]), [4, 5]);
});

test("blank headings are ignored", () => {
  // Google counts a lone no-break space as a word, so that paragraph adds one to the section.
  for (const [blank, expected] of [["", 8], ["   ", 8], ["\u0011", 8], ["\u00A0", 9]]) {
    const doc = [h(2, "Real"), copy(3), h(1, blank), copy(4)];
    assert.deepEqual(counts(doc), [expected], JSON.stringify(blank));
    assert.equal(pill(doc, 2), `${expected} words`);
  }
});

test("a heading followed at once by one of the same level", () => {
  const doc = [h(1, "Empty"), h(1, "Next"), copy(1)];
  assert.deepEqual(counts(doc), [1, 2]);
  assert.equal(outlineSuffix(counts(doc)[0]), " · 1 word");
  assert.equal(pill(doc, 0), "1 of 3 words");
  assert.equal(pill(doc, 2), "2 of 3 words");
});

test("a repeated number is shown once, wherever it falls", () => {
  assert.equal(pill([h(1, "Only"), h(2, "Inner"), copy(4)], 2), "5 of 6 words");
  assert.equal(pill([h(1, ""), h(2, "Inner"), copy(4)], 2), "5 words");
  // Heading 0 is empty of words here, but the document is not.
  assert.equal(pill([copy(0), h(1, "One"), copy(4)], 0), "0 of 5 words");
});

test("singular, plural and thousands", () => {
  assert.equal(outlineSuffix(1), " · 1 word");
  assert.equal(outlineSuffix(2140), " · 2,140 words");
  assert.equal(outlineSuffix(0), " · 0 words");
  assert.equal(pillText([1, 1510]), "1 of 1,510 words");
  assert.equal(pillText([0, 1]), "0 of 1 word");
  assert.equal(pillText([1]), "1 word");
});

test("an insertion point inside a heading belongs to that heading", () => {
  assert.equal(pill(NESTED, 4), "202 of 504 of 1,408 of 1,510 words");
  assert.equal(pill(NESTED, 0), "1,408 of 1,510 words");
});

// An independent, deliberately simple way of working out sections, compared on random documents.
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
    assert.deepEqual(result.headings.map((x) => [x.paragraph, x.count]), real.map((i) => [i, words(i, end(i))]));
    assert.equal(result.headingZero, words(0, real[0] ?? doc.length));
    assert.equal(result.total, words(0, doc.length));
    const outermost = result.headings.filter((x) => containingSections(result, x.paragraph).length === 1);
    assert.equal(result.total, outermost.reduce((n, x) => n + x.count, result.headingZero));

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
