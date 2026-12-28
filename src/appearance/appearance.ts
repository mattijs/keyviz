import { diagnostic, KeyvizError } from "../model/diagnostics.js";
import type { Path } from "../model/diagnostics.js";
import { deepFreeze, sameData } from "../model/immutable.js";
import type { DeepReadonly } from "../model/immutable.js";
import { readInput } from "../model/input.js";
import type { LayoutDocument } from "../model/types.js";
import { isRole, referenceMetrics, roles, themes } from "./theme.js";
import type {
  Color,
  ColorMode,
  HighlightSwatch,
  Metrics,
  Mode,
  Palette,
  Role,
  Theme,
} from "./theme.js";

export { themes } from "./theme.js";

export interface KeyOverride {
  readonly layout: string;
  readonly id: string;
  readonly role?: Role;
  readonly fill?: Color;
  readonly text?: Color;
}

export interface Appearance {
  readonly theme: Theme;
  readonly style: "flat" | "keycap";
  readonly colorMode: ColorMode;
  readonly overrides: readonly KeyOverride[];
}

export type AppearanceInput = Partial<Appearance>;

export interface AppearanceSnapshot extends Appearance {
  readonly resolvedColorMode: Mode;
}

function reject(path: Path, message: string): never {
  throw new KeyvizError([diagnostic("INVALID_APPEARANCE", path, message)]);
}

function object(
  value: unknown,
  path: Path,
  allowed?: readonly string[],
): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    reject(path, "Supply an object.");
  if (allowed) {
    for (const key of Object.keys(value).sort()) {
      if (!allowed.includes(key))
        reject([...path, key], "Unknown appearance field.");
    }
  }
  return value as Record<string, unknown>;
}

function string(value: unknown, path: Path): string {
  if (typeof value !== "string" || value.trim().length === 0)
    reject(path, "Supply nonempty text.");
  return value;
}

function color(value: unknown, path: Path): Color {
  if (
    typeof value !== "string" ||
    value.length !== 7 ||
    !/^#[0-9a-f]{6}$/i.test(value)
  )
    reject(path, "Use a six-digit hex color.");
  return value.toUpperCase();
}

function palette(value: unknown, path: Path): Palette {
  const entry = object(value, path, [
    "background",
    "roles",
    "stroke",
    "focus",
    "selected",
    "highlights",
  ]);
  const rolePath = [...path, "roles"];
  const swatches = object(entry.roles, rolePath, roles);
  const highlightPath = [...path, "highlights"];
  const styles = object(entry.highlights, highlightPath);
  for (const required of ["shortcut", "secondary"])
    if (!Object.hasOwn(styles, required))
      reject(
        [...highlightPath, required],
        "Supply a required highlight swatch.",
      );

  return {
    background:
      entry.background === null
        ? null
        : color(entry.background, [...path, "background"]),
    roles: Object.fromEntries(
      roles.map((role) => {
        const path = [...rolePath, role];
        const swatch = object(swatches[role], path, ["fill", "text"]);
        return [
          role,
          {
            fill: color(swatch.fill, [...path, "fill"]),
            text: color(swatch.text, [...path, "text"]),
          },
        ];
      }),
    ) as Palette["roles"],
    stroke: color(entry.stroke, [...path, "stroke"]),
    focus: color(entry.focus, [...path, "focus"]),
    selected: color(entry.selected, [...path, "selected"]),
    highlights: Object.fromEntries(
      Object.keys(styles)
        .sort()
        .map((name): [string, HighlightSwatch] => {
          const path = [...highlightPath, name];
          string(name, path);
          const swatch = object(styles[name], path, ["fill", "text", "stroke"]);
          return [
            name,
            {
              fill: color(swatch.fill, [...path, "fill"]),
              text: color(swatch.text, [...path, "text"]),
              stroke: color(swatch.stroke, [...path, "stroke"]),
            },
          ];
        }),
    ),
  };
}

function metrics(value: unknown, path: Path): Partial<Metrics> {
  const values = object(value, path, Object.keys(referenceMetrics));
  return Object.fromEntries(
    Object.entries(values).map(([field, amount]) => {
      if (
        typeof amount !== "number" ||
        !Number.isFinite(amount) ||
        amount < 0 ||
        amount > 1 ||
        (field === "fontSize" && amount === 0)
      )
        reject(
          [...path, field],
          "Use a finite measurement from 0 to 1u and a positive font size.",
        );
      return [field, amount];
    }),
  );
}

