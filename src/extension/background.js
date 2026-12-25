// The toolbar icon's right-click menu.
import { browser } from "./browser.js";
import { DISPLAYS, getDisplay, setDisplay } from "./settings.js";

let building = Promise.resolve();

function buildMenu() {
  building = building.then(async () => {
    const display = await getDisplay();
    await browser.contextMenus.removeAll();
    for (const { id, title } of DISPLAYS) {
      browser.contextMenus.create({ id, title, type: "radio", checked: id === display, contexts: ["action"] });
    }
  });
  return building;
}

browser.runtime.onInstalled.addListener(buildMenu);
browser.runtime.onStartup.addListener(buildMenu);
browser.contextMenus.onClicked.addListener(({ menuItemId }) => setDisplay(menuItemId));
