import { parseKeymap, parseNative } from "../../lib/adapters.js";
import {
  compileScene,
  createState,
  findKeysByBinding,
  reduceState,
} from "../../lib/core.js";
import {
  applyPoint,
  createViewport,
  invert,
  pickElement,
  pickViewportElement,
  poseMatrix,
  resolveViewport,
  updateViewport,
  visibleViewportElements,
} from "../../lib/geometry.js";

const byId = (id) => document.getElementById(id);
const show = (id, value) => {
  byId(id).textContent = value;
};
const number = (value) => String(Number(value.toFixed(8))).replace("-", "−");
const point = ({ x, y }) => `(${number(x)}, ${number(y)})`;
const matrix = (values) => `[${values.map(number).join(", ")}]`;
const bounds = (value) =>
  value
    ? `${point({ x: value.minX, y: value.minY })} → ${point({ x: value.maxX, y: value.maxY })}`
    : "Empty";
const hit = (element) => element?.id ?? "No hit";

const exampleGroups = [
  { id: "pair", label: "Example chord", keys: ["k1", "k2"], style: "shortcut" },
  {
    id: "return",
    label: "Enter binding",
    query: { tap: "Enter" },
    style: "secondary",
  },
];
const host = { width: 530, height: 380 };
const anchor = { x: 115, y: 315 };
const afterPan = { x: 125, y: 310 };
const spaces = ["space-left", "space-right"];
const crop = { minX: -0.5, minY: 2.5, maxX: 1.5, maxY: 3.5 };
const pose = poseMatrix({ x: 2, y: 1, angle: 90, pivot: { x: 1, y: 1 } });
const inversePose = invert(pose);

let initial;
let current;
let viewportContext;
let replay;
let replayIndex = 0;
let localX = 0;
let probe = "lip";
let viewPreset = "fit";

function diagnose(error) {
  const first = error.diagnostics?.[0];
  return first
    ? `${first.code}${first.path ? ` at ${first.path}` : ""}. ${first.message}`
    : error.message;
}

function checked(result, file) {
  if (result.ok) return result.value;
  throw new Error(
    `Could not load ${file}. ${result.diagnostics.map(({ message }) => message).join(" ")}`,
  );
}

async function load(file) {
  const response = await fetch(new URL(file, import.meta.url));
  if (!response.ok)
    throw new Error(`Could not load ${file}. Reload to try again.`);
  return response.text();
}

function pressed(field, active) {
  for (const button of document.querySelectorAll(`button[data-${field}]`)) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset[field] === active),
    );
  }
}

function area(vertices) {
  return (
    Math.abs(
      vertices.reduce((sum, { x, y }, index) => {
        const next = vertices[(index + 1) % vertices.length];
        return sum + x * next.y - y * next.x;
      }, 0),
    ) / 2
  );
}

function renderGeometry(scene) {
  const world = applyPoint(pose, { x: localX, y: 0 });
  show("world-point", point(world));
  show("local-point", point(applyPoint(inversePose, world)));
  show("pose-matrix", matrix(pose));
  pressed("local", String(localX));

  const enter = scene.elements.find(({ id }) => id === "k2");
  const probes = {
    lip: applyPoint(enter.transform, { x: 0.25, y: 0.5 }),
    notch: applyPoint(enter.transform, { x: 0.25, y: 1.5 }),
    center: { x: 4, y: 0.5 },
    corner: { x: 3.51, y: 0.01 },
  };
  show(
    "iso-area",
    `${enter.outline.points.length} vertices · ${number(area(enter.outline.points))} u²`,
  );
  show("probe-point", point(probes[probe]));
  show("probe-hit", hit(pickElement(scene.elements, probes[probe])));
  pressed("probe", probe);
  show("content-bounds", bounds(scene.contentBounds));
  const { minX, minY, maxX, maxY } = scene.bounds;
  show("padded-size", `${number(maxX - minX)} × ${number(maxY - minY)} u`);
  show("body-count", scene.elements.length);
}

