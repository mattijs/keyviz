import { expect, test, type Page } from "@playwright/test";
import type { Keyboard } from "../../src/controller/index.js";
import type { KeyEvent } from "../../src/renderers/svg.js";
import layout from "../../docs/examples/layout.json" with { type: "json" };
import keymap from "../../docs/examples/keymap.json" with { type: "json" };

type Harness = {
  keyboard: Keyboard;
  events: [string, KeyEvent][];
  updates: Record<string, number>;
  detachSvg(): void;
  detachHtml(): void;
  remountSvg(): void;
  attachAgain(): void;
  focusDuringNextNotification(selector: string): void;
};

type HarnessWindow = Window & { harness: Harness };

async function open(page: Page) {
  const url = "http://127.0.0.1:4174/attach-test.html";
  await page.route(url, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><title>Browser attachment contract</title><link rel="icon" href="data:,">
      <link rel="stylesheet" href="/lib/html.css">
      <script type="importmap">{"imports":{
        "keyviz/adapters":"/lib/adapters.js", "keyviz/controller":"/lib/controller.js",
        "keyviz/viewer":"/lib/viewer.js", "keyviz/renderers/svg":"/lib/svg.js",
        "keyviz/renderers/html":"/lib/html.js"
      }}</script>
      <button id="outside">Outside</button>
      <div id="svg" style="width:360px;height:220px"><button id="host-control" style="position:absolute;right:0">Host child</button></div>
      <div id="html" style="width:360px;height:220px"></div>
      <div id="static" style="width:360px;height:220px"></div>`,
    }),
  );
  await page.goto(url);
  await page.evaluate(
    async ({ layout, keymap }) => {
      const [adapterEntry, controllerEntry, viewerEntry, svgEntry, htmlEntry] =
        [
          "keyviz/adapters",
          "keyviz/controller",
          "keyviz/viewer",
          "keyviz/renderers/svg",
          "keyviz/renderers/html",
        ] as const;
      const { parseNative, parseKeymap } = (await import(
        adapterEntry
      )) as typeof import("../../src/adapters/index.js");
      const { createKeyboard } = (await import(
        controllerEntry
      )) as typeof import("../../src/controller/index.js");
      const { attach } = (await import(
        viewerEntry
      )) as typeof import("../../src/viewer/index.js");
      const { SvgRenderer } = (await import(
        svgEntry
      )) as typeof import("../../src/renderers/svg.js");
      const { HtmlRenderer } = (await import(
        htmlEntry
      )) as typeof import("../../src/renderers/html.js");
      const parsed = parseNative(layout);
      if (!parsed.ok) throw new Error("Invalid paired layout");
      const map = parseKeymap(keymap, parsed.value);
      if (!map.ok) throw new Error("Invalid paired keymap");
      const keyboard = createKeyboard({
        layout: parsed.value,
        keymap: map.value,
      });
      let focusSelector: string | undefined;
      keyboard.subscribe(() => {
        const selector = focusSelector;
        focusSelector = undefined;
        if (selector) document.querySelector<HTMLElement>(selector)?.focus();
      });
      const events: Harness["events"] = [];
      const updates = { svg: 0, html: 0 };
      const svg = new SvgRenderer();
      const html = new HtmlRenderer();
      for (const [name, renderer] of [
        ["svg", svg],
        ["html", html],
      ] as const) {
        const update = renderer.update.bind(renderer);
        renderer.update = (scene) => {
          updates[name]++;
          update(scene);
        };
      }
      const host = (id: string) =>
        document.querySelector<HTMLElement>(`#${id}`)!;
      const callback = (name: string) => (event: KeyEvent) =>
        events.push([name, event]);
      const mountSvg = () =>
        attach(keyboard, svg, host("svg"), {
          interactive: true,
          selectOnActivate: true,
          onEvent: callback("svg"),
        });
      let svgCleanup = mountSvg();
      const detachHtml = attach(keyboard, html, host("html"), {
        interactive: true,
        onEvent: callback("html"),
      });
      const detachStatic = attach(keyboard, new SvgRenderer(), host("static"), {
        onEvent: callback("static"),
        selectOnActivate: true,
      });
      (window as unknown as HarnessWindow).harness = {
        keyboard,
        events,
        updates,
        detachSvg: () => svgCleanup(),
        detachHtml,
        remountSvg: () => {
          svgCleanup = mountSvg();
        },
        attachAgain: () => {
          mountSvg();
        },
        focusDuringNextNotification: (selector) => {
          focusSelector = selector;
        },
      };
      window.addEventListener(
        "pagehide",
        () => {
          svgCleanup();
          detachHtml();
          detachStatic();
          keyboard.dispose();
        },
        { once: true },
      );
    },
    { layout, keymap },
  );
}

