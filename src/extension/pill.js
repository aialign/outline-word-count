import { pillCounts } from "../sections.js";
import { pillText } from "../wording.js";

const ID = "outline-word-count-pill";

export function drawPill(state, caret) {
  let pill = document.getElementById(ID);
  if (!state || caret < 0) {
    pill?.remove();
    return;
  }
  if (!pill) {
    pill = document.createElement("div");
    pill.id = ID;
    document.body.append(pill);
  }
  const text = pillText(pillCounts(state.analysis, caret));
  if (pill.textContent !== text) pill.textContent = text;
  pill.classList.toggle("dark", isDark());
}

function isDark() {
  const [r, g, b] = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g)?.map(Number) ?? [255, 255, 255];
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
}
