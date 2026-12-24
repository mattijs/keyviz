import { parseNative } from "../../lib/adapters.js";
import { parseCompact } from "../../lib/compact.js";

const editor = document.querySelector("#editor");
const input = document.querySelector("#compact-input");
const summary = document.querySelector("#summary");
const output = document.querySelector("#expanded");
const configuration = document.querySelector("#configuration");
const error = document.querySelector("#error");
const reset = document.querySelector("#reset");
const zeroWidth = document.querySelector("#zero-width");
const expandButton = document.querySelector('button[form="editor"]');

function showDiagnostics(result, guidance) {
  const problems = result.diagnostics.map(
    ({ code, path, message }) =>
      `${code} at ${path || "the document root"}. ${message}`,
  );
  error.textContent = `${problems.join(" ")} ${guidance}`;
  summary.textContent = output.textContent
    ? "Showing the last valid expansion."
    : "No valid layout to display.";
}

function loadEditor(text) {
  input.value = text;
  input.setSelectionRange(0, 0);
  input.scrollTop = 0;
  input.scrollLeft = 0;
}

function expand(guidance = "Edit the JSON or choose Reset to recover.") {
  const compact = parseCompact(input.value);
  if (!compact.ok) return showDiagnostics(compact, guidance);

  const json = JSON.stringify(compact.value, null, 2);
  const reloaded = parseNative(json);
  if (!reloaded.ok) return showDiagnostics(reloaded, guidance);

  const { id, defaultLayout, units, layouts } = reloaded.value;
  const { elements } = layouts[0];
  const facts = [
    `${elements.length} ${elements.length === 1 ? "body" : "bodies"} in ${defaultLayout}`,
  ];
  const space = elements.find(({ id }) => id === "space");
  const knob = elements.find(({ id }) => id === "knob");
  if (space?.shape.type === "rect") facts.push(`${space.shape.w}u spacebar`);
  if (knob?.shape.type === "circle") facts.push("circular encoder");
  output.textContent = json;
  summary.textContent = facts.join(" · ");
  configuration.textContent = JSON.stringify(
    { id, layout: defaultLayout, units },
    null,
    2,
  );
  error.textContent = "";
}

async function start() {
  const response = await fetch(new URL("./compact.json", import.meta.url));
  if (!response.ok)
    throw new Error(`Could not load compact.json (HTTP ${response.status}).`);
  const original = await response.text();
  const failingEdit = original.replace('"w": 6.25', '"w": 0');
  loadEditor(original);
  expand();

  editor.addEventListener("submit", (event) => {
    event.preventDefault();
    expand();
  });
  reset.addEventListener("click", () => {
    loadEditor(original);
    expand();
  });
  zeroWidth.addEventListener("click", () => {
    loadEditor(failingEdit);
    expand("Set the spacebar w to 6.25, then expand again or choose Reset.");
  });

  for (const control of [input, expandButton, reset]) control.disabled = false;
  zeroWidth.disabled = failingEdit === original;
}

start().catch((problem) => {
  summary.textContent = "The starting layout is unavailable.";
  error.textContent = `${problem.message} Check the local files, then reload.`;
});
