import { parseKeymap, parseNative } from "keyviz/adapters";
import { themes } from "keyviz/core";
import { createKeyboard } from "keyviz/controller";
import { attach } from "keyviz/viewer";
import { SvgRenderer } from "keyviz/renderers/svg";
import { HtmlRenderer } from "keyviz/renderers/html";

const { light, dark } = themes.default;
const lagoon = {
  id: "lagoon", name: "Lagoon",
  light: {
    ...light, background: "#E4F3EE",
    roles: { ...light.roles, accent: { fill: "#126357", text: "#FFFFFF" } },
  },
  dark: {
    ...dark, background: "#102A28",
    roles: { ...dark.roles, accent: { fill: "#91E8D6", text: "#102A28" } },
  },
};
const initial = { theme: themes.default, style: "flat", colorMode: "light", overrides: [] };
const comparison = { theme: lagoon, style: "keycap", colorMode: "dark", overrides: [{ layout: "demo", id: "k1", role: "accent" }] };
const byId = (id) => document.getElementById(id);
const form = byId("controls");
const error = byId("error");
const editor = byId("theme-json");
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

function describe({ appearance, state, layers }) {
  const layer = layers.find(({ id }) => id === state.layer).name;
  return `${appearance.theme.name} · ${appearance.style} · ${appearance.resolvedColorMode} · ${layer} · selection: ${state.selected.join(", ") || "none"}`;
}

async function start() {
  const [layoutText, mapText] = await Promise.all([read("layout.json"), read("keymap.json")]);
  if (signal.aborted) return;
  const layout = unwrap(parseNative(layoutText));
  const keymap = unwrap(parseKeymap(mapText, layout));
  const makeKeyboard = (layer, appearance) => {
    const keyboard = createKeyboard({ layout, keymap, layer, appearance });
    cleanup.push(() => keyboard.dispose());
    keyboard.setChoice("spacebar", "split");
    return keyboard;
  };
  const keyboard = makeKeyboard("base", initial);
  const other = makeKeyboard("nav", comparison);
  for (const [owner, renderer, host] of [
    [keyboard, new SvgRenderer(), "svg-view"],
    [keyboard, new HtmlRenderer(), "html-view"],
    [other, new SvgRenderer(), "comparison-view"],
  ]) {
    cleanup.push(attach(owner, renderer, byId(host), { interactive: true, selectOnActivate: true }));
  }

  const layer = byId("layer");
  layer.replaceChildren(...keyboard.getLayers().map(({ id, name }) => new Option(name, id)));
  function showStatus(id, snapshot) {
    const output = byId(id);
    const text = describe(snapshot);
    if (output.textContent !== text) output.textContent = text;
  }
  function sync(snapshot) {
    const { appearance, state } = snapshot;
    byId("style").value = appearance.style;
    byId("mode").value = appearance.colorMode;
    byId("key-role").value = appearance.overrides[0]?.role ?? "alpha";
    layer.value = state.layer;
    showStatus("configuration", snapshot);
  }
  const syncComparison = (snapshot) => showStatus("comparison-status", snapshot);
  const showTheme = () => { editor.value = JSON.stringify(keyboard.getSnapshot().appearance.theme, null, 2); };
  cleanup.push(keyboard.subscribe(sync), other.subscribe(syncComparison));
  sync(keyboard.getSnapshot());
  syncComparison(other.getSnapshot());
  showTheme();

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
  bind("style", "change", (value) => keyboard.setStyle(value));
  bind("mode", "change", (value) => keyboard.setColorMode(value));
  bind("layer", "change", (value) => keyboard.setLayer(value));
  bind("key-role", "change", (role) => keyboard.configure({ appearance: { overrides: [{ layout: "demo", id: "k1", role }] } }));
  for (const [id, theme] of [["default-theme", themes.default], ["lagoon-theme", lagoon]]) {
    bind(id, "click", () => {
      keyboard.setTheme(theme);
      showTheme();
    });
  }
  bind("apply", "click", () => {
    keyboard.setTheme(JSON.parse(editor.value));
    showTheme();
  });
  bind("invalid", "click", () => {
    const theme = structuredClone(keyboard.getSnapshot().appearance.theme);
    delete theme.dark.roles.encoder;
    keyboard.configure({ layer: keyboard.getLayer() === "base" ? "nav" : "base", appearance: { theme } });
  });
  for (const mode of ["light", "dark"]) {
    bind(`both-${mode}`, "click", () => {
      keyboard.setColorMode(mode);
      other.setColorMode(mode);
    });
  }
  bind("reset", "click", () => {
    keyboard.configure({ layer: "base", appearance: initial });
    other.configure({ layer: "nav", appearance: comparison });
    keyboard.select([]);
    other.select([]);
    showTheme();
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
  byId("configuration").textContent = "The keyboards are unavailable.";
  byId("comparison-status").textContent = "Unavailable.";
});
