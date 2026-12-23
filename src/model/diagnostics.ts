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

export class Diagnostics {
  private readonly entries: { path: Path; value: Diagnostic }[] = [];

  error(code: string, path: Path, message: string): void {
    const last = this.entries.at(-1);
    if (
      this.entries.length === maxDiagnostics &&
      last &&
      comparePaths(path, last.path) >= 0
    )
      return;

    let start = 0;
    let end = this.entries.length;
    while (start < end) {
      const middle = Math.floor((start + end) / 2);
      if (comparePaths(path, this.entries[middle]!.path) < 0) end = middle;
      else start = middle + 1;
    }
    this.entries.splice(start, 0, {
      path,
      value: diagnostic(code, path, message),
    });
    if (this.entries.length > maxDiagnostics) this.entries.pop();
  }

  result<T>(value: T): Result<T> {
    const diagnostics = this.errors();
    return diagnostics.length
      ? { ok: false, diagnostics }
      : { ok: true, value, diagnostics };
  }

  errors(): Diagnostic[] {
    return this.entries.map(({ value }) => value);
  }
}
