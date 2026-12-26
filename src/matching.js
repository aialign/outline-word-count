// Works out which live paragraphs are headings, and which outline entry belongs to which heading.
// Pure. When the answer is uncertain, these functions say so instead of guessing.

import { chipCount, fillChips, readChips } from "./chips.js";

const SEGMENT_START = "\u0003";

/** The main text's paragraphs, from Google Docs' live text. Headers and notes follow a second U+0003. */
export function bodyLines(liveText) {
  const start = liveText.startsWith(SEGMENT_START) ? 1 : 0;
  return liveText.slice(start, bodyEnd(liveText)).split("\n");
}

function bodyEnd(liveText) {
  const start = liveText.startsWith(SEGMENT_START) ? 1 : 0;
  const next = liveText.indexOf(SEGMENT_START, start);
  const end = next < 0 ? liveText.length : next;
  return end > start && liveText[end - 1] === "\n" ? end - 1 : end;
}

/** The paragraph holding an offset into the live text, or -1 if it is outside the main text. */
export function paragraphAt(liveText, offset) {
  if (!Number.isInteger(offset) || offset < 0 || offset > bodyEnd(liveText)) return -1;
  let paragraph = 0;
  for (let i = liveText.indexOf("\n"); i >= 0 && i < offset; i = liveText.indexOf("\n", i + 1)) paragraph += 1;
  return paragraph;
}

/**
 * Text reduced to what the live text, the export and the outline all agree on. They differ in
 * white space, control characters, and the stand-ins for notes (#), images (*) and rules (-).
 */
