import { qmkAdapter } from "keyviz/adapters/qmk";
import { compileScene, createState, reduceState } from "keyviz/core";
import { SvgRenderer } from "keyviz/renderers/svg";

const form = document.querySelector("#import-form");
const input = document.querySelector("#qmk-input");
const requested = document.querySelector("#default-layout");
const picker = document.querySelector("#layout");
const summary = document.querySelector("#summary");
const warnings = document.querySelector("#warnings");
const config = document.querySelector("#configuration");
const error = document.querySelector("#error");
const reset = document.querySelector("#reset");
const host = document.querySelector("#keyboard");
const view = new SvgRenderer();
const initialAlias = "LAYOUT_planck_mit";
let current;

function show(next) {
  const scene = compileScene(next);
  if (current) view.update(scene);
  else view.mount(host, scene);
  current = next;
  const { layout, elements } = scene;
  const widest = Math.max(...elements.map(({ outline }) => outline.w));
  summary.textContent = `${current.layout.name} · ${layout} · ${elements.length} keys · Widest key: ${widest}u`;
  config.textContent = JSON.stringify({
    documentId: current.layout.id,
    defaultLayout: current.layout.defaultLayout,
    selectedLayout: layout,
    elementCount: elements.length,
  }, null, 2);
}

function describe({ code, path, message }) {
  return `${code} at ${path || "the document root"}. ${message}`;
}

function parseDraft(text, defaultLayout) {
  // The adapter accepts decoded data. Bound JSON text before decoding it here.
  const maxBytes = 2 * 1024 * 1024;
  if (text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes) {
    return { ok: false, diagnostics: [{ code: "INPUT_LIMIT", message: "Use JSON of at most 2 MiB." }] };
  }
  let decoded;
  try {
    decoded = JSON.parse(text);
  } catch {
    return { ok: false, diagnostics: [{ code: "INVALID_INPUT", message: "Use strict JSON. Check quotes, commas and brackets." }] };
  }
  return qmkAdapter.parse(decoded, { sourceName: "planck.json", defaultLayout });
}

function apply() {
  const result = parseDraft(input.value, requested.value || undefined);
  if (!result.ok) {
    const guidance = current ? " The last valid preview is unchanged." : " No valid preview yet.";
    error.textContent = `${result.diagnostics.map(describe).join(" ")}${guidance} Edit the input or choose Reset.`;
    return;
  }
  const state = createState({ layout: result.value });
  show(state);
  picker.replaceChildren(...result.value.layouts.map(({ id }) => new Option(id, id)));
  picker.value = result.value.defaultLayout;
  picker.disabled = false;
  error.textContent = "";
  warnings.textContent = result.diagnostics.map(describe).join(" ");
  warnings.hidden = !warnings.textContent;
}

async function start() {
  const response = await fetch(new URL("./planck.json", import.meta.url));
  if (!response.ok) throw new Error(`Could not load planck.json (HTTP ${response.status}).`);
  const original = await response.text();
  function restore() {
    input.value = original;
    input.setSelectionRange(0, 0);
    input.scrollTop = input.scrollLeft = 0;
    requested.value = initialAlias;
    apply();
  }
  restore();
  for (const control of [input, requested, form.querySelector('button[type="submit"]'), reset]) control.disabled = false;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    apply();
  });
  picker.addEventListener("change", () => show(reduceState(current, { type: "setLayout", layout: picker.value })));
  reset.addEventListener("click", restore);
  window.addEventListener("pagehide", (event) => { if (!event.persisted) view.dispose(); });
}

start().catch((problem) => {
  summary.textContent = "The starting layout is unavailable.";
  error.textContent = `${problem.message} Check the local files, then reload.`;
});
