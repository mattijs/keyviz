import { readFileSync } from "node:fs";
import { describe, expect, test, vi } from "vitest";
import {
  createRegistry,
  nativeAdapter,
  parseKeymap,
  parseLayout,
  parseNative,
} from "../../src/adapters/index.js";
import type { LayoutAdapter } from "../../src/adapters/index.js";
import { createState, resolveView, KeyvizError } from "../../src/core/index.js";
import type { Diagnostic, LayoutDocument } from "../../src/core/index.js";

const layoutText = readFileSync("docs/examples/layout.json", "utf8");
const keymapText = readFileSync("docs/examples/keymap.json", "utf8");
const layout = () => JSON.parse(layoutText) as LayoutDocument;

function fields(diagnostics: readonly Diagnostic[]) {
  return diagnostics.map(({ code, path, severity }) => [code, path, severity]);
}

function stub(id: string, detection: ReturnType<LayoutAdapter["detect"]>) {
  return {
    id,
    detect: vi.fn<LayoutAdapter["detect"]>(() => detection),
    parse: vi.fn<LayoutAdapter["parse"]>(() => ({
      ok: true,
      value: layout(),
      diagnostics: [],
    })),
  };
}

describe("public native parsers", () => {
  test("validates explicit keymap geometry without reusing the keymap input limits", () => {
    let reads = 0;
    const physical = layout();
    Object.defineProperty(physical, "id", {
      get() {
        reads++;
        return "getter";
      },
    });
    expect(fields(parseKeymap(keymapText, physical).diagnostics)).toEqual([
      ["INVALID_INPUT", "/id", "error"],
    ]);
    expect(reads).toBe(0);
    expect(
      fields(
        parseKeymap(keymapText, undefined as unknown as LayoutDocument)
          .diagnostics,
      ),
    ).toEqual([["INVALID_INPUT", "/layout", "error"]]);
    const valid = layout();
    const empty = {
      schemaVersion: 1,
      layoutId: valid.id,
      layers: [{ id: "0", name: "Base", bindings: [] }],
    };
    expect(parseKeymap(empty, valid, { maxBytes: 150 }).ok).toBe(true);
  });

  test("accepts native JSON or detached plain data and connects to pure state", () => {
    const parsed = parseNative(layoutText);
    expect(parsed).toEqual({ ok: true, value: layout(), diagnostics: [] });
    if (!parsed.ok) throw new Error("Expected layout");
    const map = parseKeymap(keymapText, parsed.value);
    expect(map.ok).toBe(true);
    if (!map.ok) throw new Error("Expected keymap");
    const current = createState({ layout: parsed.value, keymap: map.value });
    expect(resolveView(current).elements[0]?.accessibleName).toBe("Q, Ctrl");
    const source = layout();
    const detached = parseNative(source);
    expect(detached.ok).toBe(true);
    if (detached.ok)
      expect(detached.value.layouts[0]!.elements).not.toBe(
        source.layouts[0]!.elements,
      );
  });

  test("uses the same strict validation and diagnostics from all native layout paths", () => {
    const future = { ...layout(), schemaVersion: 3 };
    const expected = [["UNSUPPORTED_VERSION", "/schemaVersion", "error"]];
    expect(fields(parseNative(future).diagnostics)).toEqual(expected);
    expect(fields(parseLayout(future).diagnostics)).toEqual(expected);
    expect(
      fields(parseLayout(future, { format: "native" }).diagnostics),
    ).toEqual(expected);
    expect(fields(parseNative("{trailing: true,}").diagnostics)).toEqual([
      ["INVALID_INPUT", "", "error"],
    ]);
    expect(fields(parseNative(JSON.stringify(layoutText)).diagnostics)).toEqual(
      [["INVALID_INPUT", "", "error"]],
    );
    expect(nativeAdapter.parse(layoutText).ok).toBe(false);
    expect(
      fields(parseNative(layoutText, { maxBytes: 16 }).diagnostics),
    ).toEqual([["INPUT_LIMIT", "", "error"]]);
    expect(
      fields(parseKeymap(keymapText, layout(), { maxLayers: 1 }).diagnostics),
    ).toEqual([["INPUT_LIMIT", "/layers", "error"]]);
  });

  test.each([keymapText, '{"name":"Compact","keys":[]}', '[ ["Esc"] ]'])(
    "does not detect a non-native layout %s",
    (input) => {
      const result = parseLayout(input);
      expect(result.ok).toBe(false);
      expect(result).not.toHaveProperty("value");
      expect(fields(result.diagnostics)).toEqual([
        ["INVALID_INPUT", "", "error"],
      ]);
    },
  );
});

