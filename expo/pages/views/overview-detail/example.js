import { parseKeymap, parseNative } from "keyviz/adapters";
import { createKeyboard } from "keyviz/controller";
import { attach } from "keyviz/viewer";
import { SvgRenderer } from "keyviz/renderers/svg";
import { HtmlRenderer } from "keyviz/renderers/html";

const get = (id) => document.getElementById(id);
const target = get("target");
const layer = get("layer");
const choice = get("spacebar");
const cluster = ["space-left", "space-right"];
const views = {
  svg: { host: get("svg-view"), renderer: new SvgRenderer() },
  html: { host: get("html-view"), renderer: new HtmlRenderer() },
};
const abort = new AbortController();
const { signal } = abort;
const cleanup = [];

async function read(file) {
  const response = await fetch(file, { signal });
  if (!response.ok) throw new Error(`Could not load ${file}. Serve the example files together over HTTP.`);
  return response.text();
}

function unwrap(result) {
  if (result.ok) return result.value;
  const [diagnostic] = result.diagnostics;
  throw new Error(`${diagnostic.code} at ${diagnostic.path || "/"}: ${diagnostic.message}`);
}

function report(error) {
  get("error").textContent = [error.code, error.diagnostics?.[0]?.path, error.message].filter(Boolean).join(" · ");
}

function dispose() {
  abort.abort();
  while (cleanup.length) cleanup.pop()();
}

async function start() {
  const [layoutText, keymapText] = await Promise.all([read("layout.json"), read("keymap.json")]);
  const layout = unwrap(parseNative(layoutText));
  const keymap = unwrap(parseKeymap(keymapText, layout));
  const keyboard = createKeyboard({ layout, keymap, layer: "base" });
  cleanup.push(() => keyboard.dispose());
  for (const { host, renderer } of Object.values(views)) {
    cleanup.push(attach(keyboard, renderer, host, { interactive: true, selectOnActivate: true }));
  }

  function show() {
    const { state, revision, layers } = keyboard.getSnapshot();
    layer.value = state.layer;
    choice.value = state.choices.spacebar;
    const label = layers.find(({ id }) => id === state.layer).name;
    get("configuration").textContent = `${label} · selection: ${state.selected.join(", ") || "none"} · revision ${revision}`;
    const cameras = Object.fromEntries(Object.entries(views).map(([name, { renderer }]) => [name, renderer.getViewport()]));
    get("viewports").textContent = JSON.stringify(cameras, null, 2);

    const { crop, visibleKeys } = cameras[target.value];
    get("clear-crop").disabled = crop === undefined;
    get("clear-isolation").disabled = visibleKeys === undefined;
    const restrictions = [];
    if (crop) restrictions.push("Cropped through the spaces.");
    if (visibleKeys) restrictions.push(visibleKeys.length
      ? "Only the two space keys are allowed."
      : "None of the isolated keys are available.");
    get("restrictions").textContent = `${target.selectedOptions[0].text}: ${restrictions.join(" ") || "No crop or isolation."}`;
  }

  function change(command) {
    try {
      command();
      get("error").textContent = "";
      show();
    } catch (error) {
      report(error);
    }
  }

  const commands = {
    zoom: ({ renderer, host }) => renderer.setZoom(2, { x: host.clientWidth / 4, y: host.clientHeight * 0.8 }),
    pan: ({ renderer }) => renderer.panBy(20, -10),
    fit: ({ renderer }) => renderer.fitKeys(cluster, { padding: 0 }),
    crop: ({ renderer }) => renderer.cropTo({ minX: -0.5, minY: 2.75, maxX: 1.5, maxY: 3.5 }),
    clearCrop: ({ renderer }) => renderer.cropTo(null),
    isolate: ({ renderer }) => renderer.setVisibleKeys(cluster),
    clearIsolation: ({ renderer }) => renderer.setVisibleKeys(null),
    reset: ({ renderer }) => renderer.resetViewport(),
  };
  cleanup.push(keyboard.subscribe(show));
  layer.addEventListener("change", () => change(() => keyboard.setLayer(layer.value)), { signal });
  choice.addEventListener("change", () => change(() => keyboard.setChoice("spacebar", choice.value)), { signal });
  target.addEventListener("change", show, { signal });
  for (const button of document.querySelectorAll("[data-camera]")) {
    button.addEventListener("click", () => change(() => commands[button.dataset.camera](views[target.value])), { signal });
  }
  get("reset").addEventListener("click", () => change(() => {
    for (const { renderer } of Object.values(views)) renderer.resetViewport();
    keyboard.setLayer("base");
    keyboard.setChoice("spacebar", "one");
    keyboard.select([]);
    target.value = "html";
  }), { signal });
  show();
  get("settings").disabled = get("camera").disabled = false;
}

window.addEventListener("pagehide", (event) => {
  if (!event.persisted) dispose();
}, { signal });
start().catch((error) => {
  if (signal.aborted) return;
  dispose();
  report(error);
  get("configuration").textContent = "The keyboards are unavailable.";
});
