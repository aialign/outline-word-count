// Section and counting logic. Pure: no browser, no Google Docs.
//
// A document is an array of paragraphs, in order: { text: string, level: 0 | 1..6 }.
// Level 0 means "not a heading" (Normal text, Title, Subtitle).

import { countWords, stripMarkers } from "./words.js";

/** A blank paragraph with a heading style is not a heading. */
export function isHeading(paragraph) {
  return paragraph.level >= 1 && paragraph.level <= 6 && stripMarkers(paragraph.text).trim() !== "";
}

/**
 * Calculates every section count once, for both the outline and the pill.
 *
 * @returns {{
 *   headingZero: number,
 *   headings: Array<{ paragraph: number, level: number, text: string, count: number }>
 * }}
 */
export function analyse(paragraphs, count = countWords) {
  const headings = [];
  const open = []; // Headings whose sections have not ended yet, outermost first.
  let headingZero = 0;

  paragraphs.forEach((paragraph, index) => {
    const words = count(paragraph.text);
    const heading = isHeading(paragraph);

    if (heading) {
      while (open.length > 0 && open.at(-1).level >= paragraph.level) open.pop();
    }

    for (const section of open) section.count += words;

    if (heading) {
      const section = { paragraph: index, level: paragraph.level, text: paragraph.text, count: 0 };
      headings.push(section);
      open.push(section);
    } else if (headings.length === 0) {
      headingZero += words;
    }
  });

  return { headingZero, headings };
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

/** The numbers for the pill, outermost first. Heading 0 applies only before the first heading. */
export function pillCounts(analysis, caretParagraph) {
  const sections = containingSections(analysis, caretParagraph);
  if (sections.length === 0) return [analysis.headingZero];
  return sections.map((i) => analysis.headings[i].count);
}
