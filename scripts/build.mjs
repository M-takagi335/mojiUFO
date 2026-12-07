import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const dist = new URL("dist/", root);
await mkdir(new URL("vendor/", dist), { recursive: true });

const files = {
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

const readText = async (file, base = root) =>
  (await readFile(new URL(file, base), "utf8")).replace(/\r\n/g, "\n");
const [template, css, matter, machine, game, font] = await Promise.all([
  readText("index.html"),
  readText("style.css", dist),
  readText("vendor/matter.min.js", dist),
  readText("machine.js", dist),
  readText("game.js", dist),
  readFile(new URL("vendor/hiragana.woff2", dist)),
]);

// Keep the start screen, its scripts, and the collision font in the same cacheable response.
const styles = css.replace("./vendor/hiragana.woff2", "data:font/woff2;base64," + font.toString("base64"));
const script = source => "<script>\n" + source.replace(/<\/script/gi, "<\\/script") + "\n</script>";
const scriptTag = /<script defer src="\.\/([^"]+)"><\/script>/g;
const sources = { "vendor/matter.min.js": matter, "machine.js": machine, "game.js": game };
const scripts = [...template.matchAll(scriptTag)].map(([, path]) => script(sources[path]));
const page = template
  .replace('<link rel="stylesheet" href="./style.css">', () => "<style>\n" + styles + "\n</style>")
  .replaceAll(scriptTag, "")
  .replace("</body>", () => scripts.join("\n") + "\n</body>");
const version = createHash("sha256").update(page).digest("hex").slice(0, 12);
const release = "play-" + version + ".html";
await Promise.all(["index.html", release].map(file => writeFile(new URL(file, dist), page)));
console.log("Release page: " + release);
