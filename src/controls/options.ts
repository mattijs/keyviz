import { normalizeTheme } from "../appearance/appearance.js";
import type { Theme } from "../appearance/theme.js";
import { KeyvizError, toPointer } from "../model/diagnostics.js";
import type { Path } from "../model/diagnostics.js";
import { readInput } from "../model/input.js";
import { invalidOption } from "../model/option-fields.js";

export { invalidOption, optionFields } from "../model/option-fields.js";

export interface ControlOptions {
  label?: string;
  onError?: (error: KeyvizError) => void;
}

export function controlOptions(
  options: Record<string, unknown>,
  defaultLabel: string,
) {
  const { label = defaultLabel, onError } = options;
  if (typeof label !== "string" || !label.trim())
    invalidOption(["label"], "Supply a nonempty accessible label.");
  const text = readInput({ label });
  if (!text.ok) throw new KeyvizError(text.diagnostics);
  if (onError !== undefined && typeof onError !== "function")
    invalidOption(["onError"], "Supply an error callback.");
  return { label, onError: onError as ControlOptions["onError"] };
}

export function themeChoices(themes: unknown, path: Path): readonly Theme[] {
  if (!Array.isArray(themes)) invalidOption(path, "Supply an array of themes.");
  const input = readInput(themes);
  if (!input.ok)
    throw new KeyvizError(
      input.diagnostics.map((entry) => ({
        ...entry,
        path: toPointer(path) + (entry.path ?? ""),
      })),
    );
  const seen = new Set<string>();
  return (input.value as unknown[]).map((value, index) => {
    const theme = normalizeTheme(value, [...path, index]);
    if (seen.has(theme.id))
      invalidOption([...path, index, "id"], "Choose a unique theme ID.");
    seen.add(theme.id);
    return theme;
  });
}
