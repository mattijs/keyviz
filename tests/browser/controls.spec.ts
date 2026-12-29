import { expect, test, type Page } from "@playwright/test";
import type { Keyboard, Snapshot } from "../../src/controller/index.js";
import type { KeymapDocument, Theme } from "../../src/core/index.js";
import type { KeyvizError } from "../../src/model/diagnostics.js";
import layout from "../../docs/examples/layout.json" with { type: "json" };
import keymap from "../../docs/examples/keymap.json" with { type: "json" };

interface Harness {
  keyboard: Keyboard;
  snapshots: Snapshot[];
  activations: string[];
  mediaSignals?: boolean[];
  errors: { code: string; value: string }[];
  map: KeymapDocument;
  lagoon: Theme;
  disposeSidebar(): void;
  dispose(): void;
  checkLifecycles(): string[];
  checkFailedViewer(): {
    errors: string[];
    operations: string[];
    rootChildren: number;
    mode: string;
  };
}

declare global {
  interface Window {
    keyvizControlsHarness: Harness;
  }
}

const url = "http://127.0.0.1:4174/controls-test.html";

async function open(page: Page, dark = false) {
  await page.emulateMedia({ colorScheme: dark ? "dark" : "light" });
  await page.route(url, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><title>Controls contract</title><link rel="icon" href="data:,">
    <link rel="stylesheet" href="/lib/controls.css"><link rel="stylesheet" href="/lib/html.css">
    <style>
    #viewer { width:500px;height:280px } #html { width:450px;height:160px }
    #sidebar { --keyviz-control-bg:#faebcc; --keyviz-control-fg:#302313; --keyviz-control-border:#743500; --keyviz-control-focus:#982600 }
    </style>
    <form><button id="outside" type="button">Outside</button><div id="sidebar"><span>Host content</span></div>
      <div id="radios"></div><div id="other-radios"></div><button type="submit">Submit form</button></form>
    <div id="viewer"><span>Keep viewer host content</span></div><div id="html"></div>
    <div id="no-controls"></div><div id="solo-theme"></div><div id="failed"><span>Keep failed host content</span></div>`,
    }),
  );
  await page.goto(url);
  await page.evaluate(
    async ({ layout, keymap }) => {
      const adapterEntry = "/lib/adapters.js";
      const coreEntry = "/lib/core.js";
      const controlsEntry = "/lib/controls.js";
      const viewerEntry = "/lib/viewer.js";
      const svgEntry = "/lib/svg.js";
      const htmlEntry = "/lib/html.js";
      const { parseNative, parseKeymap } = (await import(
        adapterEntry
      )) as typeof import("../../src/adapters/index.js");
      const { themes } = (await import(
        coreEntry
      )) as typeof import("../../src/core/index.js");
      const { LayerSelector, ColorModeToggle, ThemeSelector } = (await import(
        controlsEntry
      )) as typeof import("../../src/controls/index.js");
      const { attach, connectSystemColorMode, createViewer } = (await import(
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
      if (!map.ok) throw new Error("Invalid paired map");
      const initial = { layout: parsed.value, keymap: map.value };
      const lagoon = {
        ...themes.default,
        id: "lagoon",
        name: "Lagoon",
        light: { ...themes.default.light, background: "#AACCEE" },
      };
      const supplied = [themes.default, lagoon];
      const makeViewer = () =>
        createViewer({ ...initial, renderer: new SvgRenderer() });
      const activations: string[] = [];
      const viewer = createViewer({
        ...initial,
        renderer: new SvgRenderer(),
        mountOptions: {
          interactive: true,
          selectOnActivate: true,
          onEvent: (event) => {
            if (event.type === "activate") activations.push(event.elementId);
          },
        },
        appearance: {
          colorMode: "system",
          overrides: [{ layout: "demo", id: "k1", role: "accent" }],
        },
        controls: { layers: true, colorMode: true, themes: supplied },
      });
      supplied.splice(0); // the viewer owns an independent validated copy
      const host = (id: string) => document.getElementById(id)!;
      const keyboard = viewer.keyboard;
      viewer.mount(host("viewer"));
      const detach = attach(keyboard, new HtmlRenderer(), host("html"), {
        interactive: true,
      });
      const snapshots: Snapshot[] = [];
      const errors: Harness["errors"] = [];
      keyboard.subscribe((snapshot) => snapshots.push(snapshot));
      const sidebar = new LayerSelector(keyboard, {
        label: "Sidebar <layer>",
        onError: ({ code }) =>
          errors.push({
            code,
            value: host("sidebar").querySelector("select")!.value,
          }),
      });
      sidebar.mount(host("sidebar"));
      const radios = new LayerSelector(keyboard, {
        label: "Layer radios",
        presentation: "buttons",
      });
      const otherRadios = new LayerSelector(keyboard, {
        label: "Other radios",
        presentation: "buttons",
      });
      radios.mount(host("radios"));
      otherRadios.mount(host("other-radios"));
      const plain = makeViewer();
      plain.mount(host("no-controls"));
      const soloTheme = new ThemeSelector(keyboard, {
        label: "Preset theme",
        themes: [themes.default],
      });
      soloTheme.mount(host("solo-theme"));
      document.querySelector("form")!.addEventListener("submit", (event) => {
        event.preventDefault();
        document.body.dataset.submitted = "true";
      });
      const capture = (fn: () => unknown) => {
        try {
          fn();
          return "NO_ERROR";
        } catch (error) {
          return (error as KeyvizError).code ?? (error as Error).message;
        }
      };
      window.keyvizControlsHarness = {
        keyboard,
        snapshots,
        activations,
        errors,
        map: map.value,
        lagoon,
        disposeSidebar() {
          sidebar.dispose();
          sidebar.dispose();
        },
        dispose() {
          sidebar.dispose();
          otherRadios.dispose();
          radios.dispose();
          soloTheme.dispose();
          detach();
          viewer.dispose();
          viewer.dispose();
          plain.dispose();
        },
        checkLifecycles() {
          let getterCalls = 0;
          const result = [
            () => sidebar.mount(host("sidebar")),
            () => viewer.mount(host("viewer")),
            () =>
              new LayerSelector(keyboard, { presentation: "unknown" } as never),
            () => new ColorModeToggle(keyboard, { label: " " }),
            () => new ColorModeToggle(keyboard, { onError: true } as never),
            () =>
              new ColorModeToggle(keyboard, {
                get label() {
                  getterCalls++;
                  return "No";
                },
              }),
            () =>
              new ThemeSelector(keyboard, {
                themes: supplied.concat(lagoon, lagoon),
              }),
            () =>
              new ThemeSelector(keyboard, {
                themes: [{ ...lagoon, dark: null }],
              } as never),
            () => createViewer({ ...initial, renderer: {} as never }),
            () =>
              createViewer({
                ...initial,
                renderer: new SvgRenderer(),
                highlights: [],
              } as never),
            () => {
              const unmounted = makeViewer();
              try {
                unmounted.setPressed([]);
              } finally {
                unmounted.dispose();
              }
            },
            () =>
              createViewer({
                ...initial,
                renderer: new SvgRenderer(),
                controls: { layouts: true },
              } as never),
            () =>
              createViewer({
                ...initial,
                renderer: new SvgRenderer(),
                mountOptions: { interactive: "true" },
              } as never),
          ].map(capture);
          return [...result, String(getterCalls)];
        },
        checkFailedViewer() {
          const operations: string[] = [];
          const renderer = new SvgRenderer();
          renderer.mount = (target) => {
            operations.push("mount");
            target.append(document.createElement("span"));
            throw new Error("mount failed");
          };
          renderer.dispose = () => operations.push("renderer disposed");
          const broken = createViewer({
            ...initial,
            renderer,
            appearance: { colorMode: "system" },
            controls: { layers: true },
          });
          const previousMatch = window.matchMedia;
          window.matchMedia = () =>
            ({
              matches: true,
              addEventListener() {
                operations.push("media connected");
              },
              removeEventListener() {
                operations.push("media disconnected");
              },
            }) as unknown as MediaQueryList;
          try {
            const errors = [
              () => broken.mount(host("failed")),
              () => broken.mount(host("failed")),
              () => broken.keyboard.setLayer("nav"),
              () => connectSystemColorMode(broken.keyboard),
            ].map(capture);
            broken.dispose();
            return {
              errors,
              operations,
              rootChildren: host("failed").children.length,
              mode: broken.keyboard.getSnapshot().appearance.resolvedColorMode,
            };
          } finally {
            window.matchMedia = previousMatch;
          }
        },
      };
    },
    { layout, keymap },
  );
}

test("C01/C02 LayerSelector shares revisions, preserves literal names and handles radio focus and map removal inside forms", async ({
  page,
}) => {
  await open(page);
  const sidebar = page.getByRole("combobox", {
    name: "Sidebar <layer>",
    exact: true,
  });
  const toolbar = page.getByRole("combobox", { name: "Layer", exact: true });
  const radios = page.locator("#radios");
  const other = page.locator("#other-radios");
  const base = radios.getByRole("radio", { name: "Base" });
  const nav = radios.getByRole("radio", { name: "Navigation" });
  const keyNodes = page.locator(
    '#viewer [data-key-id="k1"], #html [data-key-id="k1"]',
  );
  const revisions = () =>
    page.evaluate(() => window.keyvizControlsHarness.snapshots.length);
  await expect(toolbar).toHaveValue("base");
  await expect(sidebar).toHaveValue("base");
  const toolbarGroup = page.getByRole("group", { name: "Keyboard controls" });
  await expect(toolbarGroup).toHaveCSS("display", "flex");
  await expect(toolbarGroup).toHaveCSS("flex-wrap", "wrap");
  await expect(
    page
      .locator("#no-controls")
      .getByRole("group", { name: "Keyboard controls" }),
  ).toHaveCount(0);
  await expect(page.locator("#no-controls").getByRole("img")).toBeVisible();

  await page.locator("#outside").focus();
  await page.keyboard.press("Tab");
  await expect(sidebar).toBeFocused();
  await expect(sidebar).toHaveCSS("background-color", "rgb(250, 235, 204)");
  await expect(sidebar).toHaveCSS("color", "rgb(48, 35, 19)");
  await expect(sidebar).toHaveCSS("border-top-color", "rgb(116, 53, 0)");
  await expect(sidebar).toHaveCSS("outline-color", "rgb(152, 38, 0)");
  await expect(toolbar).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await page.keyboard.press("n");
  await expect(sidebar).toBeFocused();
  await expect(toolbar).toHaveValue("nav");
  await expect(other.getByRole("radio", { name: "Navigation" })).toBeChecked();
  await expect(nav).toBeChecked();
  expect(await revisions()).toBe(1);
  for (const node of await keyNodes.all())
    await expect(node).toHaveAccessibleName("Home");
  await expect(sidebar).toHaveCSS("outline-color", "rgb(152, 38, 0)");

  await nav.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(base).toBeChecked();
  await expect(base).toBeFocused();
  await expect(other.getByRole("radio", { name: "Base" })).toBeChecked();
  await expect(toolbar).toHaveValue("base");
  expect(await revisions()).toBe(2);
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  expect(await revisions()).toBe(2);
  await expect(page.locator("body")).not.toHaveAttribute(
    "data-submitted",
    "true",
  );

  await page.evaluate(() => {
    const { keyboard, map } = window.keyvizControlsHarness;
    const [base, nav] = structuredClone(map.layers);
    nav!.name = "<b>Navigation</b>";
    keyboard.replaceKeymap({ ...map, layers: [nav!, base!] });
  });
  await expect(base).toBeFocused();
  await expect(
    radios.getByRole("radio", { name: "<b>Navigation</b>" }),
  ).toBeVisible();
  await expect(radios.locator("b")).toHaveCount(0);
  await expect(sidebar.locator("option").first()).toHaveText(
    "<b>Navigation</b>",
  );
  await page.evaluate(() => {
    const { keyboard, map } = window.keyvizControlsHarness;
    keyboard.replaceKeymap({
      ...map,
      layers: [
        { ...map.layers[0]!, id: "extra", name: "Extra" },
        map.layers[1]!,
      ],
    });
  });
  await expect(radios.getByRole("radio", { name: "Navigation" })).toBeFocused();
  await expect(toolbar).toHaveValue("extra");
  await sidebar.focus();
  await page.evaluate(() =>
    window.keyvizControlsHarness.keyboard.replaceKeymap(null),
  );
  await expect(sidebar).toBeHidden();
  await expect(toolbar).toBeHidden();
  await expect(page.locator('#sidebar [role="group"]')).toBeFocused();
  await expect(radios.getByRole("radio")).toHaveCount(0);
  await page.locator("#outside").focus();
  await page.evaluate(() => {
    const { keyboard, map } = window.keyvizControlsHarness;
    keyboard.replaceKeymap({ ...map, layers: [map.layers[0]!] });
  });
  await expect(toolbar).toBeHidden();
  await expect(page.locator("#outside")).toBeFocused();
  await page.evaluate(() => {
    const { keyboard, map } = window.keyvizControlsHarness;
    keyboard.replaceKeymap(map);
    keyboard.previousLayer();
    keyboard.nextLayer();
  });
  await expect(toolbar).toHaveValue("base");
  const before = await revisions();
  await sidebar.evaluate((select) => {
    (select as HTMLSelectElement).value = "not-present";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(sidebar).toHaveValue("base");
  await expect(page.locator("#sidebar").getByRole("alert")).toHaveText(
    "Choose a declared layer.",
  );
  expect(
    await page.evaluate(() => window.keyvizControlsHarness.errors),
  ).toEqual([{ code: "UNKNOWN_LAYER", value: "base" }]);
  expect(await revisions()).toBe(before);
  await sidebar.selectOption("nav");
  expect(await revisions()).toBe(before + 1);
  await expect(page.locator("#sidebar").getByRole("alert")).toBeEmpty();
  const mapEdit = await page.evaluate(() => {
    const { keyboard, map } = window.keyvizControlsHarness;
    keyboard.select(["k1"]);
    const old = keyboard.getSnapshot();
    const edited = structuredClone(map);
    edited.layers[1]!.bindings[0]!.legends = [
      { text: "Top", anchor: "center" },
    ];
    keyboard.replaceKeymap(edited);
    const next = keyboard.getSnapshot();
    edited.layers[1]!.bindings.push(edited.layers[1]!.bindings[0]!);
    let errorCode;
    try {
      keyboard.replaceKeymap(edited);
    } catch (error) {
      errorCode = (error as KeyvizError).code;
    }
    return {
      previousName: old.scene.elements.find(({ id }) => id === "k1")
        ?.accessibleName,
      revisionDelta: next.revision - old.revision,
      errorCode,
      noPartialCommit: keyboard.getSnapshot() === next,
    };
  });
  expect(mapEdit).toEqual({
    previousName: "Home",
    revisionDelta: 1,
    errorCode: "DUPLICATE_BINDING",
    noPartialCommit: true,
  });
  for (const node of await keyNodes.all()) {
    await expect(node).toHaveAccessibleName("Top");
    await expect(node).toHaveAttribute("aria-pressed", "true");
  }
  const detached = await sidebar.elementHandle();
  await page.evaluate(() => {
    const { keyboard, disposeSidebar } = window.keyvizControlsHarness;
    disposeSidebar();
    keyboard.setLayer("base");
  });
  expect(
    await detached?.evaluate((input) => (input as HTMLSelectElement).value),
  ).toBe("nav");
  await detached?.dispatchEvent("change", { bubbles: true });
  await expect(sidebar).toHaveCount(0);
  await expect(page.getByText("Host content", { exact: true })).toBeVisible();
  await expect(toolbar).toHaveValue("base");
  await page.evaluate(() => {
    document.querySelector('link[href="/lib/controls.css"]')?.remove();
    document.head.appendChild(document.createElement("style")).textContent =
      "label, fieldset { display: block }";
    window.keyvizControlsHarness.keyboard.replaceKeymap(null);
  });
  await expect(
    page.locator("#viewer .keyviz-viewer-controls select").first(),
  ).toBeHidden();
  await expect(radios.locator('input[type="radio"]')).toHaveCount(0);
});

test("LayerSelector stays in sync when its containing form is reset", async ({
  page,
}) => {
  await open(page);
  const sidebar = page.getByRole("combobox", { name: "Sidebar <layer>" });
  const radios = page.locator("#radios");
  await sidebar.selectOption("nav");
  await radios.getByRole("radio", { name: "Navigation" }).focus();
  await page.evaluate(() => document.querySelector("form")!.reset());
  await expect(sidebar).toHaveValue("nav");
  await expect(radios.getByRole("radio", { name: "Navigation" })).toBeChecked();
  await expect(radios.getByRole("radio", { name: "Navigation" })).toBeFocused();
  expect(
    await page.evaluate(() => window.keyvizControlsHarness.snapshots.length),
  ).toBe(1);
});

test("C04/C05 viewer tracks real system changes, same-ID paints, external themes and atomic rejection", async ({
  page,
}) => {
  await open(page, true);
  const mode = page.getByRole("combobox", { name: "Color mode" });
  const theme = page.getByRole("combobox", { name: "Theme", exact: true });
  const solo = page.locator("#solo-theme select");
  await expect(solo).toBeHidden();
  const layer = page.getByRole("combobox", { name: "Layer", exact: true });
  const svg = page.locator("#viewer svg");
  const svgKey = page.locator('#viewer [data-key-id="k1"]');
  const htmlKey = page.locator('#html [data-key-id="k1"]');
  const paints = (fill: string) =>
    Promise.all([
      expect(svgKey.locator('[data-part="body"]')).toHaveCSS("fill", fill),
      expect(htmlKey.locator(".keyviz-html-face")).toHaveCSS(
        "background-color",
        fill,
      ),
    ]);
  await expect(mode).toHaveValue("system");
  await expect(mode.locator("option:checked")).toHaveText("System (dark)");
  await expect(layer).toHaveCSS("background-color", "rgb(50, 58, 69)");
  await paints("rgb(150, 194, 255)");
  await mode.selectOption("light");
  await page.evaluate(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const changes: boolean[] = [];
    window.keyvizControlsHarness.mediaSignals = changes;
    media.addEventListener("change", () => changes.push(media.matches));
  });
  const signals = () =>
    page.evaluate(() => window.keyvizControlsHarness.mediaSignals);
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(signals).toEqual([false]);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(signals).toEqual([false, true]);
  const seen = () =>
    page.evaluate(() => window.keyvizControlsHarness.snapshots.length);
  expect(await seen()).toBe(1);
  await mode.selectOption("system");
  await expect(mode.locator("option:checked")).toHaveText("System (dark)");
  expect(await seen()).toBe(2);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(mode.locator("option:checked")).toHaveText("System (light)");
  expect(await seen()).toBe(3);

  await svgKey.focus();
  await page.keyboard.press("Enter");
  await expect(svgKey).toHaveAttribute("aria-pressed", "true");
  await expect(htmlKey).toHaveAttribute("aria-pressed", "true");
  expect(
    await page.evaluate(() => window.keyvizControlsHarness.activations),
  ).toEqual(["k1"]);
  const original = await svgKey.elementHandle();
  await theme.selectOption("lagoon");
  await expect(solo).toHaveValue("lagoon");
  await expect(solo.locator("option")).toHaveCount(2);
  await expect(svg).toHaveCSS("background-color", "rgb(170, 204, 238)");
  await theme.focus();
  await page.evaluate(() => {
    const { keyboard, lagoon } = window.keyvizControlsHarness;
    keyboard.setTheme({
      ...lagoon,
      name: "<em>Lagoon edited</em>",
      light: {
        ...lagoon.light,
        roles: {
          ...lagoon.light.roles,
          accent: { fill: "#602060", text: "#FFFFFF" },
        },
      },
    });
  });
  await expect(theme).toBeFocused();
  await expect(theme.locator("option:checked")).toHaveText(
    "<em>Lagoon edited</em>",
  );
  await expect(theme.locator("option[value='lagoon']")).toHaveCount(1);
  await expect(theme.locator("em")).toHaveCount(0);
  await paints("rgb(96, 32, 96)");
  const before = await seen();
  await theme.dispatchEvent("change");
  expect(await seen()).toBe(before);
  await paints("rgb(96, 32, 96)");
  expect(
    await svgKey.evaluate((node, previous) => node === previous, original),
  ).toBe(true);
  await expect(svgKey).toHaveAttribute("aria-pressed", "true");

  const rejected = await page.evaluate(() => {
    const { keyboard, lagoon } = window.keyvizControlsHarness;
    const previous = keyboard.getSnapshot();
    try {
      keyboard.configure({
        layer: "nav",
        appearance: {
          theme: { ...lagoon, dark: { ...lagoon.dark, background: "#bad" } },
        },
      });
    } catch (error) {
      return [(error as KeyvizError).code, keyboard.getSnapshot() === previous];
    }
    return [];
  });
  expect(rejected).toEqual(["INVALID_APPEARANCE", true]);
  await expect(layer).toHaveValue("base");
  expect(await seen()).toBe(before);
  await page.evaluate(() => {
    const { keyboard, lagoon } = window.keyvizControlsHarness;
    keyboard.setTheme({ ...lagoon, id: "external", name: "External theme" });
    keyboard.configure({ layer: "nav", appearance: { colorMode: "dark" } });
  });
  expect(await seen()).toBe(before + 2);
  await expect(theme).toHaveValue("external");
  await expect(theme.locator("option")).toHaveCount(3);
  await expect(layer).toHaveValue("nav");
  await expect(mode).toHaveValue("dark");
  await expect(svgKey).toHaveAccessibleName("Home");
  await expect(htmlKey).toHaveAccessibleName("Home");
  await solo.focus();
  await solo.selectOption("default");
  await expect(solo).toBeHidden();
  await expect(page.locator('#solo-theme [role="group"]')).toBeFocused();
  await expect(theme.locator("option")).toHaveCount(2);
});

test("controls and viewer validate options, clean up partial mounts and preserve caller DOM", async ({
  page,
}) => {
  await open(page);
  const errors = await page.evaluate(() =>
    window.keyvizControlsHarness.checkLifecycles(),
  );
  expect(errors).toEqual([
    "INVALID_LIFECYCLE",
    "INVALID_LIFECYCLE",
    "INVALID_INPUT",
    "INVALID_INPUT",
    "INVALID_INPUT",
    "INVALID_INPUT",
    "INVALID_INPUT",
    "INVALID_APPEARANCE",
    "INVALID_INPUT",
    "INVALID_INPUT",
    "INVALID_LIFECYCLE",
    "INVALID_INPUT",
    "INVALID_INPUT",
    "0",
  ]);
  const failed = await page.evaluate(() =>
    window.keyvizControlsHarness.checkFailedViewer(),
  );
  expect(failed).toEqual({
    errors: [
      "mount failed",
      "INVALID_LIFECYCLE",
      "INVALID_LIFECYCLE",
      "INVALID_LIFECYCLE",
    ],
    operations: [
      "media connected",
      "mount",
      "renderer disposed",
      "media disconnected",
    ],
    rootChildren: 1,
    mode: "dark",
  });
  await expect(page.getByText("Keep failed host content")).toBeVisible();
  await page.evaluate(() => window.keyvizControlsHarness.dispose());
  await expect(page.getByRole("combobox")).toHaveCount(0);
  await expect(page.getByRole("radio")).toHaveCount(0);
  await expect(page.locator("svg")).toHaveCount(0);
  await expect(page.getByText("Keep viewer host content")).toBeVisible();
});

test("optional controls CSS honors forced colors with a visible focus ring and native checked indicator", async ({
  page,
}) => {
  await open(page);
  await page.emulateMedia({ forcedColors: "active" });
  test.skip(
    !(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)),
    "Engine does not emulate forced colors",
  );
  await page.locator("#outside").focus();
  await page.keyboard.press("Tab");
  const sidebar = page.getByRole("combobox", { name: "Sidebar <layer>" });
  await expect(sidebar).toBeFocused();
  await expect(sidebar).toHaveCSS("outline-style", "solid");
  await expect(sidebar).not.toHaveCSS("outline-color", "rgb(152, 38, 0)");
  await expect(sidebar).not.toHaveCSS("background-color", "rgb(250, 235, 204)");
  const base = page.locator("#radios").getByRole("radio", { name: "Base" });
  await expect(base).toBeVisible();
  await expect(base).toBeChecked();
  await base.focus();
  await expect(base).toBeFocused();
  await expect(base.locator("..")).toHaveCSS("outline-style", "solid");
});
