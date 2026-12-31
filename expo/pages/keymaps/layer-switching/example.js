import { parseKeymap, parseNative } from "keyviz/adapters";
import { createKeyboard } from "keyviz/controller";
import { attach } from "keyviz/viewer";
import { SvgRenderer } from "keyviz/renderers/svg";
import { HtmlRenderer } from "keyviz/renderers/html";

const form = document.querySelector("#controls");
const layer = form.querySelector("#layer");
const configuration = document.querySelector("#configuration");
const activation = document.querySelector("#activation");
const error = document.querySelector("#error");
const abort = new AbortController();
const { signal } = abort;
const cleanup = [];

async function read(path) {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error(`Could not load ${path}. Serve the source files together over HTTP.`);
  return response.text();
}

function explain(failure) {
  const [diagnostic] = failure.diagnostics ?? [];
  return diagnostic ? `${diagnostic.code} at ${diagnostic.path || "/"}: ${diagnostic.message}` : failure.message;
}

function unwrap(result) {
  if (result.ok) return result.value;
  throw new Error(explain(result));
}

function stop() {
  abort.abort();
  while (cleanup.length) cleanup.pop()();
}

async function start() {
  const [layoutText, mapText] = await Promise.all([read("layout.json"), read("keymap.json")]);
  if (signal.aborted) return;
  const layout = unwrap(parseNative(layoutText));
  const keymap = unwrap(parseKeymap(mapText, layout));
  const keyboard = createKeyboard({ layout, keymap });
  cleanup.push(() => keyboard.dispose());
  let activations = 0;
  const highlights = {
    SVG: [{ id: "enter", label: "Enter binding (SVG)", style: "shortcut", query: { tap: "Enter" } }],
    HTML: [{ id: "space", label: "Physical spacebar (HTML)", style: "secondary", keys: ["space"] }],
  };
  const resetViews = [];

  for (const [name, renderer] of [["SVG", new SvgRenderer()], ["HTML", new HtmlRenderer()]]) {
    const view = attach(keyboard, renderer, document.querySelector(`#${name.toLowerCase()}-view`), {
      interactive: true,
      selectOnActivate: true,
      onEvent(event) {
        if (event.type !== "activate") return;
        activations += 1;
        activation.textContent = `${name} · ${event.elementId} · ${event.input} · ${activations} ${activations === 1 ? "activation" : "activations"}`;
      },
    });
    cleanup.push(view);
    const toggle = form.querySelector(`#${name.toLowerCase()}-highlights`);
    const mark = (enabled) => {
      view.setHighlights(enabled ? highlights[name] : []);
      toggle.setAttribute("aria-pressed", String(enabled));
    };
    toggle.addEventListener("click", () => mark(toggle.getAttribute("aria-pressed") !== "true"), { signal });
    resetViews.push(() => mark(true));
    mark(true);
    if (name === "SVG") {
      const hold = form.querySelector("#svg-hold");
      const setHold = (enabled) => {
        view.setPressed(enabled ? ["k1"] : []);
        hold.setAttribute("aria-pressed", String(enabled));
      };
      hold.addEventListener("click", () => setHold(hold.getAttribute("aria-pressed") !== "true"), { signal });
      resetViews.push(() => setHold(false));
    }
  }

  const initial = keyboard.getSnapshot();
  const firstLayer = keyboard.getLayer();
  layer.replaceChildren(...keyboard.getLayers().map(({ id, name }) => new Option(name, id)));
  function sync(snapshot) {
    const { state, revision } = snapshot;
    layer.value = state.layer;
    configuration.textContent = `${layer.selectedOptions[0].text} · selection: ${state.selected.join(", ") || "none"} · revision ${revision}`;
  }
  cleanup.push(keyboard.subscribe(sync));
  sync(initial);

  function run(command) {
    try {
      command();
      error.textContent = "";
    } catch (failure) {
      error.textContent = explain(failure);
      sync(keyboard.getSnapshot());
    }
  }
  function editHome(change) {
    const copy = structuredClone(keymap);
    const home = copy.layers.find(({ id }) => id === "nav").bindings.find(({ tap }) => tap === "Home");
    change(home);
    keyboard.replaceKeymap(copy);
  }
  function onClick(id, command) {
    form.querySelector(id).addEventListener("click", () => run(command), { signal });
  }
  layer.addEventListener("change", () => run(() => keyboard.setLayer(layer.value)), { signal });
  onClick("#edit", () => editHome((home) => { home.legends = [{ text: "Top", anchor: "center" }]; }));
  onClick("#restore", () => keyboard.replaceKeymap(keymap));
  onClick("#invalid", () => editHome((home) => { home.target = { kind: "matrix", row: 1, col: 99 }; }));
  onClick("#reset", () => {
    keyboard.replaceKeymap(keymap);
    keyboard.setLayer(firstLayer);
    keyboard.select([]);
    resetViews.forEach((reset) => reset());
    activations = 0;
    activation.textContent = "No activation yet.";
  });
  form.addEventListener("submit", (event) => event.preventDefault(), { signal });
  for (const control of form.elements) control.disabled = false;
}

window.addEventListener("pagehide", (event) => {
  if (!event.persisted) stop();
}, { signal });
start().catch((failure) => {
  if (signal.aborted) return;
  stop();
  error.textContent = explain(failure);
  configuration.textContent = "The keyboard is unavailable.";
});
