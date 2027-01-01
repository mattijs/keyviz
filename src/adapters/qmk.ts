import { Diagnostics, diagnostic, toPointer } from "../model/diagnostics.js";
import type { Path, Result } from "../model/diagnostics.js";
import { readInput } from "../model/input.js";
import {
  CountBudget,
  record,
  resolveSemanticLimits,
} from "../model/native-validation.js";
import type { SemanticLimits } from "../model/native-validation.js";
import type { LayoutDocument } from "../model/types.js";
import { validateDetachedLayout } from "../model/validate-layout.js";
import { unsupportedLayoutInput } from "./layout-input.js";
import type { AdapterOptions, LayoutAdapter } from "./types.js";

const envelopeFields = new Set(["keyboards", "last_updated"]);
const boardFields = new Set([
  "keyboard_folder",
  "keyboard_name",
  "layout_aliases",
  "layouts",
]);
const keyFields = new Set([
  "x",
  "y",
  "w",
  "h",
  "r",
  "rx",
  "ry",
  "matrix",
  "label",
  "hand",
]);
const layoutMetadataTypes = {
  filename: "string",
  c_macro: "boolean",
  json_layout: "boolean",
};
const layoutFields = new Set(["layout", ...Object.keys(layoutMetadataTypes)]);

type JsonObject = Record<string, unknown>;
type NamedQmkLayout = {
  id: string;
  path: Path;
  source: JsonObject;
  keys: readonly unknown[];
};

function own(object: object, field: string): unknown {
  return Object.getOwnPropertyDescriptor(object, field)?.value as unknown;
}

function plainRecord(input: unknown): JsonObject | undefined {
  const object = record(input);
  if (object) {
    const proto: unknown = Object.getPrototypeOf(object);
    if (proto === Object.prototype || proto === null) return object;
  }
}

function detect(input: unknown): ReturnType<LayoutAdapter["detect"]> {
  try {
    let board = plainRecord(input);
    if (!board || Object.hasOwn(board, "layers")) return "no";
    const keyboards = plainRecord(own(board, "keyboards"));
    if (keyboards) {
      const wrapped = Object.keys(keyboards);
      if (wrapped.length !== 1 || Object.hasOwn(board, "layouts"))
        return "possible";
      board = plainRecord(own(keyboards, wrapped[0]!));
      if (!board) return "possible";
    }
    if (Object.hasOwn(board, "layers")) return "no";
    const layouts = plainRecord(own(board, "layouts"));
    const names = Object.keys(layouts ?? {});
    if (
      layouts &&
      names.some((name) => {
        const layout = plainRecord(own(layouts, name));
        return layout && Array.isArray(own(layout, "layout"));
      })
    )
      return "match";
    return keyboards ||
      names.some((name) => /^LAYOUT(?:_|$)/.test(name)) ||
      ["keyboard_name", "keyboard_folder", "layout_aliases"].some(
        (field) => own(board, field) !== undefined,
      )
      ? "possible"
      : "no";
  } catch {
    return "no"; // Non-JSON JavaScript objects are not detection candidates.
  }
}

function unsupportedFields(
  source: JsonObject,
  fields: ReadonlySet<string>,
  path: Path,
  diagnostics: Diagnostics,
): void {
  for (const field of Object.keys(source)) {
    if (!fields.has(field))
      diagnostics.error(
        "UNSUPPORTED_QMK_FIELD",
        [...path, field],
        "This field may affect physical geometry or addressing. Supply supported resolved geometry or author a native layout.",
      );
  }
}

function warnIgnoredMetadata(
  source: JsonObject,
  fields: ReadonlySet<string>,
  path: Path,
  diagnostics: Diagnostics,
): void {
  for (const field of Object.keys(source)) {
    if (fields.has(field)) continue;
    diagnostics.warning(
      "UNSUPPORTED_QMK_METADATA",
      [...path, field],
      field === "encoder"
        ? "Encoder metadata was ignored. Use a native encoder element to show a knob shape or turn address."
        : "This metadata was not imported. Only resolved physical layout data and supported identity fields are used.",
    );
  }
}

function nonemptyString(
  value: unknown,
  path: Path,
  diagnostics: Diagnostics,
): string | undefined {
  if (typeof value === "string" && value.length) return value;
  diagnostics.error("INVALID_INPUT", path, "Use a nonempty string.");
}

