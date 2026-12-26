// Reads Google Docs' addresses. No browser code.

const DOCUMENT = /^\/document\/(?:u\/\d+\/)?d\/(?!e\/)[^/]+/;
const CREATE = /^\/document\/(?:u\/\d+\/)?create\/?$/;

/** "/document/d/<id>", or null if this is not a document that can be edited or viewed in Google Docs. */
export const documentPath = (pathname) => pathname.match(DOCUMENT)?.[0] ?? null;

/** A new document loads at this address, which Google then changes without loading the page again. */
export const isBeingCreated = (pathname) => CREATE.test(pathname);
