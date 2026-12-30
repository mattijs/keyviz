import { parseKeymap, parseNative } from "keyviz/adapters";
import { createKeyboard } from "keyviz/controller";
import { SvgRenderer } from "keyviz/renderers/svg";
import { HtmlRenderer } from "keyviz/renderers/html";
import { attach } from "keyviz/viewer";

// Expo labels in physical reading order, not QMK or VIA keycodes.
const legends = {
  zoom65: [
    "Esc|1|2|3|4|5|6|7|8|9|0|-|=|Backspace|Vol",
    "Tab|Q|W|E|R|T|Y|U|I|O|P|[|]|\\|Del",
    "Caps Lock|A|S|D|F|G|H|J|K|L|;|'|Enter|PgUp",
    "Shift|Z|X|C|V|B|N|M|,|.|/|Shift|↑|PgDn",
    "Control|Super|Alt|Space|Alt|Fn|←|↓|→",
  ],
  prophet: [
    "Esc|1|2|3|4|5|6|7|8|9|0|-|=|Backspace",
    "Tab|Q|W|E|R|T|Y|U|I|O|P|[|]|\\",
    "Caps Lock|A|S|D|F|G|H|J|K|L|;|'|Enter",
    "Shift|Z|X|C|V|B|N|M|,|.|/|Shift",
    "Control|Alt|Space|Alt|Control",
  ],
};
const modifiers = new Set(["Backspace", "Tab", "Caps Lock", "Shift", "Control", "Super", "Alt", "Space", "Fn"]);
const accents = new Set(["Esc", "Enter"]);
const template = document.querySelector("#review-view");
const review = document.querySelector("#review");
const mode = document.querySelector("#mode");
const scale = document.querySelector("#scale");
const layer = document.querySelector("#sonsei-layer");
const thumb = document.querySelector("#sonsei-thumb");
const reset = document.querySelector("#reset");
const abort = new AbortController();
const { signal } = abort;
const boards = [...review.querySelectorAll(".review-board")].map((section) => ({
  section,
  name: section.querySelector("h2").textContent,
  status: section.querySelector(".review-state"),
  error: section.querySelector(".review-error"),
  retry: section.querySelector(".retry"),
  views: section.querySelector(".review-views"),
  session: null,
}));

function unwrap(parsed, file) {
  if (parsed.ok) return parsed.value;
  const [diagnostic] = parsed.diagnostics;
  throw new Error(`${file}: ${diagnostic.code} at ${diagnostic.path || "/"}: ${diagnostic.message}`);
}

async function read(path) {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error(`Could not load ${path} (HTTP ${response.status}).`);
  return response.text();
}

function labeledMap(layout, rows) {
  const physical = layout.layouts.find(({ id }) => id === layout.defaultLayout);
  const keysByRow = new Map();
  for (const key of physical.elements) {
    if (!key.address) continue;
    const row = keysByRow.get(key.pose.y) ?? [];
    row.push(key);
    keysByRow.set(key.pose.y, row);
  }
  if (keysByRow.size !== rows.length) throw new Error(`${layout.name}: the Expo legends don't match its rows.`);
  const overrides = [];
  const bindings = [...keysByRow.entries()].sort(([a], [b]) => a - b).flatMap(([, keys], row) => {
    const names = rows[row]?.split("|");
    if (names?.length !== keys.length) throw new Error(`${layout.name}: the Expo legends don't match row ${row + 1}.`);
    return keys.sort((a, b) => a.pose.x - b.pose.x).map(({ id, address }, column) => {
      const tap = names[column];
      const role = modifiers.has(tap) ? "modifier" : accents.has(tap) ? "accent" : null;
      if (role) overrides.push({ layout: physical.id, id, role });
      return { target: address, tap };
    });
  });
  return {
    keymap: unwrap(parseKeymap({ schemaVersion: 1, layoutId: layout.id, layers: [{ id: "base", name: "Base", bindings }] }, layout), "Expo legends"),
    overrides,
  };
}

