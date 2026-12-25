// Content scripts cannot be modules, so this loads the one that is.
import((globalThis.browser ?? globalThis.chrome).runtime.getURL("src/extension/main.js")).then(({ start }) => start());
