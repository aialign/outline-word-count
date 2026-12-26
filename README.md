# Outline Word Count for Google Docs™

A browser extension that shows how long each section of your document is, inside Google Docs' own outline.
For Chrome and Brave.

![A manuscript in Google Docs. Each chapter in the outline shows its word count, and a small pill shows the count for the current section.](docs/screenshot.jpg)

## What it does

- **Counts every section.** Each heading in the outline shows its word count: `Chapter 7 · 2,140 words`.
- **Shows the total** beside the current document tab, even if the document has no headings.
- **Shows where you are.** A small pill gives the section you are writing in, each section around it, then the
  total: `504 of 1,408 of 1,510 words`.
- **Keeps up as you type.** Counts normally refresh about half a second after you pause.
- **Works with any heading levels.** Chapters can be Heading 1, Heading 3 or anything else.
- **Matches Google's own word count.** If a count cannot be trusted, nothing is shown.
- **Stays private.** Nothing is sent to anyone but Google Docs. See the [privacy policy](PRIVACY.md).

There are no targets, warnings or panels, and it never changes your document.

## Install

**To use the extension**, install it from the
[Chrome Web Store](https://chromewebstore.google.com/detail/mhdojhpcagemfiebcejebaiimhmaifbo), in Chrome or Brave,
then reload any Google Docs that are already open.

The store page will not open until Google has approved the first version.

**To change the code**, run your own copy instead: see [Development](#development).

## Use

Open a document and show the outline. Counts appear by themselves.

To choose what is shown, right-click the extension's toolbar icon:

- Show word count in outline
- Show floating count
- Show both

## What is counted

A section includes its own heading and every heading inside it, and ends at the next heading of the same level or
higher. In the pill, text before the first heading is treated as a section of its own.

Google does not publish its counting rules, so they were worked out by testing samples in Google Docs:

| Text | Words | Why |
|---|---|---|
| `well-known`, `word—word` | 1 | Hyphens and dashes join |
| `it’s`, `’tis` | 1 | Apostrophes join |
| `3.14`, `and/or`, `10:30` | 2 | Most other punctuation separates |
| `你好世界` | 1 | Text without spaces is one word |

- **Counted:** tables, lists, tables of contents, equations, smart chips, and suggested edits that are still open.
- **Not counted:** headers, footers, footnotes, bullets and list numbers.

## Limitations

- Changing a heading's style, or adding a smart chip, can take a few seconds to show.
- No counts appear if the document's owner has blocked downloads, or if you are offline when it opens.
- If two headings have the same title and one has been removed from the outline, the other shows no count.
  The pill still does.
- It relies on parts of Google Docs that are not officially documented. If Google changes them, counts may
  disappear until the extension is updated.
- Desktop only.

## Development

You only need this if you want to work on the extension yourself.

1. Make a local copy:

   ```bash
   git clone https://github.com/aialign/outline-word-count.git
   ```

2. Open `chrome://extensions` or `brave://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and pick the `outline-word-count` folder.
4. If you also have the store version, turn it off, so that only one copy runs.
5. Reload any Google Docs that are already open.

After changing the code, click the extension's reload button on the extensions page, then reload your documents.

There is no build step and nothing to install. Tests need Node 22 or later:

```bash
npm test
```

The counting logic is in `src/`, and everything that touches the browser is in `src/extension/`.

## Licence

[MIT](LICENSE). Google Docs is a trademark of Google LLC. This project is not affiliated with or endorsed by Google.
