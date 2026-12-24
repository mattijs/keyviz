import { Diagnostics, diagnostic } from "../model/diagnostics.js";
import type { Path, Result } from "../model/diagnostics.js";
import { readInput } from "../model/input.js";
import { record, resolveSemanticLimits } from "../model/native-validation.js";
import type { ValidationLimits } from "../model/native-validation.js";
import type { LayoutDocument } from "../model/types.js";
import { validateDetachedLayout } from "../model/validate-layout.js";

const documentFields = new Set(["name", "id", "keys"]);
const keyFields = new Set(["id", "x", "y", "w", "h", "type", "label"]);

function checkFields(
  input: Record<string, unknown>,
  fields: ReadonlySet<string>,
  path: Path,
  diagnostics: Diagnostics,
): void {
  for (const field of Object.keys(input)) {
    if (!fields.has(field))
      diagnostics.error(
        "INVALID_INPUT",
        [...path, field],
        "Unknown compact field.",
      );
  }
}

function expandKey(
  input: unknown,
  index: number,
  diagnostics: Diagnostics,
): unknown {
  const path = ["keys", index];
  const key = record(input);
  if (!key) {
    diagnostics.error("INVALID_INPUT", path, "Expected a compact key object.");
    return;
  }

  checkFields(key, keyFields, path, diagnostics);
  const type = Object.hasOwn(key, "type") ? key.type : "key";
  if (type !== "key" && type !== "encoder") {
    diagnostics.error(
      "INVALID_INPUT",
      [...path, "type"],
      'Use "key" or "encoder".',
    );
    return;
  }

  const hasWidth = Object.hasOwn(key, "w");
  const hasHeight = Object.hasOwn(key, "h");
  if (type === "encoder") {
    if (hasWidth)
      diagnostics.error(
        "INVALID_INPUT",
        [...path, "w"],
        "Omit width for a compact encoder.",
      );
    if (hasHeight)
      diagnostics.error(
        "INVALID_INPUT",
        [...path, "h"],
        "Omit height for a compact encoder.",
      );
  }

  return {
    ...(Object.hasOwn(key, "id") && { id: key.id }),
    kind: type,
    pose: {
      ...(Object.hasOwn(key, "x") && { x: key.x }),
      ...(Object.hasOwn(key, "y") && { y: key.y }),
    },
    shape:
      type === "encoder"
        ? { type: "circle", center: { x: 0.5, y: 0.5 }, radius: 0.5 }
        : { type: "rect", w: hasWidth ? key.w : 1, h: hasHeight ? key.h : 1 },
    ...(Object.hasOwn(key, "label") && {
      legends: [{ text: key.label, anchor: "center" }],
    }),
  };
}

function sourcePath(path: Path, keys: readonly unknown[]): Path {
  if (path[0] !== "layouts") return path;
  const index = path[3];
  if (path[2] !== "elements" || typeof index !== "number") return ["keys"];

  const keyPath = ["keys", index];
  const field = path[5];
  switch (path[4]) {
    case "id":
      return [...keyPath, "id"];
    case "kind":
      return [...keyPath, "type"];
    case "pose":
      return field === "x" || field === "y" ? [...keyPath, field] : keyPath;
    case "legends":
      return [...keyPath, "label"];
    case "shape": {
      const key = record(keys[index]);
      if (key && Object.hasOwn(key, "type") && key.type === "encoder")
        return [...keyPath, "type"];
      if ((field === "w" || field === "h") && key && Object.hasOwn(key, field))
        return [...keyPath, field];
    }
  }
  return keyPath;
}

/** Expand one compact layout into native v1 data. */
export function parseCompact(
  input: unknown,
  limits: Partial<ValidationLimits> = {},
): Result<LayoutDocument> {
  const resolved = resolveSemanticLimits(limits);
  if (!resolved.ok) return resolved;
  const prepared = readInput(input, limits);
  if (!prepared.ok) return prepared;

  const source = record(prepared.value);
  if (!source)
    return {
      ok: false,
      diagnostics: [
        diagnostic("INVALID_INPUT", [], "Expected a compact layout object."),
      ],
    };

  const rawKeys = Object.hasOwn(source, "keys") ? source.keys : undefined;
  if (!Array.isArray(rawKeys))
    return {
      ok: false,
      diagnostics: [
        diagnostic(
          "INVALID_INPUT",
          ["keys"],
          "Expected an array of compact keys.",
        ),
      ],
    };

  const keys: readonly unknown[] = rawKeys;
  const diagnostics = new Diagnostics();
  const { maxLayouts, maxElements, maxElementsPerLayout } = resolved.value;
  if (maxLayouts < 1)
    diagnostics.error(
      "INPUT_LIMIT",
      ["keys"],
      "Document exceeds the layout limit.",
    );
  else if (keys.length > maxElements)
    diagnostics.error(
      "INPUT_LIMIT",
      ["keys"],
      "Document exceeds the total element limit.",
    );
  else if (keys.length > maxElementsPerLayout)
    diagnostics.error(
      "INPUT_LIMIT",
      ["keys"],
      "Layout exceeds the element limit.",
    );
  const bounded = diagnostics.result(keys);
  if (!bounded.ok) return bounded;

  checkFields(source, documentFields, [], diagnostics);
  const name = Object.hasOwn(source, "name") ? source.name : undefined;
  if (typeof name !== "string" || name.length === 0)
    diagnostics.error("INVALID_INPUT", ["name"], "Use a nonempty layout name.");
  const elements = keys.map((key, index) => expandKey(key, index, diagnostics));
  const expanded = diagnostics.result({
    schemaVersion: 1,
    id: Object.hasOwn(source, "id") ? source.id : name,
    name,
    units: "u",
    defaultLayout: "main",
    layouts: [{ id: "main", elements }],
  });
  if (!expanded.ok) return expanded;

  // Only the source consumes the transport budget. The known fields above
  // form a detached tree for native structure and semantic validation.
  return validateDetachedLayout(
    expanded.value,
    resolved.value,
    new Diagnostics((path) => sourcePath(path, keys)),
  );
}
