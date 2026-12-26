// Section and counting logic. Pure: no browser, no Google Docs.
//
// A document is an array of paragraphs, in order: { text: string, level: 0 | 1..6, full?: string }.
// `full` is the text with its smart chips filled in, where it has any.
// Level 0 means "not a heading" (Normal text, Title, Subtitle).

import { countWords, stripMarkers } from "./words.js";

/** A blank paragraph with a heading style is not a heading. */
export function isHeading(paragraph) {
  return paragraph.level >= 1 && paragraph.level <= 6 && stripMarkers(paragraph.text).trim() !== "";
}

/**
 * Calculates every count once, for the outline, the tab and the pill. A section includes its own
 * heading, so the total is always Heading 0 plus every outermost section.
 *
 * @returns {{
 *   total: number,
 *   headingZero: number,
 *   headings: Array<{ paragraph: number, level: number, text: string, count: number }>
 * }}
 */
export function analyse(paragraphs, count = countWords) {
  const headings = [];
  const open = []; // Headings whose sections have not ended yet, outermost first.
  let headingZero = 0;
  let total = 0;

  paragraphs.forEach((paragraph, index) => {
    const words = count(paragraph.full ?? paragraph.text);
    total += words;

    if (isHeading(paragraph)) {
      while (open.length > 0 && open.at(-1).level >= paragraph.level) open.pop();
      const section = { paragraph: index, level: paragraph.level, text: paragraph.text, count: 0 };
      headings.push(section);
      open.push(section);
    }

    if (headings.length === 0) headingZero += words;
    for (const section of open) section.count += words;
  });

  return { total, headingZero, headings };
}

/**
 * The sections containing the insertion point, outermost first, as indexes into
 * `analysis.headings`. Empty when no heading is at or before the insertion point.
 */
export function containingSections(analysis, caretParagraph) {
  const { headings } = analysis;
  let i = headings.length - 1;
  while (i >= 0 && headings[i].paragraph > caretParagraph) i -= 1;

  const found = [];
  for (; i >= 0; i -= 1) {
    if (found.length === 0 || headings[i].level < headings[found.at(-1)].level) found.push(i);
  }
  return found.reverse();
}

/**
 * The numbers for the pill: containing sections from innermost to outermost, then the total.
 * Heading 0 stands in for the section before the first heading. A repeated number is given once.
 */
export function pillCounts(analysis, caretParagraph) {
  const sections = containingSections(analysis, caretParagraph).reverse();
  const counts = sections.map((i) => analysis.headings[i].count);
  if (counts.length === 0) counts.push(analysis.headingZero);
  counts.push(analysis.total);
  return counts.filter((count, i) => count !== counts[i - 1]);
}
