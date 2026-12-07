"use strict";

const byId = id => document.getElementById(id);
const limit = 7;
const kana = [..."あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん"];
const storageKey = "mojiufo.collection.v1";
const screens = [...document.querySelectorAll(".screen")];
const statusText = {
  settling: "文字が落ち着くまでお待ちください",
  ready: "「右へ」を押し続け、狙った位置で離す",
  right: "離した位置で降下",
  edge: "端で停止中。離すと降下",
  down: "降下中", closing: "つかみ中", lift: "上昇中",
  carry: "獲得口へ搬送中", release: "獲得口へ落下中", return: "次の挑戦を準備中",
};
let collection = readCollection();
let stock = [];
let available = [];
let wordLetters = [];
let dictionary;
let lookupRequest = 0;
let machine = null;
let selected = null;
let dragged = null;
let starting = false;

function readCollection() {
  try {
    const entries = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(entries) ? entries.filter(entry => typeof entry === "string") : [];
  } catch {
    return [];
  }
}

function show(id) {
  screens.forEach(screen => { screen.hidden = screen.id !== id; });
  const target = byId(id).querySelector("h2, #start, #right");
  if (target && !target.disabled) target.focus();
}

function showTitle() {
  machine?.stop();
  machine = null;
  byId("title-total").textContent = collection.length;
  show("title");
}

function randomLetters() {
  const pool = [...kana];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 24);
}

function updateStock() {
  byId("stock-count").textContent = stock.length + " / " + limit;
  byId("stock").replaceChildren(...Array.from({ length: limit }, (_, index) => {
    const tile = document.createElement("li");
    tile.className = stock[index] ? "tile filled" : "tile";
    tile.textContent = stock[index] ?? "";
    return tile;
  }));
}

function updateControls(phase) {
  byId("right").disabled = !["ready", "right", "edge"].includes(phase);
  byId("shuffle").disabled = phase !== "ready";
  byId("machine-status").textContent = statusText[phase];
}

function acquire(character) {
  if (stock.length === limit) return false;
  stock.push(character);
  updateStock();
  if (stock.length === limit) openComposer();
  return true;
}

async function prepareGlyphs() {
  try {
    const fonts = await document.fonts.load(CraneMachine.font, kana.join(""));
    if (fonts.length) return;
  } catch (error) {
    console.warn("Could not load the bundled hiragana font", error);
  }
  CraneMachine.font = "900 54px sans-serif";
  CraneMachine.glyphs.clear();
  if (JSON.stringify(CraneMachine.glyph("あ")) === JSON.stringify(CraneMachine.glyph("い")) ||
      !kana.every(character => CraneMachine.glyph(character).length > 1)) {
    CraneMachine.font = "900 54px Hiragana";
    CraneMachine.glyphs.clear();
    throw new Error("No usable hiragana font");
  }
}

async function startRound() {
  if (starting) return;
  starting = true;
  try {
    await prepareGlyphs();
    byId("load-error").hidden = true;
    machine?.stop();
    stock = [];
    selected = null;
    dragged = null;
    updateStock();
    machine = new CraneMachine(byId("board"), acquire, updateControls);
    machine.start(randomLetters());
    show("play");
  } catch (error) {
    console.error(error);
    byId("load-error").hidden = false;
    show("title");
  } finally {
    starting = false;
  }
}

function openComposer() {
  machine.stop();
  available = [...stock];
  wordLetters = [];
  selected = null;
  dragged = null;
  byId("composer-board").hidden = stock.length === 0;
  byId("composer-empty").hidden = stock.length !== 0;
  renderLetters();
  show("compose");
}

function swap(from, to) {
  [wordLetters[from], wordLetters[to]] = [wordLetters[to], wordLetters[from]];
  selected = null;
  renderLetters(to);
}