function namedLayouts(
  layouts: JsonObject,
  names: readonly string[],
  path: Path,
  limits: SemanticLimits,
  diagnostics: Diagnostics,
): NamedQmkLayout[] {
  if (names.length > limits.maxLayouts) {
    diagnostics.error(
      "INPUT_LIMIT",
      path,
      "Document exceeds the layout limit.",
    );
    return [];
  }
  const budget = new CountBudget(
    limits.maxElements,
    "Document exceeds the total element limit.",
    diagnostics,
  );
  const bounded: NamedQmkLayout[] = [];
  for (const id of names) {
    const layoutPath = [...path, id];
    const source = record(layouts[id]);
    const keys = source && own(source, "layout");
    if (!id.length)
      diagnostics.error(
        "INVALID_INPUT",
        layoutPath,
        "Use a nonempty layout name.",
      );
    if (!source) {
      diagnostics.error(
        "INVALID_INPUT",
        layoutPath,
        "Expected a named QMK layout object.",
      );
    } else if (!Array.isArray(keys) || !keys.length) {
      diagnostics.error(
        "INVALID_INPUT",
        [...layoutPath, "layout"],
        "Supply a nonempty resolved QMK layout array.",
      );
    } else if (budget.check(keys.length, [...layoutPath, "layout"])) {
      if (keys.length > limits.maxElementsPerLayout)
        diagnostics.error(
          "INPUT_LIMIT",
          [...layoutPath, "layout"],
          "Layout exceeds the element limit.",
        );
      else bounded.push({ id, path: layoutPath, source, keys });
    }
  }
  return bounded;
}

function selectDefault(
  board: JsonObject,
  names: readonly string[],
  requested: string | undefined,
  path: Path,
  diagnostics: Diagnostics,
): string {
  const declared = new Set(names);
  const aliases = new Map<string, string>();
  if (Object.hasOwn(board, "layout_aliases")) {
    const raw = record(board.layout_aliases);
    const aliasesPath = [...path, "layout_aliases"];
    if (!raw)
      diagnostics.error(
        "INVALID_INPUT",
        aliasesPath,
        "Expected a mapping from QMK aliases to declared names.",
      );
    else
      for (const [alias, value] of Object.entries(raw)) {
        const aliasPath = [...aliasesPath, alias];
        if (!alias || declared.has(alias)) {
          diagnostics.error(
            "INVALID_INPUT",
            aliasPath,
            "Use a nonempty alias that does not shadow a declared layout.",
          );
          continue;
        }
        const target = nonemptyString(value, aliasPath, diagnostics);
        if (target === undefined) continue;
        if (!declared.has(target))
          diagnostics.error(
            "UNKNOWN_LAYOUT",
            aliasPath,
            "Alias must point directly to a declared layout.",
          );
        else aliases.set(alias, target);
      }
  }
  const first = names[0]!;
  if (requested !== undefined) {
    if (declared.has(requested)) return requested;
    const resolved = aliases.get(requested);
    if (resolved !== undefined) return resolved;
    diagnostics.error(
      "UNKNOWN_LAYOUT",
      ["defaultLayout"],
      "Choose a declared QMK layout name or alias.",
    );
  } else if (names.length > 1) {
    diagnostics.warning(
      "DEFAULT_LAYOUT",
      [...path, "layouts"],
      `Using first declared layout ${JSON.stringify(first)}. Specify a layout name or alias to choose explicitly.`,
    );
  }
  return first;
}

function parseMatrix(key: JsonObject, path: Path, diagnostics: Diagnostics) {
  if (!Object.hasOwn(key, "matrix")) return;
  const matrixPath = [...path, "matrix"];
  const value = key.matrix;
  if (!Array.isArray(value) || value.length !== 2) {
    diagnostics.error(
      "INVALID_INPUT",
      matrixPath,
      "Use a two-entry [row, column] matrix address.",
    );
    return;
  }
  const [row, col]: unknown[] = value;
  const valid = (entry: unknown, index: number): entry is number => {
    if (typeof entry === "number" && Number.isSafeInteger(entry) && entry >= 0)
      return true;
    diagnostics.error(
      "INVALID_INPUT",
      [...matrixPath, index],
      "Use a nonnegative safe integer matrix index.",
    );
    return false;
  };
  const validRow = valid(row, 0);
  const validCol = valid(col, 1);
  if (validRow && validCol) return { kind: "matrix" as const, row, col };
}