function key(page: Page, view: "svg" | "html", id: string) {
  return page.locator(`#${view} [data-key-id="${id}"]`);
}

async function pointer(
  page: Page,
  view: "svg" | "html",
  id: string,
  type: string,
  pointerId: number,
) {
  await key(page, view, id).evaluate(
    (element, { type, pointerId }) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      element.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId,
          pointerType:
            type === "pointermove" || type === "pointerleave"
              ? "mouse"
              : "touch",
          button: 0,
          clientX: x + width / 2,
          clientY: y + height / 2,
        }),
      );
    },
    { type, pointerId },
  );
}

const state = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as HarnessWindow).harness.keyboard.getSnapshot().state,
  );
const activated = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as HarnessWindow).harness.events
      .filter(([, event]) => event.type === "activate")
      .map(([view, event]) => [view, event.elementId, event.input]),
  );

test("C06 attach: Enter and Space activate once; selection is opt-in and Escape is view-scoped", async ({
  page,
}) => {
  await open(page);
  const svg = key(page, "svg", "k1");
  const html = key(page, "html", "k2");
  await expect(page.locator("#static").getByRole("img")).toBeVisible();
  await expect(page.locator("#static").getByRole("button")).toHaveCount(0);
  expect(
    await page.evaluate(() => {
      try {
        (window as unknown as HarnessWindow).harness.attachAgain();
      } catch (error) {
        return (error as { code?: string }).code;
      }
      return "accepted duplicate";
    }),
  ).toBe("INVALID_LIFECYCLE");
  await svg.focus();
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  expect((await state(page)).pressed).toEqual(["k1"]);
  await page.keyboard.up("Enter");
  await page.keyboard.down("Space");
  expect(await activated(page)).toEqual([["svg", "k1", "keyboard"]]);
  await page.keyboard.up("Space");
  expect(await activated(page)).toEqual([
    ["svg", "k1", "keyboard"],
    ["svg", "k1", "keyboard"],
  ]);
  await expect(svg).toBeFocused();
  await expect(key(page, "html", "k1")).toHaveAttribute("aria-pressed", "true");
  await expect(
    key(page, "html", "k1").locator("..").locator('[data-part="focus"]'),
  ).toHaveCSS("visibility", "visible");
  expect((await state(page)).focused).toBe("k1");
  await html.focus();
  await page.keyboard.press("Space");
  expect((await activated(page)).at(-1)).toEqual(["html", "k2", "keyboard"]);
  expect((await state(page)).selected).toEqual(["k1"]);
  await page.locator("#host-control").focus();
  await page.keyboard.press("Escape");
  expect((await state(page)).selected).toEqual(["k1"]);
  await html.focus();
  await page.keyboard.press("Shift+Escape");
  expect((await state(page)).selected).toEqual(["k1"]);
  await page.keyboard.press("Escape");
  expect((await state(page)).selected).toEqual([]);
  await expect(html).toBeFocused();
  const [svgUpdates, htmlUpdates, revisions] = await page.evaluate(() => {
    const { keyboard, updates } = (window as unknown as HarnessWindow).harness;
    return [updates.svg, updates.html, keyboard.getSnapshot().revision];
  });
  expect(svgUpdates).toBe(revisions);
  expect(htmlUpdates).toBe(revisions);
});

test("C06 attach: pressing the same ID through multiple views, pointer IDs and host ownership balances releases", async ({
  page,
}) => {
  await open(page);
  await pointer(page, "svg", "k1", "pointerdown", 7);
  await pointer(page, "svg", "k1", "pointerdown", 8);
  await pointer(page, "html", "k1", "pointerdown", 7);
  await page.keyboard.down("Space");
  await pointer(page, "svg", "k1", "pointercancel", 7);
  expect((await state(page)).pressed).toEqual(["k1"]);
  await pointer(page, "svg", "k1", "pointercancel", 8);
  expect((await state(page)).pressed).toEqual(["k1"]);
  await pointer(page, "html", "k1", "pointercancel", 7);
  expect((await state(page)).pressed).toEqual(["k1"]); // the keyboard token still owns it
  const noChange = await page.evaluate(() => {
    const { keyboard } = (window as unknown as HarnessWindow).harness;
    const before = keyboard.getSnapshot();
    keyboard.setPressed(["k1"]); // a new host owner, but not a visible change
    return before === keyboard.getSnapshot();
  });
  expect(noChange).toBe(true);
  await page.locator("#outside").focus(); // cancels Space rather than activating
  await page.keyboard.up("Space");
  expect((await state(page)).pressed).toEqual(["k1"]);
  expect(await activated(page)).toEqual([]);
  await pointer(page, "svg", "k1", "pointerdown", 9);
  await page.evaluate(() =>
    (window as unknown as HarnessWindow).harness.keyboard.setPressed([]),
  );
  expect((await state(page)).pressed).toEqual(["k1"]); // clearing host leaves the view owner
  await pointer(page, "svg", "k1", "pointerup", 9);
  expect((await state(page)).pressed).toEqual([]);
  expect(await activated(page)).toEqual([["svg", "k1", "pointer"]]);
});

