import { expect, test } from "vitest";
import { readInput } from "../../src/model/input.js";

test("strict text decoding checks UTF-8 bytes before syntax", () => {
  expect(readInput('"😀"', { maxBytes: 6 })).toMatchObject({
    ok: true,
    value: "😀",
  });
  expect(readInput('"😀"', { maxBytes: 5 })).toMatchObject({
    ok: false,
    diagnostics: [{ code: "INPUT_LIMIT", path: "" }],
  });
  expect(readInput('[["' + "x".repeat(2_097_147) + '"]]')).toMatchObject({
    ok: false,
    diagnostics: [{ code: "INPUT_LIMIT" }],
  });
  expect(readInput("{a: 42,}").ok).toBe(false);
  expect(readInput('"\\ud800"').ok).toBe(false);
  expect(readInput({ field: "a\u0001b" }).ok).toBe(false);
  expect(readInput({ field: "a\tb\nc & <tag>" }).ok).toBe(true);
});

test("parsed input becomes an independent JSON tree without calling getters", () => {
  let reads = 0;
  const getter = {
    get value() {
      reads++;
      return 1;
    },
  };
  const array = [0];
  Object.defineProperty(array, 0, {
    get() {
      reads++;
      return 2;
    },
  });
  const cycle: Record<string, unknown> = {};
  cycle.self = cycle;
  const sparse = [1];
  sparse.length = 100_000_000;
  for (const input of [
    getter,
    array,
    cycle,
    sparse,
    new Date(),
    new Set(),
    new Map(),
    [undefined],
    {
      f() {
        return true;
      },
    },
    Object.create({ bad: 1 }),
    Object.defineProperty({}, "k", { value: 1 }),
    { [Symbol()]: 1 },
    BigInt(1),
    Infinity,
    JSON.parse('{"__proto__":{}}'),
  ]) {
    expect(readInput(input).ok).toBe(false);
  }
  expect(reads).toBe(0);
  const shared = { n: 1 };
  const source = Object.freeze([shared, shared]);
  const result = readInput(source);
  shared.n = 2;
  expect(result).toEqual({
    ok: true,
    value: [{ n: 1 }, { n: 1 }],
    diagnostics: [],
  });
});

test("resource limits also apply to parsed objects and shared branches", () => {
  let tree: unknown = {};
  for (let i = 0; i < 10000; i++) tree = [tree];
  for (const input of [tree, "[".repeat(5000) + "0" + "]".repeat(5000)]) {
    expect(readInput(input)).toMatchObject({
      ok: false,
      diagnostics: [{ code: "INPUT_LIMIT" }],
    });
  }
  const pair = [1, 2];
  expect(readInput([pair, pair], { maxNodes: 6 }).ok).toBe(false);
  expect(readInput([pair, pair], { maxNodes: 7 }).ok).toBe(true);
  expect(readInput({ foo: { bar: 1 } }, { maxDepth: 1 }).ok).toBe(false);
  expect(readInput("[]", { maxBytes: NaN }).ok).toBe(false);
});

test("preflight preserves insertion order and reports nonfinite shape dimensions", () => {
  const declaration = { z: 1, a: 2 };
  const input = readInput(declaration);
  expect(input.ok && JSON.stringify(input.value)).toBe(
    JSON.stringify(declaration),
  );
  const result = readInput({
    layouts: [{ elements: [{}, { shape: { radius: Infinity } }] }],
  });
  expect(result).toMatchObject({
    ok: false,
    diagnostics: [
      { code: "INVALID_SHAPE", path: "/layouts/0/elements/1/shape/radius" },
    ],
  });
});
