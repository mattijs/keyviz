import { qmkAdapter } from "keyviz/adapters/qmk";
import { compileScene, createState, reduceState } from "keyviz/core";
import { SvgRenderer } from "keyviz/renderers/svg";

const comparison = document.querySelector("#comparison");
const boards = document.querySelector("#boards");
const scale = document.querySelector("#scale");
const scaleReadout = document.querySelector("#scale-readout");
const reset = document.querySelector("#reset");
const error = document.querySelector("#error");

async function load(file, defaultLayout) {
  let input;
  try {
    const response = await fetch(new URL(file, import.meta.url));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    input = await response.json();
  } catch (problem) {
    throw new Error(`Could not load ${file}: ${problem.message}`);
  }
  const parsed = qmkAdapter.parse(input, { defaultLayout });
  if (!parsed.ok) {
    const { code, path, message } = parsed.diagnostics[0];
    throw new Error(`${file}: ${code} at ${path || "/"}. ${message}`);
  }
  return createState({ layout: parsed.value });
}

function showBoard(side, initial) {
  const panel = boards.querySelector(`[data-side="${side}"]`);
  const layout = panel.querySelector("select");
  const rail = panel.querySelector(".rail");
  const host = panel.querySelector(".board");
  const size = panel.querySelector('[data-readout="size"]');
  const selection = panel.querySelector('[data-readout="selection"]');
  const view = new SvgRenderer();
  let state = initial;

  function draw(next, mount = false) {
    const scene = compileScene(next);
    const { minX, minY, maxX, maxY } = scene.bounds;
    const content = scene.contentBounds;
    // The renderer fits the padded bounds. Size the host to that exact
    // aspect ratio at the shared density, leaving overflow to its scroll rail.
    host.style.setProperty("--board-width", maxX - minX);
    host.style.setProperty("--board-height", maxY - minY);
    if (mount) {
      view.mount(host, scene, {
        interactive: true,
        onEvent(event) {
          if (event.type === "activate") draw(reduceState(state, { type: "select", ids: [event.elementId] }));
        },
      });
    } else view.update(scene);
    state = next;
    size.textContent = `${scene.elements.length} keys · ${content.maxX - content.minX} × ${content.maxY - content.minY} u`;
    const selected = scene.elements.find((element) => element.selected);
    selection.textContent = selected
      ? `Selected: ${selected.accessibleName}${selected.address?.kind === "matrix" ? ` · matrix (${selected.address.row}, ${selected.address.col})` : ""}`
      : "No key selected";
  }

  // WebKit does not always arrow-scroll a focused overflow region. Keep
  // this fallback on the viewport itself, away from the keyboard's keys.
  rail.addEventListener("keydown", (event) => {
    if (event.target !== rail || rail.scrollWidth <= rail.clientWidth) return;
    const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!direction) return;
    event.preventDefault();
    rail.scrollLeft += direction * Number(scale.value);
  });
  layout.value = initial.state.layout;
  layout.addEventListener("change", () => {
    const next = reduceState(state, { type: "setLayout", layout: layout.value });
    draw(reduceState(next, { type: "select", ids: [] }));
    rail.scrollLeft = 0;
  });
  draw(initial, true);
  return {
    reset() {
      layout.value = initial.state.layout;
      draw(initial);
      rail.scrollLeft = 0;
    },
    dispose: () => view.dispose(),
  };
}

function applyScale() {
  comparison.style.setProperty("--unit", `${scale.value}px`);
  scaleReadout.textContent = `1 u = ${scale.value} CSS px on both boards`;
}

async function start() {
  const [wt, planck] = await Promise.all([
    load("wt60-d.json", "LAYOUT_60_ansi"),
    load("planck.json", "LAYOUT_planck_1x2uC"),
  ]);
  scale.value = "40";
  applyScale();
  boards.hidden = false;
  const views = [showBoard("wt", wt), showBoard("planck", planck)];
  scale.addEventListener("change", applyScale);
  reset.addEventListener("click", () => {
    scale.value = "40";
    applyScale();
    for (const view of views) view.reset();
  });
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) for (const view of views) view.dispose();
  });
  scale.disabled = reset.disabled = false;
}

start().catch((problem) => {
  boards.hidden = true;
  scaleReadout.textContent = "The starting comparison is unavailable.";
  error.textContent = `${problem.message} Check the local files, then reload.`;
});
