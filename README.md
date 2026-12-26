# Outline Word Count for Google Docs™

A browser extension that shows how many words are in each section of a Google Doc.

- **In the outline:** each heading shows its section's count, and the current document tab shows the total.
- **In a floating pill:** the section you are in, each section around it, then the total: "202 of 504 of
  1,408 of 1,510 words". A number that would repeat is shown once.

A section includes its own heading and any headings inside it.

Google Docs is a trademark of Google LLC.

**Status:** version 0.2, in hands-on trial. The extension has been tested in Chrome and Brave on a public
document. Its code has also been run in signed-in documents, including one tab of 150,000 words. Not yet
tested: an older Mac, a dark theme, documents that block downloads, working offline, and several people editing.

## Try it

1. Open `chrome://extensions` (or `brave://extensions`) and turn on Developer mode.
2. Choose "Load unpacked" and pick this folder.
3. Reload any Google Docs that are already open.

After changing the code or icons, click the extension's reload button on that page, then reload any open
Google Docs. There is no need to remove and load it again.

Right-click the toolbar icon to choose what is shown. There is no build step.

## How it works

- A new document loads at `/document/create`, and Google then changes the address without loading the page
  again. The extension therefore starts on that page too, and waits for the document's own address.
- `src/extension/page.js` reads the live text and insertion point from Google Docs' own page. That
  interface is undocumented, so Google could change it.
- `src/extension/export.js` fetches the current tab from Google Docs' export, for heading levels and the
  words of smart chips. This is the only network request, and it goes to the document that is already open.
- `src/tracker.js` shows a count only when the text, the export and Google's outline agree. If they still
  disagree after about three and a half seconds, the counts are removed until they do.
- `src/chips.js` fills in smart chips, because the live text has only a placeholder for each. If a chip's words
  cannot be found, no counts are shown. A new or changed chip can take a few seconds to be counted.
- `src/extension/outline.js` marks outline entries with an attribute, and CSS draws the count. Nothing is
  inserted into Google's outline. Only the current tab is marked, because the others are not being read.
- `src/address.js`, `src/chips.js`, `src/words.js`, `src/sections.js`, `src/wording.js`, `src/matching.js` and `src/tracker.js` do not depend on the browser.

Nothing is stored except the menu choice.

If two headings have the same title and one is removed from Google's outline, the remaining entry shows no
count, because the two cannot be told apart. The pill is not affected.

## Tests

```bash
npm test
```

There is nothing to install. It needs Node 22 or later.

## How words are counted

Counts match Google Docs' own word count, for a selected section or for the whole tab. Google does not document its rules, so these were
measured on 25 December 2026 by selecting samples in Google Docs and reading its figure.

| Text | Google's count | Rule |
|---|---|---|
| `well-known`, `word—word`, `1–2` | 1 | Hyphens and dashes join |
| `word — word` | 2 | A dash alone is not a word |
| `it’s`, `’tis`, `'n'` | 1 | Single quotes and apostrophes join |
| `3.14`, `1,000`, `10:30`, `and/or`, `e.g.` | 2 | Most ASCII punctuation separates, as do `“ ” ¡ ¿` |
| `me@example.com` | 3 | The same rule |
| `wait…what`, `a_b` | 1 | The ellipsis character and underscore join |
| `word … word`, `a • b`, `a 🙂 b` | 3 | Any other symbol alone is a word |
| `10` + no-break space + `km` | 1 | Only ordinary spaces, tabs and line breaks separate |
| `你好世界` | 1 | Text without spaces is one word |

Structure:

- **Tables:** words in cells count. Dragging a selection past the end of a table makes Google report one
  extra word. That is a quirk of the selection, and is left out here.
- **Lists:** the text counts; bullets and numbers do not.
- **Footnotes, headers and footers:** not counted. A footnote reference or an image in the middle of a word splits it.
  (Footers were not measured, but are assumed to behave like headers.)
- **Suggested edits:** suggested insertions and suggested deletions both count until they are resolved.
- **Page breaks and horizontal lines:** not counted.
- **Table of contents:** its words count, including its heading numbers.
- **Equations:** the text counts, and each edge of the equation separates words. Fractions and other
  structures inside an equation were not measured.

- **Smart chips:** the words a chip shows count, so "24 Dec 2026" is 3. A chip counts on its own, even if it
  touches a word or another chip. Dates, drop-downs and files were measured; people, places, events and
  other chips were not.
