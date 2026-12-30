import { parseKeymap, parseNative } from "keyviz/adapters";
import { findKeysByBinding, themes } from "keyviz/core";
import { createKeyboard } from "keyviz/controller";
import { attach } from "keyviz/viewer";
import { SvgRenderer } from "keyviz/renderers/svg";
import { HtmlRenderer } from "keyviz/renderers/html";

const get = (id) => document.getElementById(id);
const layer = get("layer");
const mode = get("mode");
const palette = get("palette");
const enter = { tap: "Enter" };
const groups = [
  { id: "pair", label: "Example chord", keys: ["k1", "k2"], style: "shortcut" },
  { id: "return", label: "Enter binding", query: enter, style: "secondary" },
];
const defaultTheme = themes.default;
const exampleTheme = {
  ...defaultTheme, id: "example", name: "Example",
  light: { ...defaultTheme.light, highlights: {
    shortcut: { fill: "#146255", text: "#FFFFFF", stroke: "#073A31" },
    secondary: { fill: "#FED7AA", text: "#351801", stroke: "#9A3412" },
  } },
  dark: { ...defaultTheme.dark, highlights: {
    shortcut: { fill: "#99F6E4", text: "#042F2A", stroke: "#115E59" },
    secondary: { fill: "#FCA5A5", text: "#450A0A", stroke: "#991B1B" },
  } },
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
  const initialAppearance = { theme: exampleTheme, colorMode: "light" };
  const keyboard = createKeyboard({ layout, keymap, layer: "base", appearance: initialAppearance });
  cleanup.push(() => keyboard.dispose());
  const views = [
    { id: "svg", renderer: new SvgRenderer() },
    { id: "html", renderer: new HtmlRenderer() },
  ].map(({ id, renderer }) => {
    const attachment = attach(keyboard, renderer, get(`${id}-view`), { interactive: true, selectOnActivate: true });
    cleanup.push(attachment);
    const checkboxes = groups.map((group) => get(`${id}-${group.id}`));
    const defaults = checkboxes.map((checkbox) => checkbox.defaultChecked);
    return { attachment, checkboxes, defaults, enabled: defaults };
  });

  function setGroups(view, enabled) {
    view.attachment.setHighlights(groups.filter((_, i) => enabled[i]));
    view.enabled = enabled;
  }

  function show() {
    const { state, revision, scene, appearance, layers } = keyboard.getSnapshot();
    const matches = findKeysByBinding(scene, enter);
    layer.value = state.layer;
    mode.value = appearance.colorMode;
    palette.value = appearance.theme.id;
    for (const { checkboxes, enabled } of views) {
      checkboxes.forEach((checkbox, i) => { checkbox.checked = enabled[i]; });
    }
    const highlights = appearance.theme[appearance.resolvedColorMode].highlights;
    for (const { id, style } of groups) {
      const { fill, text, stroke } = highlights[style];
      const swatch = get(`${id}-swatch`);
      swatch.style.backgroundColor = fill;
      swatch.style.color = text;
      swatch.style.borderColor = stroke;
    }
    const label = layers.find(({ id }) => id === state.layer).name;
    get("configuration").textContent = `${label} · ${appearance.resolvedColorMode} · Enter matches: ${matches.join(", ") || "none"} · selection: ${state.selected.join(", ") || "none"} · revision ${revision}`;
  }

  function change(command) {
    try {
      command();
      get("error").textContent = "";
    } catch (error) {
      report(error);
    }
    show();
  }

  for (const view of views) {
    setGroups(view, view.defaults);
    for (const checkbox of view.checkboxes) {
      checkbox.addEventListener("change", () => change(() => {
        setGroups(view, view.checkboxes.map((input) => input.checked));
      }), { signal });
    }
  }
  cleanup.push(keyboard.subscribe(show));
  layer.addEventListener("change", () => change(() => keyboard.setLayer(layer.value)), { signal });
  mode.addEventListener("change", () => change(() => keyboard.setColorMode(mode.value)), { signal });
  palette.addEventListener("change", () => change(() => keyboard.setTheme(palette.value === "example" ? exampleTheme : defaultTheme)), { signal });
  get("invalid").addEventListener("click", () => change(() => {
    views[0].attachment.setHighlights([{ ...groups[0], style: "missing" }]);
  }), { signal });
  get("reset").addEventListener("click", () => change(() => {
    keyboard.configure({ layer: "base", appearance: initialAppearance });
    keyboard.select([]);
    for (const view of views) setGroups(view, view.defaults);
  }), { signal });
  show();
  get("controls").disabled = false;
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
