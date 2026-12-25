// The exact text shown to the user. Pure.

const numbers = new Intl.NumberFormat("en-GB");

const unit = (count) => (count === 1 ? "word" : "words");

/** " · 2,140 words", added after a heading in the outline. */
export function outlineSuffix(count) {
  return ` \u00B7 ${numbers.format(count)} ${unit(count)}`;
}

/** "§ 1,406 › 502 words". The last number decides between "word" and "words". */
export function pillText(counts) {
  const list = counts.map((count) => numbers.format(count)).join(" \u203A ");
  return `\u00A7 ${list} ${unit(counts.at(-1))}`;
}
