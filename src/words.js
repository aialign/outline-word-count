// Counts words the way Google Docs does. Pure.
// The rules were measured against Google's own figures, not guessed: see README.md.

// Invisible characters that Google Docs uses to mark tables, a table of contents (EC01 and EC00)
// and the start of the text. Never words.
const MARKERS = /[\u0000-\u0008\u000E-\u0019\u001B-\u001D\u001F\uEC00\uEC01]/g;

// Characters that end a word: ordinary white space, ASCII punctuation (except - ' _),
// curly double quotes, the inverted ! and ?, and the edges of an equation (1A and 1E).
// A no-break space does NOT end a word, so \s would be wrong here.
const SEPARATORS = /[\t\n\v\f\r !"#$%&()*+,./:;<=>?@[\\\]^`{|}~\u001A\u001E\u00A1\u00BF\u201C\u201D]+/;

// Hyphens, dashes and single quotes neither end a word nor make one on their own.
const HAS_WORD_CHARACTER = /[^\-'\u2013\u2014\u2018\u2019]/;

export function stripMarkers(text) {
  return text.replace(MARKERS, "");
}

export function countWords(text) {
  let count = 0;
  for (const piece of stripMarkers(text).split(SEPARATORS)) {
    if (HAS_WORD_CHARACTER.test(piece)) count += 1;
  }
  return count;
}