function scrollFrame(event) {
  const scroll = event.currentTarget;
  if (event.target !== scroll || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const direction = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
  if (!direction) return;
  event.preventDefault();
  scroll.scrollLeft += direction * scroll.clientWidth / 5;
}

function mountPair(board, keyboard, explorer) {
  const cleanups = [];
  let count = 0;
  let lastActivation = "";
  const scrolls = [];
  const initialLayer = keyboard.getLayer();
  const { minX, minY, maxX, maxY } = keyboard.getSnapshot().scene.bounds;
  function refresh() {
    const { state, scene } = keyboard.getSnapshot();
    const selected = scene.elements.find(({ id }) => id === state.selected[0]);
    const name = selected ? `${selected.legends[0]?.text ?? selected.accessibleName} (${selected.id})` : "none";
    board.status.textContent = `Selected: ${name} · ${count} ${count === 1 ? "activation" : "activations"}${lastActivation}`;
    if (explorer) {
      layer.value = state.layer;
      const position = scene.elements.find(({ id }) => id === "k56");
      const token = position?.actions?.raw;
      thumb.textContent = `k56 · raw token ${token ?? "unavailable"}`;
    }
  }

  function size() {
    const pixelsPerUnit = Number(scale.value);
    for (const mount of board.views.querySelectorAll(".view-mount")) {
      mount.style.width = `${(maxX - minX) * pixelsPerUnit}px`;
      mount.style.height = `${(maxY - minY) * pixelsPerUnit}px`;
    }
  }

  function dispose() {
    for (const cleanup of cleanups.reverse()) cleanup();
    keyboard.dispose();
    board.views.replaceChildren();
    board.views.hidden = true;
  }

  try {
    board.views.hidden = false;
    for (const [name, Renderer] of [["SVG", SvgRenderer], ["HTML", HtmlRenderer]]) {
      const view = template.content.firstElementChild.cloneNode(true);
      const scroll = view.querySelector(".view-scroll");
      const focus = view.querySelector(".view-focus");
      view.querySelector("h3").textContent = name;
      scroll.setAttribute("aria-label", `${board.name} ${name} scroll area`);
      // Key presses inside the board remain renderer-owned.
      scroll.addEventListener("keydown", scrollFrame);
      cleanups.push(() => scroll.removeEventListener("keydown", scrollFrame));
      scrolls.push(scroll);
      board.views.append(view);
      cleanups.push(attach(keyboard, new Renderer(), view.querySelector(".view-mount"), {
        interactive: true,
        selectOnActivate: true,
        onEvent(event) {
          if (event.type === "focus") focus.textContent = `Focus: ${event.elementId}`;
          if (event.type === "blur") focus.textContent = "Focus: none";
          if (event.type !== "activate") return;
          count++;
          lastActivation = ` · ${name} / ${event.input} / ${event.elementId}`;
          refresh();
        },
      }));
    }
    size();
    cleanups.push(keyboard.subscribe(refresh));
    if (explorer) {
      layer.replaceChildren(...keyboard.getLayers().map(({ id, name }) => new Option(`${id} · ${name}`, id)));
      layer.disabled = false;
    }
    refresh();
    return {
      keyboard, size, dispose,
      reset() {
        count = 0;
        lastActivation = "";
        keyboard.configure({ layer: initialLayer, appearance: { colorMode: "light" } });
        keyboard.select([]);
        size();
        for (const scroll of scrolls) scroll.scrollLeft = 0;
        refresh();
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

async function load(board) {
  const id = board.section.id;
  const explorer = id === "sonsei";
  if (board.retry.getAttribute("aria-disabled") === "true") return;
  board.retry.setAttribute("aria-disabled", "true");
  board.error.textContent = "";
  board.status.textContent = `Loading ${board.name}…`;
  try {
    const layoutFile = `${id}.json`;
    const mapFile = "sonsei-keymap.json";
    const [layoutText, mapText] = await Promise.all([read(layoutFile), explorer && read(mapFile)]);
    if (signal.aborted) return;
    const layout = unwrap(parseNative(layoutText), layoutFile);
    const { keymap, overrides } = explorer
      ? { keymap: unwrap(parseKeymap(mapText, layout), mapFile), overrides: [] }
      : labeledMap(layout, legends[id]);
    const keyboard = createKeyboard({ layout, keymap, appearance: { colorMode: mode.value, overrides } });
    board.session = mountPair(board, keyboard, explorer);
    if (board.retry === document.activeElement) board.views.querySelector(".view-scroll").focus();
    board.retry.hidden = true;
  } catch (error) {
    if (signal.aborted) return;
    if (explorer) {
      layer.disabled = true;
      thumb.textContent = "k56 — layer data unavailable";
    }
    board.status.textContent = `${board.name} is unavailable.`;
    board.error.textContent = `${error.message} Restore the staged source files, then retry ${board.name}.`;
    board.retry.hidden = false;
  } finally {
    board.retry.removeAttribute("aria-disabled");
  }
}

function updateMode() {
  review.dataset.mode = mode.value;
  for (const { session } of boards) session?.keyboard.setColorMode(mode.value);
}
mode.addEventListener("change", updateMode, { signal });
scale.addEventListener("change", () => {
  for (const { session } of boards) session?.size();
}, { signal });
layer.addEventListener("change", () => {
  boards.find(({ section }) => section.id === "sonsei").session.keyboard.setLayer(layer.value);
}, { signal });
reset.addEventListener("click", () => {
  mode.value = "light";
  scale.value = "44";
  review.dataset.mode = mode.value;
  for (const { session } of boards) session?.reset();
}, { signal });
window.addEventListener("pagehide", (event) => {
  if (event.persisted) return;
  abort.abort();
  for (const { session } of boards) session?.dispose();
}, { signal });
updateMode();
for (const board of boards) {
  board.retry.addEventListener("click", () => load(board), { signal });
  load(board);
}
