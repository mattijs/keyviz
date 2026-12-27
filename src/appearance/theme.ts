import { deepFreeze } from "../model/immutable.js";

export const roles = [
  "alpha",
  "modifier",
  "accent",
  "encoder",
  "decal",
  "blocker",
] as const;
export type Role = (typeof roles)[number];
export type Color = string;
export type Mode = "light" | "dark";
export type ColorMode = Mode | "system";

export interface Swatch {
  readonly fill: Color;
  readonly text: Color;
}

export interface HighlightSwatch extends Swatch {
  readonly stroke: Color;
}

export interface Palette {
  readonly background: Color | null;
  readonly roles: Readonly<Record<Role, Swatch>>;
  readonly stroke: Color;
  readonly focus: Color;
  readonly selected: Color;
  readonly highlights: Readonly<Record<string, HighlightSwatch>>;
}

export interface Metrics {
  readonly inset: number;
  readonly radius: number;
  readonly strokeWidth: number;
  readonly legendPadding: number;
  readonly fontSize: number;
  readonly bevel: number;
}

export interface Theme {
  readonly id: string;
  readonly name: string;
  readonly light: Palette;
  readonly dark: Palette;
  readonly metrics?: Partial<Metrics>;
}

export const referenceMetrics: Metrics = Object.freeze({
  inset: 0.035,
  radius: 0.07,
  strokeWidth: 0.02,
  legendPadding: 0.06,
  fontSize: 0.2,
  bevel: 0.055,
});

export const themes: { readonly default: Theme } = deepFreeze({
  default: {
    id: "default",
    name: "Default",
    light: {
      background: "#F5F6F8",
      roles: {
        alpha: { fill: "#FFFFFF", text: "#202630" },
        modifier: { fill: "#DDE3EB", text: "#202630" },
        accent: { fill: "#2455A6", text: "#FFFFFF" },
        encoder: { fill: "#374353", text: "#FFFFFF" },
        decal: { fill: "#E9EDF2", text: "#354052" },
        blocker: { fill: "#6A7482", text: "#FFFFFF" },
      },
      stroke: "#536276",
      focus: "#1243AD",
      selected: "#922D00",
      highlights: {
        shortcut: { fill: "#2563EB", text: "#FFFFFF", stroke: "#173B85" },
        secondary: { fill: "#F59E0B", text: "#111827", stroke: "#92400E" },
      },
    },
    dark: {
      background: "#15191F",
      roles: {
        alpha: { fill: "#323A45", text: "#F7FAFF" },
        modifier: { fill: "#465260", text: "#FFFFFF" },
        accent: { fill: "#96C2FF", text: "#12223A" },
        encoder: { fill: "#CBD5E1", text: "#182230" },
        decal: { fill: "#28303B", text: "#E2E8F0" },
        blocker: { fill: "#1C232D", text: "#E2E8F0" },
      },
      stroke: "#A7B4C6",
      focus: "#FFDA72",
      selected: "#8FDDFF",
      highlights: {
        shortcut: { fill: "#93C5FD", text: "#101926", stroke: "#DBEAFE" },
        secondary: { fill: "#FCD34D", text: "#111827", stroke: "#FEF3C7" },
      },
    },
  },
});

export function isRole(value: unknown): value is Role {
  return roles.some((role) => role === value);
}