describe("registry and detection", () => {
  test("exposes every match and possible candidate in declaration order", () => {
    const possible = stub("possible", "possible");
    const match = stub("match", "match");
    const no = stub("absent", "no");
    const result = parseLayout("{}", {
      registry: createRegistry([possible, no, match]),
    });
    expect(result).toMatchObject({
      ok: false,
      candidates: ["possible", "match"],
    });
    expect(fields(result.diagnostics)).toEqual([
      ["AMBIGUOUS_FORMAT", "/format", "error"],
    ]);
    expect(possible.parse).not.toHaveBeenCalled();
    expect(match.parse).not.toHaveBeenCalled();
    expect(no.parse).not.toHaveBeenCalled();
  });

  test("accepts the only possible adapter or bypasses detection in explicit format", () => {
    const possible = stub("possible", "possible");
    const no = stub("absent", "no");
    const registry = createRegistry([possible, no]);
    expect(parseLayout("{}", { registry }).ok).toBe(true);
    expect(possible.parse).toHaveBeenCalledOnce();
    expect(no.detect).toHaveBeenCalledOnce();
    expect(
      parseLayout("{}", {
        registry,
        format: "absent",
        sourceName: "file.json",
        layoutId: "override",
        defaultLayout: "iso",
      }).ok,
    ).toBe(true);
    expect(no.detect).toHaveBeenCalledOnce();
    expect(no.parse).toHaveBeenCalledWith(
      {},
      { sourceName: "file.json", layoutId: "override", defaultLayout: "iso" },
    );
    expect(
      fields(parseLayout("{}", { registry, format: "unknown" }).diagnostics),
    ).toEqual([["INVALID_INPUT", "/format", "error"]]);
  });

  test("does not run detectors on unreadable, oversized or nested JSON text", () => {
    const adapter = stub("external", "match");
    const registry = createRegistry([adapter]);
    let reads = 0;
    const source = {
      get name() {
        reads++;
        return "getter";
      },
    };
    expect(fields(parseLayout(source, { registry }).diagnostics)).toEqual([
      ["INVALID_INPUT", "/name", "error"],
    ]);
    expect(
      fields(
        parseLayout("{}", { registry, limits: { maxBytes: 1 } }).diagnostics,
      ),
    ).toEqual([["INPUT_LIMIT", "", "error"]]);
    expect(
      fields(
        parseLayout(JSON.stringify(layoutText), {
          registry,
          format: adapter.id,
        }).diagnostics,
      ),
    ).toEqual([["INVALID_INPUT", "", "error"]]);
    expect(reads).toBe(0);
    expect(adapter.detect).not.toHaveBeenCalled();
    expect(adapter.parse).not.toHaveBeenCalled();
  });

  test("snapshots registries and detaches input passed to adapters", () => {
    const source = { nested: { retained: true } };
    const adapter = stub("external", "match");
    adapter.detect.mockImplementation((input) => {
      expect(input).toEqual(source);
      expect(input).not.toBe(source);
      expect(Object.isFrozen((input as typeof source).nested)).toBe(true);
      return "match";
    });
    const installed = [adapter];
    const registry = createRegistry(installed);
    installed.length = 0;
    expect(parseLayout(source, { registry }).ok).toBe(true);
    expect(Object.isFrozen(source.nested)).toBe(false);
    expect(() => createRegistry([adapter, adapter])).toThrow(KeyvizError);
  });

  test("catches adapter failures without partial success", () => {
    const adapter = stub("external", "match");
    const registry = createRegistry([adapter]);
    adapter.detect.mockImplementation(() => {
      throw new Error("detector failure");
    });
    const failed = parseLayout("{}", { registry });
    expect(failed.ok).toBe(false);
    expect(failed).not.toHaveProperty("value");
    adapter.parse.mockImplementation(() => {
      throw new Error("parser failure");
    });
    expect(parseLayout("{}", { registry, format: adapter.id }).ok).toBe(false);
  });
});

describe("normalization through native validation", () => {
  test("returns an error when an adapter fails without supplying diagnostics", () => {
    const adapter = stub("external", "match");
    adapter.parse.mockReturnValue({ ok: false, diagnostics: [] });
    const failed = parseLayout({}, { registry: createRegistry([adapter]) });
    expect(failed.ok).toBe(false);
    expect(fields(failed.diagnostics)).toEqual([
      ["INVALID_INPUT", "", "error"],
    ]);
  });

  test("retains adapter warnings but never returns an invalid normalized layout", () => {
    const adapter = stub("external", "match");
    const registry = createRegistry([adapter]);
    const warning = {
      code: "SOURCE_WARNING",
      severity: "warning",
      message: "Example warning",
      path: "/source",
    } as const;
    const valid = layout();
    adapter.parse.mockReturnValue({
      ok: true,
      value: valid,
      diagnostics: [warning],
    });
    const parsed = parseLayout({}, { registry });
    expect(parsed).toEqual({ ok: true, value: valid, diagnostics: [warning] });
    if (parsed.ok) expect(parsed.value).not.toBe(valid);
    valid.layouts[0]!.elements[0]!.shape = { type: "rect", w: 0, h: 1 };
    const invalid = parseLayout({}, { registry });
    expect(invalid.ok).toBe(false);
    expect(invalid).not.toHaveProperty("value");
    expect(fields(invalid.diagnostics)).toEqual([
      ["SOURCE_WARNING", "/source", "warning"],
      ["INVALID_SHAPE", "/layouts/0/elements/0/shape/w", "error"],
    ]);
  });
});
