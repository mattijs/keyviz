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
import { qmkAdapter } from "../../src/adapters/qmk.js";
import { createState, resolveView, KeyvizError } from "../../src/core/index.js";
import type { Diagnostic, LayoutDocument } from "../../src/core/index.js";

const layoutText = readFileSync("docs/examples/layout.json", "utf8");
const keymapText = readFileSync("docs/examples/keymap.json", "utf8");
const layout = () => JSON.parse(layoutText) as LayoutDocument;
const qmk = { layouts: { LAYOUT_demo: { layout: [{ x: 0, y: 0 }] } } };
const qmkRegistry = createRegistry([nativeAdapter, qmkAdapter]);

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

  test.each([
    [keymapText, "/layers"],
    ['{"name":"Compact","keys":[]}', ""],
    ['[ ["Esc"] ]', ""],
  ])("does not detect a non-native layout %s", (input, path) => {
    const result = parseLayout(input);
    expect(result.ok).toBe(false);
    expect(result).not.toHaveProperty("value");
    expect(fields(result.diagnostics)).toEqual([
      ["INVALID_INPUT", path, "error"],
    ]);
  });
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

describe("built-in native and opt-in QMK layout selection", () => {
  test("parseLayout uses only native by default and allows auto or explicit QMK after opt-in", () => {
    expect(createRegistry().adapters.map(({ id }) => id)).toEqual(["native"]);
    expect(parseLayout(layoutText, { registry: qmkRegistry })).toEqual(
      parseNative(layoutText),
    );
    expect(fields(parseLayout(qmk).diagnostics)).toEqual([
      ["INVALID_INPUT", "", "error"],
    ]);
    expect(fields(parseLayout(qmk, { format: "qmk" }).diagnostics)).toEqual([
      ["INVALID_INPUT", "/format", "error"],
    ]);
    const options = {
      registry: qmkRegistry,
      defaultLayout: "LAYOUT_demo",
      layoutId: "manual-id",
      sourceName: "local.json",
    };
    const auto = parseLayout(JSON.stringify(qmk), options);
    expect(auto).toMatchObject({
      ok: true,
      value: {
        id: "manual-id",
        meta: { source: "local.json" },
        defaultLayout: "LAYOUT_demo",
        layouts: [
          { elements: [{ source: { path: "/layouts/LAYOUT_demo/layout/0" } }] },
        ],
      },
      diagnostics: [],
    });
    expect(parseLayout(qmk, { ...options, format: "qmk" })).toEqual(auto);
    expect(parseLayout(layout(), { ...options, format: "qmk" }).ok).toBe(false);
    expect(parseLayout(qmk, { ...options, format: "native" }).ok).toBe(false);
  });

  test("parseLayout refuses to rank a QMK match over a possible native parse", () => {
    const mixed = {
      ...qmk,
      schemaVersion: 1,
      units: "u",
      defaultLayout: "LAYOUT_demo",
    };
    for (const [registry, candidates] of [
      [qmkRegistry, ["native", "qmk"]],
      [createRegistry([qmkAdapter, nativeAdapter]), ["qmk", "native"]],
    ] as const) {
      const result = parseLayout(mixed, { registry });
      expect(result).toMatchObject({ ok: false, candidates });
      expect(result).not.toHaveProperty("value");
      expect(fields(result.diagnostics)).toEqual([
        ["AMBIGUOUS_FORMAT", "/format", "error"],
      ]);
      expect(result.diagnostics[0]?.message).toContain(candidates.join(", "));
    }
    expect(
      parseLayout(mixed, { registry: qmkRegistry, format: "qmk" }),
    ).toMatchObject({
      ok: true,
      diagnostics: [
        { code: "UNSUPPORTED_QMK_METADATA", path: "/defaultLayout" },
        { code: "UNSUPPORTED_QMK_METADATA", path: "/schemaVersion" },
        { code: "UNSUPPORTED_QMK_METADATA", path: "/units" },
      ],
    });
  });

  test("parseLayout rejects saved mappings and bare KLE in built-in routes", () => {
    const save = {
      keyboard: "sample",
      layout: "LAYOUT_demo",
      layers: [["KC_NO"]],
    };
    for (const format of ["auto", "native", "qmk"]) {
      for (const input of [save, { ...save, ...qmk }]) {
        const result = parseLayout(input, { registry: qmkRegistry, format });
        expect(result).not.toHaveProperty("value");
        expect(fields(result.diagnostics)).toEqual([
          ["INVALID_INPUT", "/layers", "error"],
        ]);
        expect(result.diagnostics[0]?.message).toMatch(/physical|geometry/i);
      }
      const rows = parseLayout([["Esc"]], { registry: qmkRegistry, format });
      expect(fields(rows.diagnostics)).toEqual([
        ["INVALID_INPUT", "", "error"],
      ]);
      expect(rows.diagnostics[0]?.message).toContain("KLE");
    }
  });

  test("parseLayout still dispatches arrays and layer-bearing objects to custom adapters", () => {
    const custom = stub("custom", "match");
    const registry = createRegistry([nativeAdapter, qmkAdapter, custom]);
    expect(parseLayout([["Esc"]], { registry }).ok).toBe(true);
    expect(parseLayout({ ...qmk, layers: [] }, { registry }).ok).toBe(true);
    expect(custom.parse).toHaveBeenCalledTimes(2);
  });

  test("parseLayout reports unresolved geometry and source limits without a document", () => {
    const board = {
      keyboards: {
        "board/~rev": {
          layouts: {
            LAYOUT_x: { json_layout: false, layout: [{ x: 0, y: 0 }] },
          },
        },
      },
    };
    expect(
      fields(parseLayout(board, { registry: qmkRegistry }).diagnostics),
    ).toEqual([
      [
        "INVALID_INPUT",
        "/keyboards/board~1~0rev/layouts/LAYOUT_x/json_layout",
        "error",
      ],
    ]);
    expect(
      fields(
        parseLayout({ keyboard_name: "Pending" }, { registry: qmkRegistry })
          .diagnostics,
      ),
    ).toEqual([["INVALID_INPUT", "/layouts", "error"]]);
    expect(
      fields(
        parseLayout(qmk, {
          registry: qmkRegistry,
          limits: { maxElementsPerLayout: 0 },
        }).diagnostics,
      ),
    ).toEqual([["INPUT_LIMIT", "/layouts/LAYOUT_demo/layout", "error"]]);
    expect(
      fields(
        parseLayout(JSON.stringify(qmk), {
          registry: qmkRegistry,
          limits: { maxBytes: 1 },
        }).diagnostics,
      ),
    ).toEqual([["INPUT_LIMIT", "", "error"]]);
  });
});

describe("normalization through native validation", () => {
  test("parseLayout checks normalized QMK output against the supplied limits too", () => {
    const limits = { maxDepth: 5 };
    expect(qmkAdapter.parse(qmk, { limits }).ok).toBe(true);
    const result = parseLayout(qmk, { registry: qmkRegistry, limits });
    expect(result).not.toHaveProperty("value");
    expect(fields(result.diagnostics)).toEqual([
      ["INPUT_LIMIT", "/layouts/0/elements/0/address/index", "error"],
    ]);
  });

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
