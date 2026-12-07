import { mkdir, readFile, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";

const upstream = "https://www.edrdg.org/pub/Nihongo/JMdict_e.gz";
const input = process.argv[2];
const compressed = input ? await readFile(input) : await download();
const xml = gunzipSync(compressed).toString("utf8");
const version = xml.match(/<!--\s*JMdict created: (\d{4}-\d{2}-\d{2})\s*-->/)?.[1];
if (!version) throw new Error("JMdict release date not found");

const readings = new Set();
for (const [, reading] of xml.matchAll(/<reb>([^<]+)<\/reb>/g)) {
  const hiragana = reading.normalize("NFC").replace(/[ァ-ヶ]/g,
    character => String.fromCodePoint(character.codePointAt(0) - 0x60));
  if (/^[ぁ-ゖー]{1,7}$/u.test(hiragana)) readings.add(hiragana);
}
if (readings.size < 10000 || !readings.has("さくら")) {
  throw new Error("JMdict is incomplete");
}

const directory = new URL("../data/", import.meta.url);
await mkdir(directory, { recursive: true });
const header = "# JMdict " + version + " | © Jim Breen and EDRDG | CC BY-SA 4.0 | " + upstream;
await writeFile(new URL("jmdict-readings.txt", directory), [header, ...[...readings].sort(), ""].join("\n"));
console.log("JMdict " + version + ": " + readings.size + " readings");

async function download() {
  const response = await fetch(upstream, { signal: AbortSignal.timeout(90000) });
  if (!response.ok) throw new Error("JMdict download failed: " + response.status);
  return new Uint8Array(await response.arrayBuffer());
}
