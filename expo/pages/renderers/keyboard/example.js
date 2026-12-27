import { parseKeymap, parseNative } from "keyviz/adapters";
import { compileScene, createState, reduceState } from "keyviz/core";
import { SvgRenderer } from "keyviz/renderers/svg";
import { HtmlRenderer } from "keyviz/renderers/html";

const controls = document.querySelector("#controls");
const layer = controls.querySelector("#layer");
const choice = controls.querySelector("#spacebar");
const reset = controls.querySelector("#reset");
const result = document.querySelector("#result");
const error = document.querySelector("#error");
const abort = new AbortController();
const { signal } = abort;
const views = [
  { name: "SVG", host: document.querySelector("#svg-view"), view: new SvgRenderer() },
  { name: "HTML", host: document.querySelector("#html-view"), view: new HtmlRenderer() },
];

async function read(path) {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error(`Could not load ${path}. Serve the source files together over HTTP.`);
  return response.text();
}

function unwrap(parsed) {
  if (parsed.ok) return parsed.value;
  const [diagnostic] = parsed.diagnostics;
  throw new Error(`${diagnostic.code} at ${diagnostic.path || "/"}: ${diagnostic.message}`);
}

async function start() {
  const [layoutText, mapText] = await Promise.all([read("layout.json"), read("keymap.json")]);
  const layout = unwrap(parseNative(layoutText));
  const keymap = unwrap(parseKeymap(mapText, layout));
  const initial = createState({ layout, keymap });
  let state = initial;
  let count = 0;

  function syncControls() {
    layer.value = state.state.layer;
    choice.value = state.state.choices.spacebar;
  }

  function show(next) {
    if (next !== state) {
      const scene = compileScene(next);
      for (const { view } of views) view.update(scene);
      state = next;
    }
    syncControls();
  }

  const scene = compileScene(initial);
  for (const { name, host, view } of views) {
    view.mount(host, scene, {
      interactive: true,
      onEvent(event) {
        if (event.type !== "activate") return;
        show(reduceState(state, { type: "select", ids: [event.elementId] }));
        count += 1;
        result.textContent = `${name} · ${event.elementId} · ${event.input} · ${count} ${count === 1 ? "activation" : "activations"}`;
      },
    });
  }
  layer.addEventListener("change", () => show(reduceState(state, { type: "setLayer", layer: layer.value })), { signal });
  choice.addEventListener("change", () => show(reduceState(state, { type: "setChoice", option: "spacebar", choice: choice.value })), { signal });
  reset.addEventListener("click", () => {
    show(initial);
    count = 0;
    result.textContent = "No activation yet.";
  }, { signal });
  controls.addEventListener("submit", (event) => event.preventDefault(), { signal });
  syncControls();
  result.textContent = "No activation yet.";
  layer.disabled = choice.disabled = reset.disabled = false;
}

window.addEventListener("pagehide", (event) => {
  if (event.persisted) return;
  abort.abort();
  for (const { view } of views) view.dispose();
}, { signal });
start().catch((failure) => {
  if (signal.aborted) return;
  for (const { view } of views) view.dispose();
  error.textContent = failure.message;
  result.textContent = "The keyboard is unavailable.";
});
