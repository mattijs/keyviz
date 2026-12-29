import { diagnostic, KeyvizError } from "./diagnostics.js";
import type { Path } from "./diagnostics.js";

export function invalidOption(path: Path, message: string): never {
  throw new KeyvizError([diagnostic("INVALID_INPUT", path, message)]);
}

export function optionFields(
  input: unknown,
  path: Path,
  allowed: readonly string[],
) {
  if (input === null || typeof input !== "object" || Array.isArray(input))
    invalidOption(path, "Supply an options object.");
  const prototype = Object.getPrototypeOf(input);
  if (prototype !== Object.prototype && prototype !== null)
    invalidOption(path, "Supply a plain options object.");
  const fields: Record<string, unknown> = Object.create(null);
  for (const key of Reflect.ownKeys(input)) {
    if (typeof key !== "string" || !allowed.includes(key))
      invalidOption([...path, String(key)], "Unknown option.");
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    if (!descriptor?.enumerable || !("value" in descriptor))
      invalidOption([...path, key], "Supply an enumerable data property.");
    fields[key] = descriptor.value;
  }
  return fields;
}
