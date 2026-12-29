import { parseNative, parseKeymap } from "keyviz/adapters";
import { themes } from "keyviz/core";
import { LayerSelector } from "keyviz/controls";
import { attach, createViewer } from "keyviz/viewer";
import { SvgRenderer } from "keyviz/renderers/svg";
import { HtmlRenderer } from "keyviz/renderers/html";

const { light, dark } = themes.default;
function palette(base, background, fill, text) {
  return { ...base, background, roles: { ...base.roles, accent: { fill, text } } };
}
const lagoon = {
  id: "lagoon", name: "Lagoon",
  light: palette(light, "#E4F3EE", "#126357", "#FFFFFF"),
  dark: palette(dark, "#102A28", "#91E8D6", "#102A28"),
};
const orchid = {
  id: "orchid", name: "Orchid",
  light: palette(light, "#F7EAF1", "#80325F", "#FFFFFF"),
  dark: palette(dark, "#2D1929", "#F1ADD5", "#2D1929"),
};
const byId = (id) => document.getElementById(id);
const form = byId("page-controls");
const layer = byId("host-layer");
const error = byId("error");
const abort = new AbortController();
const { signal } = abort;
const cleanup = [];

function stop() {
  while (cleanup.length) cleanup.pop()();
}

async function read(file) {
  const response = await fetch(file, { signal });
  if (!response.ok) throw new Error(`Could not load ${file}. Serve the source files together over HTTP.`);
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

async function start() {
  const [layoutText, mapText] = await Promise.all([read("layout.json"), read("keymap.json")]);
  if (signal.aborted) return;
  const layout = unwrap(parseNative(layoutText));
  const keymap = unwrap(parseKeymap(mapText, layout));
  let keyboard;
  let map;
  let sync;

  function reset() {
    stop();
    const viewer = createViewer({
      layout, keymap, layer: "base",
      appearance: { colorMode: "system", overrides: [{ layout: "demo", id: "k1", role: "accent" }] },
      renderer: new SvgRenderer(),
      mountOptions: { interactive: true, selectOnActivate: true },
      controls: { layers: true, colorMode: true, themes: [themes.default, lagoon] },
    });
    cleanup.push(() => viewer.dispose());
    viewer.mount(byId("svg-view"));
    keyboard = viewer.keyboard;
    const html = attach(keyboard, new HtmlRenderer(), byId("html-view"), { interactive: true, selectOnActivate: true });
    cleanup.push(html);
    viewer.setHighlights([{ id: "space", label: "Physical spacebar (SVG)", style: "shortcut", keys: ["space"] }]);
    html.setHighlights([{ id: "enter", label: "Enter binding (HTML)", style: "secondary", query: { tap: "Enter" } }]);
    for (const [host, options] of [
      ["sidebar-selector", { label: "Sidebar layer" }],
      ["radio-selector", { label: "Layer buttons", presentation: "buttons" }],
    ]) {
      const control = new LayerSelector(keyboard, options);
      cleanup.push(() => control.dispose());
      control.mount(byId(host));
    }
    map = keymap;
    const log = byId("layer-log");
    log.replaceChildren();
    let latest = keyboard.getLayer();
    let count = 0;
    let metadata;
    sync = ({ appearance, state, layers, revision }) => {
      const signature = JSON.stringify(layers);
      if (metadata !== signature) {
        layer.replaceChildren(...layers.map(({ id, name }) => new Option(name, id)));
        metadata = signature;
      }
      layer.disabled = layers.length < 2;
      layer.value = state.layer ?? "";
      for (const id of ["next", "previous", "reverse", "remove-active"]) byId(id).disabled = layers.length < 2;
      for (const id of ["repeat", "remove-map"]) byId(id).disabled = !layers.length;
      byId("rename").disabled = !layers.some(({ id }) => id === "nav");
      const layerName = layers.find(({ id }) => id === state.layer)?.name ?? "No map";
      const mode = appearance.colorMode === "system" ? `system (${appearance.resolvedColorMode})` : appearance.colorMode;
      const configuration = `${layerName} · ${appearance.theme.name} · ${mode} · selection: ${state.selected.join(", ") || "none"} · revision ${revision}`;
      if (byId("configuration").textContent !== configuration) byId("configuration").textContent = configuration;
      if (latest !== state.layer) {
        latest = state.layer;
        const row = document.createElement("li");
        row.textContent = `${++count}. ${layerName} (${latest ?? "none"})`;
        log.prepend(row);
        if (log.children.length > 6) log.lastElementChild.remove();
      }
      const total = `Effective layer changes: ${count}`;
      if (byId("layer-count").textContent !== total) byId("layer-count").textContent = total;
    };
    sync(keyboard.getSnapshot());
    cleanup.push(keyboard.subscribe(sync));
  }

  function replace(next) {
    keyboard.replaceKeymap(next);
    map = next;
  }
  function bind(id, event, command) {
    byId(id).addEventListener(event, () => {
      try {
        command(byId(id).value);
        error.textContent = "";
      } catch (failure) {
        error.textContent = explain(failure);
        sync(keyboard.getSnapshot());
      }
    }, { signal });
  }
  bind("host-layer", "change", (id) => keyboard.setLayer(id));
  bind("previous", "click", () => keyboard.previousLayer());
  bind("next", "click", () => keyboard.nextLayer());
  bind("repeat", "click", () => keyboard.setLayer(keyboard.getLayer()));
  bind("reverse", "click", () => replace({ ...map, layers: [...map.layers].reverse() }));
  bind("rename", "click", () => replace({ ...map, layers: map.layers.map((layer) => layer.id === "nav" ? { ...layer, name: "Navigation (renamed)" } : layer) }));
  bind("remove-active", "click", () => replace({ ...map, layers: map.layers.filter(({ id }) => id !== keyboard.getLayer()) }));
  bind("remove-map", "click", () => replace(null));
  bind("single", "click", () => replace({ ...keymap, layers: [keymap.layers[0]] }));
  bind("restore", "click", () => replace(keymap));
  bind("invalid", "click", () => {
    const bad = structuredClone(keymap);
    bad.layers[0].bindings.push(bad.layers[0].bindings[0]);
    replace(bad);
  });
  bind("edit-theme", "click", () => keyboard.setTheme({
    ...lagoon, name: "Lagoon (edited)", light: palette(light, "#E4F3EE", "#642D7A", "#FFFFFF"),
  }));
  bind("external-theme", "click", () => keyboard.setTheme(orchid));
  bind("reset", "click", reset);
  form.addEventListener("submit", (event) => event.preventDefault(), { signal });
  for (const input of form.elements) input.disabled = false;
  reset();
}

window.addEventListener("pagehide", (event) => {
  if (event.persisted) return;
  abort.abort();
  stop();
}, { signal });
start().catch((failure) => {
  if (signal.aborted) return;
  abort.abort();
  stop();
  error.textContent = explain(failure);
  byId("configuration").textContent = "The keyboard is unavailable.";
});
