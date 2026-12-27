import {
  checkBindingQuery,
  readHighlightData,
  rejectHighlight,
} from "../model/binding-query.js";
import type { BindingQuery } from "../model/binding-query.js";
import type { Path } from "../model/diagnostics.js";
import { deepFreeze } from "../model/immutable.js";
import type { DeepReadonly } from "../model/immutable.js";
import type { PhysicalLayout } from "../model/types.js";
import type { Theme } from "./theme.js";

export type Highlight = Readonly<{ id: string; style: string; label: string }> &
  (
    | { readonly keys: readonly string[]; readonly query?: never }
    | { readonly query: BindingQuery; readonly keys?: never }
  );

function nonempty(value: unknown, path: Path): string {
  if (typeof value !== "string" || value.trim().length === 0)
    rejectHighlight(path, "Supply nonempty text.");
  return value;
}

const fields = ["id", "style", "label", "keys", "query"];

/** Validate styles in both modes and physical IDs in the selected named layout. */
export function resolveHighlights(
  input: readonly Highlight[] | undefined,
  layout: DeepReadonly<PhysicalLayout>,
  theme: Theme,
): readonly Highlight[] {
  const root = ["highlights"];
  if (input === undefined) return Object.freeze([]);
  if (!Array.isArray(input))
    rejectHighlight(root, "Supply an ordered highlight array.");
  const values = readHighlightData(input, root) as readonly unknown[];
  if (values.length === 0) return Object.freeze([]);
  const declared = new Set(
    layout.elements
      .filter(({ kind }) => kind === "key" || kind === "encoder")
      .map(({ id }) => id),
  );
  const ids = new Set<string>();
  const groups = values.map((value, index): Highlight => {
    const path = [...root, index];
    if (value === null || typeof value !== "object" || Array.isArray(value))
      rejectHighlight(path, "Supply a highlight group object.");
    const entry = value as Record<string, unknown>;
    for (const field of Object.keys(entry).sort()) {
      if (!fields.includes(field))
        rejectHighlight([...path, field], "Unknown highlight field.");
    }
    const id = nonempty(entry.id, [...path, "id"]);
    if (ids.has(id))
      rejectHighlight([...path, "id"], "Use a unique highlight ID.");
    ids.add(id);
    const style = nonempty(entry.style, [...path, "style"]);
    if (
      !Object.hasOwn(theme.light.highlights, style) ||
      !Object.hasOwn(theme.dark.highlights, style)
    )
      rejectHighlight(
        [...path, "style"],
        "Choose a named highlight style present in both palettes.",
      );
    const label = nonempty(entry.label, [...path, "label"]);
    const physical = Object.hasOwn(entry, "keys");
    if (physical === Object.hasOwn(entry, "query"))
      rejectHighlight(path, "Supply either keys or a binding query.");
    if (!physical)
      return {
        id,
        style,
        label,
        query: checkBindingQuery(entry.query, [...path, "query"]),
      };

    if (!Array.isArray(entry.keys) || entry.keys.length === 0)
      rejectHighlight([...path, "keys"], "Choose at least one key or encoder.");
    const keys = new Set<string>();
    for (const [index, key] of entry.keys.entries()) {
      if (typeof key !== "string" || !declared.has(key))
        rejectHighlight(
          [...path, "keys", index],
          "Choose a key or encoder declared in this layout.",
        );
      keys.add(key);
    }
    return { id, style, label, keys: [...keys] };
  });
  return deepFreeze(groups);
}
