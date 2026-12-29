import { LayerSelector } from "keyviz/controls";
import { attach, createViewer } from "keyviz/viewer";
import { HtmlRenderer } from "keyviz/renderers/html";

const layout = {
  schemaVersion: 1,
  id: "consumer",
  name: "Packed controls",
  units: "u",
  defaultLayout: "main",
  layouts: [
    {
      id: "main",
      elements: [
        {
          id: "key",
          kind: "key",
          address: { kind: "matrix", row: 0, col: 0 },
          pose: { x: 0, y: 0 },
          shape: { type: "rect", w: 1, h: 1 },
        },
      ],
    },
  ],
};
const keymap = {
  schemaVersion: 1,
  layoutId: "consumer",
  layers: [
    ["base", "Base", "A"],
    ["nav", "Navigation", "Home"],
  ].map(([id, name, tap]) => ({
    id,
    name,
    bindings: [{ target: { kind: "matrix", row: 0, col: 0 }, tap }],
  })),
};
const viewer = createViewer({
  layout,
  keymap,
  renderer: new HtmlRenderer(),
  mountOptions: { interactive: true },
  controls: { layers: true, colorMode: true },
});
const sidebar = new LayerSelector(viewer.keyboard, { label: "Sidebar layer" });
viewer.mount(document.querySelector("#host"));
viewer.setHighlights([
  { id: "physical", label: "Physical mark", style: "shortcut", keys: ["key"] },
]);
const peer = attach(
  viewer.keyboard,
  new HtmlRenderer(),
  document.querySelector("#peer"),
  { interactive: true },
);
peer.setHighlights([
  {
    id: "query",
    label: "Navigation mark",
    style: "secondary",
    query: { tap: "Home" },
  },
]);
sidebar.mount(document.querySelector("#sidebar"));
let previous = viewer.keyboard.getLayer();
let count = 0;
const unsubscribe = viewer.keyboard.subscribe(({ state }) => {
  if (state.layer !== previous) {
    previous = state.layer;
    document.querySelector("output").textContent =
      `${state.layer} · ${++count}`;
  }
});
document.querySelector("#outside").addEventListener(
  "click",
  () => {
    unsubscribe();
    sidebar.dispose();
    peer();
    viewer.dispose();
  },
  { once: true },
);
