import { nativeAdapter } from "keyviz/adapters";
import { qmkAdapter } from "keyviz/adapters/qmk";
import { compileScene, createState, reduceState } from "keyviz/core";
import { pickElement } from "keyviz/geometry";
import { SvgRenderer } from "keyviz/renderers/svg";

const form = document.querySelector("#probe-form");
const controls = document.querySelector("#controls");
const error = document.querySelector("#error");
const position = document.querySelector("#probe-position");
const boards = document.querySelector("#boards");
const x = document.querySelector("#probe-x");
const y = document.querySelector("#probe-y");
const presets = {
  lip: { x: 13.625, y: 1.5 },
  notch: { x: 13.625, y: 2.5 },
  stem: { x: 14.375, y: 2.5 },
};
const formatPoint = ({ x, y }) => `(${x}, ${y})`;
const formatBounds = ({ minX, minY, maxX, maxY }) =>
  `(${minX}, ${minY}) to (${maxX}, ${maxY}) u`;

async function load(file, adapter, options) {
  let input;
  try {
    const response = await fetch(new URL(file, import.meta.url));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    input = await response.json();
  } catch (problem) {
    throw new Error(`Could not load ${file}: ${problem.message}`);
  }
  const parsed = adapter.parse(input, options);
  if (!parsed.ok) {
    const { code, path, message } = parsed.diagnostics[0];
    throw new Error(`${file}: ${code} at ${path || "/"}. ${message}`);
  }
  return createState({ layout: parsed.value });
}

function svgNode(tag, attrs) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function boundsRect({ minX, minY, maxX, maxY }) {
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function contour({ outline, transform }, name) {
  const attrs = { class: "outline", "data-contour": name, transform: `matrix(${transform.join(" ")})` };
  // These reference keys only use rectangles and merged polygon outlines.
  return outline.type === "rect"
    ? svgNode("rect", { ...attrs, width: outline.w, height: outline.h })
    : svgNode("polygon", { ...attrs, points: outline.points.map(({ x, y }) => `${x},${y}`).join(" ") });
}

function inspectBoard(side, initial) {
  const panel = boards.querySelector(`[data-side="${side}"]`);
  const host = panel.querySelector(".board");
  const detail = panel.querySelector(".iso-detail");
  const view = new SvgRenderer();
  let state = initial;
  let scene = compileScene(state);
  const physical = state.layout.layouts.find(({ id }) => id === scene.layout);
  const atMatrix = (row, col) => scene.elements.find(({ address }) =>
    address?.kind === "matrix" && address.row === row && address.col === col);
  const enter = atMatrix(1, 13);
  const hash = atMatrix(2, 12);
  const enterPose = physical.elements.find(({ id }) => id === enter.id).pose;
  const pivot = enterPose.pivot ?? enterPose;
  const marker = svgNode("circle", { class: "probe", r: 0.055, "data-probe-marker": "" });
  detail.append(
    contour(hash, "hash"),
    contour(enter, "enter"),
    svgNode("rect", { ...boundsRect(enter.worldBounds), class: "enter-bounds" }),
    svgNode("circle", { cx: pivot.x, cy: pivot.y, r: 0.055, class: "pivot" }),
    marker,
  );
  const read = (name, text) => { panel.querySelector(`[data-readout="${name}"]`).textContent = text; };
  read("board-bounds", `${formatBounds(scene.contentBounds)} · ${scene.elements.length} keys`);

  function select(id) {
    state = reduceState(state, { type: "select", ids: [id] });
    scene = compileScene(state);
    view.update(scene);
    const picked = scene.elements.find((element) => element.id === id);
    const { pose } = physical.elements.find((element) => element.id === id);
    const { address } = picked;
    read("key", `${picked.accessibleName} · ${id}`);
    read("key-bounds", formatBounds(picked.worldBounds));
    read("pivot", `${formatPoint(pose.pivot ?? pose)} u · ${pose.angle ?? 0}°${pose.pivot ? "" : " (default pivot)"}`);
    read("matrix", address?.kind === "matrix" ? `(${address.row}, ${address.col})` : "None");
  }

  view.mount(host, scene, {
    interactive: true,
    onEvent(event) { if (event.type === "activate") select(event.elementId); },
  });
  return {
    probe(point) {
      marker.setAttribute("cx", point.x);
      marker.setAttribute("cy", point.y);
      read("enter-hit", pickElement([enter], point) ? "Hit" : "Miss");
      read("board-hit", pickElement(scene.elements, point)?.accessibleName ?? "No hit");
    },
    reset: () => select(enter.id),
    dispose: () => view.dispose(),
  };
}

async function start() {
  const [native, qmk] = await Promise.all([
    load("wt60-d-native-iso.json", nativeAdapter),
    load("wt60-d.json", qmkAdapter, { defaultLayout: "LAYOUT_60_iso" }),
  ]);
  boards.hidden = false;
  const views = [inspectBoard("native", native), inspectBoard("qmk", qmk)];
  const buttons = [...form.querySelectorAll("[data-probe]")];
  function probe(point, preset) {
    error.textContent = "";
    for (const field of [x, y]) field.removeAttribute("aria-invalid");
    position.textContent = `Applied point: ${formatPoint(point)} u`;
    x.value = point.x;
    y.value = point.y;
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.probe === preset));
    for (const view of views) view.probe(point);
  }
  function reset() {
    for (const view of views) view.reset();
    probe(presets.lip, "lip");
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const invalid = [x, y].filter((field) => !Number.isFinite(field.valueAsNumber));
    if (invalid.length) {
      for (const field of [x, y]) field.setAttribute("aria-invalid", String(invalid.includes(field)));
      error.textContent = "Enter a finite number for both coordinates, or choose a preset. The last applied probe is unchanged.";
      invalid[0].focus();
      return;
    }
    probe({ x: x.valueAsNumber, y: y.valueAsNumber });
  });
  for (const button of buttons) {
    const preset = button.dataset.probe;
    button.addEventListener("click", () => probe(presets[preset], preset));
  }
  document.querySelector("#reset").addEventListener("click", reset);
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) for (const view of views) view.dispose();
  });
  reset();
  controls.disabled = false;
}

start().catch((problem) => {
  boards.hidden = true;
  position.textContent = "The starting comparison is unavailable.";
  error.textContent = `${problem.message} Check the local files, then reload.`;
});