function parsePose(key: JsonObject, path: Path, diagnostics: Diagnostics) {
  const x = own(key, "x");
  const y = own(key, "y");
  const r = own(key, "r");
  const rx = own(key, "rx");
  const ry = own(key, "ry");
  const hasPair = rx !== undefined && ry !== undefined;
  for (const [field, value] of [
    ["r", r],
    ["rx", rx],
    ["ry", ry],
  ] as const) {
    if (value !== undefined && typeof value !== "number")
      diagnostics.error(
        "INVALID_INPUT",
        [...path, field],
        "Use a finite number.",
      );
  }
  if (r === undefined && (rx !== undefined || ry !== undefined)) {
    diagnostics.error(
      "INVALID_INPUT",
      [...path, "r"],
      "Specify the angle for this rotation origin.",
    );
  } else if (
    (typeof r === "number" && r !== 0) ||
    rx !== undefined ||
    ry !== undefined
  ) {
    for (const [field, value] of [
      ["rx", rx],
      ["ry", ry],
    ] as const) {
      if (value === undefined)
        diagnostics.error(
          "INVALID_INPUT",
          [...path, field],
          "Supply both absolute coordinates of the rotation origin.",
        );
    }
  }
  return {
    x,
    y,
    ...(r !== undefined && { angle: r }),
    ...(hasPair && { pivot: { x: rx, y: ry } }),
  };
}

function expandLayout(
  { id, path, source, keys }: NamedQmkLayout,
  diagnostics: Diagnostics,
) {
  unsupportedFields(source, layoutFields, path, diagnostics);
  for (const [field, type] of Object.entries(layoutMetadataTypes)) {
    if (Object.hasOwn(source, field) && typeof source[field] !== type)
      diagnostics.error(
        "INVALID_INPUT",
        [...path, field],
        `Expected a ${type}.`,
      );
  }
  if (own(source, "json_layout") === false) {
    diagnostics.error(
      "INVALID_INPUT",
      [...path, "json_layout"],
      "This QMK layout has no resolved JSON geometry. Supply a definition with authored positions.",
    );
    return;
  }
  const keysPath = [...path, "layout"];
  const pointer = toPointer(keysPath);
  const seen = new Set<string>();
  const repeated = new Set<string>();
  const elements = keys.map((input, index) => {
    const key = record(input);
    const keyPath = [...keysPath, index];
    if (!key) {
      diagnostics.error("INVALID_INPUT", keyPath, "Expected a QMK key object.");
      return;
    }
    unsupportedFields(key, keyFields, keyPath, diagnostics);
    const hand = own(key, "hand");
    if (hand !== undefined && hand !== "L" && hand !== "R" && hand !== "*")
      diagnostics.error(
        "INVALID_INPUT",
        [...keyPath, "hand"],
        'Use "L", "R" or "*" for QMK handedness.',
      );
    const position = { kind: "position", layout: id, index };
    const matrix = parseMatrix(key, keyPath, diagnostics);
    const elementId = matrix ? `m${matrix.row}-${matrix.col}` : `p${index}`;
    if (seen.has(elementId)) {
      repeated.add(elementId);
      diagnostics.warning(
        "DUPLICATE_ADDRESS",
        [...keyPath, "matrix"],
        "Matrix address is shared by active keys; bind by position to distinguish them.",
      );
    }
    seen.add(elementId);
    return {
      id: elementId,
      kind: "key",
      pose: parsePose(key, keyPath, diagnostics),
      shape: {
        type: "rect",
        w: Object.hasOwn(key, "w") ? key.w : 1,
        h: Object.hasOwn(key, "h") ? key.h : 1,
      },
      address: matrix ?? position,
      ...(matrix && { position }),
      ...(Object.hasOwn(key, "label") && {
        legends: [{ text: key.label, anchor: "center" }],
      }),
      source: { index, path: `${pointer}/${index}` },
    };
  });
  for (const element of elements) {
    if (element && repeated.has(element.id))
      element.id += `-${element.source.index}`;
  }
  return { id, elements };
}

function sourcePath(
  path: Path,
  layoutsPath: Path,
  names: readonly string[],
): Path {
  const index = path[1];
  // Generated layout paths use numeric ordinals; source paths use names.
  if (path[0] !== "layouts" || typeof index !== "number") return path;
  const layoutPath = [...layoutsPath, names[index]!];
  const element = path[3];
  if (path[2] !== "elements") return layoutPath;
  const keysPath = [...layoutPath, "layout"];
  if (typeof element !== "number") return keysPath;
  const keyPath = [...keysPath, element];
  const field = path[5];
  if (path[4] === "pose") {
    if (field === "x" || field === "y") return [...keyPath, field];
    if (field === "angle") return [...keyPath, "r"];
    if (field === "pivot") return [...keyPath, path[6] === "x" ? "rx" : "ry"];
  }
  if (path[4] === "shape" && (field === "w" || field === "h"))
    return [...keyPath, field];
  if (path[4] === "legends") return [...keyPath, "label"];
  return keyPath;
}

