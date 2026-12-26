import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { documentPath, isBeingCreated } from "../src/address.js";

const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
const pattern = (glob) => new RegExp(`^${glob.split("*").map((x) => x.replace(/[.?/]/g, "\\$&")).join(".*")}$`);
const injected = (url) =>
  manifest.content_scripts.every(({ matches }) => matches.some((glob) => pattern(glob).test(url)));

// Where each way of making a document loaded its page. Recorded 26 December 2026, except the second account.
const NEW_DOCUMENTS = {
  "docs.new": "https://docs.google.com/document/u/0/create?usp=dot_new&authuser=0",
  "the Google Docs home page": "https://docs.google.com/document/u/0/create?usp=docs_home&ths=true",
  "Google Drive": "https://docs.google.com/document/create?usp=drive_web",
  "docs.new, in a second account": "https://docs.google.com/document/u/1/create?usp=dot_new&authuser=1",
  "File > New": "https://docs.google.com/document/u/0/create?usp=docs_web",
};

for (const [route, url] of Object.entries(NEW_DOCUMENTS)) {
  test(`a new document from ${route} is recognised`, () => {
    assert.ok(injected(url));
    assert.ok(isBeingCreated(new URL(url).pathname));
    assert.equal(documentPath(new URL(url).pathname), null);
  });
}

test("ordinary documents are recognised", () => {
  for (const path of ["/document/d/abc", "/document/u/1/d/abc"]) {
    assert.ok(injected(`https://docs.google.com${path}/edit?tab=t.0`));
    assert.equal(documentPath(`${path}/edit`), path);
    assert.ok(!isBeingCreated(`${path}/edit`));
  }
});

test("other pages are left alone", () => {
  assert.equal(documentPath("/document/d/e/2PACX-abc/pub"), null);
  for (const path of ["/document/u/0/", "/spreadsheets/create", "/spreadsheets/d/abc/edit"]) {
    assert.ok(!injected(`https://docs.google.com${path}`), path);
    assert.ok(!isBeingCreated(path));
  }
});