test("attach reconciles real focus changes arising during snapshot delivery", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page);
  await key(page, "svg", "k1").focus();
  await page.evaluate(() => {
    const { keyboard, focusDuringNextNotification } = (
      window as unknown as HarnessWindow
    ).harness;
    focusDuringNextNotification('#html [data-key-id="k2"]');
    keyboard.setLayer("nav");
  });
  await expect(key(page, "html", "k2")).toBeFocused();
  expect((await state(page)).focused).toBe("k2");
  expect((await state(page)).layer).toBe("nav");
  expect(await activated(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test("attach mirrors hover without giving an older view authority to clear it", async ({
  page,
}) => {
  await open(page);
  await pointer(page, "svg", "k1", "pointermove", 1);
  expect((await state(page)).hovered).toBe("k1");
  await pointer(page, "html", "k1", "pointermove", 2);
  await pointer(page, "svg", "k1", "pointerleave", 1);
  expect((await state(page)).hovered).toBe("k1");
  await pointer(page, "html", "k1", "pointerleave", 2);
  expect((await state(page)).hovered).toBeUndefined();
  await pointer(page, "svg", "k1", "pointermove", 1);
  await page.evaluate(() =>
    (window as unknown as HarnessWindow).harness.detachSvg(),
  );
  expect((await state(page)).hovered).toBeUndefined();
  expect(await activated(page)).toEqual([]);
});

test("C06 attach: variant removal cancels only affected input; detach is local and idempotent", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page);
  await pointer(page, "html", "k1", "pointerdown", 10);
  await pointer(page, "svg", "space", "pointerdown", 10);
  await page.evaluate(() => {
    const { keyboard } = (window as unknown as HarnessWindow).harness;
    keyboard.select(["space"]);
    keyboard.setChoice("spacebar", "split");
  });
  await expect(key(page, "svg", "encoder-0")).toBeFocused();
  expect((await state(page)).focused).toBe("encoder-0");
  expect((await state(page)).pressed).toEqual(["k1"]);
  expect((await state(page)).selected).toEqual([]);
  expect(await activated(page)).toEqual([]);
  await page.evaluate(() =>
    (window as unknown as HarnessWindow).harness.keyboard.setChoice(
      "spacebar",
      "one",
    ),
  );
  await pointer(page, "svg", "space", "pointerup", 10);
  expect(await activated(page)).toEqual([]);
  await pointer(page, "svg", "k1", "pointerdown", 11);
  await key(page, "html", "k1").focus();
  const teardown = await page.evaluate(() => {
    const { detachSvg, events, updates, keyboard } = (
      window as unknown as HarnessWindow
    ).harness;
    const eventCount = events.length;
    const svgUpdates = updates.svg;
    detachSvg();
    detachSvg();
    keyboard.setLayer("nav");
    return {
      silent: events.length === eventCount,
      unsubscribed: updates.svg === svgUpdates,
    };
  });
  expect(teardown).toEqual({ silent: true, unsubscribed: true });
  await expect(page.locator("#host-control")).toBeVisible();
  await expect(page.locator("#svg [data-key-id]")).toHaveCount(0);
  await expect(key(page, "html", "k1")).toBeFocused();
  await expect(key(page, "html", "k1")).toHaveAccessibleName("Home");
  expect((await state(page)).focused).toBe("k1");
  expect((await state(page)).pressed).toEqual(["k1"]);
  await pointer(page, "html", "k1", "pointercancel", 10);
  expect((await state(page)).pressed).toEqual([]);
  await page.evaluate(() =>
    (window as unknown as HarnessWindow).harness.remountSvg(),
  );
  await expect(key(page, "svg", "k1")).toHaveAccessibleName("Home");
  await page.evaluate(() => {
    const { detachHtml, detachSvg, keyboard } = (
      window as unknown as HarnessWindow
    ).harness;
    detachHtml();
    detachSvg();
    keyboard.dispose();
    keyboard.dispose();
  });
  await expect(page.locator("#host-control")).toBeVisible();
  await expect(
    page.locator("#html [data-key-id], #svg [data-key-id]"),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});
