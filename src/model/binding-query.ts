import { diagnostic, KeyvizError, toPointer } from "./diagnostics.js";
import type { Path } from "./diagnostics.js";
import { readInput } from "./input.js";
import type { EncoderTurn } from "./types.js";

export interface BindingActions {
  readonly tap?: string;
  readonly hold?: string;
  readonly raw?: string;
  readonly transparent?: boolean;
  readonly disabled?: boolean;
  readonly turn?: Readonly<EncoderTurn>;
}

interface QueryFields {
  tap: string;
  hold: string;
  raw: string;
  cw: string;
  ccw: string;
  transparent: true;
  disabled: true;
}

export type BindingQuery = {
  [K in keyof QueryFields]: Readonly<
    Pick<QueryFields, K> & Partial<Record<Exclude<keyof QueryFields, K>, never>>
  >;
}[keyof QueryFields];

export function rejectHighlight(path: Path, message: string): never {
  throw new KeyvizError([diagnostic("INVALID_HIGHLIGHT", path, message)]);
}

/** Detach plain data while retaining the path of any invalid field. */
export function readHighlightData(input: unknown, path: Path): unknown {
  if (input === null || typeof input !== "object")
    rejectHighlight(path, "Supply plain highlight data.");
  const result = readInput(input);
  if (!result.ok) {
    const prefix = toPointer(path);
    throw new KeyvizError(
      result.diagnostics.map(({ path, ...entry }) => ({
        ...entry,
        code: "INVALID_HIGHLIGHT",
        path: prefix + (path ?? ""),
      })),
    );
  }
  return result.value;
}

/** Validate a detached query without modifying the literal action value. */
export function checkBindingQuery(input: unknown, path: Path): BindingQuery {
  if (input === null || typeof input !== "object" || Array.isArray(input))
    rejectHighlight(path, "Supply a binding query object.");
  const keys = Object.keys(input);
  if (keys.length !== 1)
    rejectHighlight(path, "Supply exactly one binding query field.");
  const field = keys[0]!;
  const value = (input as Record<string, unknown>)[field];
  switch (field) {
    case "tap":
    case "hold":
    case "raw":
    case "cw":
    case "ccw":
      if (typeof value !== "string")
        rejectHighlight([...path, field], "Supply a literal action string.");
      break;
    case "transparent":
    case "disabled":
      if (value !== true)
        rejectHighlight([...path, field], "Use true to query a binding flag.");
      break;
    default:
      rejectHighlight(
        [...path, field],
        "Choose a supported binding query field.",
      );
  }
  return input as BindingQuery;
}

export function bindingMatcher(
  query: BindingQuery,
): (actions: BindingActions | undefined) => boolean {
  const field = Object.keys(query)[0]! as keyof QueryFields;
  const value = query[field];
  if (field === "cw" || field === "ccw")
    return (actions) => actions?.turn?.[field] === value;
  return (actions) => actions?.[field] === value;
}
