import { createRegistry, nativeAdapter, parseLayout } from "keyviz/adapters";
import { qmkAdapter } from "keyviz/adapters/qmk";
import { compileScene, createState, reduceState } from "keyviz/core";
import { SvgRenderer } from "keyviz/renderers/svg";

const registry = createRegistry([nativeAdapter, qmkAdapter]);
const form = document.querySelector("#import-form");
const input = document.querySelector("#layout-input");
const format = document.querySelector("#format");
const requested = document.querySelector("#default-layout");
const picker = document.querySelector("#layout");
const summary = document.querySelector("#summary");
const warnings = document.querySelector("#warnings");
const warningCount = document.querySelector("#warning-count");
const warningList = document.querySelector("#warning-list");
const config = document.querySelector("#configuration");
const error = document.querySelector("#error");
const reset = document.querySelector("#reset");
const tryNative = document.querySelector("#try-native");
const tryAmbiguous = document.querySelector("#try-ambiguous");
const host = document.querySelector("#keyboard");
const view = new SvgRenderer();
const initialAlias = "LAYOUT_planck_mit";
const nativeSample = {
  schemaVersion: 1,
  units: "u",
  id: "native-sample",
  name: "Native sample",
  defaultLayout: "main",
  layouts: [{ id: "main", elements: ["Esc", "Tab"].map((label, x) => ({
    id: label.toLowerCase(),
    kind: "key",
    pose: { x, y: 0 },
    shape: { type: "rect", w: 1, h: 1 },
    legends: [{ text: label, anchor: "center" }],
  })) }],
};
// Native markers with QMK geometry deliberately trigger both detectors.
const ambiguousSample = {
  schemaVersion: 1,
  units: "u",
  defaultLayout: "LAYOUT_sample",
  layouts: { LAYOUT_sample: { layout: [{ x: 0, y: 0, label: "Esc" }] } },
};
let current;
let appliedFormat;

function show(next) {
  const scene = compileScene(next);
  if (current) view.update(scene);
  else view.mount(host, scene);
  current = next;
  const { layout, elements } = scene;
  const widest = Math.max(0, ...elements.map(({ outline }) => outline.w));
  const count = elements.length;
  summary.textContent = `${current.layout.name} · ${layout} · ${count} ${count === 1 ? "key" : "keys"}${count ? ` · Widest key: ${widest}u` : ""}`;
  config.textContent = JSON.stringify({
    format: appliedFormat,
    documentId: current.layout.id,
    defaultLayout: current.layout.defaultLayout,
    selectedLayout: layout,
    elementCount: elements.length,
  }, null, 2);
}

function describe({ code, path, message }) {
  return `${code} at ${path || "the document root"}. ${message}`;
}

function apply() {
  const result = parseLayout(input.value, {
    registry,
    format: format.value,
    defaultLayout: requested.value || undefined,
  });
  if (!result.ok) {
    const guidance = current ? "The last valid preview is unchanged." : "No valid preview yet.";
    const next = result.candidates ? "Select a candidate and choose Import layout." : "Edit the input or choose Reset.";
    error.textContent = `${result.diagnostics.filter(({ severity }) => severity === "error").map(describe).join(" ")} ${guidance} ${next}`;
    return;
  }
  const state = createState({ layout: result.value });
  appliedFormat = format.value;
  show(state);
  picker.replaceChildren(...result.value.layouts.map(({ id }) => new Option(id, id)));
  picker.value = result.value.defaultLayout;
  picker.disabled = false;
  error.textContent = "";
  const count = result.diagnostics.length;
  warningCount.textContent = count ? `${count} import ${count === 1 ? "warning" : "warnings"}` : "";
  warningList.replaceChildren(...result.diagnostics.map((entry) => {
    const item = document.createElement("li");
    item.textContent = describe(entry);
    return item;
  }));
  warnings.hidden = count === 0;
}

function loadDraft(text, selectedFormat, defaultLayout) {
  input.value = text;
  input.setSelectionRange(0, 0);
  input.scrollTop = input.scrollLeft = 0;
  format.value = selectedFormat;
  requested.value = defaultLayout;
  apply();
}

async function start() {
  const response = await fetch(new URL("./planck.json", import.meta.url));
  if (!response.ok) throw new Error(`Could not load planck.json (HTTP ${response.status}).`);
  const original = await response.text();
  function restore() {
    warnings.open = false;
    loadDraft(original, "qmk", initialAlias);
  }
  restore();
  for (const control of [input, format, requested, form.querySelector('button[type="submit"]'), tryNative, tryAmbiguous, reset]) control.disabled = false;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    apply();
  });
  picker.addEventListener("change", () => show(reduceState(current, { type: "setLayout", layout: picker.value })));
  tryNative.addEventListener("click", () => loadDraft(JSON.stringify(nativeSample, null, 2), "auto", ""));
  tryAmbiguous.addEventListener("click", () => loadDraft(JSON.stringify(ambiguousSample, null, 2), "auto", ""));
  reset.addEventListener("click", restore);
  window.addEventListener("pagehide", (event) => { if (!event.persisted) view.dispose(); });
}

start().catch((problem) => {
  summary.textContent = "The starting layout is unavailable.";
  error.textContent = `${problem.message} Check the local files, then reload.`;
});