function renderViewport() {
  let viewport = createViewport();
  const apply = (action) => {
    viewport = updateViewport(viewport, action, viewportContext);
  };
  let sample = anchor;
  if (["zoom", "pan", "left", "empty"].includes(viewPreset))
    apply({ type: "setZoom", zoom: 2, anchor });
  if (["pan", "left", "empty"].includes(viewPreset)) {
    apply({ type: "panBy", dx: 10, dy: -5 });
    sample = afterPan;
  }
  if (viewPreset === "left")
    apply({ type: "setVisibleKeys", ids: [spaces[0]] });
  if (viewPreset === "empty") apply({ type: "setVisibleKeys", ids: [] });
  if (viewPreset === "spaces" || viewPreset === "crop") {
    apply(
      viewPreset === "spaces"
        ? { type: "fitKeys", ids: spaces, padding: 0 }
        : { type: "cropTo", bounds: crop },
    );
    sample = { x: 265, y: 190 };
  }
  const projection = resolveViewport(viewport, viewportContext.bounds, host);
  const pick = (css) =>
    hit(pickViewportElement(viewport, projection, viewportContext, css));
  show("view-matrix", matrix(projection.matrix));
  show("view-probe", point(sample));
  show("view-hit", pick(sample));
  show("view-frame", bounds(viewport.frame ?? viewportContext.bounds));
  show("view-crop", viewport.crop ? bounds(viewport.crop) : "None");
  show("letterbox-hit", pick({ x: 525, y: 2 }));
  const visible = visibleViewportElements(
    viewport,
    projection,
    viewportContext.elements,
  );
  show(
    "view-visible",
    visible
      .filter(({ interactive }) => interactive)
      .map(({ id }) => id)
      .join(", ") || "None",
  );
  pressed("view", viewPreset);
}

function results(ids) {
  return ids.length ? `${ids.length} · ${ids.join(", ")}` : "0 matches";
}

function paintRow(element) {
  const row = document.createElement("tr");
  const heading = document.createElement("th");
  heading.scope = "row";
  heading.textContent = element.id;
  row.append(heading);
  row.insertCell().textContent = element.highlightLabels.join(", ") || "None";
  const color = row.insertCell();
  const swatch = document.createElement("span");
  swatch.className = "fill-swatch";
  swatch.setAttribute("aria-hidden", "true");
  swatch.style.backgroundColor = element.paint.fill;
  color.append(swatch, element.paint.fill);
  row.insertCell().textContent = element.selected ? "Selected" : "—";
  return row;
}

function renderBindings(scene) {
  show(
    "backspace-matches",
    results(findKeysByBinding(scene, { tap: "Backspace" })),
  );
  show("ctrl-matches", results(findKeysByBinding(scene, { hold: "Ctrl" })));
  show("scene-background", scene.background ?? "Transparent");
  byId("highlight-rows").replaceChildren(
    ...scene.elements.slice(0, 2).map(paintRow),
  );
  byId("layer").value = current.state.layer;
  byId("spacebar").value = current.state.choices.spacebar;
  byId("mode").value = current.appearance.colorMode;
  byId("groups").setAttribute(
    "aria-pressed",
    String(current.state.highlights.length > 0),
  );
  byId("select-k2").setAttribute(
    "aria-pressed",
    String(current.state.selected.includes("k2")),
  );
}

function renderCurrent() {
  const scene = compileScene(current);
  renderGeometry(scene);
  renderBindings(scene);
}

function commit(action) {
  show("bindings-error", "");
  try {
    current = reduceState(current, action);
  } catch (error) {
    show("bindings-error", `${diagnose(error)} Previous scene kept.`);
  }
  renderCurrent();
}

const steps = [
  ["Select k1 and space", () => ({ type: "select", ids: ["k1", "space"] })],
  [
    "Split the spacebar",
    () => ({ type: "setChoice", option: "spacebar", choice: "split" }),
  ],
  ["Choose Navigation", () => ({ type: "setLayer", layer: "nav" })],
  [
    "Rename Navigation to Movement",
    ({ keymap }) => ({
      type: "replaceKeymap",
      map: {
        ...keymap,
        layers: keymap.layers.map((layer) =>
          layer.id === "nav" ? { ...layer, name: "Movement" } : layer,
        ),
      },
    }),
  ],
  ["Repeat the current layer", () => ({ type: "setLayer", layer: "nav" })],
  ["Try an invalid layer", () => ({ type: "setLayer", layer: "missing" })],
  [
    "Apply dark mode and example groups",
    () => ({
      type: "configure",
      patch: { appearance: { colorMode: "dark" }, highlights: exampleGroups },
    }),
  ],
];

