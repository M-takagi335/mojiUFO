import { copyFile, mkdir } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const dist = new URL("dist/", root);
await mkdir(new URL("vendor/", dist), { recursive: true });

const files = {
  "index.html": "index.html",
  "style.css": "style.css",
  "game.js": "game.js",
  "machine.js": "machine.js",
  "data/jmdict-readings.txt": "jmdict-readings.txt",
  "node_modules/matter-js/build/matter.min.js": "vendor/matter.min.js",
  "node_modules/matter-js/LICENSE": "vendor/matter-LICENSE.txt",
  "node_modules/@fontsource/noto-sans-jp/files/noto-sans-jp-119-900-normal.woff2": "vendor/hiragana.woff2",
  "node_modules/@fontsource/noto-sans-jp/LICENSE": "vendor/hiragana-LICENSE.txt",
};
await Promise.all(Object.entries(files).map(([from, to]) =>
  copyFile(new URL(from, root), new URL(to, dist))));