export function keyOf(text) {
  return text.replace(/[\s\u0000-\u001F\u200B-\u200D\u2060\uFEFF\uEC00\uEC01#*-]+/g, "");
}

/**
 * Pairs up two lists of keys that are mostly the same, in order. Returns, for each item of `a`,
 * its index in `b` or -1. Anchors on keys that occur once in each list, so repeats cannot mislead it.
 */
export function align(a, b) {
  const pairs = new Array(a.length).fill(-1);
  const work = [[0, a.length, 0, b.length]];

  while (work.length > 0) {
    let [a0, a1, b0, b1] = work.pop();
    while (a0 < a1 && b0 < b1 && a[a0] === b[b0]) pairs[a0++] = b0++;
    while (a0 < a1 && b0 < b1 && a[a1 - 1] === b[b1 - 1]) pairs[--a1] = --b1;
    if (a0 === a1 || b0 === b1) continue;

    const anchors = uniqueAnchors(a, a0, a1, b, b0, b1);
    if (anchors.length === 0) {
      // One changed item between two agreed neighbours can only be the same item, edited.
      if (a1 - a0 === 1 && b1 - b0 === 1) pairs[a0] = b0;
      continue;
    }
    let [x, y] = [a0, b0];
    for (const [i, j] of anchors) {
      work.push([x, i, y, j]);
      pairs[i] = j;
      [x, y] = [i + 1, j + 1];
    }
    work.push([x, a1, y, b1]);
  }
  return pairs;
}

function uniqueAnchors(a, a0, a1, b, b0, b1) {
  const seen = new Map();
  const note = (key, side, index) => {
    if (key === "") return;
    const entry = seen.get(key) ?? { a: [], b: [] };
    entry[side].push(index);
    seen.set(key, entry);
  };
  for (let i = a0; i < a1; i += 1) note(a[i], "a", i);
  for (let j = b0; j < b1; j += 1) note(b[j], "b", j);
  const candidates = [...seen.values()]
    .filter((entry) => entry.a.length === 1 && entry.b.length === 1)
    .map((entry) => [entry.a[0], entry.b[0]])
    .sort((p, q) => p[0] - q[0]);
  return longestIncreasing(candidates);
}

/** The longest run of candidates whose second numbers also increase. */
function longestIncreasing(candidates) {
  const tails = [];
  const previous = new Array(candidates.length).fill(-1);
  candidates.forEach(([, j], index) => {
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (candidates[tails[middle]][1] < j) low = middle + 1;
      else high = middle;
    }
    if (low > 0) previous[index] = tails[low - 1];
    tails[low] = index;
  });
  const result = [];
  for (let i = tails.at(-1) ?? -1; i >= 0; i = previous[i]) result.push(candidates[i]);
  return result.reverse();
}

const NEARBY = 4;

/**
 * Carries styles, and the words of smart chips, from known paragraphs to the live ones.
 *
 * @param {Array<{ text: string, level: number, title?: boolean, chips?: string[] }>} known
 *   Either the export, or paragraphs this function returned before.
 * @param {string[]} lines
 * @returns {Array<{ text: string, level: number, title: boolean, chips?: string[], full?: string }> | null}
 *   `full` is the text with its chips filled in. null when a heading's place or a chip's words are uncertain.
 */
export function applyStyles(known, lines) {
  const a = known.map((paragraph) => keyOf(paragraph.text));
  const b = lines.map(keyOf);
  const pairs = align(a, b);
  const withChips = lines.flatMap((text, j) => (chipCount(text) > 0 ? [j] : []));
  if (withChips.length > 0) pairChips(known, lines, a, b, pairs);
  const taken = new Set(pairs);
  const result = lines.map((text) => ({ text, level: 0, title: false }));

  const unmatchedKnown = (i) => i >= 0 && i < a.length && pairs[i] < 0;
  const unmatchedLine = (j) => j >= 0 && j < b.length && !taken.has(j);

  for (let i = 0; i < known.length; i += 1) {
    const { level, title = false } = known[i];
    if ((level === 0 && !title) || a[i] === "") continue;
    const j = pairs[i];
    if (j < 0) return null;
    for (let d = -NEARBY; d <= NEARBY; d += 1) {
      // The same words, unmatched, close by: either could be the heading.
      if (unmatchedKnown(i + d) && a[i + d] === a[i]) return null;
      if (unmatchedLine(j + d) && b[j + d] === a[i]) return null;
    }
    result[j].level = level;
    result[j].title = title;
  }

  const source = new Map(pairs.map((j, i) => [j, i]));
  for (const j of withChips) {
    const i = source.get(j);
    if (i === undefined) return null;
    const chips = chipsFrom(known[i], lines[j]);
    if (!chips) return null;
    for (let d = -NEARBY; d <= NEARBY; d += 1) {
      if (unmatchedKnown(i + d) && a[i + d] === b[j]) return null;
      if (unmatchedLine(j + d) && b[j + d] === b[j]) return null;
    }
    result[j].chips = chips;
    result[j].full = fillChips(lines[j], chips);
  }
  return result;
}

/** The words of a line's chips, or null if this known paragraph cannot supply them. */
function chipsFrom(paragraph, line) {
  if (paragraph.chips) return paragraph.chips.length === chipCount(line) ? paragraph.chips : null;
  return chipCount(paragraph.text) > 0 ? null : readChips(line, paragraph.text);
}

/**
 * Pairs lines that hold chips with the export, whose text differs because it has the chips' words.
 * Works on the gaps between paragraphs already paired, and leaves anything doubtful unpaired.
 */
function pairChips(known, lines, a, b, pairs) {
  const fits = (i, j) => a[i] === b[j] || (chipCount(lines[j]) > 0 && chipsFrom(known[i], lines[j]) !== null);
  let [i0, j0] = [0, 0];
  for (let i = 0; i <= known.length; i += 1) {
    if (i < known.length && pairs[i] < 0) continue;
    const j1 = i < known.length ? pairs[i] : lines.length;
    pairGap(i0, i, j0, j1);
    [i0, j0] = [i + 1, j1 + 1];
  }

  function pairGap(iStart, iEnd, jStart, jEnd) {
    const size = iEnd - iStart;
    const all = Array.from({ length: Math.max(0, jEnd - jStart) }, (_, n) => n);
    if (size === all.length && all.every((n) => fits(iStart + n, jStart + n))) {
      for (const n of all) pairs[iStart + n] = jStart + n;
      return;
    }
    let after = iStart;
    for (const n of all) {
      if (chipCount(lines[jStart + n]) === 0) continue;
      const options = [];
      for (let i = iStart; i < iEnd; i += 1) if (fits(i, jStart + n)) options.push(i);
      if (options.length !== 1 || options[0] < after) continue;
      pairs[options[0]] = jStart + n;
      after = options[0] + 1;
    }
  }
}

/**
 * Compares Google's outline with the headings. The outline can leave headings out (the user can
 * remove them) and can include the title, but it is always in document order.
 *
 * @param {Array<{ text: string, level: number }>} entries  Outline entries; levels are relative.
 * @param {Array<{ text: string, level: number, title: boolean }>} paragraphs
 * @returns {{ agrees: boolean, matches: number[], missing: string[] }}
 *   `matches` gives each entry's paragraph, or -1 if it is uncertain. `missing` lists headings not in the outline.
 */
export function compareOutline(entries, paragraphs) {
  const candidates = [];
  paragraphs.forEach((paragraph, index) => {
    const key = keyOf(paragraph.full ?? paragraph.text);
    if (key !== "" && (paragraph.level > 0 || paragraph.title)) candidates.push({ key, index, level: paragraph.level });
  });
  const keys = entries.map((entry) => keyOf(entry.text));

  const first = [];
  for (let i = 0, c = 0; i < keys.length; i += 1, c += 1) {
    while (c < candidates.length && candidates[c].key !== keys[i]) c += 1;
    first.push(c < candidates.length ? c : -1);
  }
  const last = new Array(keys.length).fill(-1);
  for (let i = keys.length - 1, c = candidates.length - 1; i >= 0; i -= 1, c -= 1) {
    while (c >= 0 && candidates[c].key !== keys[i]) c -= 1;
    last[i] = c >= 0 ? c : -1;
  }

  if (first.includes(-1)) {
    const others = candidates.map((candidate) => candidate.key);
    const repeated = (list, key) => list.indexOf(key) !== list.lastIndexOf(key);
    const matches = align(keys, others).map((c, i) => {
      const unsure = c < 0 || repeated(keys, keys[i]) || repeated(others, others[c]);
      return unsure ? -1 : candidates[c].index;
    });
    return { agrees: false, matches, missing: [] };
  }

  // An entry has one possible heading only when the earliest and latest fits are the same.
  const certain = first.map((c, i) => (c === last[i] ? c : -1));
  const used = new Map();
  for (const key of keys) used.set(key, (used.get(key) ?? 0) + 1);
  const missing = [];
  for (const { key, level } of candidates) {
    const left = used.get(key) ?? 0;
    if (left > 0) used.set(key, left - 1);
    else if (level > 0) missing.push(key);
  }

  return {
    agrees: levelsAgree(entries, certain, candidates),
    matches: certain.map((c) => (c < 0 ? -1 : candidates[c].index)),
    missing,
  };
}

/** Relative levels must rise and fall exactly as the real ones do between neighbouring entries. */
function levelsAgree(entries, certain, candidates) {
  let previous = -1;
  for (let i = 0; i < entries.length; i += 1) {
    if (certain[i] < 0 || candidates[certain[i]].level === 0) {
      previous = -1;
      continue;
    }
    if (previous >= 0) {
      const shown = Math.sign(entries[i].level - entries[previous].level);
      const real = Math.sign(candidates[certain[i]].level - candidates[certain[previous]].level);
      if (real >= 0 ? shown !== real : shown > 0) return false;
    }
    previous = i;
  }
  return true;
}
