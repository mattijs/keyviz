import { Diagnostics, diagnostic } from "./diagnostics.js";
import type { Path, Result } from "./diagnostics.js";
import { readInput } from "./input.js";
import type { InputLimits } from "./input.js";
import type { StructuralError, StructuralValidator } from "./structure.js";
import type { Legend } from "./types.js";

const defaultLimits = {
  maxLayouts: 1_024,
  maxElementsPerLayout: 2_000,
  maxElements: 10_000,
  maxOptionsPerLayout: 128,
  maxChoicesPerOption: 128,
  maxLayers: 128,
  maxBindings: 100_000,
  maxPolygonPoints: 128,
  maxUnionRects: 32,
  maxCoordinate: 10_000,
  maxLegendLength: 512,
  maxLegendEntries: 50_000,
};

export type SemanticLimits = typeof defaultLimits;
export type ValidationLimits = InputLimits & SemanticLimits;

export function resolveSemanticLimits(
  options: Partial<ValidationLimits>,
): Result<SemanticLimits> {
  const limits = { ...defaultLimits };
  for (const key of Object.keys(defaultLimits) as (keyof SemanticLimits)[]) {
    const value = options[key];
    if (value === undefined) continue;
    const valid =
      key === "maxCoordinate"
        ? Number.isFinite(value)
        : Number.isSafeInteger(value);
    if (!valid || value < 0) {
      return {
        ok: false,
        diagnostics: [diagnostic("INVALID_INPUT", [], `Invalid ${key} limit.`)],
      };
    }
    limits[key] = value;
  }
  return { ok: true, value: limits, diagnostics: [] };
}

function readPath(root: unknown, pointer: string): (string | number)[] {
  let node = root;
  return pointer === ""
    ? []
    : pointer
        .slice(1)
        .split("/")
        .map((encoded) => {
          const key = encoded.replaceAll("~1", "/").replaceAll("~0", "~");
          const part = Array.isArray(node) ? Number(key) : key;
          node =
            typeof node === "object" &&
            node !== null &&
            Object.hasOwn(node, key)
              ? (node as Record<string, unknown>)[key]
              : undefined;
          return part;
        });
}

function structuralDiagnostics(
  input: unknown,
  errors: readonly StructuralError[],
  diagnostics: Diagnostics,
): Result<never> {
  for (const [index, error] of errors.entries()) {
    const { keyword, params } = error;
    // Ajv also emits the failed ID constraint from the propertyNames subschema.
    // Standalone validators can omit its propertyName when the constraint is a ref.
    const next = errors[index + 1];
    if (
      error.propertyName !== undefined ||
      (keyword === "minLength" &&
        next?.keyword === "propertyNames" &&
        next.instancePath === error.instancePath)
    )
      continue;

    const path = readPath(input, error.instancePath);
    const field =
      params.missingProperty ??
      params.additionalProperty ??
      params.propertyName ??
      params.tag;
    if (typeof field === "string") path.push(field);
    const isShape =
      path[0] === "layouts" && path[2] === "elements" && path[4] === "shape";
    const code =
      isShape && keyword !== "additionalProperties"
        ? "INVALID_SHAPE"
        : "INVALID_INPUT";
    diagnostics.error(
      code,
      path,
      error.message ?? "Expected a valid native field.",
    );
  }
  return { ok: false, diagnostics: diagnostics.errors() };
}

export function readNative<T>(
  input: unknown,
  options: Partial<ValidationLimits>,
  schema: StructuralValidator<T>,
  checkLimits: (
    input: unknown,
    limits: SemanticLimits,
    diagnostics: Diagnostics,
  ) => void,
): Result<{ document: T; limits: SemanticLimits }> {
  const resolved = resolveSemanticLimits(options);
  if (!resolved.ok) return resolved;
  const prepared = readInput(input, options);
  if (!prepared.ok) return prepared;
  const checked = validateDetachedNative(
    prepared.value,
    resolved.value,
    schema,
    checkLimits,
  );
  return checked.ok
    ? {
        ok: true,
        value: { document: checked.value, limits: resolved.value },
        diagnostics: checked.diagnostics,
      }
    : checked;
}

