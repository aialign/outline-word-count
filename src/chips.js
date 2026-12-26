// Smart chips: dates, drop-downs, people, files and so on. Google counts the words a chip shows, but
// the live text holds only a placeholder. The words come from the export. Pure.

const CHIPS = /[\uE900-\uE9FF]/g;
const CHIP_RUNS = /[\uE900-\uE9FF]+/g; // Chips with nothing between them.

/** Put between the text of neighbouring elements when the export is read. Ignored in comparisons and counts. */
export const BOUNDARY = "\u0000";

const EQUATION = /\u001A[^\u001E]*\u001E?/g; // Exported as a picture, so its text is not there to compare.

// Characters that the live text and the export do not always agree on.
const IGNORED = /[\s\u0000-\u001F\u200B-\u200D\u2060\uFEFF\uEC00\uEC01#*-]/;

export const chipCount = (text) => text.match(CHIPS)?.length ?? 0;

/**
 * The text with each placeholder replaced by the words of its chip. Google counts a chip on its own,
 * even if it touches a word or another chip, so each is set apart by spaces.
 */
export function fillChips(text, chips) {
  let next = 0;
  return text.replace(CHIPS, () => ` ${chips[next++]} `);
}

/**
 * Finds the words of each chip, by laying the live text around the chips over the exported text.
 * Returns null if the two do not fit.
 *
 * @param {string} live
 * @param {string} exported  With BOUNDARY between its elements, which tells touching chips apart.
 */
export function readChips(live, exported) {
  const line = live.replace(EQUATION, "");
  const pieces = line.split(CHIP_RUNS).map(significant);
  const runs = (line.match(CHIP_RUNS) ?? []).map((run) => run.length);
  const { text, places } = significantWithPlaces(exported);
  if (!text.startsWith(pieces[0]) || !text.endsWith(pieces.at(-1))) return null;

  const limit = text.length - pieces.at(-1).length;
  const chips = [];
  let end = pieces[0].length;
  for (const [i, size] of runs.entries()) {
    const piece = pieces[i + 1];
    // A chip always shows something, so each needs at least one character.
    const start = i === runs.length - 1 ? limit : text.indexOf(piece, end + size);
    if (start < end + size || start > limit) return null;
    const from = end === 0 ? 0 : places[end - 1] + 1;
    const to = start === text.length ? exported.length : places[start];
    const found = exported.slice(from, to).split(BOUNDARY).filter((part) => significant(part) !== "");
    if (size === 1) chips.push(found.join(""));
    else if (found.length === size) chips.push(...found);
    else return null;
    end = start + piece.length;
  }
  return chips;
}

const significant = (text) => significantWithPlaces(text).text;

function significantWithPlaces(source) {
  let text = "";
  const places = [];
  for (let i = 0; i < source.length; i += 1) {
    if (IGNORED.test(source[i])) continue;
    text += source[i];
    places.push(i);
  }
  return { text, places };
}