function renderReplay(label = "Ready", identity = "Initial snapshot") {
  const scene = compileScene(replay);
  const layer = replay.keymap.layers.find(
    ({ id }) => id === replay.state.layer,
  );
  show("replay-action", label);
  show("replay-identity", identity);
  show(
    "replay-current",
    `${layer.name} · ${replay.state.choices.spacebar === "one" ? "One space" : "Split space"}`,
  );
  show("replay-selection", replay.state.selected.join(", ") || "None");
  show(
    "replay-legends",
    scene.elements
      .map(({ legends }) => legends.map(({ text }) => text).join(" / "))
      .join(" · "),
  );
  show(
    "replay-mode",
    replay.appearance.resolvedColorMode === "dark" ? "Dark" : "Light",
  );
  byId("replay-next").disabled = replayIndex === steps.length;
  for (const [index, item] of [...byId("replay-steps").children].entries()) {
    if (index === replayIndex) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  }
}

function advanceReplay() {
  const [label, action] = steps[replayIndex++];
  const previous = replay;
  show("replay-error", "");
  try {
    replay = reduceState(previous, action(previous));
    renderReplay(label, previous === replay ? "Same object" : "New snapshot");
  } catch (error) {
    show("replay-error", diagnose(error));
    renderReplay(label, "Rejected · Previous object kept");
  }
}

function resetReplay() {
  replay = initial;
  replayIndex = 0;
  show("replay-error", "");
  renderReplay();
}

function reset() {
  current = initial;
  localX = 0;
  probe = "lip";
  viewPreset = "fit";
  show("bindings-error", "");
  renderCurrent();
  renderViewport();
  resetReplay();
}

function presets(field, onClick) {
  for (const button of document.querySelectorAll(`button[data-${field}]`)) {
    button.addEventListener("click", () => onClick(button.dataset[field]));
  }
}

async function start() {
  const [layoutText, mapText] = await Promise.all([
    load("layout.json"),
    load("keymap.json"),
  ]);
  const layout = checked(parseNative(layoutText), "layout.json");
  const keymap = checked(parseKeymap(mapText, layout), "keymap.json");
  initial = createState({ layout, keymap });
  const split = compileScene(
    reduceState(initial, {
      type: "setChoice",
      option: "spacebar",
      choice: "split",
    }),
  );
  viewportContext = {
    size: host,
    bounds: split.bounds,
    elements: split.elements,
  };

  for (const [label] of steps) {
    const item = document.createElement("li");
    item.textContent = label;
    byId("replay-steps").append(item);
  }
  presets("local", (x) => {
    localX = Number(x);
    renderCurrent();
  });
  presets("probe", (name) => {
    probe = name;
    renderCurrent();
  });
  presets("view", (name) => {
    viewPreset = name;
    renderViewport();
  });
  byId("layer").addEventListener("change", (event) =>
    commit({ type: "setLayer", layer: event.target.value }),
  );
  byId("spacebar").addEventListener("change", (event) =>
    commit({
      type: "setChoice",
      option: "spacebar",
      choice: event.target.value,
    }),
  );
  byId("mode").addEventListener("change", (event) =>
    commit({
      type: "configure",
      patch: { appearance: { colorMode: event.target.value } },
    }),
  );
  byId("groups").addEventListener("click", () =>
    commit({
      type: "setHighlights",
      highlights: current.state.highlights.length ? [] : exampleGroups,
    }),
  );
  byId("select-k2").addEventListener("click", () =>
    commit({
      type: "select",
      ids: current.state.selected.length ? [] : ["k2"],
    }),
  );
  byId("invalid-style").addEventListener("click", () =>
    commit({
      type: "setHighlights",
      highlights: [{ ...exampleGroups[0], style: "missing" }],
    }),
  );
  byId("reset").addEventListener("click", reset);
  byId("replay-next").addEventListener("click", advanceReplay);
  byId("replay-reset").addEventListener("click", resetReplay);
  reset();
  for (const id of [
    "reset",
    "transform-controls",
    "probe-controls",
    "viewport-controls",
    "binding-controls",
    "replay-reset",
  ])
    byId(id).disabled = false;
}

start().catch((error) => show("load-error", diagnose(error)));
