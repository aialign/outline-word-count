// Fetches the current tab from Google Docs' own export, for its heading levels. This is the
// extension's only network request, and it goes to the document that is already open.

const DOCUMENT = /^\/document\/(?:u\/\d+\/)?d\/(?!e\/)[^/]+/;

export const isDocument = () => DOCUMENT.test(location.pathname);

export async function fetchExport(tab) {
  const query = new URLSearchParams({ format: "html", tab });
  const account = new URLSearchParams(location.search).get("authuser");
  if (account !== null) query.set("authuser", account);

  const response = await fetch(`${location.pathname.match(DOCUMENT)[0]}/export?${query}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`Export refused: ${response.status}`);
  return parseExport(await response.text());
}

function parseExport(html) {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  for (const mark of body.querySelectorAll('sup > a[href^="#ftnt"], sup > a[href^="#cmnt"]')) mark.remove();

  const blocks = [];
  for (const element of body.querySelectorAll("p, h1, h2, h3, h4, h5, h6, li")) {
    if (element.localName === "li" && element.querySelector("p, h1, h2, h3, h4, h5, h6")) continue;
    // Headers, footers, notes and comments sit in blocks of their own around the main text.
    if (element.closest("div")) continue;
    blocks.push({
      text: element.textContent,
      level: /^h[1-6]$/.test(element.localName) ? Number(element.localName[1]) : 0,
      title: element.matches(".title, .subtitle"),
    });
  }
  return blocks;
}
