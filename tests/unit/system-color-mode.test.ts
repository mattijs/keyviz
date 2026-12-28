import { expect, test, vi } from "vitest";
import layout from "../../docs/examples/layout.json" with { type: "json" };
import { parseNative } from "../../src/adapters/index.js";
import { createKeyboard } from "../../src/controller/index.js";
import { connectSystemColorMode } from "../../src/viewer/index.js";

function systemKeyboard() {
  const parsed = parseNative(layout);
  if (!parsed.ok) throw new Error("Invalid paired layout");
  return createKeyboard({
    layout: parsed.value,
    systemMode: "dark",
    appearance: { colorMode: "system" },
  });
}

test("connectSystemColorMode falls back to light without a browser and rejects a disposed keyboard", () => {
  const keyboard = systemKeyboard();
  const disconnect = connectSystemColorMode(keyboard);
  expect(keyboard.getSnapshot().appearance).toMatchObject({
    colorMode: "system",
    resolvedColorMode: "light",
  });
  expect(keyboard.getSnapshot().revision).toBe(1);
  keyboard.setColorMode("light");
  keyboard.setColorMode("system");
  expect(keyboard.getSnapshot()).toMatchObject({
    revision: 3,
    appearance: { colorMode: "system", resolvedColorMode: "light" },
  });
  disconnect();
  disconnect();
  keyboard.dispose();
  expect(() => connectSystemColorMode(keyboard)).toThrow(
    expect.objectContaining({ code: "INVALID_LIFECYCLE" }),
  );
});

test("connectSystemColorMode shares one listener, retains the latest explicit-mode signal, and releases it on controller disposal", () => {
  const listeners = new Set<() => void>();
  const media = {
    matches: true,
    addEventListener: vi.fn((_: string, fn: () => void) => listeners.add(fn)),
    removeEventListener: vi.fn((_: string, fn: () => void) =>
      listeners.delete(fn),
    ),
  };
  const matchMedia = vi.fn(() => media);
  vi.stubGlobal("matchMedia", matchMedia);
  try {
    const keyboard = systemKeyboard();
    const seen = vi.fn();
    keyboard.subscribe(seen);
    const first = connectSystemColorMode(keyboard);
    const second = connectSystemColorMode(keyboard);
    expect(matchMedia).toHaveBeenCalledExactlyOnceWith(
      "(prefers-color-scheme: dark)",
    );
    expect(media.addEventListener).toHaveBeenCalledTimes(1);
    expect(seen).not.toHaveBeenCalled();
    keyboard.setColorMode("light");
    function signal(matches: boolean) {
      media.matches = matches;
      for (const notify of listeners) notify();
    }
    first();
    first();
    expect(media.removeEventListener).not.toHaveBeenCalled();
    signal(false);
    signal(true);
    expect(seen).toHaveBeenCalledTimes(1);
    keyboard.setColorMode("system");
    expect(keyboard.getSnapshot().appearance.resolvedColorMode).toBe("dark");
    expect(seen).toHaveBeenCalledTimes(2);
    second();
    expect(media.removeEventListener).toHaveBeenCalledTimes(1);
    signal(false);
    expect(keyboard.getSnapshot().appearance.resolvedColorMode).toBe("dark");
    const third = connectSystemColorMode(keyboard);
    expect(keyboard.getSnapshot().appearance.resolvedColorMode).toBe("light");
    keyboard.dispose();
    keyboard.dispose();
    third();
    expect(media.removeEventListener).toHaveBeenCalledTimes(2);
    expect(listeners.size).toBe(0);
    signal(true);
    expect(seen).toHaveBeenCalledTimes(3);
  } finally {
    vi.unstubAllGlobals();
  }
});
