import { expect, test, type Page } from "@playwright/test";
import type { Keyboard } from "../../src/controller/index.js";
import type { Attachment } from "../../src/viewer/index.js";
import type { KeyEvent } from "../../src/renderers/svg.js";
import layout from "../../docs/examples/layout.json" with { type: "json" };
import keymap from "../../docs/examples/keymap.json" with { type: "json" };

type Harness = {
  keyboard: Keyboard;
  events: [string, KeyEvent][];
  updates: { svg: number; html: number };
  svg: Attachment;
  html: Attachment;
  notices: number[];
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
        "keyviz/core":"/lib/core.js", "keyviz/adapters":"/lib/adapters.js", "keyviz/controller":"/lib/controller.js",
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
      parsed.value.layouts.push({
        ...structuredClone(parsed.value.layouts[0]!),
        id: "alternate",
      });
      const map = parseKeymap(keymap, parsed.value);
      if (!map.ok) throw new Error("Invalid paired keymap");
      const keyboard = createKeyboard({
        layout: parsed.value,
        keymap: map.value,
      });
      let focusSelector: string | undefined;
      const notices: number[] = [];
      keyboard.subscribe(({ revision }) => {
        notices.push(revision);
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
        svg: svgCleanup,
        html: detachHtml,
        notices,
        remountSvg: () => {
          (window as unknown as HarnessWindow).harness.svg = svgCleanup =
            mountSvg();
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

function ring(page: Page, view: "svg" | "html", id: string) {
  const node = key(page, view, id);
  return (view === "svg" ? node : node.locator("..")).locator(
    '[data-part="focus"]',
  );
}

function edge(page: Page, view: "svg" | "html", id = "k1") {
  const node = key(page, view, id);
  return view === "svg"
    ? node
        .locator('[data-part="edge"]')
        .evaluate((edge) => parseFloat(getComputedStyle(edge).strokeWidth) / 2)
    : node.locator(".keyviz-html-face").evaluate(
        (face) =>
          parseFloat(
            getComputedStyle(face)
              .boxShadow.match(/[\d.]+px/g)
              ?.at(-1) ?? "NaN",
          ) / 100,
      );
}

const counts = (page: Page) =>
  page.evaluate(() => {
    const { keyboard, updates, notices } = (window as unknown as HarnessWindow)
      .harness;
    return {
      revision: keyboard.getSnapshot().revision,
      svg: updates.svg,
      html: updates.html,
      notices,
    };
  });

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
  expect(await edge(page, "svg")).toBeCloseTo(0.065);
  expect(await edge(page, "html")).toBeCloseTo(0.04);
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
  await expect(ring(page, "svg", "k1")).toBeVisible();
  await expect(ring(page, "html", "k1")).toBeHidden();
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
  const { revision, notices } = await counts(page);
  expect(revision).toBe(2);
  expect(notices).toEqual([1, 2]);
});

test("C06 attach: independent pointer, keyboard and host press owners balance releases", async ({
  page,
}) => {
  await open(page);
  const edges = async () =>
    Promise.all([edge(page, "svg"), edge(page, "html")]);
  const normal = await edge(page, "svg");
  const held = normal + 0.025;
  async function expectEdges(svg: number, html: number) {
    const [left, right] = await edges();
    expect(left).toBeCloseTo(svg, 4);
    expect(right).toBeCloseTo(html, 4);
  }
  await pointer(page, "svg", "k1", "pointerdown", 7);
  await expectEdges(held, normal);
  expect(await counts(page)).toEqual({
    revision: 0,
    svg: 1,
    html: 0,
    notices: [],
  });
  await pointer(page, "svg", "k1", "pointerdown", 8);
  await pointer(page, "html", "k1", "pointerdown", 7);
  await page.keyboard.down("Space");
  await expectEdges(held, held);
  await pointer(page, "svg", "k1", "pointercancel", 7);
  await expectEdges(held, held);
  await pointer(page, "svg", "k1", "lostpointercapture", 8);
  await expectEdges(normal, held);
  await pointer(page, "html", "k1", "pointercancel", 7);
  await expectEdges(normal, held); // the keyboard token still owns it
  await page.evaluate(() =>
    (window as unknown as HarnessWindow).harness.html.setPressed(["k1"]),
  );
  await page.locator("#outside").focus(); // cancels Space rather than activating
  await page.keyboard.up("Space");
  await expectEdges(normal, held); // the local host token still owns it
  expect(await activated(page)).toEqual([]);
  await pointer(page, "svg", "k1", "pointerdown", 9);
  await page.evaluate(() =>
    (window as unknown as HarnessWindow).harness.html.setPressed([]),
  );
  await expectEdges(held, normal);
  await pointer(page, "svg", "k1", "pointercancel", 9);
  await expectEdges(normal, normal);
  const { revision, notices } = await counts(page);
  expect(revision).toBe(0);
  expect(notices).toEqual([]);
  await pointer(page, "svg", "k1", "pointerdown", 9);
  await pointer(page, "svg", "k1", "pointerup", 9);
  expect(await activated(page)).toEqual([["svg", "k1", "pointer"]]);
  expect(await counts(page)).toMatchObject({ revision: 1, notices: [1] });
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
  await expect(ring(page, "html", "k2")).toBeVisible();
  await expect(ring(page, "svg", "k1")).toBeHidden();
  expect(await counts(page)).toMatchObject({
    revision: 1,
    notices: [1],
    svg: 1,
    html: 1,
  });
  expect((await state(page)).layer).toBe("nav");
  expect(await activated(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test("C06 attach: visible hover strengthens only the local edge without a peer repaint", async ({
  page,
}) => {
  await open(page);
  const normal = await edge(page, "svg");
  await pointer(page, "svg", "k1", "pointermove", 1);
  expect(await edge(page, "svg")).toBeCloseTo(normal + 0.015, 4);
  expect(await edge(page, "html")).toBeCloseTo(normal, 4);
  expect(await counts(page)).toEqual({
    revision: 0,
    svg: 1,
    html: 0,
    notices: [],
  });
  await pointer(page, "html", "k1", "pointermove", 2);
  await pointer(page, "svg", "k1", "pointerleave", 1);
  expect(await edge(page, "svg")).toBeCloseTo(normal, 4);
  expect(await edge(page, "html")).toBeCloseTo(normal + 0.015, 4);
  await pointer(page, "html", "k1", "pointerleave", 2);
  expect(await edge(page, "html")).toBeCloseTo(normal, 4);
  expect(await counts(page)).toEqual({
    revision: 0,
    svg: 2,
    html: 2,
    notices: [],
  });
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
  await expect(ring(page, "svg", "encoder-0")).toBeVisible();
  expect(await edge(page, "html")).toBeCloseTo(0.045, 4);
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
    const {
      svg: detachSvg,
      events,
      updates,
      keyboard,
    } = (window as unknown as HarnessWindow).harness;
    const eventCount = events.length;
    const svgUpdates = updates.svg;
    const previous = keyboard.getSnapshot();
    const htmlUpdates = updates.html;
    detachSvg();
    detachSvg();
    const local =
      previous === keyboard.getSnapshot() && updates.html === htmlUpdates;
    keyboard.setLayer("nav");
    return {
      local,
      silent: events.length === eventCount,
      unsubscribed: updates.svg === svgUpdates,
    };
  });
  expect(teardown).toEqual({ local: true, silent: true, unsubscribed: true });
  await expect(page.locator("#host-control")).toBeVisible();
  await expect(page.locator("#svg [data-key-id]")).toHaveCount(0);
  await expect(key(page, "html", "k1")).toBeFocused();
  await expect(key(page, "html", "k1")).toHaveAccessibleName("Home");
  await expect(ring(page, "html", "k1")).toBeVisible();
  expect(await edge(page, "html")).toBeCloseTo(0.045, 4);
  await pointer(page, "html", "k1", "pointercancel", 10);
  expect(await edge(page, "html")).toBeCloseTo(0.02, 4);
  await page.evaluate(() =>
    (window as unknown as HarnessWindow).harness.remountSvg(),
  );
  await expect(key(page, "svg", "k1")).toHaveAccessibleName("Home");
  await page.evaluate(() => {
    const {
      html: detachHtml,
      svg: detachSvg,
      keyboard,
    } = (window as unknown as HarnessWindow).harness;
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

test("C06 attach: only the DOM-focused key paints a focus ring in either direction", async ({
  page,
}) => {
  await open(page);
  const svg = key(page, "svg", "k1");
  const html = key(page, "html", "k1");
  const svgRing = ring(page, "svg", "k1");
  const htmlRing = ring(page, "html", "k1");
  await html.dispatchEvent("focusin", { bubbles: true });
  await expect(htmlRing).toBeHidden();
  await svg.focus();
  await expect(svgRing).toBeVisible();
  await expect(htmlRing).toBeHidden();
  await html.focus();
  await expect(htmlRing).toBeVisible();
  await expect(svgRing).toBeHidden();
  expect(
    await page.evaluate(() => {
      const { keyboard, updates } = (window as unknown as HarnessWindow)
        .harness;
      return { revision: keyboard.getSnapshot().revision, ...updates };
    }),
  ).toEqual({ revision: 0, svg: 0, html: 0 });
});

function fill(page: Page, view: "svg" | "html", id: string, color: string) {
  const node = key(page, view, id);
  return view === "svg"
    ? expect(node.locator('[data-part="body"]')).toHaveCSS("fill", color)
    : expect(node.locator(".keyviz-html-face")).toHaveCSS(
        "background-color",
        color,
      );
}

test("C06 attach: highlights repaint one view, retain scoped membership, and keep exports clean", async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() => {
    const { svg } = (window as unknown as HarnessWindow).harness;
    const groups = [
      {
        id: "enter",
        label: "SVG Enter",
        style: "shortcut",
        query: { tap: "Enter" },
      },
    ];
    svg.setHighlights(groups);
    groups[0]!.label = "Caller edit";
  });
  await fill(page, "svg", "k2", "rgb(37, 99, 235)");
  await expect(key(page, "svg", "k2")).toHaveAccessibleDescription("SVG Enter");
  await expect(key(page, "html", "k2")).not.toHaveAttribute("aria-description");
  expect(await counts(page)).toEqual({
    revision: 0,
    svg: 1,
    html: 0,
    notices: [],
  });
  await page.evaluate(() =>
    (window as unknown as HarnessWindow).harness.html.setHighlights([
      { id: "space", label: "HTML Space", style: "secondary", keys: ["space"] },
    ]),
  );
  await fill(page, "html", "space", "rgb(245, 158, 11)");
  await expect(key(page, "svg", "space")).not.toHaveAttribute(
    "aria-description",
  );
  expect(await counts(page)).toEqual({
    revision: 0,
    svg: 1,
    html: 1,
    notices: [],
  });
  const checked = await page.evaluate(() => {
    const { keyboard, html } = (window as unknown as HarnessWindow).harness;
    const snapshot = keyboard.getSnapshot();
    const result = {
      clean: [
        snapshot.scene,
        keyboard.exportScene({ includeInteractionState: true }),
      ].every(({ elements }) =>
        elements.every((element) => !element.highlightLabels.length),
      ),
      rejected: "",
    };
    try {
      html.setHighlights([
        { id: "bad", label: "Bad", style: "secondary", keys: ["unknown"] },
      ]);
    } catch (error) {
      result.rejected = (
        error as { diagnostics: { path: string }[] }
      ).diagnostics[0]!.path;
    }
    return result;
  });
  expect(checked).toEqual({ clean: true, rejected: "/highlights/0/keys/0" });
  expect(await counts(page)).toEqual({
    revision: 0,
    svg: 1,
    html: 1,
    notices: [],
  });
  await fill(page, "html", "space", "rgb(245, 158, 11)");
  await page.evaluate(() =>
    (window as unknown as HarnessWindow).harness.keyboard.setLayer("nav"),
  );
  await expect(key(page, "svg", "k2")).not.toHaveAttribute("aria-description");
  await fill(page, "html", "space", "rgb(245, 158, 11)");
  await page.evaluate(() => {
    const { keyboard } = (window as unknown as HarnessWindow).harness;
    keyboard.setChoice("spacebar", "split");
    keyboard.setLayer("base");
  });
  await fill(page, "svg", "k2", "rgb(37, 99, 235)");
  await expect(key(page, "html", "space")).toHaveCount(0);
  await page.evaluate(() =>
    (window as unknown as HarnessWindow).harness.keyboard.setChoice(
      "spacebar",
      "one",
    ),
  );
  await fill(page, "html", "space", "rgb(245, 158, 11)");
  await page.evaluate(() =>
    (window as unknown as HarnessWindow).harness.keyboard.setLayout(
      "alternate",
    ),
  );
  await fill(page, "svg", "k2", "rgb(37, 99, 235)");
  await expect(key(page, "html", "space")).not.toHaveAttribute(
    "aria-description",
  );
  expect(await counts(page)).toEqual({
    revision: 5,
    svg: 6,
    html: 6,
    notices: [1, 2, 3, 4, 5],
  });
});

test("C06 attach: a conflict in the second view rejects a shared change before either view repaints", async ({
  page,
}) => {
  await open(page);
  await page.evaluate(async () => {
    const { keyboard, svg, html } = (window as unknown as HarnessWindow)
      .harness;
    const entry = "keyviz/core";
    const { themes } = (await import(
      entry
    )) as typeof import("../../src/core/index.js");
    const theme = themes.default;
    keyboard.setTheme({
      ...theme,
      light: {
        ...theme.light,
        highlights: {
          ...theme.light.highlights,
          local: theme.light.highlights.secondary!,
        },
      },
      dark: {
        ...theme.dark,
        highlights: {
          ...theme.dark.highlights,
          local: theme.dark.highlights.secondary!,
        },
      },
    });
    svg.setHighlights([
      {
        id: "enter",
        label: "Enter",
        style: "shortcut",
        query: { tap: "Enter" },
      },
    ]);
    html.setHighlights([
      { id: "local", label: "Local", style: "local", keys: ["k1"] },
    ]);
  });
  await pointer(page, "svg", "k1", "pointerdown", 1);
  const before = await counts(page);
  const held = await edge(page, "svg");
  const rejected = await page.evaluate(async () => {
    const { keyboard } = (window as unknown as HarnessWindow).harness;
    const entry = "keyviz/core";
    const { themes } = (await import(
      entry
    )) as typeof import("../../src/core/index.js");
    const snapshot = keyboard.getSnapshot();
    try {
      keyboard.configure({
        layer: "nav",
        appearance: { theme: themes.default },
      });
    } catch (error) {
      const { code, diagnostics } = error as {
        code: string;
        diagnostics: { path: string }[];
      };
      return {
        code,
        path: diagnostics[0]!.path,
        unchanged: keyboard.getSnapshot() === snapshot,
      };
    }
    return null;
  });
  expect(rejected).toEqual({
    code: "INVALID_HIGHLIGHT",
    path: "/highlights/0/style",
    unchanged: true,
  });
  expect(await counts(page)).toEqual(before);
  await expect(key(page, "svg", "k1")).toBeFocused();
  expect(await edge(page, "svg")).toBe(held);
  await fill(page, "svg", "k2", "rgb(37, 99, 235)");
  await fill(page, "html", "k1", "rgb(245, 158, 11)");
  const detached = await page.evaluate(async () => {
    const { keyboard, html } = (window as unknown as HarnessWindow).harness;
    const entry = "keyviz/core";
    const { themes } = (await import(
      entry
    )) as typeof import("../../src/core/index.js");
    html();
    let code;
    try {
      html.setHighlights([]);
    } catch (error) {
      code = (error as { code: string }).code;
    }
    keyboard.configure({ layer: "nav", appearance: { theme: themes.default } });
    return code;
  });
  expect(detached).toBe("INVALID_LIFECYCLE");
  await expect(key(page, "svg", "k1")).toHaveAccessibleName("Home");
  await expect(key(page, "svg", "k2")).not.toHaveAttribute("aria-description");
  expect(await counts(page)).toEqual({
    revision: 2,
    svg: before.svg + 1,
    html: before.html,
    notices: [1, 2],
  });
  await pointer(page, "svg", "k1", "pointercancel", 1);
  expect(await edge(page, "svg")).toBeLessThan(held);
});