/** Validate a detached JSON tree whose source has already passed readInput. */
export function validateDetachedNative<T>(
  value: unknown,
  limits: SemanticLimits,
  schema: StructuralValidator<T>,
  checkLimits: (
    input: unknown,
    limits: SemanticLimits,
    diagnostics: Diagnostics,
  ) => void,
  diagnostics = new Diagnostics(),
): Result<T> {
  if (
    typeof value === "object" &&
    value !== null &&
    Object.hasOwn(value, "schemaVersion")
  ) {
    const { schemaVersion } = value as { schemaVersion: unknown };
    if (
      typeof schemaVersion === "number" &&
      Number.isInteger(schemaVersion) &&
      schemaVersion !== 1
    ) {
      diagnostics.error(
        "UNSUPPORTED_VERSION",
        ["schemaVersion"],
        "Use native schema version 1.",
      );
      return { ok: false, diagnostics: diagnostics.errors() };
    }
  }
  checkLimits(value, limits, diagnostics);
  const bounded = diagnostics.result(value);
  if (!bounded.ok) return bounded;
  if (!schema(value))
    return structuralDiagnostics(value, schema.errors ?? [], diagnostics);
  return { ok: true, value, diagnostics: bounded.diagnostics };
}

export function addId(
  ids: Set<string>,
  id: string,
  path: Path,
  diagnostics: Diagnostics,
): boolean {
  if (ids.has(id)) {
    diagnostics.error("DUPLICATE_ID", path, "Use a unique ID in this scope.");
    return false;
  }
  ids.add(id);
  return true;
}

export function checkIndex(
  index: number,
  path: Path,
  diagnostics: Diagnostics,
): boolean {
  if (Number.isSafeInteger(index)) return true;
  diagnostics.error(
    "INVALID_INPUT",
    path,
    "Use an index within the safe integer range.",
  );
  return false;
}

export function checkColor(
  color: string | undefined,
  path: Path,
  diagnostics: Diagnostics,
): void {
  if (
    color !== undefined &&
    (color.length !== 7 || !/^#[0-9a-f]{6}$/i.test(color))
  ) {
    diagnostics.error(
      "INVALID_APPEARANCE",
      path,
      "Use a six-digit #RRGGBB color.",
    );
  }
}

// Used only with the detached plain data that readInput has inspected.
export function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

export function array(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

export class CountBudget {
  private total = 0;

  constructor(
    private readonly max: number,
    private readonly message: string,
    private readonly diagnostics: Diagnostics,
  ) {}

  check(count: number, path: Path): boolean {
    if (this.total > this.max) return false;
    this.total += count;
    if (this.total <= this.max) return true;
    this.diagnostics.error("INPUT_LIMIT", path, this.message);
    return false;
  }
}

export function checkLegendLimits(
  legends: readonly unknown[],
  path: Path,
  maxLength: number,
  budget: CountBudget,
  diagnostics: Diagnostics,
): void {
  if (!budget.check(legends.length, path)) return;
  for (const [index, legend] of legends.entries()) {
    const text = record(legend)?.text;
    if (typeof text !== "string" || text.length <= maxLength) continue;
    let length = 0;
    for (const _char of text) {
      if (++length > maxLength) {
        diagnostics.error(
          "INPUT_LIMIT",
          [...path, index, "text"],
          "Legend exceeds the text length limit.",
        );
        break;
      }
    }
  }
}

export function checkLegendColors(
  legends: Legend[] | undefined,
  path: Path,
  diagnostics: Diagnostics,
): void {
  if (!legends) return;
  for (const [index, { color }] of legends.entries()) {
    if (color !== undefined)
      checkColor(color, [...path, index, "color"], diagnostics);
  }
}
