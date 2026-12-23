import type { Result } from "./diagnostics.js";

/** Transport limits, applied before schema or adapter code runs. */
export interface InputLimits {
  maxBytes: number;
  maxDepth: number;
  maxNodes: number;
}

const defaults: InputLimits = {
  maxBytes: 2 * 1024 * 1024,
  maxDepth: 64,
  maxNodes: 1_000_000,
};

function failure(
  path: string,
  message: string,
  code = "INVALID_INPUT",
): Result<never> {
  return {
    ok: false,
    diagnostics: [{ code, severity: "error", path, message }],
  };
}

// No DOM, Buffer or full-size byte allocation in the validation boundary.
function byteLength(text: string, limit: number) {
  if (text.length > limit) return limit + 1;
  let bytes = 0;
  for (const char of text) {
    const n = char.codePointAt(0) ?? 0;
    bytes += n <= 0x7f ? 1 : n <= 0x7ff ? 2 : n <= 0xffff ? 3 : 4;
    if (bytes > limit) break;
  }
  return bytes;
}

// XML 1.0 Char permits tabs, newlines and carriage returns below U+0020.
const forbiddenText = /[^\t\n\r -\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/u;
const reserved = new Set(["__proto__", "constructor", "prototype"]);
type Frame = {
  object: object;
  copy: Record<string, unknown> | unknown[];
  keys: string[];
  path: string;
  next: number;
};

/** Read descriptors before values. A caller may reuse a plain object in several branches. */
function copyTree(input: unknown, limits: InputLimits): Result<unknown> {
  let remaining = limits.maxNodes;
  let textBudget = limits.maxBytes;
  const stack: Frame[] = [];
  const active = new Set<object>();
  let root: unknown;

  function visit(
    value: unknown,
    path: string,
    parent?: Frame,
    key?: string,
  ): Result<never> | undefined {
    if (--remaining < 0 || stack.length > limits.maxDepth)
      return failure(
        path,
        "Input exceeds the node or depth limit.",
        "INPUT_LIMIT",
      );
    let copy: unknown = value;
    if (typeof value === "object" && value !== null) {
      if (active.has(value))
        return failure(path, "Circular references cannot be read as JSON.");
      const array = Array.isArray(value);
      const proto = Object.getPrototypeOf(value);
      if (
        array
          ? proto !== Array.prototype
          : proto !== Object.prototype && proto !== null
      )
        return failure(path, "Use a plain JSON object or array.");
      if (array && value.length > remaining)
        return failure(path, "Array exceeds the node limit.", "INPUT_LIMIT");
      const keys = Object.getOwnPropertyNames(value);
      if (Object.getOwnPropertySymbols(value).length)
        return failure(path, "JSON fields must have string names.");
      if (array) {
        if (keys.pop() !== "length" || keys.length !== value.length)
          return failure(path, "Use a dense array without extra properties.");
      }
      if (keys.length > remaining)
        return failure(path, "Object exceeds the node limit.", "INPUT_LIMIT");
      // Visit fields in diagnostic order while preserving original declaration
      // order in the copy (important for named layouts in external inputs).
      const container: Frame["copy"] = array
        ? []
        : Object.fromEntries(keys.map((name) => [name, null]));
      if (!array) keys.sort();
      copy = container;
      active.add(value);
      stack.push({ object: value, copy: container, keys, path, next: 0 });
    } else if (typeof value === "string") {
      textBudget -= byteLength(value, textBudget);
      if (textBudget < 0)
        return failure(path, "Text exceeds the byte limit.", "INPUT_LIMIT");
      if (forbiddenText.test(value))
        return failure(
          path,
          "Remove characters that cannot be represented in XML.",
        );
    } else if (typeof value === "number") {
      if (!Number.isFinite(value))
        return failure(
          path,
          "Use a finite number.",
          /^\/layouts\/\d+\/elements\/\d+\/shape\//.test(path)
            ? "INVALID_SHAPE"
            : "INVALID_INPUT",
        );
    } else if (value !== null && typeof value !== "boolean")
      return failure(path, "Expected a JSON value.");

    if (!parent) root = copy;
    else if (Array.isArray(parent.copy)) parent.copy.push(copy);
    else if (key !== undefined) parent.copy[key] = copy;
  }

  const error = visit(input, "");
  if (error) return error;
  while (stack.length) {
    const frame = stack[stack.length - 1]!;
    const key = frame.keys[frame.next++];
    if (key === undefined) {
      active.delete(frame.object);
      stack.pop();
      continue;
    }
    if (!Array.isArray(frame.copy)) textBudget -= byteLength(key, textBudget);
    if (textBudget < 0)
      return failure(
        frame.path,
        "Field names exceed the byte limit.",
        "INPUT_LIMIT",
      );
    const path =
      frame.path + "/" + key.replaceAll("~", "~0").replaceAll("/", "~1");
    if (reserved.has(key) || forbiddenText.test(key))
      return failure(path, "Invalid or reserved property name.");
    const descriptor = Object.getOwnPropertyDescriptor(frame.object, key);
    if (!descriptor?.enumerable || !("value" in descriptor))
      return failure(path, "Expected an enumerable data property.");
    const problem = visit(descriptor.value, path, frame, key);
    if (problem) return problem;
  }
  return { ok: true, value: root, diagnostics: [] };
}

export function readInput(
  input: unknown,
  options: Partial<InputLimits> = {},
): Result<unknown> {
  const limits = {
    maxBytes: options.maxBytes ?? defaults.maxBytes,
    maxNodes: options.maxNodes ?? defaults.maxNodes,
    maxDepth: options.maxDepth ?? defaults.maxDepth,
  };
  if (Object.values(limits).some((n) => !Number.isSafeInteger(n) || n < 0))
    return failure("", "Use nonnegative integer limits.");
  if (typeof input === "string") {
    if (byteLength(input, limits.maxBytes) > limits.maxBytes)
      return failure("", "JSON exceeds the byte limit.", "INPUT_LIMIT");
    try {
      input = JSON.parse(input);
    } catch {
      return failure(
        "",
        "Expected strict JSON. Check quotes, commas and brackets.",
      );
    }
  }
  try {
    return copyTree(input, limits);
  } catch {
    return failure("", "Cannot inspect the input as plain JSON.");
  }
}
