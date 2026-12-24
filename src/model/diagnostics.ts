import { deepFreeze } from "./immutable.js";

export type Severity = "warning" | "error";

export interface Diagnostic {
  code: string;
  severity: Severity;
  message: string;
  path?: string;
  elementId?: string;
}

export type Result<T> =
  | { ok: true; value: T; diagnostics: Diagnostic[] }
  | { ok: false; diagnostics: Diagnostic[] };

export class KeyvizError extends Error {
  readonly code: string;
  readonly diagnostics: readonly Readonly<Diagnostic>[];

  constructor(diagnostics: readonly Readonly<Diagnostic>[]) {
    const first = diagnostics.find(({ severity }) => severity === "error");
    super(first?.message ?? "Keyviz operation failed.");
    this.name = "KeyvizError";
    this.code = first?.code ?? "INVALID_INPUT";
    this.diagnostics = deepFreeze(diagnostics.map((entry) => ({ ...entry })));
  }
}

export type Path = readonly (string | number)[];

export function toPointer(path: Path): string {
  return path
    .map(
      (part) => "/" + String(part).replaceAll("~", "~0").replaceAll("/", "~1"),
    )
    .join("");
}

export function diagnostic(
  code: string,
  path: Path,
  message: string,
  severity: Severity = "error",
): Diagnostic {
  return { code, severity, path: toPointer(path), message };
}

function comparePaths(a: Path, b: Path): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const left = a[i]!;
    const right = b[i]!;
    if (left === right) continue;
    if (typeof left === "number" && typeof right === "number")
      return left - right;
    return String(left) < String(right) ? -1 : 1;
  }
  return a.length - b.length;
}

const maxDiagnostics = 100;
type Entry = { path: Path; value: Diagnostic };

export class Diagnostics {
  private readonly failures: Entry[] = [];
  private readonly warnings: Entry[] = [];

  constructor(private readonly mapPath?: (path: Path) => Path) {}

  error(code: string, path: Path, message: string): void {
    this.add(this.failures, code, path, message, "error");
  }

  warning(code: string, path: Path, message: string): void {
    this.add(this.warnings, code, path, message, "warning");
  }

  private add(
    entries: Entry[],
    code: string,
    path: Path,
    message: string,
    severity: Severity,
  ): void {
    if (this.mapPath) path = this.mapPath(path);
    const last = entries.at(-1);
    if (
      entries.length === maxDiagnostics &&
      last &&
      comparePaths(path, last.path) >= 0
    )
      return;

    let start = 0;
    let end = entries.length;
    while (start < end) {
      const middle = Math.floor((start + end) / 2);
      if (comparePaths(path, entries[middle]!.path) < 0) end = middle;
      else start = middle + 1;
    }
    // Several generated fields can report the same problem at one source field.
    if (this.mapPath) {
      for (let i = start - 1; i >= 0; i--) {
        const entry = entries[i]!;
        if (comparePaths(path, entry.path) !== 0) break;
        if (entry.value.code === code && entry.value.message === message)
          return;
      }
    }
    entries.splice(start, 0, {
      path,
      value: diagnostic(code, path, message, severity),
    });
    if (entries.length > maxDiagnostics) entries.pop();
  }

  result<T>(value: T): Result<T> {
    const diagnostics = [
      ...this.failures,
      ...this.warnings.slice(0, maxDiagnostics - this.failures.length),
    ]
      .sort((a, b) => comparePaths(a.path, b.path))
      .map(({ value: entry }) => entry);
    return this.failures.length
      ? { ok: false, diagnostics }
      : { ok: true, value, diagnostics };
  }

  errors(): Diagnostic[] {
    return this.failures.map(({ value }) => value);
  }
}
