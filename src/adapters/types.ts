import type { Result } from "../model/diagnostics.js";
import type { ValidationLimits } from "../model/native-validation.js";
import type { LayoutDocument } from "../model/types.js";

export interface AdapterOptions {
  sourceName?: string;
  layoutId?: string;
  defaultLayout?: string;
  limits?: Partial<ValidationLimits>;
}

export interface LayoutAdapter {
  readonly id: string;
  detect(input: unknown): "match" | "possible" | "no";
  parse(input: unknown, options?: AdapterOptions): Result<LayoutDocument>;
}

export interface AdapterRegistry {
  readonly adapters: readonly LayoutAdapter[];
}

export interface ParseLayoutOptions extends AdapterOptions {
  format?: string;
  registry?: AdapterRegistry;
}

export type LayoutParseResult =
  | Extract<Result<LayoutDocument>, { ok: true }>
  | (Extract<Result<never>, { ok: false }> & {
      candidates?: readonly string[];
    });