/** Normalize a theme already copied through the JSON input boundary. */
export function normalizeTheme(value: unknown, path: Path): Theme {
  const entry = object(value, path, ["id", "name", "light", "dark", "metrics"]);
  const light = palette(entry.light, [...path, "light"]);
  const dark = palette(entry.dark, [...path, "dark"]);
  for (const mode of ["light", "dark"] as const) {
    const palette = mode === "light" ? light : dark;
    const other = mode === "light" ? dark : light;
    for (const key of Object.keys(other.highlights)) {
      if (!Object.hasOwn(palette.highlights, key))
        reject(
          [...path, mode, "highlights", key],
          "Declare the same highlight styles in both palettes.",
        );
    }
  }
  return {
    id: string(entry.id, [...path, "id"]),
    name: string(entry.name, [...path, "name"]),
    light,
    dark,
    ...(entry.metrics === undefined
      ? {}
      : { metrics: metrics(entry.metrics, [...path, "metrics"]) }),
  };
}

function overrides(
  value: unknown,
  path: Path,
  layout: DeepReadonly<LayoutDocument>,
): KeyOverride[] {
  if (!Array.isArray(value)) reject(path, "Supply an array of overrides.");
  if (value.length === 0) return [];
  const targets = new Map(
    layout.layouts.map(({ id, elements }) => [
      id,
      new Set(elements.map(({ id }) => id)),
    ]),
  );
  return value.map((value, index) => {
    const itemPath = [...path, index];
    const entry = object(value, itemPath, [
      "layout",
      "id",
      "role",
      "fill",
      "text",
    ]);
    const layout = string(entry.layout, [...itemPath, "layout"]);
    const id = string(entry.id, [...itemPath, "id"]);
    const declared = targets.get(layout);
    if (!declared) reject([...itemPath, "layout"], "Choose a declared layout.");
    if (!declared.delete(id))
      reject(
        [...itemPath, "id"],
        "Choose a declared element with no previous override.",
      );
    const { role, fill, text } = entry;
    if (role !== undefined && !isRole(role))
      reject([...itemPath, "role"], "Choose a known role.");
    return {
      layout,
      id,
      ...(role === undefined ? {} : { role }),
      ...(fill === undefined
        ? {}
        : { fill: color(fill, [...itemPath, "fill"]) }),
      ...(text === undefined
        ? {}
        : { text: color(text, [...itemPath, "text"]) }),
    };
  });
}

function appearanceFields(
  input: AppearanceInput | undefined,
  restore: boolean,
): Record<string, unknown> {
  const path = ["appearance"];
  if (input === undefined) return {};
  object(input, path);
  const decoded = readInput(input);
  if (!decoded.ok)
    throw new KeyvizError(
      decoded.diagnostics.map(({ path, ...entry }) => ({
        ...entry,
        code: "INVALID_APPEARANCE",
        path: `/appearance${path ?? ""}`,
      })),
    );
  return object(decoded.value, path, [
    "theme",
    "style",
    "colorMode",
    "overrides",
    ...(restore ? ["resolvedColorMode"] : []),
  ]);
}

function completeAppearance(
  layout: DeepReadonly<LayoutDocument>,
  values: Record<string, unknown>,
  systemMode: Mode,
  current?: AppearanceSnapshot,
): AppearanceSnapshot {
  const path = ["appearance"];
  if (systemMode !== "light" && systemMode !== "dark")
    reject(["systemMode"], "Choose a light or dark system mode.");
  const {
    style = current?.style ?? "flat",
    colorMode = current?.colorMode ?? "light",
  } = values;
  if (style !== "flat" && style !== "keycap")
    reject([...path, "style"], "Choose flat or keycap style.");
  if (colorMode !== "light" && colorMode !== "dark" && colorMode !== "system")
    reject(
      [...path, "colorMode"],
      "Choose a light, dark or system color mode.",
    );
  const next: AppearanceSnapshot = {
    theme:
      values.theme === undefined
        ? (current?.theme ?? themes.default)
        : normalizeTheme(values.theme, [...path, "theme"]),
    overrides:
      values.overrides === undefined
        ? (current?.overrides ?? [])
        : overrides(values.overrides, [...path, "overrides"], layout),
    style,
    colorMode,
    resolvedColorMode: colorMode === "system" ? systemMode : colorMode,
  };
  return current && sameData(next, current) ? current : deepFreeze(next);
}

export function resolveAppearance(
  layout: DeepReadonly<LayoutDocument>,
  input?: AppearanceInput,
  systemMode: Mode = "light",
  current?: AppearanceSnapshot,
): AppearanceSnapshot {
  return completeAppearance(
    layout,
    appearanceFields(input, false),
    systemMode,
    current,
  );
}

/** Restore appearance from scene input or a saved state, recomputing its effective mode. */
export function restoreAppearance(
  layout: DeepReadonly<LayoutDocument>,
  input?: AppearanceInput,
  systemMode: Mode = "light",
): AppearanceSnapshot {
  return completeAppearance(layout, appearanceFields(input, true), systemMode);
}
