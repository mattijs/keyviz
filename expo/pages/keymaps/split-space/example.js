import { parseKeymap, parseLayout } from "../../lib/adapters.js";
import {
  createState,
  KeyvizError,
  reduceState,
  resolveView,
} from "../../lib/core.js";

const layer = document.querySelector("#layer");
const spacebar = document.querySelector("#spacebar");
const map = document.querySelector("#map");
const invalidTarget = document.querySelector("#invalid-target");
const reset = document.querySelector("#reset");
const bodies = document.querySelector("#bodies");
const names = document.querySelector("#accessible-names");
const status = document.querySelector("#status");
const configuration = document.querySelector("#configuration");
const error = document.querySelector("#error");

async function load(file) {
  const response = await fetch(new URL(file, import.meta.url));
  if (!response.ok)
    throw new Error(`Could not load ${file} (HTTP ${response.status}).`);
  return response.text();
}

function verified(result) {
  if (!result.ok) throw new KeyvizError(result.diagnostics);
  return result.value;
}

function showError(problem, guidance) {
  const text =
    problem instanceof KeyvizError
      ? problem.diagnostics
          .map(
            ({ code, path, message }) =>
              `${code} at ${path || "the document root"}. ${message}`,
          )
          .join(" ")
      : problem.message;
  error.textContent = `${text} ${guidance}`;
}

function bindingText({ press, turn }) {
  if (press?.transparent) return "Transparent";
  if (press?.disabled) return "Disabled";
  const actions = [];
  if (press?.tap) actions.push(`Tap ${press.tap}`);
  if (press?.hold) actions.push(`Hold ${press.hold}`);
  if (turn) actions.push("Turn");
  return actions.join(" · ") || "—";
}

function render(snapshot) {
  const { elements } = resolveView(snapshot);
  const { layout, choices, layer: layerId } = snapshot.state;
  const layerName = snapshot.keymap?.layers.find(
    ({ id }) => id === layerId,
  )?.name;
  layer.value = layerId ?? "";
  layer.disabled = !snapshot.keymap;
  spacebar.value = choices.spacebar;
  map.textContent = snapshot.keymap ? "Detach keymap" : "Attach keymap";

  bodies.replaceChildren();
  names.replaceChildren();
  for (const element of elements) {
    const row = bodies.insertRow();
    const id = document.createElement("th");
    id.scope = "row";
    id.textContent = element.id;
    row.append(id);
    row.insertCell().textContent =
      element.legends.map(({ text }) => text).join(" · ") || "—";
    row.insertCell().textContent = bindingText(element);

    const term = document.createElement("dt");
    term.textContent = element.id;
    const description = document.createElement("dd");
    description.textContent = element.accessibleName;
    names.append(term, description);
  }
  status.textContent = `${elements.length} active bodies · ${layerName ?? "Physical legends"}`;
  configuration.textContent = JSON.stringify(
    {
      layout,
      choices,
      layer: layerId ?? null,
      keymapAttached: Boolean(snapshot.keymap),
    },
    null,
    2,
  );
  error.textContent = "";
}

async function start() {
  const [layoutText, mapText] = await Promise.all([
    load("layout.json"),
    load("keymap.json"),
  ]);
  const layout = verified(parseLayout(layoutText));
  const keymap = verified(parseKeymap(mapText, layout));
  const initial = createState({ layout, keymap });
  let current = initial;

  const activeLayout = layout.layouts.find(
    ({ id }) => id === layout.defaultLayout,
  );
  const option = activeLayout.options.find(({ id }) => id === "spacebar");
  for (const { id, label } of option.choices)
    spacebar.add(new Option(label, id));
  for (const { id, name } of keymap.layers) layer.add(new Option(name, id));
  render(current);

  function dispatch(action) {
    try {
      const next = reduceState(current, action);
      render(next);
      current = next;
    } catch (problem) {
      render(current);
      showError(
        problem,
        "The previous view is still active. Change a control or choose Reset to continue.",
      );
    }
  }

  layer.addEventListener("change", () =>
    dispatch({ type: "setLayer", layer: layer.value }),
  );
  spacebar.addEventListener("change", () =>
    dispatch({ type: "setChoice", option: "spacebar", choice: spacebar.value }),
  );
  map.addEventListener("click", () =>
    dispatch({ type: "replaceKeymap", map: current.keymap ? null : keymap }),
  );
  invalidTarget.addEventListener("click", () => {
    const invalid = structuredClone(keymap);
    invalid.layers[0].bindings[3].target = { kind: "matrix", row: 9, col: 9 };
    dispatch({ type: "replaceKeymap", map: invalid });
  });
  reset.addEventListener("click", () => {
    current = initial;
    render(current);
  });
  for (const control of [spacebar, map, invalidTarget, reset])
    control.disabled = false;
}

start().catch((problem) => {
  status.textContent = "The starting layout and keymap are unavailable.";
  showError(problem, "Check the local files, then reload.");
});
