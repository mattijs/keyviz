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
const initial = { theme: themes.default, colorMode: "light", overrides: [] };
const comparison = { theme: lagoon, colorMode: "dark", overrides: [{ layout: "demo", id: "k1", role: "accent" }] };
const byId = (id) => document.getElementById(id);
const form = byId("controls");
const error = byId("error");
const editor = byId("theme-json");
const applied = byId("applied-json");
const accent = byId("accent-fill");
const copyStatus = byId("theme-copy-status");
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
  return `${appearance.theme.name} · ${appearance.resolvedColorMode} · ${layer} · selection: ${state.selected.join(", ") || "none"}`;
}

function showPalette(mode, palette) {
  byId("palette-title").textContent = `Live colors · ${mode}`;
  const tokens = [
    ["Background", palette.background], ["Stroke", palette.stroke],
    ["Focus", palette.focus], ["Selected", palette.selected],
  ];
  for (const [group, swatches] of [["", palette.roles], ["Highlight: ", palette.highlights]]) {
    for (const [name, swatch] of Object.entries(swatches)) {
      const label = group + name[0].toUpperCase() + name.slice(1);
      for (const [part, color] of Object.entries(swatch)) tokens.push([`${label} ${part}`, color]);
    }
  }
  byId("palette").replaceChildren(...tokens.map(([label, color]) => {
    const item = document.createElement("li");
    const chip = document.createElement("span");
    chip.className = "swatch";
    chip.setAttribute("aria-hidden", "true");
    chip.style.backgroundColor = color ?? "transparent";
    const value = document.createElement("code");
    value.textContent = color ?? "transparent";
    item.append(chip, `${label} `, value);
    return item;
  }));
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
  let shownPalette;
  function sync(snapshot) {
    const { appearance, state } = snapshot;
    byId("mode").value = appearance.colorMode;
    byId("key-role").value = appearance.overrides[0]?.role ?? "alpha";
    layer.value = state.layer;
    showStatus("configuration", snapshot);
    const mode = appearance.resolvedColorMode;
    const palette = appearance.theme[mode];
    if (palette !== shownPalette) {
      accent.value = palette.roles.accent.fill;
      showPalette(mode, palette);
      shownPalette = palette;
    }
  }
  const syncComparison = (snapshot) => showStatus("comparison-status", snapshot);
  function restoreEditors() {
    const { theme, resolvedColorMode } = keyboard.getSnapshot().appearance;
    applied.value = editor.value = JSON.stringify(theme, null, 2);
    accent.value = theme[resolvedColorMode].roles.accent.fill;
    copyStatus.textContent = "";
  }
  cleanup.push(keyboard.subscribe(sync), other.subscribe(syncComparison));
  sync(keyboard.getSnapshot());
  syncComparison(other.getSnapshot());
  restoreEditors();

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
  bind("mode", "change", (value) => keyboard.setColorMode(value));
  bind("layer", "change", (value) => keyboard.setLayer(value));
  bind("key-role", "change", (role) => keyboard.configure({ appearance: { overrides: [{ layout: "demo", id: "k1", role }] } }));
  for (const [id, theme] of [["default-theme", themes.default], ["lagoon-theme", lagoon]]) {
    bind(id, "click", () => {
      keyboard.setTheme(theme);
      restoreEditors();
    });
  }
  bind("apply-accent", "click", () => {
    const { theme, resolvedColorMode } = keyboard.getSnapshot().appearance;
    const edited = structuredClone(theme);
    edited[resolvedColorMode].roles.accent.fill = accent.value;
    keyboard.setTheme(edited);
    restoreEditors();
  });
  bind("apply", "click", () => {
    let draft;
    try {
      draft = JSON.parse(editor.value);
    } catch {
      throw new Error("Invalid JSON. Correct the draft or restore the applied JSON.");
    }
    keyboard.setTheme(draft);
    restoreEditors();
  });
  bind("restore-applied", "click", restoreEditors);
  byId("copy-theme").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(applied.value);
      copyStatus.textContent = "Applied theme JSON copied.";
    } catch {
      byId("applied-theme").open = true;
      applied.focus();
      applied.select();
      copyStatus.textContent = "Text selected. Copy with Ctrl+C or ⌘C.";
    }
  }, { signal });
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
    restoreEditors();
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
