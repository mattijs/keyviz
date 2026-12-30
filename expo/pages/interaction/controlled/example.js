import { parseKeymap, parseNative } from "keyviz/adapters";
import { compileScene, createState, KeyvizError, reduceState } from "keyviz/core";
import { createKeyboard } from "keyviz/controller";
import { SvgRenderer } from "keyviz/renderers/svg";
import { attach } from "keyviz/viewer";

const get = (id) => document.getElementById(id);
const abort = new AbortController();
const { signal } = abort;
const cleanup = [];
const mark = [{ id: "first-key", label: "First key", keys: ["k1"], style: "shortcut" }];
const hostHighlight = get("host-highlight");
const managedHighlight = get("managed-highlight");

function setText(id, text) {
  const element = get(id);
  if (element.textContent !== text) element.textContent = text;
}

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

function diagnosticFrom(run) {
  try {
    run();
    return "";
  } catch (error) {
    if (!(error instanceof KeyvizError)) throw error;
    return `${error.code} at ${error.diagnostics[0].path || "/"}`;
  }
}

function sharedResult({ state, layers, scene, appearance }) {
  const { layout, choices, layer, selected } = state;
  return JSON.stringify({ layout, choices, layer, selected, layers, scene, appearance });
}

function show(prefix, { state, layers, scene, appearance }, count) {
  const layer = layers.find(({ id }) => id === state.layer);
  const selection = state.selected.join(", ") || "none";
  setText(`${prefix}-state`, `${layer.name} · ${state.choices.spacebar} · ${appearance.resolvedColorMode} · selection: ${selection} · ${count}`);
  setText(`${prefix}-names`, scene.elements.map(({ accessibleName }) => accessibleName).join(" · "));
}

function closeSession() {
  while (cleanup.length) cleanup.pop()();
}

async function start() {
  const [layoutText, keymapText] = await Promise.all([read("layout.json"), read("keymap.json")]);
  const layout = unwrap(parseNative(layoutText));
  const keymap = unwrap(parseKeymap(keymapText, layout));
  const options = { layout, keymap };
  let host, hostScene, hostView, keyboard, managedView, changes, notifications;

  function drawHost() {
    // Add local paint to this drawing only, without changing the shared host snapshot.
    const drawing = hostHighlight.checked
      ? compileScene(reduceState(host, { type: "setHighlights", highlights: mark }))
      : hostScene;
    hostView.update(drawing);
  }

  function showComparison(hostError = "", managedError = "") {
    const managed = keyboard.getSnapshot();
    const controlled = {
      state: host.state,
      layers: host.keymap.layers.map(({ id, name }) => ({ id, name })),
      scene: hostScene,
      appearance: host.appearance,
    };
    show("host", controlled, `host changes: ${changes}`);
    show("managed", managed, `revision: ${managed.revision} · notifications: ${notifications}`);
    const match = sharedResult(controlled) === sharedResult(managed)
      && changes === managed.revision && changes === notifications && hostError === managedError;
    setText("comparison", match ? "Shared results match." : "Shared results differ.");
    setText("error", [
      hostError && `Host: ${hostError}.`,
      managedError && `Managed: ${managedError}.`,
    ].filter(Boolean).join(" "));
  }

  function run(action, command) {
    const hostError = diagnosticFrom(() => {
      const next = reduceState(host, action);
      if (next === host) return;
      hostScene = compileScene(next);
      host = next;
      changes++;
      drawHost();
    });
    const managedError = diagnosticFrom(() => command(keyboard));
    showComparison(hostError, managedError);
  }

  function reset() {
    closeSession();
    hostHighlight.checked = managedHighlight.checked = false;
    changes = notifications = 0;
    host = createState(options);
    hostScene = compileScene(host);
    hostView = new SvgRenderer();
    hostView.mount(get("host-view"), hostScene);
    cleanup.push(() => hostView.dispose());

    keyboard = createKeyboard(options);
    cleanup.push(() => keyboard.dispose());
    managedView = attach(keyboard, new SvgRenderer(), get("managed-view"));
    cleanup.push(managedView, keyboard.subscribe(() => { notifications++; }));
    showComparison();
  }

  const onClick = (id, handler) => get(id).addEventListener("click", handler, { signal });
  onClick("select", () => {
    const ids = ["k1", "space"];
    run({ type: "select", ids }, (managed) => managed.select(ids));
  });
  onClick("split", () => run({ type: "setChoice", option: "spacebar", choice: "split" }, (managed) => managed.setChoice("spacebar", "split")));
  onClick("nav", () => run({ type: "setLayer", layer: "nav" }, (managed) => managed.setLayer("nav")));
  onClick("rename", () => {
    const map = structuredClone(keymap);
    map.layers.find(({ id }) => id === "nav").name = "Movement";
    run({ type: "replaceKeymap", map }, (managed) => managed.replaceKeymap(map));
  });
  onClick("invalid", () => run({ type: "setLayer", layer: "missing" }, (managed) => managed.setLayer("missing")));
  onClick("repeat", () => run({ type: "setLayer", layer: host.state.layer }, (managed) => managed.setLayer(managed.getLayer())));
  onClick("dark", () => run({ type: "configure", patch: { appearance: { colorMode: "dark" } } }, (managed) => managed.setColorMode("dark")));
  onClick("reset", reset);
  hostHighlight.addEventListener("change", () => {
    drawHost();
    showComparison();
  }, { signal });
  managedHighlight.addEventListener("change", () => {
    managedView.setHighlights(managedHighlight.checked ? mark : []);
    showComparison();
  }, { signal });
  reset();
  get("controls").disabled = false;
}

function dispose() {
  abort.abort();
  closeSession();
}

window.addEventListener("pagehide", (event) => {
  if (!event.persisted) dispose();
}, { signal });
start().catch((error) => {
  if (signal.aborted) return;
  dispose();
  get("comparison").textContent = "The keyboards are unavailable.";
  get("error").textContent = error.message;
});