function parse(
  input: unknown,
  { limits = {}, defaultLayout, layoutId, sourceName }: AdapterOptions = {},
): Result<LayoutDocument> {
  const invalid = (path: Path, message: string): Result<never> => ({
    ok: false,
    diagnostics: [diagnostic("INVALID_INPUT", path, message)],
  });
  if (typeof input === "string")
    return invalid(
      [],
      "Decode strict JSON before passing the resolved QMK object to the adapter.",
    );
  const resolved = resolveSemanticLimits(limits);
  if (!resolved.ok) return resolved;
  const prepared = readInput(input, limits);
  if (!prepared.ok) return prepared;
  const unsupported = unsupportedLayoutInput(prepared.value);
  if (unsupported) return { ok: false, diagnostics: [unsupported] };
  const root = record(prepared.value);
  if (!root) return invalid([], "Supply a resolved QMK board object.");
  let board = root;
  let boardId: string | undefined;
  let path: Path = [];
  if (Object.hasOwn(root, "keyboards")) {
    const keyboards = record(root.keyboards);
    const names = Object.keys(keyboards ?? {});
    if (
      !keyboards ||
      names.length !== 1 ||
      !names[0] ||
      Object.hasOwn(root, "layouts")
    )
      return invalid(
        ["keyboards"],
        "Supply a QMK API response with exactly one named keyboard and no competing top-level layouts.",
      );
    boardId = names[0];
    path = ["keyboards", boardId];
    const wrapped = record(keyboards[boardId]);
    if (!wrapped)
      return invalid(path, "Expected a resolved QMK keyboard object.");
    const unsupported = unsupportedLayoutInput(wrapped, path);
    if (unsupported) return { ok: false, diagnostics: [unsupported] };
    board = wrapped;
  }
  const layoutsPath = [...path, "layouts"];
  const declared = record(own(board, "layouts"));
  const names = Object.keys(declared ?? {});
  if (!declared || !names.length)
    return invalid(
      layoutsPath,
      "Supply named layouts from a resolved QMK definition or single-keyboard QMK API response; missing geometry cannot be inferred.",
    );
  const diagnostics = new Diagnostics((nativePath) =>
    sourcePath(nativePath, layoutsPath, names),
  );
  const bounded = diagnostics.result(
    namedLayouts(declared, names, layoutsPath, resolved.value, diagnostics),
  );
  if (!bounded.ok) return bounded;

  const supplied = Object.fromEntries(
    Object.entries({ defaultLayout, layoutId, sourceName }).filter(
      ([, value]) => value !== undefined,
    ),
  );
  const checkedOptions = readInput(supplied);
  if (!checkedOptions.ok) return checkedOptions;
  for (const [name, value] of Object.entries(supplied))
    nonemptyString(value, [name], diagnostics);
  const keyboardName = Object.hasOwn(board, "keyboard_name")
    ? nonemptyString(
        board.keyboard_name,
        [...path, "keyboard_name"],
        diagnostics,
      )
    : undefined;
  const folder = Object.hasOwn(board, "keyboard_folder")
    ? nonemptyString(
        board.keyboard_folder,
        [...path, "keyboard_folder"],
        diagnostics,
      )
    : undefined;
  const chosen = selectDefault(
    board,
    names,
    typeof defaultLayout === "string" && defaultLayout.length
      ? defaultLayout
      : undefined,
    path,
    diagnostics,
  );
  if (board !== root)
    warnIgnoredMetadata(root, envelopeFields, [], diagnostics);
  warnIgnoredMetadata(board, boardFields, path, diagnostics);
  const expanded = diagnostics.result({
    schemaVersion: 1,
    units: "u",
    id: layoutId ?? boardId ?? folder ?? keyboardName ?? "qmk",
    name: keyboardName ?? boardId ?? folder ?? sourceName ?? "QMK keyboard",
    defaultLayout: chosen,
    layouts: bounded.value.map((layout) => expandLayout(layout, diagnostics)),
    ...(sourceName !== undefined && { meta: { source: sourceName } }),
  });
  if (!expanded.ok) return expanded;
  return validateDetachedLayout(expanded.value, resolved.value, diagnostics);
}

/** Import stateless rectangular keys from one resolved QMK board. */
export const qmkAdapter: LayoutAdapter = Object.freeze({
  id: "qmk",
  detect,
  parse,
});
