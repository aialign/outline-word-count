// Runs in Google Docs' own page, because its text interface is not visible to ordinary content scripts.
// It only reads. It passes the text to the extension's script in the same tab, and nowhere else.
(() => {
  const POLL = 100;
  const PAUSE = 400; // Text is passed on after typing has stopped for this long.
  const LOST_AFTER = 50; // Polls without an answer before the text counts as unreadable.

  let text = null;
  let version = 0;
  let sentVersion = -1;
  let changedAt = 0;
  let offset;
  let tab;
  let failures = 0;
  let busy = false;

  const send = (type, detail) =>
    document.dispatchEvent(new CustomEvent(`outline-word-count:${type}`, { detail: JSON.stringify(detail) }));

  // Any name is accepted, and passing one avoids touching the page-wide setting other extensions use.
  const read = () => window._docs_annotate_getAnnotatedText("outline-word-count");

  async function poll() {
    if (busy || document.hidden) return;
    busy = true;
    try {
      const currentTab = new URLSearchParams(location.search).get("tab") ?? "t.0";
      if (currentTab !== tab) {
        tab = currentTab;
        sentVersion = -1;
        send("tab", { tab });
      }

      const live = await read();
      const nextText = live.getText();
      if (typeof nextText !== "string") throw new TypeError("No text");
      const starts = (live.getSelection() ?? []).map(({ start }) => start).filter(Number.isInteger);
      const nextOffset = starts.length > 0 ? Math.min(...starts) : null;
      failures = 0;

      if (nextText !== text) {
        text = nextText;
        version += 1;
        changedAt = performance.now();
      }
      const caretMoved = nextOffset !== offset;
      offset = nextOffset;

      if (version !== sentVersion) {
        if (sentVersion < 0 || performance.now() - changedAt >= PAUSE) {
          sentVersion = version;
          send("text", { tab, version, text, offset });
        }
      } else if (caretMoved) {
        send("caret", { tab, version, offset });
      }
    } catch {
      failures += 1;
      if (failures === LOST_AFTER && text !== null) {
        text = null;
        sentVersion = -1;
        send("lost", {});
      }
    } finally {
      busy = false;
    }
  }

  document.addEventListener("outline-word-count:hello", () => {
    tab = undefined;
    sentVersion = -1;
  });
  setInterval(poll, POLL);
})();
