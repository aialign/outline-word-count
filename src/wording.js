// The exact text shown to the user. Pure.

const numbers = new Intl.NumberFormat("en-GB");

const unit = (count) => (count === 1 ? "word" : "words");

/** " · 2,140 words", added after a heading or the current tab in the outline. */
export function outlineSuffix(count) {
  return ` \u00B7 ${numbers.format(count)} ${unit(count)}`;
}

/** "504 of 1,408 of 1,510 words", as Google words it. The last number decides between "word" and "words". */
export function pillText(counts) {
  const list = counts.map((count) => numbers.format(count)).join(" of ");
  return `${list} ${unit(counts.at(-1))}`;
}
