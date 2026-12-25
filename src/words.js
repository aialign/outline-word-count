// Counts words the way Google Docs does. Pure.
// The rules were measured against Google's own figures, not guessed: see README.md.

// Invisible characters that Google Docs uses to mark tables and the start of the text. Never words.
const MARKERS = /[\u0000-\u0008\u000E-\u001F]/g;

// Characters that end a word: ordinary white space, ASCII punctuation (except - ' _),
// curly double quotes, and the inverted ! and ?. A no-break space does NOT end a word,
// so \s would be wrong here.
const SEPARATORS = /[\t\n\v\f\r !"#$%&()*+,./:;<=>?@[\\\]^`{|}~\u00A1\u00BF\u201C\u201D]+/;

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
