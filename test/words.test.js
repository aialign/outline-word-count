import assert from "node:assert/strict";
import { test } from "node:test";
import { countWords } from "../src/words.js";

// Every expected number here is Google Docs' own figure for the same text, recorded 25 December 2026.

const FORMS = (c) => [`aa${c}bb`, `aa ${c} bb`, `11${c}22`, `${c}aa${c}`];

const GROUPS = [
  { name: "joins, and is not a word alone", expected: [1, 2, 1, 1], characters: "-\u2013\u2014'\u2019\u2018" },
  {
    name: "joins, and is a word alone",
    expected: [1, 3, 1, 1],
    characters:
      "\u2010\u2011\u2012\u2015\u2212_\u2026\u00A7\u00B7\u2022\u2009\u200A\u2003\u202F\u200B\u200C\u200D\u2060" +
      "\u00AD\uFEFF\u00A9\u00AE\u2122\u00B0\u20AC\u00A3\u00D7\u00F7\u2192\u2605\u{1F642}\u4F60\u3042\u30AB\uD55C" +
      "\u0E01\u00E9\u0301\u00AB\u00BB\u2032\u203A\u3000\u3001",
  },
  { name: "separates", expected: [2, 2, 2, 1], characters: "/\\|.,;:!?\"\u201C\u201D()[]{}<>&@#%^*+=~`" },
];

for (const { name, expected, characters } of GROUPS) {
  test(`punctuation that ${name}`, () => {
    for (const c of characters) {
      const label = `U+${c.codePointAt(0).toString(16)}`;
      assert.deepEqual(FORMS(c).map(countWords), expected, label);
    }
  });
}

test("samples measured in Google Docs", () => {
  const samples = [
    ["aa$bb", 2], ["aa $ bb", 2], ["11$22", 2],
    ["aa -- bb", 2], ["aa --- bb", 2], ["aa -\u2019- bb", 2],
    ["aa\u2014\u201Cbb\u201D\u2014cc", 3], ["-", 0], ["\u2014", 0], ["\u2019", 0],
    ["aa . bb", 2], ["... aa", 1], ["rock 'n' roll", 3], ["\u2019tis", 1],
    ["3.14", 2], ["1,000", 2], ["10:30", 2], ["e.g.", 2],
    ["https://www.example.com/a-b?c=d", 7], ["me@example.com", 3],
    ["\u4F60\u597D\u4E16\u754C", 1], ["\u4F60\u597D \u4E16\u754C", 2],
    ["\uD55C\uAD6D\uC5B4 \uB2E8\uC5B4", 2], ["\u300Caa\u300D", 1],
    ["aa 1\uFE0F\u20E3 bb", 3], ["\u{1F468}\u200D\u{1F469}\u200D\u{1F467}", 1],
    ["aa \u201E bb", 3], ["aa\u201Ebb", 1], ["aa\u00BFbb", 2], ["aa\u00A1bb", 2],
    ["aa\u2028bb", 1], ["aa\u1680bb", 1], ["aa\u205Fbb", 1], ["aa\u2007bb", 1],
    ["Nb\u00A0sp", 1], ["line\vbreak", 2], ["split#word", 2], ["lastpic*ture", 2],
  ];
  for (const [text, expected] of samples) assert.equal(countWords(text), expected, JSON.stringify(text));
});

test("random mixtures measured in Google Docs", () => {
  const samples = [
    ["x,-.&\u201C.)!b& &bx", 3],
    ["x\u2014ab\u201C*(\u2026b/\u2018 !b(x", 4],
    ["x_-). \u2019,'-)/\u2013\u201D,x", 2],
    ["x\u2014, 7,.\u2019-\u2019b_ \u00E9)x", 5],
    ["x(- \u2019_\u2014a'7& ,,!x", 3],
    ["x/_,b!\u2019'(\u2026\u00E9!\u20137 x", 6],
    ["x\u201C\u00E9)7&\u00E9 7\u201D'\u201Cabax", 6],
    ["x-_\u2026\u20187\u2026\u2026b7- /.x", 2],
    ["x!\u2018)**).a\u201D7/a*ax", 5],
    ["x\u2026_\u2026_'b \u201C\u201D\u2019/ -ax", 2],
    ["x)*7\u2014\u2013_!7 7\u201C-\u2018&x", 5],
    ["x,\u201D\u2014\u201C!/)\u201C\u2019\u00E9!'-\u00E9x", 3],
    ["x/'b a'\u2026\u201C-*_( \u2014x", 5],
    ["x7\u2018\u00E9\u2013\u2014\u2014'\u201D' \u2026*_ x", 4],
  ];
  for (const [text, expected] of samples) assert.equal(countWords(text), expected, JSON.stringify(text));
});

test("table markers are not words", () => {
  assert.equal(countWords("\u0010\u0012\u001Ccell\n\u001Cnext\n\u0012\u001Crow two\n\u001C\n\u0011"), 4);
});

// Google puts these at the start and end of a table of contents, the second on a line of its own.
test("the markers around a table of contents are not words", () => {
  assert.equal(countWords("Contents\n\uEC011. Introduction\n2. Conclusion\n\n\uEC00\nNext"), 6);
});

test("the edges of an equation separate words", () => {
  assert.equal(countWords("bb\u001Ax+y\u001E cc"), 4);
  assert.equal(countWords("bb\u001Ax+y\u001Ecc"), 4);
});

test("empty and blank text", () => {
  for (const text of ["", " ", "\n", "\t \n"]) assert.equal(countWords(text), 0);
});