function renderLetters(focusIndex) {
  const pool = available.map((character, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.className = "tile filled";
    button.textContent = character;
    button.setAttribute("aria-label", character + "をことばに加える");
    button.addEventListener("click", () => {
      wordLetters.push(available.splice(index, 1)[0]);
      selected = null;
      renderLetters();
      const next = byId("available-letters").children[index]?.firstElementChild ??
        byId("available-letters").lastElementChild?.firstElementChild ?? byId("complete");
      next.focus();
    });
    item.append(button);
    return item;
  });
  byId("available-letters").replaceChildren(...pool);
  byId("available-empty").hidden = available.length > 0;
  byId("letters").hidden = wordLetters.length === 0;
  byId("word-empty").hidden = wordLetters.length > 0;
  byId("arrange-help").hidden = wordLetters.length === 0;
  byId("arrange-help").textContent = wordLetters.length > 1
    ? "順番を変えるときは文字を2つ順に押します。「×」で候補に戻せます。"
    : "「×」で候補に戻せます。";
  byId("complete").disabled = wordLetters.length === 0;
  const items = wordLetters.map((character, index) => {
    const item = document.createElement("li");
    item.className = "word-letter";
    const button = document.createElement("button");
    button.className = "tile filled";
    button.textContent = character;
    button.draggable = wordLetters.length > 1;
    button.setAttribute("aria-label", (index + 1) + "番目の文字 " + character + "を並べ替える");
    button.setAttribute("aria-pressed", selected === index);
    button.addEventListener("click", () => {
      if (wordLetters.length < 2) return;
      if (selected !== null && selected !== index) {
        swap(selected, index);
      } else {
        selected = selected === index ? null : index;
        renderLetters(index);
      }
    });
    button.addEventListener("dragstart", event => {
      dragged = index;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", character);
    });
    button.addEventListener("dragover", event => {
      if (dragged === null || dragged === index) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      button.classList.add("drag-over");
    });
    button.addEventListener("dragleave", () => button.classList.remove("drag-over"));
    button.addEventListener("drop", event => {
      event.preventDefault();
      if (dragged !== null) swap(dragged, index);
      dragged = null;
    });
    button.addEventListener("dragend", () => {
      dragged = null;
      document.querySelector("#letters .drag-over")?.classList.remove("drag-over");
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-letter";
    remove.textContent = "×";
    remove.setAttribute("aria-label", (index + 1) + "番目の「" + character + "」を候補に戻す");
    remove.addEventListener("click", () => {
      available.push(wordLetters.splice(index, 1)[0]);
      selected = null;
      renderLetters();
      byId("available-letters").lastElementChild?.firstElementChild.focus();
    });
    item.append(button, remove);
    return item;
  });
  byId("letters").replaceChildren(...items);
  items[focusIndex]?.firstElementChild.focus();
}

async function checkDictionary(word) {
  const request = ++lookupRequest;
  const status = byId("dictionary-status");
  status.textContent = "辞書を確認中…";
  try {
    dictionary ??= fetch("./jmdict-readings.txt").then(async response => {
      if (!response.ok) throw new Error("JMdict unavailable");
      const data = await response.text();
      if (!data.startsWith("# JMdict ")) throw new Error("Unexpected dictionary format");
      return new Set(data.trimEnd().split(/\r?\n/).slice(1));
    });
    const readings = await dictionary;
    if (request === lookupRequest) status.textContent = readings.has(word)
      ? "JMdictにこの読みがあります。"
      : "JMdictにこの読みは見つかりませんでした。";
  } catch {
    dictionary = undefined;
    if (request === lookupRequest) status.textContent = "辞書を読み込めなかったため、確認できませんでした。";
  }
}

function completeWord() {
  if (byId("compose").hidden || wordLetters.length === 0) return;
  const word = wordLetters.join("");
  collection.push(word);
  try {
    localStorage.setItem(storageKey, JSON.stringify(collection));
    byId("save-status").textContent = "ことばコレクションに保存しました";
  } catch {
    byId("save-status").textContent = "ブラウザに保存できませんでした。このページを開いている間は確認できます。";
  }
  byId("word").textContent = word;
  checkDictionary(word);
  machine = null;
  stock = [];
  updateStock();
  byId("letters").replaceChildren();
  show("result");
}

function openCollection() {
  byId("collection-total").textContent = collection.length;
  byId("entries").replaceChildren(...[...collection].reverse().map(word => {
    const entry = document.createElement("li");
    entry.textContent = word || "（文字なし）";
    return entry;
  }));
  show("collection");
}

byId("home").addEventListener("click", event => {
  event.preventDefault();
  showTitle();
});
document.querySelectorAll(".back").forEach(button => button.addEventListener("click", showTitle));
byId("start").addEventListener("click", startRound);
byId("next").addEventListener("click", startRound);
byId("retry").addEventListener("click", startRound);
const rightButton = byId("right");
let rightPointer = null;
let rightKey = null;

rightButton.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0 || rightKey !== null) return;
  if (!machine?.moveRight() && machine?.phase !== "edge") return;
  rightPointer = event.pointerId;
  rightButton.setPointerCapture(event.pointerId);
});
rightButton.addEventListener("pointerup", event => {
  if (rightPointer !== event.pointerId) return;
  rightPointer = null;
  machine?.stopRight();
});
function cancelRightPointer(event) {
  if (rightPointer !== event.pointerId) return;
  rightPointer = null;
  machine?.cancelRight();
}
rightButton.addEventListener("pointercancel", cancelRightPointer);
rightButton.addEventListener("lostpointercapture", cancelRightPointer);
rightButton.addEventListener("keydown", event => {
  if (event.key !== " " && event.key !== "Enter") return;
  event.preventDefault();
  if (event.repeat || rightPointer !== null || rightKey !== null) return;
  if (machine?.moveRight() || machine?.phase === "edge") rightKey = event.key;
});
rightButton.addEventListener("keyup", event => {
  if (rightKey !== event.key) return;
  event.preventDefault();
  rightKey = null;
  machine?.stopRight();
});
function cancelRightInput() {
  rightPointer = null;
  rightKey = null;
  machine?.cancelRight();
}
rightButton.addEventListener("blur", cancelRightInput);
window.addEventListener("blur", cancelRightInput);
rightButton.addEventListener("click", event => {
  if (event.detail !== 0 || rightKey !== null) return;
  if (machine?.phase === "right") machine.stopRight();
  else machine?.moveRight();
});
byId("shuffle").addEventListener("click", () => machine.scatter());
byId("finish").addEventListener("click", openComposer);
byId("complete").addEventListener("click", completeWord);
byId("open-collection").addEventListener("click", openCollection);
byId("title-total").textContent = collection.length;
