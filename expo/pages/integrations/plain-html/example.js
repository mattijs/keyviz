import { compileScene, createState, reduceState } from "keyviz/core";
import { SvgRenderer } from "keyviz/renderers/svg";

const key = (id, text, x) => ({
  id, kind: "key", pose: { x, y: 0 }, shape: { type: "rect", w: 1, h: 1 },
  legends: [{ text, anchor: "center" }],
});
const layout = {
  schemaVersion: 1, id: "embed", name: "Embed", units: "u", defaultLayout: "row",
  layouts: [
    { id: "row", name: "Two keys", elements: [key("esc", "Esc", 0), key("tab", "Tab", 1)] },
    { id: "single", name: "Single key", elements: [key("enter", "Enter", 0)] },
  ],
};
const host = document.querySelector("#keyboard");
const picker = document.querySelector("#layout");
const status = document.querySelector("#event");
const dispose = document.querySelector("#dispose");
const reset = document.querySelector("#reset");
const view = new SvgRenderer();
const initial = createState({ layout });
let state;
let activations;

function dispatch(action) {
  const next = reduceState(state, action);
  if (next !== state) view.update(compileScene(next));
  state = next;
}

function mount() {
  view.dispose();
  state = initial;
  activations = 0;
  view.mount(host, compileScene(state), {
    interactive: true,
    onEvent({ type, layout, elementId, input }) {
      if (type !== "activate") return;
      dispatch({ type: "select", ids: [elementId] });
      status.textContent = `Activation ${++activations} · ${layout} · ${elementId} · ${input}`;
    },
  });
  picker.value = state.state.layout;
  picker.disabled = false;
  status.textContent = "Activate a key to see the host event.";
}

picker.replaceChildren(...layout.layouts.map(({ id, name }) => new Option(name, id)));
mount();
picker.addEventListener("change", () => dispatch({ type: "setLayout", layout: picker.value }));
dispose.addEventListener("click", () => {
  view.dispose();
  picker.disabled = true;
  status.textContent = "Keyboard disposed.";
});
reset.addEventListener("click", mount);
dispose.disabled = reset.disabled = false;
window.addEventListener("pagehide", (event) => {
  if (!event.persisted) view.dispose();
});
