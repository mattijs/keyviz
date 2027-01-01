import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import compactExpected from "../fixtures/compact.native.json" with { type: "json" };
import { wt60NativeReference } from "../fixtures/keyboards/wt60-d/native-reference.js";
import process from "node:process";
import { expect, test, type Page } from "@playwright/test";

const expo = new URL("http://127.0.0.1:4174/");
type Inventory = {
  topics: { id: string; title: string; description: string }[];
  pages: { route: string; title: string; testId: string; sources: string[] }[];
};

// Each ready inventory entry must have a behavior check registered here by testId.
async function checkSources(page: Page, sources: string[], route: string) {
  const panel = page.locator("#source");
  const code = panel.locator("pre code");
  const controls = panel.getByRole("group", { name: "Source files" });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: expo.origin,
  });
  const sharedStyle = page.locator(
    'link[href="../../example.css"]:not([data-expo-shell])',
  );
  const files = (await sharedStyle.count())
    ? [...sources, "example.css"]
    : sources;
  await expect(controls.getByRole("button")).toHaveCount(files.length);
  for (const name of files) {
    const source =
      name === "index.html"
        ? "example.html"
        : name === "example.css"
          ? "../../example.css"
          : name;
    const response = await page.request.get(new URL(route + source, expo).href);
    expect(response.ok(), name).toBe(true);
    const original = (await response.text()).replaceAll("\r\n", "\n");
    const button = controls.getByRole("button", { name, exact: true });
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-pressed", "true");
    expect(await code.textContent()).toBe(original);
    await panel.getByRole("button", { name: "Copy file" }).click();
    await expect(page.locator("#copied")).toHaveText("File copied.");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      original,
    );
  }
  await panel.getByRole("link", { name: "Open example on its own" }).click();
  await expect(page).toHaveURL(new URL(route + "example.html", expo).href);
  await expect(page.locator("#source")).toHaveCount(0);
}

async function checkKeymaps(page: Page) {
  const layer = page.getByLabel("Layer", { exact: true });
  const choice = page.getByLabel("Spacebar", { exact: true });
  const active = page.locator("tbody tr");
  const status = page.getByRole("alert");
  const reset = page.getByRole("button", { name: "Reset", exact: true });
  await expect(layer).toHaveValue("base");
  await expect(choice).toHaveValue("one");
  await expect(active).toHaveCount(4);
  await expect(active.nth(0)).toContainText("Ctrl");
  await expect(active.nth(2)).toContainText("Space");
  await expect(active.nth(3)).toContainText("Vol");
  await expect(active.nth(3).getByRole("rowheader")).toHaveCSS(
    "text-transform",
    "none",
  );
  await expect(page.locator("tbody")).not.toContainText("Backspace");
  await page
    .getByText("Accessible names and encoder actions", { exact: true })
    .click();
  await expect(page.locator("#accessible-names")).toContainText(
    "Clockwise: Vol+, Counterclockwise: Vol-",
  );
  await choice.focus();
  // Native type-ahead selects Split without opening the macOS select popup.
  await page.keyboard.press("s");
  await expect(choice).toBeFocused();
  await expect(choice).toHaveValue("split");
  await expect(active).toHaveCount(5);
  await expect(active.nth(3)).toContainText("Backspace");
  await layer.selectOption("nav");
  await expect(active.nth(0)).toContainText("Home");
  await expect(active.nth(2)).toContainText("▽");
  await expect(active.nth(3)).toContainText("Delete");
  await choice.selectOption("one");
  await expect(active).toHaveCount(4);
  await expect(active.nth(2)).toContainText("▽");
  await page.getByRole("button", { name: "Try invalid target" }).click();
  await expect(status).toContainText("UNKNOWN_TARGET");
  await expect(status).toContainText("/layers/0/bindings/3/target");
  await expect(active.nth(0)).toContainText("Home");
  await page.getByRole("button", { name: "Detach keymap" }).click();
  await expect(layer).toBeDisabled();
  await expect(active.nth(0)).not.toContainText("Home");
  await expect(active.nth(0)).toContainText("Q");
  await page.getByRole("button", { name: "Attach keymap" }).click();
  await expect(layer).toHaveValue("base");
  for (let i = 0; i < 2; i++) {
    await reset.click();
    await expect(status).toBeEmpty();
    await expect(active).toHaveCount(4);
    await expect(choice).toHaveValue("one");
  }
  await choice.selectOption("split");
  await expect(active.nth(3)).toContainText("Backspace");
}
async function checkCompact(page: Page) {
  const input = page.getByLabel("Compact JSON", { exact: true });
  const expand = page.getByRole("button", { name: "Expand layout" });
  const output = page.locator("#expanded");
  const error = page.getByRole("alert");
  await expect(output).toContainText("6.25");
  await expect(page.locator("#summary")).toContainText("6.25u spacebar");
  expect(
    await input.evaluate(
      (element) => element.scrollWidth > element.clientWidth,
    ),
  ).toBe(false);
  const original = await input.inputValue();
  const starting = await output.textContent();
  const parsed = JSON.parse(starting ?? "");
  expect(parsed).toEqual(compactExpected);
  expect(parsed.layouts[0].elements.map((e: { id: string }) => e.id)).toEqual([
    "esc",
    "q",
    "space",
    "knob",
  ]);
  expect(parsed.layouts[0].elements[3].shape).toEqual({
    type: "circle",
    radius: 0.5,
    center: { x: 0.5, y: 0.5 },
  });
  const edit = JSON.parse(original);
  edit.keys[2].w = 0;
  await input.fill(JSON.stringify(edit));
  await expand.click();
  await expect(error).toContainText("INVALID_SHAPE");
  await expect(error).toContainText("/keys/2/w");
  await input.fill(original);
  await expand.click();
  await expect(error).toBeEmpty();
  expect(await output.textContent()).toEqual(starting);
  await page.getByRole("button", { name: "Try zero width" }).click();
  await expect(input).toHaveValue(original.replace('"w": 6.25', '"w": 0'));
  await expect(error).toContainText("/keys/2/w");
  await expect(error).toContainText("Set the spacebar w to 6.25");
  await expect(page.locator("#summary")).toHaveText(
    "Showing the last valid expansion.",
  );
  expect(await input.evaluate((element) => element.scrollTop)).toBe(0);
  expect(await output.textContent()).toEqual(starting);
  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: "Reset", exact: true }).click();
    await expect(input).toHaveValue(original);
    await expect(error).toBeEmpty();
    expect(await input.evaluate((element) => element.scrollTop)).toBe(0);
    expect(await output.textContent()).toEqual(starting);
  }
  edit.keys[2].w = 7;
  edit.keys[0].label = "<b>Hello</b>";
  await input.fill(JSON.stringify(edit));
  await expand.focus();
  await page.keyboard.press("Enter");
  await expect(output).toContainText("<b>Hello</b>");
  await expect(page.locator("#summary")).toContainText("7u spacebar");
  await expect(output.locator("b")).toHaveCount(0);
  expect(
    JSON.parse((await output.textContent()) ?? "").layouts[0].elements[2].shape
      .w,
  ).toBe(7);
}

async function checkQmkImport(page: Page) {
  const picker = page.getByLabel("Physical layout", { exact: true });
  const requested = page.getByLabel("Default layout name or alias");
  const input = page.getByRole("textbox", { name: "Layout JSON", exact: true });
  const format = page.getByLabel("Import format");
  const warnings = page.locator("#warnings");
  const summary = page.locator("#summary");
  const grid = "LAYOUT_ortho_4x12";
  const mit = "LAYOUT_planck_1x2uC";
  const keys = page.locator("#keyboard [data-key-id]");
  const center = page.locator(
    '#keyboard [data-key-id="m7-0"] [data-part="body"]',
  );
  const neighbor = page.locator('#keyboard [data-key-id="m7-5"]');
  const error = page.getByRole("alert");
  const submit = page.getByRole("button", { name: "Import layout" });
  await expect(picker).toHaveValue(mit);
  await expect(format).toHaveValue("qmk");
  await expect(requested).toHaveValue("LAYOUT_planck_mit");
  await expect(warnings.locator("summary")).toHaveText("16 import warnings");
  await warnings.locator("summary").click();
  await expect(warnings).toContainText("UNSUPPORTED_QMK_METADATA at /encoder");
  await expect(summary).toHaveText(
    `Planck · ${mit} · 47 keys · Widest key: 2u`,
  );
  await expect(keys).toHaveCount(47);
  await expect(neighbor).toHaveCount(0);
  const wide = await center.getAttribute("width");

  await picker.focus();
  await picker.selectOption(grid);
  await expect(picker).toBeFocused();
  await expect(picker).toHaveValue(grid);
  await expect(summary).toHaveText(
    `Planck · ${grid} · 48 keys · Widest key: 1u`,
  );
  await expect(keys).toHaveCount(48);
  await expect(neighbor).toBeVisible();
  expect(Number(await center.getAttribute("width"))).toBeLessThan(Number(wide));

  const original = await input.inputValue();
  await requested.fill("LAYOUT_missing");
  await requested.press("Enter");
  await expect(requested).toBeFocused();
  await expect(error).toContainText("UNKNOWN_LAYOUT at /defaultLayout");
  await expect(error).toContainText("The last valid preview is unchanged.");
  await expect(picker).toHaveValue(grid);
  await expect(keys).toHaveCount(48);

  await requested.fill("");
  await format.selectOption("auto");
  await submit.click();
  await expect(error).toBeEmpty();
  await expect(warnings).toContainText(
    `DEFAULT_LAYOUT at /layouts. Using first declared layout "${grid}"`,
  );

  const bad = JSON.parse(original);
  bad.layouts.LAYOUT_ortho_4x12.layout[0].w = 0;
  await input.fill(JSON.stringify(bad));
  await submit.click();
  await expect(error).toContainText(
    "INVALID_SHAPE at /layouts/LAYOUT_ortho_4x12/layout/0/w",
  );
  await expect(keys).toHaveCount(48);

  await page.getByRole("button", { name: "Try ambiguous JSON" }).click();
  await expect(format).toHaveValue("auto");
  await expect(error).toContainText("AMBIGUOUS_FORMAT at /format");
  await expect(error).toContainText("Choose a format from native, qmk.");
  await expect(picker).toHaveValue(grid);
  await expect(keys).toHaveCount(48);
  await format.selectOption("qmk");
  await submit.click();
  await expect(error).toBeEmpty();
  await expect(picker).toHaveValue("LAYOUT_sample");
  await expect(keys).toHaveCount(1);
  await expect(warnings.locator("summary")).toHaveText("3 import warnings");

  await page.getByRole("button", { name: "Try native JSON" }).click();
  await expect(format).toHaveValue("auto");
  await expect(error).toBeEmpty();
  await expect(picker).toHaveValue("main");
  await expect(summary).toHaveText(
    "Native sample · main · 2 keys · Widest key: 1u",
  );
  await expect(keys).toHaveCount(2);
  await expect(keys.first().getByText("Esc", { exact: true })).toBeVisible();
  await expect(warnings).toBeHidden();
  const native = await input.inputValue();
  await input.fill('[["Esc"]]');
  await submit.click();
  await expect(error).toContainText("Standalone KLE rows");
  await expect(keys).toHaveCount(2);
  await input.fill(native);
  await format.selectOption("native");
  await submit.click();
  await expect(error).toBeEmpty();
  await expect(keys).toHaveCount(2);

  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: "Reset", exact: true }).click();
    await expect(input).toHaveValue(original);
    await expect(format).toHaveValue("qmk");
    await expect(picker).toHaveValue(mit);
    await expect(keys).toHaveCount(47);
    await expect(error).toBeEmpty();
    await expect(warnings.locator("summary")).toHaveText("16 import warnings");
    await expect(warnings).not.toHaveAttribute("open");
    await expect(page.locator("#keyboard svg")).toHaveCount(1);
  }
  await picker.selectOption(grid);
  await expect(keys).toHaveCount(48);
}

async function checkSceneInspector(page: Page) {
  const press = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const show = (id: string, value: string) =>
    expect(page.locator(`#${id}`)).toHaveText(value);
  await expect(page.getByText(/Keyboard rendering starts in M3/)).toBeVisible();
  await show("world-point", "(1, 2)");
  await show("local-point", "(0, 0)");
  const second = page.getByRole("button", { name: "(1, 0)", exact: true });
  await second.focus();
  await page.keyboard.press("Enter");
  await expect(second).toBeFocused();
  await show("world-point", "(1, 3)");
  await show("local-point", "(1, 0)");
  await show("iso-area", "6 vertices · 2.5 u²");
  await show("probe-hit", "k2");
  for (const [label, winner] of [
    ["ISO notch", "No hit"],
    ["Encoder center", "encoder-0"],
    ["Encoder corner", "No hit"],
  ] as const) {
    await press(label);
    await show("probe-hit", winner);
  }
  await show("content-bounds", "(−0.5, 0) → (4.5, 3.5)");
  await show("padded-size", "5.3 × 3.8 u");

  await show("view-matrix", "[100, 0, 0, 100, 65, 15]");
  await press("Zoom 2× at (115, 315)");
  await show("view-matrix", "[200, 0, 0, 200, 15, −285]");
  await press("Pan (10, −5)");
  await show("view-matrix", "[200, 0, 0, 200, 25, −290]");
  await show("view-probe", "(125, 310)");
  await show("view-hit", "space-right");
  await press("Isolate left");
  await show("view-probe", "(125, 310)");
  await show("view-hit", "space-left");
  await show("view-visible", "space-left");
  await press("Empty filter");
  await show("view-hit", "No hit");
  await show("view-visible", "None");
  await press("Fit both spaces");
  await show("view-frame", "(−0.5, 2.5) → (1.5, 3.5)");
  await show("view-crop", "None");
  await show("letterbox-hit", "k2");
  await press("Crop to both spaces");
  await show("view-crop", "(−0.5, 2.5) → (1.5, 3.5)");
  await show("letterbox-hit", "No hit");

  const k2 = page
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name: "k2", exact: true }) });
  await show("backspace-matches", "0 matches");
  await show("ctrl-matches", "1 · k1");
  await page.getByLabel("Spacebar", { exact: true }).selectOption("split");
  await show("backspace-matches", "1 · space-right");
  await press("Apply example groups");
  await expect(k2).toContainText("Example chord, Enter binding");
  await expect(k2).toContainText("#F59E0B");
  await press("Select k2");
  await page.getByLabel("Layer", { exact: true }).selectOption("nav");
  await expect(k2).toContainText("Example chord");
  await expect(k2).not.toContainText("Enter binding");
  await expect(k2).toContainText("#2563EB");
  await page.getByLabel("Color mode", { exact: true }).selectOption("dark");
  await show("scene-background", "#15191F");
  await show("padded-size", "5.3 × 3.8 u");
  await expect(k2).toContainText("#93C5FD");
  await expect(k2).toContainText("Selected");
  await press("Try invalid style");
  await expect(page.locator("#bindings-error")).toContainText(
    "INVALID_HIGHLIGHT at /highlights/0/style",
  );
  await expect(k2).toContainText("Example chord");

  await show("replay-current", "Base · One space");
  await press("Next action");
  await show("replay-selection", "k1, space");
  await press("Next action");
  await show("replay-selection", "k1");
  await press("Next action");
  await show("replay-current", "Navigation · Split space");
  await expect(page.locator("#replay-legends")).toContainText("Delete");
  await press("Next action");
  await show("replay-current", "Movement · Split space");
  await press("Next action");
  await show("replay-identity", "Same object");
  await press("Next action");
  await show("replay-identity", "Rejected · Previous object kept");
  await expect(page.locator("#replay-error")).toContainText(
    "UNKNOWN_LAYER at /layer",
  );
  await show("replay-current", "Movement · Split space");
  await press("Next action");
  await show("replay-mode", "Dark");
  await show("replay-selection", "k1");

  for (let i = 0; i < 2; i++) {
    await press("Reset");
    await show("world-point", "(1, 2)");
    await show("probe-hit", "k2");
    await show("view-matrix", "[100, 0, 0, 100, 65, 15]");
    await show("backspace-matches", "0 matches");
    await show("scene-background", "#F5F6F8");
    await show("replay-identity", "Initial snapshot");
    await expect(page.locator("#bindings-error")).toBeEmpty();
    await expect(page.locator("#replay-error")).toBeEmpty();
  }
}

async function checkRendererKeyboard(page: Page) {
  const svg = page.locator("#svg-view");
  const html = page.locator("#html-view");
  const views = [svg, html];
  const result = page.locator("#result");
  const svgEnter = svg.getByRole("button", { name: "Enter", exact: true });
  const htmlEnter = html.getByRole("button", { name: "Enter", exact: true });
  const layer = page.getByLabel("Layer", { exact: true });
  const choice = page.getByLabel("Spacebar", { exact: true });
  const reset = page.getByRole("button", { name: "Reset", exact: true });
  for (const view of views) {
    await expect(view.getByRole("button")).toHaveCount(4);
    await expect(
      view.getByRole("button", { name: /Clockwise: Vol\+/ }),
    ).toBeVisible();
  }
  await expect(htmlEnter).toHaveAttribute("type", "button");
  await expect(svgEnter.locator("text")).toHaveText("Enter");
  await expect(htmlEnter.locator('[data-part="legend"]')).toHaveText("Enter");
  await expect(result).toHaveText("No activation yet.");
  const svgBox = (await svg.boundingBox())!;
  const htmlBox = (await html.boundingBox())!;
  if ((await page.viewportSize())!.width === 375)
    expect(htmlBox.y).toBeGreaterThan(svgBox.y + svgBox.height);
  else expect(htmlBox.x).toBeGreaterThan(svgBox.x + svgBox.width);

  // Hand-projected points for the paired 5.3 × 3.8u padded frame.
  async function clickWorld(view: typeof html, [x, y]: [number, number]) {
    await view.scrollIntoViewIfNeeded();
    const box = (await view.boundingBox())!;
    const scale = Math.min(box.width / 5.3, box.height / 3.8);
    await page.mouse.click(
      box.x + box.width / 2 + (x - 2) * scale,
      box.y + box.height / 2 + (y - 1.75) * scale,
    );
  }
  // Rotate local x=0.25 across the inside corner at local y=1.
  function enterWorld(y: number): [number, number] {
    const sin = Math.sin(Math.PI / 12);
    const cos = Math.cos(Math.PI / 12);
    return [
      0.5 + 0.5 * cos - (y - 0.5) * sin,
      0.5 + 0.5 * sin + (y - 0.5) * cos,
    ];
  }
  for (const [index, [view, backend]] of (
    [
      [svg, "SVG"],
      [html, "HTML"],
    ] as const
  ).entries()) {
    await clickWorld(view, enterWorld(0.94));
    const message = `${backend} · k2 · pointer · ${index + 1} ${index ? "activations" : "activation"}`;
    await expect(result).toHaveText(message);
    await clickWorld(view, enterWorld(1.08));
    await clickWorld(view, [3.6, 0.1]);
    await expect(result).toHaveText(message);
  }

  await svgEnter.focus();
  await expect(svgEnter.locator('[data-part="focus"]')).toHaveCSS(
    "visibility",
    "visible",
  );
  await page.keyboard.press("Space");
  await expect(result).toHaveText("SVG · k2 · keyboard · 3 activations");
  await expect(svgEnter).toBeFocused();
  await expect(svgEnter).toHaveAttribute("aria-pressed", "true");
  await expect(htmlEnter).toHaveAttribute("aria-pressed", "true");
  await layer.selectOption("nav");
  for (const view of views) {
    const end = view.getByRole("button", { name: "End", exact: true });
    await expect(end).toHaveAttribute("aria-pressed", "true");
  }
  await expect(svg.locator("text").filter({ hasText: "End" })).toHaveCount(1);
  await expect(
    html.locator('[data-part="legend"]').filter({ hasText: "End" }),
  ).toHaveCount(1);
  await choice.selectOption("split");
  for (const view of views) {
    await expect(
      view.getByRole("button", { name: "Delete", exact: true }),
    ).toBeVisible();
    await expect(view.getByRole("button")).toHaveCount(5);
  }
  await clickWorld(html, [4.33, 0.83]);
  await expect(result).toHaveText("HTML · encoder-0 · pointer · 4 activations");
  await clickWorld(html, [4.38, 0.88]);
  await expect(result).toHaveText("HTML · encoder-0 · pointer · 4 activations");
  for (let i = 0; i < 2; i++) {
    await reset.click();
    await expect(layer).toHaveValue("base");
    await expect(choice).toHaveValue("one");
    await expect(result).toHaveText("No activation yet.");
    await expect(svgEnter).toHaveAttribute("aria-pressed", "false");
    await expect(htmlEnter).toHaveAttribute("aria-pressed", "false");
  }
  await htmlEnter.focus();
  await page.keyboard.press("Enter");
  await expect(result).toHaveText("HTML · k2 · keyboard · 1 activation");
  await expect(htmlEnter).toBeFocused();
  await expect(
    htmlEnter.locator("..").locator('[data-part="focus"]'),
  ).toHaveCSS("visibility", "visible");
  await expect(svgEnter).toHaveAttribute("aria-pressed", "true");
}

async function checkLayerSwitching(page: Page) {
  const layer = page.getByLabel("Layer", { exact: true });
  const result = page.locator("#configuration");
  const activation = page.locator("#activation");
  const svg = page.locator('#svg-view [data-key-id="k1"]');
  const html = page.locator('#html-view [data-key-id="k1"]');
  const keys = [svg, html];
  const nav = () => layer.selectOption("nav");
  const edit = page.getByRole("button", { name: "Change Home to Top" });
  const restore = page.getByRole("button", { name: "Restore original map" });
  const invalid = page.getByRole("button", { name: "Try invalid target" });
  const reset = page.getByRole("button", { name: "Reset", exact: true });
  const error = page.getByRole("alert");
  async function names(name: string, legend = name) {
    for (const key of keys) await expect(key).toHaveAccessibleName(name);
    await expect(svg.locator("text").first()).toHaveText(legend);
    await expect(html.locator('[data-part="legend"]').first()).toHaveText(
      legend,
    );
  }
  await expect(result).toHaveText("Base · selection: none · revision 0");
  await names("Q, Ctrl", "Q");
  const svgEnter = page.locator('#svg-view [data-key-id="k2"]');
  const htmlSpace = page.locator('#html-view [data-key-id="space"]');
  const svgRing = svg.locator('[data-part="focus"]');
  const htmlRing = html.locator("..").locator('[data-part="focus"]');
  const toggleSvg = page.getByRole("button", { name: "SVG highlight" });
  const toggleHtml = page.getByRole("button", { name: "HTML highlight" });
  const holdSvg = page.getByRole("button", { name: "Hold first key in SVG" });
  const svgEdge = svg.locator('[data-part="edge"]');
  const htmlFace = html.locator(".keyviz-html-face");
  const htmlEdge = await htmlFace.evaluate(
    (face) => getComputedStyle(face).boxShadow,
  );
  await expect(holdSvg).toHaveAttribute("aria-pressed", "false");
  await expect(svgEdge).toHaveAttribute("stroke-width", "0.04");
  await holdSvg.focus();
  await page.keyboard.press("Space");
  await expect(holdSvg).toHaveAttribute("aria-pressed", "true");
  await expect(svgEdge).toHaveAttribute("stroke-width", "0.09");
  await expect(htmlFace).toHaveCSS("box-shadow", htmlEdge);
  await expect(result).toHaveText("Base · selection: none · revision 0");
  await expect(activation).toHaveText("No activation yet.");
  for (const key of keys)
    await expect(key).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Space");
  await expect(svgEdge).toHaveAttribute("stroke-width", "0.04");
  await expect(svgEnter).toHaveAccessibleDescription("Enter binding (SVG)");
  await expect(htmlSpace).toHaveAccessibleDescription(
    "Physical spacebar (HTML)",
  );
  await toggleSvg.click();
  await expect(svgEnter).not.toHaveAttribute("aria-description");
  await expect(htmlSpace).toHaveAccessibleDescription(
    "Physical spacebar (HTML)",
  );
  await toggleSvg.click();
  await toggleHtml.click();
  await expect(htmlSpace).not.toHaveAttribute("aria-description");
  await expect(svgEnter).toHaveAccessibleDescription("Enter binding (SVG)");
  await toggleHtml.click();
  await expect(result).toHaveText("Base · selection: none · revision 0");
  await svg.focus();
  await expect(svgRing).toBeVisible();
  await expect(htmlRing).toBeHidden();
  await page.keyboard.down("Space");
  await expect(result).toHaveText("Base · selection: none · revision 0");
  await page.keyboard.up("Space");
  await expect(svg).toBeFocused();
  await expect(activation).toHaveText("SVG · k1 · keyboard · 1 activation");
  for (const key of keys)
    await expect(key).toHaveAttribute("aria-pressed", "true");
  await layer.focus();
  const beforeLayer = Number(
    (await result.textContent())?.split("revision ")[1],
  );
  await page.keyboard.press("n");
  await expect(result).toHaveText(
    `Navigation · selection: k1 · revision ${beforeLayer + 1}`,
  );
  await expect(layer).toBeFocused();
  await expect(layer).toHaveValue("nav");
  await names("Home");
  await expect(svgEnter).not.toHaveAttribute("aria-description");
  await expect(htmlSpace).toHaveAccessibleDescription(
    "Physical spacebar (HTML)",
  );
  await edit.focus();
  await page.keyboard.press("Enter");
  await expect(edit).toBeFocused();
  await names("Top");
  await expect(result).toContainText("Navigation · selection: k1");
  const beforeReject = await result.textContent();
  await invalid.click();
  await expect(error).toContainText(
    "UNKNOWN_TARGET at /layers/1/bindings/0/target",
  );
  await expect(result).toHaveText(beforeReject!);
  await names("Top");
  await restore.focus();
  await page.keyboard.press("Enter");
  await expect(restore).toBeFocused();
  await expect(error).toBeEmpty();
  await names("Home");
  await html.focus();
  await expect(htmlRing).toBeVisible();
  await expect(svgRing).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(html).toBeFocused();
  for (const key of keys)
    await expect(key).toHaveAttribute("aria-pressed", "false");
  await holdSvg.click();
  await expect(svgEdge).toHaveAttribute("stroke-width", "0.09");
  for (let i = 0; i < 2; i++) {
    await reset.click();
    await expect(layer).toHaveValue("base");
    await expect(holdSvg).toHaveAttribute("aria-pressed", "false");
    await expect(svgEdge).toHaveAttribute("stroke-width", "0.04");
    await names("Q, Ctrl", "Q");
    await expect(svgEnter).toHaveAccessibleDescription("Enter binding (SVG)");
    await expect(htmlSpace).toHaveAccessibleDescription(
      "Physical spacebar (HTML)",
    );
    await expect(activation).toHaveText("No activation yet.");
  }
  await nav();
  await html.click();
  await expect(activation).toHaveText("HTML · k1 · pointer · 1 activation");
  for (const key of keys)
    await expect(key).toHaveAttribute("aria-pressed", "true");
}

async function checkPlainHtmlEmbed(page: Page) {
  const layout = page.getByLabel("Physical layout");
  const board = page.locator("#keyboard");
  const esc = board.getByRole("button", { name: "Esc", exact: true });
  const enter = board.getByRole("button", { name: "Enter", exact: true });
  const status = page.locator("#event");
  const dispose = page.getByRole("button", { name: "Dispose keyboard" });
  const reset = page.getByRole("button", { name: "Reset and mount" });
  const waiting = "Activate a key to see the host event.";
  await expect(layout).toHaveValue("row");
  await expect(status).toHaveText(waiting);
  await expect(board.getByRole("button")).toHaveCount(2);
  await esc.focus();
  await page.keyboard.down("Space");
  await expect(status).toHaveText(waiting);
  await page.keyboard.up("Space");
  await expect(status).toHaveText("Activation 1 · row · esc · keyboard");
  await expect(esc).toBeFocused();
  await expect(esc).toHaveAttribute("aria-pressed", "true");

  await layout.focus();
  await layout.selectOption("single");
  await expect(layout).toHaveValue("single");
  await expect(layout).toBeFocused();
  await expect(esc).toHaveCount(0);
  await expect(enter).toHaveAttribute("aria-pressed", "false");
  await enter.click();
  await expect(status).toHaveText("Activation 2 · single · enter · pointer");
  await expect(enter).toHaveAttribute("aria-pressed", "true");
  const oldKey = (await enter.elementHandle())!;
  for (let i = 0; i < 2; i++) {
    await dispose.click();
    await expect(board.locator("svg")).toHaveCount(0);
    await expect(layout).toBeDisabled();
    await expect(status).toHaveText("Keyboard disposed.");
  }
  await oldKey.dispatchEvent("click");
  await expect(status).toHaveText("Keyboard disposed.");
  for (let i = 0; i < 2; i++) {
    await reset.focus();
    await page.keyboard.press("Enter");
    await expect(reset).toBeFocused();
    await expect(layout).toBeEnabled();
    await expect(layout).toHaveValue("row");
    await expect(board.locator("svg")).toHaveCount(1);
    await expect(esc).toHaveAttribute("aria-pressed", "false");
    await expect(status).toHaveText(waiting);
  }
  await esc.focus();
  await page.keyboard.press("Enter");
  await expect(status).toHaveText("Activation 1 · row · esc · keyboard");
}

async function checkAppearanceThemes(page: Page) {
  const mode = page.getByLabel("Keyboard mode", { exact: true });
  const role = page.getByLabel("First key role", { exact: true });
  const layer = page.getByLabel("Layer", { exact: true });
  const main = page.locator("#configuration");
  const comparison = page.locator("#comparison-status");
  const svg = page.locator("#svg-view");
  const html = page.locator("#html-view");
  const compareView = page.locator("#comparison-view");
  const svgKey = svg.locator('[data-key-id="k1"]');
  const htmlKey = html.locator('[data-key-id="k1"]');
  const otherKey = compareView.locator('[data-key-id="k1"]');
  const error = page.getByRole("alert");
  const editor = page.getByLabel("Theme JSON", { exact: true });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const initialMain = "Default · light · Base · selection: none";
  const initialOther = "Lagoon · dark · Navigation · selection: none";
  const svgRing = svgKey.locator('[data-part="focus"]');
  const htmlRing = htmlKey.locator("..").locator('[data-part="focus"]');
  async function firstFill(color: string) {
    await expect(svgKey.locator('[data-part="body"]')).toHaveCSS("fill", color);
    await expect(htmlKey.locator(".keyviz-html-face")).toHaveCSS(
      "background-color",
      color,
    );
  }
  async function initial() {
    await expect(mode).toHaveValue("light");
    await expect(layer).toHaveValue("base");
    await expect(role).toHaveValue("alpha");
    await expect(main).toHaveText(initialMain);
    await expect(comparison).toHaveText(initialOther);
    await expect(error).toBeEmpty();
  }
  await initial();
  await firstFill("rgb(255, 255, 255)");
  for (const view of [svg, html]) {
    await expect(view.getByRole("button", { name: "Q, Ctrl" })).toBeVisible();
    await expect(
      view.getByRole("button", { name: "Backspace", exact: true }),
    ).toBeVisible();
  }
  await expect(page.getByLabel("Style", { exact: true })).toHaveCount(0);
  await mode.selectOption("dark");
  await firstFill("rgb(50, 58, 69)");
  await mode.selectOption("light");
  await firstFill("rgb(255, 255, 255)");
  await svgKey.focus();
  await page.keyboard.press("Space");
  await expect(svgKey).toBeFocused();
  await expect(svgRing).toHaveCSS("visibility", "visible");
  await expect(htmlRing).toBeHidden();
  for (const key of [svgKey, htmlKey])
    await expect(key).toHaveAttribute("aria-pressed", "true");
  await expect(otherKey).toHaveAttribute("aria-pressed", "false");

  await role.selectOption("accent");
  await firstFill("rgb(36, 85, 166)");
  await button("Use Lagoon").click();
  await firstFill("rgb(18, 99, 87)");
  await expect(comparison).toHaveText(initialOther);
  await page.getByText("Edit the complete theme JSON", { exact: true }).click();
  const theme = JSON.parse(await editor.inputValue());
  expect(theme.id).toBe("lagoon");
  theme.light.roles.accent.fill = "#642D7A";
  await editor.fill(JSON.stringify(theme));
  await button("Apply theme").click();
  await firstFill("rgb(100, 45, 122)");
  await button("Try incomplete dark palette").click();
  await expect(error).toContainText(
    "INVALID_APPEARANCE at /appearance/theme/dark/roles/encoder",
  );
  await expect(main).toHaveText("Lagoon · light · Base · selection: k1");
  await expect(layer).toHaveValue("base");
  await firstFill("rgb(100, 45, 122)");
  await button("Apply theme").click();
  await expect(error).toBeEmpty();

  const colors = page.getByRole("list", { name: "Live palette" });
  const accent = colors.locator("li").filter({ hasText: "Accent fill" });
  const quick = page.getByLabel("Accent fill (active palette)");
  await expect(accent).toHaveText("Accent fill #642D7A");
  await expect(accent.locator("[aria-hidden=true]")).toHaveCSS(
    "background-color",
    "rgb(100, 45, 122)",
  );
  await expect(quick).toHaveValue("#642D7A");
  await quick.fill("#71388D");
  await button("Apply accent fill").click();
  await firstFill("rgb(113, 56, 141)");
  await expect(accent).toHaveText("Accent fill #71388D");
  await expect(main).toHaveText("Lagoon · light · Base · selection: k1");
  await expect(comparison).toHaveText(initialOther);
  await mode.selectOption("dark");
  await expect(accent).toHaveText("Accent fill #91E8D6");
  await mode.selectOption("light");
  await expect(accent).toHaveText("Accent fill #71388D");

  await quick.fill("#nope");
  await button("Apply accent fill").click();
  await expect(error).toContainText(
    "INVALID_APPEARANCE at /appearance/theme/light/roles/accent/fill",
  );
  await expect(accent).toHaveText("Accent fill #71388D");
  await firstFill("rgb(113, 56, 141)");
  const applied = JSON.parse(await editor.inputValue());
  expect(applied.light.roles.accent.fill).toBe("#71388D");
  await editor.fill("{");
  await button("Apply theme").click();
  await expect(error).toContainText("Invalid JSON");
  await expect(editor).toHaveValue("{");
  await firstFill("rgb(113, 56, 141)");
  await button("Restore applied JSON").click();
  await expect(error).toBeEmpty();
  await expect(quick).toHaveValue("#71388D");
  expect(JSON.parse(await editor.inputValue())).toEqual(applied);

  await button("Use Default").click();
  await mode.selectOption("dark");
  await firstFill("rgb(150, 194, 255)");
  await expect(comparison).toHaveText(initialOther);
  await button("Both light").click();
  await expect(main).toHaveText("Default · light · Base · selection: k1");
  await expect(comparison).toHaveText(
    "Lagoon · light · Navigation · selection: none",
  );
  await expect(compareView.locator("svg")).toHaveCSS(
    "background-color",
    "rgb(228, 243, 238)",
  );
  await expect(svg.locator("svg")).toHaveCSS(
    "background-color",
    "rgb(245, 246, 248)",
  );
  await button("Both dark").click();
  await expect(comparison).toHaveText(initialOther);
  await layer.selectOption("nav");
  await expect(main).toHaveText("Default · dark · Navigation · selection: k1");
  await expect(htmlKey).toHaveAccessibleName("Home");
  await expect(
    html.getByRole("button", { name: "Delete", exact: true }),
  ).toBeVisible();
  await otherKey.focus();
  await page.keyboard.press("Enter");
  await expect(otherKey).toHaveAttribute("aria-pressed", "true");
  for (let i = 0; i < 2; i++) {
    await button("Reset").click();
    await initial();
    await expect(accent).toHaveText("Accent fill #2455A6");
    await expect(quick).toHaveValue("#2455A6");
    await expect(svgKey).toHaveAttribute("aria-pressed", "false");
    await expect(otherKey).toHaveAttribute("aria-pressed", "false");
  }
  await htmlKey.focus();
  await page.keyboard.press("Enter");
  await expect(htmlKey).toBeFocused();
  await expect(svgRing).toBeHidden();
  await expect(htmlRing).toBeVisible();
  await expect(main).toHaveText("Default · light · Base · selection: k1");
  await expect(svgKey).toHaveAttribute("aria-pressed", "true");
}

async function checkSharedControls(page: Page) {
  await page.emulateMedia({ colorScheme: "light" });
  const svg = page.locator("#svg-view");
  const html = page.locator("#html-view");
  const toolbar = svg.getByRole("group", { name: "Keyboard controls" });
  const builtIn = svg.getByRole("combobox", { name: "Layer", exact: true });
  const sidebar = page.getByRole("combobox", {
    name: "Sidebar layer",
    exact: true,
  });
  const host = page.getByLabel("Page layer", { exact: true });
  const group = page.getByRole("group", { name: "Layer buttons" });
  const status = page.locator("#configuration");
  const counter = page.locator("#layer-count");
  const log = page.locator("#layer-log");
  const mode = svg.getByRole("combobox", { name: "Color mode" });
  const theme = svg.getByRole("combobox", { name: "Theme" });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const reset = button("Reset");
  async function layer(id: string, name: string, count: number) {
    for (const select of [builtIn, sidebar, host])
      await expect(select).toHaveValue(id);
    await expect(counter).toHaveText(`Effective layer changes: ${count}`);
    for (const view of [svg, html])
      await expect(view.locator('[data-key-id="k1"]')).toHaveAccessibleName(
        name,
      );
  }
  await expect(toolbar).toBeVisible();
  await expect(svg.getByRole("button", { name: "Q, Ctrl" })).toBeVisible();
  await layer("base", "Q, Ctrl", 0);
  const svgSpace = svg.locator('[data-key-id="space"]');
  const htmlEnter = html.locator('[data-key-id="k2"]');
  await expect(svgSpace).toHaveAccessibleDescription("Physical spacebar (SVG)");
  await expect(htmlEnter).toHaveAccessibleDescription("Enter binding (HTML)");
  await expect(svg.locator('[data-key-id="k2"]')).not.toHaveAttribute(
    "aria-description",
  );
  await expect(html.locator('[data-key-id="space"]')).not.toHaveAttribute(
    "aria-description",
  );
  await expect(status).toContainText("Base · Default · system (light)");
  await expect(sidebar).toHaveCSS("background-color", "rgb(255, 242, 212)");
  await expect(builtIn).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await builtIn.focus();
  await page.keyboard.press("n");
  await expect(builtIn).toBeFocused();
  await layer("nav", "Home", 1);
  await expect(svgSpace).toHaveAccessibleDescription("Physical spacebar (SVG)");
  await expect(htmlEnter).not.toHaveAttribute("aria-description");
  await expect(log.locator("li").first()).toHaveText("1. Navigation (nav)");
  await sidebar.selectOption("base");
  await layer("base", "Q, Ctrl", 2);
  await page.getByRole("radio", { name: "Base", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(group.getByRole("radio", { name: "Navigation" })).toBeFocused();
  await layer("nav", "Home", 3);
  await host.selectOption("base");
  await layer("base", "Q, Ctrl", 4);
  await button("Previous layer").click();
  await layer("nav", "Home", 5);
  const previous = await status.textContent();
  await button("Repeat current layer").click();
  await expect(status).toHaveText(previous!);
  await expect(log.locator("li")).toHaveCount(5);

  await button("Rename Navigation").click();
  await expect(sidebar.locator("option:checked")).toHaveText(
    "Navigation (renamed)",
  );
  await button("Reverse layer order").click();
  await expect(builtIn.locator("option").first()).toHaveAttribute(
    "value",
    "nav",
  );
  await layer("nav", "Home", 5);
  await button("Remove active layer").click();
  await expect(builtIn).toBeHidden();
  await expect(sidebar).toBeHidden();
  await expect(host).toBeDisabled();
  await expect(status).toContainText("Base · Default");
  await expect(counter).toHaveText("Effective layer changes: 6");
  await button("Remove map").click();
  await expect(status).toContainText("No map · Default");
  await expect(
    svg.getByRole("button", { name: "Q", exact: true }),
  ).toBeVisible();
  await expect(counter).toHaveText("Effective layer changes: 7");
  await button("Install single layer").click();
  await expect(builtIn).toBeHidden();
  await expect(status).toContainText("Base · Default");
  await expect(counter).toHaveText("Effective layer changes: 8");
  await button("Restore map").click();
  await layer("base", "Q, Ctrl", 8);
  const valid = await status.textContent();
  await button("Try duplicate binding").click();
  await expect(page.locator("#error")).toContainText("DUPLICATE_BINDING");
  await expect(status).toHaveText(valid!);
  await button("Restore map").click();
  await expect(page.locator("#error")).toBeEmpty();

  await theme.selectOption("lagoon");
  await expect(status).toContainText("Base · Lagoon · system (light)");
  await expect(page.getByLabel("Key style", { exact: true })).toHaveCount(0);
  await expect(svg.locator('[data-key-id="k1"] [data-part="body"]')).toHaveCSS(
    "fill",
    "rgb(18, 99, 87)",
  );
  await button("Edit Lagoon under the same ID").click();
  await expect(theme.locator("option:checked")).toHaveText("Lagoon (edited)");
  await expect(svg.locator('[data-key-id="k1"] [data-part="body"]')).toHaveCSS(
    "fill",
    "rgb(100, 45, 122)",
  );
  await button("Use unlisted Orchid theme").click();
  await expect(theme).toHaveValue("orchid");
  await mode.selectOption("dark");
  await expect(status).toContainText("Base · Orchid · dark");
  await expect(builtIn).toHaveCSS("background-color", "rgb(50, 58, 69)");
  await expect(sidebar).toHaveCSS("background-color", "rgb(255, 242, 212)");
  await mode.selectOption("system");
  await expect(mode.locator("option:checked")).toHaveText("System (light)");
  await svg.getByRole("button", { name: "Q, Ctrl" }).press("Space");
  await expect(status).toContainText("selection: k1");
  await expect(html.getByRole("button", { name: "Q, Ctrl" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  for (let i = 0; i < 2; i++) {
    await reset.click();
    await layer("base", "Q, Ctrl", 0);
    await expect(log.locator("li")).toHaveCount(0);
    await expect(status).toContainText(
      "Base · Default · system (light) · selection: none",
    );
  }
  await button("Next layer").click();
  await layer("nav", "Home", 1);
}

async function checkOverviewDetail(page: Page) {
  const overview = page.locator("#svg-view");
  const detail = page.locator("#html-view");
  const choice = page.getByLabel("Spacebar", { exact: true });
  const layer = page.getByLabel("Layer", { exact: true });
  const status = page.locator("#configuration");
  const error = page.getByRole("alert");
  const viewport = page.locator("#viewports");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const target = page.getByLabel("Adjust view", { exact: true });
  const restrictions = page.locator("#restrictions");
  const clearCrop = button("Clear crop");
  const clearIsolation = button("Clear isolation");
  const cameras = async () => JSON.parse((await viewport.textContent())!);
  const defaults = { zoom: 1, pan: { x: 0, y: 0 } };
  await expect(status).toHaveText("Base · selection: none · revision 0");
  await expect(choice).toHaveValue("one");
  await expect(restrictions).toHaveText("HTML detail: No crop or isolation.");
  await expect(clearCrop).toBeDisabled();
  await expect(clearIsolation).toBeDisabled();
  await button("Fit both spaces").click();
  await expect(error).toContainText("INVALID_VIEWPORT");
  await expect(restrictions).toHaveText("HTML detail: No crop or isolation.");
  expect(await cameras()).toEqual({ svg: defaults, html: defaults });
  await choice.selectOption("split");
  await overview.getByRole("button", { name: "Q, Ctrl" }).press("Enter");
  const before = await status.textContent();
  const overviewKey = overview.locator('[data-key-id="k1"]');
  await expect(overviewKey).toHaveAttribute("aria-pressed", "true");
  await button("Zoom 2× at lower left").click();
  expect((await cameras()).html.zoom).toBe(2);
  const zoomPan = (await cameras()).html.pan;
  await button("Pan right and up").click();
  expect((await cameras()).html.pan).toEqual({
    x: zoomPan.x + 20,
    y: zoomPan.y - 10,
  });
  await button("Isolate both spaces").click();
  await button("Fit both spaces").click();
  expect((await cameras()).html).toMatchObject({
    ...defaults,
    visibleKeys: ["space-left", "space-right"],
    frame: { minY: 2.5 },
  });
  await expect(detail.getByRole("button")).toHaveCount(2);
  await expect(detail.locator('[data-key-id="k1"]')).toBeHidden();
  await expect(detail.getByRole("button", { name: "Backspace" })).toBeVisible();
  await expect(clearCrop).toBeDisabled(); // fitting sets a frame, not a crop
  await expect(clearIsolation).toBeEnabled();
  await button("Crop through spaces").click();
  expect((await cameras()).html.crop).toMatchObject({ minY: 2.75 });
  await expect(restrictions).toHaveText(
    "HTML detail: Cropped through the spaces. Only the two space keys are allowed.",
  );
  const cropped = await cameras();
  await target.selectOption("svg");
  await expect(restrictions).toHaveText("SVG overview: No crop or isolation.");
  await expect(clearCrop).toBeDisabled();
  await expect(clearIsolation).toBeDisabled();
  await target.selectOption("html");
  await expect(clearCrop).toBeEnabled();
  await expect(clearIsolation).toBeEnabled();
  expect(await cameras()).toEqual(cropped);

  await clearIsolation.click();
  await expect(detail.getByRole("button")).toHaveCount(2); // crop still applies
  await expect(restrictions).toHaveText(
    "HTML detail: Cropped through the spaces.",
  );
  await expect(clearIsolation).toBeDisabled();
  await expect(clearCrop).toBeEnabled();
  await button("Zoom 2× at lower left").click();
  await button("Pan right and up").click();
  await button("Isolate both spaces").click();
  const { visibleKeys, ...croppedFrame } = (await cameras()).html;
  expect(visibleKeys).toEqual(["space-left", "space-right"]);
  expect(croppedFrame.zoom).toBe(2);
  await clearIsolation.click();
  expect((await cameras()).html).toEqual(croppedFrame);
  await button("Isolate both spaces").click();
  await clearCrop.click();
  expect(await cameras()).toEqual({
    svg: defaults,
    html: { ...defaults, visibleKeys },
  });
  await expect(detail.getByRole("button")).toHaveCount(2);
  await expect(restrictions).toHaveText(
    "HTML detail: Only the two space keys are allowed.",
  );
  await expect(clearCrop).toBeDisabled();
  await expect(clearIsolation).toBeEnabled();
  await expect(status).toHaveText(before!);
  await expect(overviewKey).toHaveAttribute("aria-pressed", "true");
  await layer.selectOption("nav");
  await expect(
    detail.getByRole("button", { name: "Delete", exact: true }),
  ).toBeVisible();
  await button("Reset camera").click();
  await expect(
    detail.getByRole("button", { name: "Home", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(await cameras()).toEqual({ svg: defaults, html: defaults });
  await target.selectOption("svg");
  await button("Isolate both spaces").click();
  await expect(overview.getByRole("button")).toHaveCount(2);
  await expect(detail.getByRole("button")).toHaveCount(5);
  await choice.selectOption("one");
  await expect(restrictions).toHaveText(
    "SVG overview: None of the isolated keys are available.",
  );
  await expect(overview.getByRole("button")).toHaveCount(0);
  await expect(clearIsolation).toBeEnabled();
  for (let i = 0; i < 2; i++) {
    await button("Reset").click();
    await expect(error).toBeEmpty();
    await expect(choice).toHaveValue("one");
    await expect(layer).toHaveValue("base");
    await expect(target).toHaveValue("html");
    await expect(restrictions).toHaveText("HTML detail: No crop or isolation.");
    await expect(clearIsolation).toBeDisabled();
    await expect(clearCrop).toBeDisabled();
    await expect(status).toContainText("selection: none");
    expect(await cameras()).toEqual({ svg: defaults, html: defaults });
  }
}

async function checkHighlights(page: Page) {
  const svg = page.locator("#svg-view");
  const html = page.locator("#html-view");
  const svgQ = svg.locator('[data-key-id="k1"]');
  const htmlQ = html.locator('[data-key-id="k1"]');
  const svgEnter = svg.locator('[data-key-id="k2"]');
  const htmlEnter = html.locator('[data-key-id="k2"]');
  const svgBody = svgEnter.locator('[data-part="body"]');
  const htmlBody = htmlEnter.locator(".keyviz-html-face");
  const svgSpace = svg.locator('[data-key-id="space"]');
  const htmlSpace = html.locator('[data-key-id="space"]');
  const layer = page.getByLabel("Layer", { exact: true });
  const mode = page.getByLabel("Color mode", { exact: true });
  const palette = page.getByLabel("Highlight palette", { exact: true });
  const status = page.locator("#configuration");
  const error = page.getByRole("alert");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const matrix = page.getByRole("table", { name: "Highlight groups by view" });
  const checkbox = (name: string) =>
    matrix.getByRole("checkbox", { name, exact: true });
  const svgChord = checkbox("Example chord – physical keys SVG");
  const htmlChord = checkbox("Example chord – physical keys HTML");
  const svgBinding = checkbox("Enter binding – matching action SVG");
  const htmlBinding = checkbox("Enter binding – matching action HTML");
  const chordSwatch = matrix.locator("#pair-swatch");
  const enterSwatch = matrix.locator("#return-swatch");
  const swatches = async (chord: string, enter: string) => {
    await expect(chordSwatch).toHaveCSS("background-color", chord);
    await expect(enterSwatch).toHaveCSS("background-color", enter);
  };
  const exampleLight = ["rgb(20, 98, 85)", "rgb(254, 215, 170)"] as const;
  const exampleDark = ["rgb(153, 246, 228)", "rgb(252, 165, 165)"] as const;
  const defaultDark = ["rgb(147, 197, 253)", "rgb(252, 211, 77)"] as const;
  const bothGroups = "Example chord, Enter binding";
  const expectChecks = async ([
    svgChordOn,
    svgBindingOn,
    htmlChordOn,
    htmlBindingOn,
  ]: [boolean, boolean, boolean, boolean]) => {
    await expect(svgChord).toBeChecked({ checked: svgChordOn });
    await expect(svgBinding).toBeChecked({ checked: svgBindingOn });
    await expect(htmlChord).toBeChecked({ checked: htmlChordOn });
    await expect(htmlBinding).toBeChecked({ checked: htmlBindingOn });
  };
  await expect(matrix.getByRole("checkbox")).toHaveCount(4);
  await expect(status).toHaveText(
    "Base · light · Enter matches: k2 · selection: none · revision 0",
  );
  await expect(palette).toHaveValue("example");
  await expectChecks([true, true, false, false]);
  await swatches(...exampleLight);
  await expect(chordSwatch).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(enterSwatch).toHaveCSS("border-top-color", "rgb(154, 52, 18)");
  await expect(svgEnter).toHaveAccessibleDescription(bothGroups);
  await expect(svgBody).toHaveCSS("fill", exampleLight[1]);
  await expect(htmlEnter).not.toHaveAttribute("aria-description");

  // macOS WebKit uses Option+Tab to include native checkboxes in focus traversal.
  const tab =
    process.platform === "darwin" &&
    page.context().browser()?.browserType().name() === "webkit"
      ? "Alt+Tab"
      : "Tab";
  await svgChord.focus();
  await page.keyboard.press(tab);
  await expect(htmlChord).toBeFocused();
  await expect(htmlChord).toHaveCSS("outline-style", "solid");
  await page.keyboard.press(tab);
  await expect(svgBinding).toBeFocused();
  await page.keyboard.press(tab);
  await expect(htmlBinding).toBeFocused();
  await page.keyboard.press("Space");
  await expect(htmlBinding).toBeFocused();
  await expect(htmlBinding).toBeChecked();
  await expect(htmlQ).not.toHaveAttribute("aria-description");
  await expect(htmlEnter).toHaveAccessibleDescription("Enter binding");
  await expect(htmlBody).toHaveCSS("background-color", exampleLight[1]);
  await expect(svgEnter).toHaveAccessibleDescription(bothGroups);
  await svgBinding.uncheck();
  await expect(svgQ).toHaveAccessibleDescription("Example chord");
  await expect(svgEnter).toHaveAccessibleDescription("Example chord");
  await expect(svgBody).toHaveCSS("fill", exampleLight[0]);
  await expect(htmlEnter).toHaveAccessibleDescription("Enter binding");
  await expect(status).toContainText("revision 0");

  await svgSpace.press("Space");
  await expect(svgSpace).toBeFocused();
  await expect(svgSpace.locator('[data-part="focus"]')).toBeVisible();
  await expect(htmlSpace).toHaveAttribute("aria-pressed", "true");
  const before = await status.textContent();
  await button("Try invalid style").click();
  await expect(error).toContainText("INVALID_HIGHLIGHT");
  await expect(status).toHaveText(before!);
  await expectChecks([true, false, false, true]);
  await expect(svgEnter).toHaveAccessibleDescription("Example chord");
  await expect(svgBody).toHaveCSS("fill", exampleLight[0]);
  await expect(htmlEnter).toHaveAccessibleDescription("Enter binding");
  await expect(htmlBody).toHaveCSS("background-color", exampleLight[1]);
  await expect(svgSpace).toHaveAttribute("aria-pressed", "true");
  await swatches(...exampleLight);

  await htmlChord.check();
  await expect(error).toBeEmpty();
  await expect(htmlEnter).toHaveAccessibleDescription(bothGroups);
  await expect(htmlBody).toHaveCSS("background-color", exampleLight[1]);
  await svgChord.uncheck();
  await expect(svgEnter).not.toHaveAttribute("aria-description");
  await expect(htmlEnter).toHaveAccessibleDescription(bothGroups);
  await svgBinding.check();
  await expect(svgQ).not.toHaveAttribute("aria-description");
  await expect(svgEnter).toHaveAccessibleDescription("Enter binding");
  await expect(status).toHaveText(before!);
  await layer.selectOption("nav");
  await expect(status).toContainText("Enter matches: none · selection: space");
  await expectChecks([false, true, true, true]);
  for (const key of [svgEnter, htmlEnter])
    await expect(key).toHaveAccessibleName("End");
  await expect(svgEnter).not.toHaveAttribute("aria-description");
  await expect(htmlEnter).toHaveAccessibleDescription("Example chord");
  await svgChord.check();
  await expect(svgEnter).toHaveAccessibleDescription("Example chord");

  await mode.selectOption("dark");
  await swatches(...exampleDark);
  await expect(svgBody).toHaveCSS("fill", exampleDark[0]);
  await expect(htmlBody).toHaveCSS("background-color", exampleDark[0]);
  await palette.selectOption("default");
  await swatches(...defaultDark);
  await expect(svgBody).toHaveCSS("fill", defaultDark[0]);
  await expect(htmlBody).toHaveCSS("background-color", defaultDark[0]);
  await htmlEnter.focus();
  await expect(
    htmlEnter.locator("..").locator('[data-part="focus"]'),
  ).toBeVisible();
  await expect(svgEnter.locator('[data-part="focus"]')).toBeHidden();
  for (let i = 0; i < 2; i++) {
    await button("Reset").click();
    await expect(error).toBeEmpty();
    await expect(mode).toHaveValue("light");
    await expect(palette).toHaveValue("example");
    await expect(layer).toHaveValue("base");
    await expectChecks([true, true, false, false]);
    await swatches(...exampleLight);
    await expect(svgEnter).toHaveAccessibleDescription(bothGroups);
    await expect(svgBody).toHaveCSS("fill", exampleLight[1]);
    await expect(htmlEnter).not.toHaveAttribute("aria-description");
    await expect(status).toContainText("selection: none");
  }
}

async function checkControlledState(page: Page) {
  const press = (name: string) =>
    page.getByRole("button", { name, exact: true }).press("Space");
  const host = page.locator("#host-view");
  const managed = page.locator("#managed-view");
  const error = page.getByRole("alert");
  const match = page.locator("#comparison");
  const hostHighlight = page.getByLabel("Highlight k1 in host view");
  const managedHighlight = page.getByLabel("Highlight k1 in managed view");
  const body = (board: typeof host) =>
    board.locator('[data-key-id="k1"] [data-part="body"]');
  const one = ["k1", "k2", "space", "encoder-0"];
  const split = ["k1", "k2", "space-left", "space-right", "encoder-0"];
  const baseNames =
    "Q, Ctrl · Enter · Space · Vol, Clockwise: Vol+, Counterclockwise: Vol-";
  const splitNames = baseNames.replace(
    "Space · Vol",
    "Space · Backspace · Vol",
  );
  const navNames = "Home · End · Transparent · Delete · Vol";
  async function shared(
    summary: string,
    names: string,
    ids: string[],
    selected: string[],
    changes: number,
  ) {
    await expect(page.locator("#host-state")).toHaveText(
      `${summary} · host changes: ${changes}`,
    );
    await expect(page.locator("#managed-state")).toHaveText(
      `${summary} · revision: ${changes} · notifications: ${changes}`,
    );
    await expect(page.locator("#host-names")).toHaveText(names);
    await expect(page.locator("#managed-names")).toHaveText(names);
    await expect(match).toHaveText("Shared results match.");
    for (const board of [host, managed]) {
      expect(
        await board
          .locator("[data-key-id]")
          .evaluateAll((keys) =>
            keys.map((key) => key.getAttribute("data-key-id")),
          ),
      ).toEqual(ids);
      expect(
        await board
          .locator("[data-key-id]:has([data-selected])")
          .evaluateAll((keys) =>
            keys.map((key) => key.getAttribute("data-key-id")),
          ),
      ).toEqual(selected);
    }
  }
  const start = () =>
    shared("Base · one · light · selection: none", baseNames, one, [], 0);
  await start();
  const hostBox = (await host.boundingBox())!;
  const managedBox = (await managed.boundingBox())!;
  if (page.viewportSize()?.width === 375)
    expect(managedBox.y).toBeGreaterThanOrEqual(hostBox.y + hostBox.height);
  else expect(managedBox.x).toBeGreaterThanOrEqual(hostBox.x + hostBox.width);
  for (const board of [host, managed])
    await expect(body(board)).toHaveAttribute("fill", "#FFFFFF");
  await press("Select k1 and space");
  await shared(
    "Base · one · light · selection: k1, space",
    baseNames,
    one,
    ["k1", "space"],
    1,
  );
  await press("Split spacebar");
  await shared(
    "Base · split · light · selection: k1",
    splitNames,
    split,
    ["k1"],
    2,
  );
  for (const board of [host, managed])
    await expect(board.locator('[data-key-id="space-right"] text')).toHaveText(
      "Backspace",
    );
  await press("Set layer to nav");
  await shared(
    "Navigation · split · light · selection: k1",
    navNames,
    split,
    ["k1"],
    3,
  );
  const checkMovement = (mode: string, count: number) =>
    shared(
      `Movement · split · ${mode} · selection: k1`,
      navNames,
      split,
      ["k1"],
      count,
    );
  await press("Rename Navigation to Movement");
  await checkMovement("light", 4);
  for (const board of [host, managed])
    await expect(board.locator('[data-key-id="space-right"] text')).toHaveText(
      "Delete",
    );
  async function rejectAndRepeat(mode: string, count: number) {
    await press("Try unknown layer");
    await expect(error).toHaveText(
      "Host: UNKNOWN_LAYER at /layer. Managed: UNKNOWN_LAYER at /layer.",
    );
    await checkMovement(mode, count);
    await press("Repeat current layer");
    await expect(error).toBeEmpty();
    await checkMovement(mode, count);
  }
  await rejectAndRepeat("light", 4);
  await hostHighlight.press("Space");
  await expect(hostHighlight).toBeChecked();
  await expect(body(host)).toHaveAttribute("fill", "#2563EB");
  await expect(body(managed)).toHaveAttribute("fill", "#FFFFFF");
  await checkMovement("light", 4);
  await managedHighlight.press("Space");
  await expect(managedHighlight).toBeChecked();
  await expect(body(managed)).toHaveAttribute("fill", "#2563EB");
  await checkMovement("light", 4);
  await press("Switch to dark");
  await checkMovement("dark", 5);
  await rejectAndRepeat("dark", 5);
  for (const board of [host, managed]) {
    await expect(board.locator("svg").first()).toHaveCSS(
      "background-color",
      "rgb(21, 25, 31)",
    );
    await expect(body(board)).toHaveAttribute("fill", "#93C5FD");
  }
  await hostHighlight.press("Space");
  await expect(body(host)).toHaveAttribute("fill", "#323A45");
  await expect(body(managed)).toHaveAttribute("fill", "#93C5FD");
  await checkMovement("dark", 5);

  // Reset is in place; the same control keeps focus and the next click sends one change.
  for (let i = 0; i < 2; i++) {
    await press("Reset");
    await expect(
      page.getByRole("button", { name: "Reset", exact: true }),
    ).toBeFocused();
    await start();
    await expect(error).toBeEmpty();
    await expect(hostHighlight).not.toBeChecked();
    await expect(managedHighlight).not.toBeChecked();
  }
  await press("Select k1 and space");
  await shared(
    "Base · one · light · selection: k1, space",
    baseNames,
    one,
    ["k1", "space"],
    1,
  );
}

async function checkRendererReview(page: Page) {
  const thumb = (backend: string) =>
    page
      .getByRole("region", { name: `Sonsei ${backend} scroll area` })
      .locator('[data-key-id="k56"]');
  const layer = page.getByLabel("Sonsei layer");
  await expect(layer).toHaveValue("0");
  await expect(thumb("SVG")).toHaveAccessibleName("1056");
  await thumb("SVG").focus();
  await page.keyboard.press("Space");
  await layer.selectOption("1");
  for (const backend of ["SVG", "HTML"]) {
    await expect(thumb(backend)).toHaveAccessibleName("1116");
    await expect(thumb(backend)).toHaveAttribute("aria-pressed", "true");
  }
  await page.getByRole("button", { name: "Reset review" }).click();
  await expect(thumb("HTML")).toHaveAccessibleName("1056");
  await expect(thumb("HTML")).toHaveAttribute("aria-pressed", "false");
}

async function checkKeyboardAnatomy(page: Page) {
  const native = page.getByRole("region", { name: "Native ISO" });
  const qmk = page.getByRole("region", { name: "QMK ISO" });
  const reset = page.getByRole("button", { name: "Reset", exact: true });
  const lip = page.getByRole("button", { name: "Lip", exact: true });
  const notch = page.getByRole("button", { name: "Notch / #", exact: true });
  const boardHit = (side: typeof native) =>
    side.locator('[data-readout="board-hit"]');
  const enterHit = (side: typeof native) =>
    side.locator('[data-readout="enter-hit"]');
  await expect(reset).toBeEnabled();
  for (const side of [native, qmk]) {
    await expect(side.locator('[data-readout="board-bounds"]')).toHaveText(
      "(0, 0) to (15, 5) u · 62 keys",
    );
    await expect(side.locator('[data-readout="pivot"]')).toHaveText(
      "(13.75, 1) u · 0° (default pivot)",
    );
    await expect(side.locator('[data-readout="matrix"]')).toHaveText("(1, 13)");
    await expect(
      side.getByRole("button", { name: "Enter", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  }
  await expect(native.locator('[data-readout="key-bounds"]')).toHaveText(
    "(13.5, 1) to (15, 3) u",
  );
  await expect(qmk.locator('[data-readout="key-bounds"]')).toHaveText(
    "(13.75, 1) to (15, 3) u",
  );
  // The contour has a real cutout; the dashed bounds deliberately enclose it.
  await expect(native.locator('[data-contour="enter"]')).toHaveAttribute(
    "points",
    "-0.25,0 1.25,0 1.25,2 0,2 0,1 -0.25,1",
  );
  await expect(qmk.locator('[data-contour="enter"]')).toHaveAttribute(
    "width",
    "1.25",
  );
  await expect(lip).toHaveAttribute("aria-pressed", "true");
  await expect(enterHit(native)).toHaveText("Hit");
  await expect(boardHit(native)).toHaveText("Enter");
  await expect(enterHit(qmk)).toHaveText("Miss");
  await expect(boardHit(qmk)).toHaveText("No hit");

  await notch.focus();
  await page.keyboard.press("Space");
  await expect(notch).toBeFocused();
  await expect(notch).toHaveAttribute("aria-pressed", "true");
  for (const side of [native, qmk]) {
    await expect(enterHit(side)).toHaveText("Miss");
    await expect(boardHit(side)).toHaveText("#");
    await expect(side.locator("[data-probe-marker]")).toHaveAttribute(
      "cy",
      "2.5",
    );
  }
  const hash = qmk.getByRole("button", { name: "#", exact: true });
  await hash.focus();
  await page.keyboard.press("Enter");
  await expect(hash).toBeFocused();
  await expect(qmk.locator('[data-readout="matrix"]')).toHaveText("(2, 12)");
  await expect(native.locator('[data-readout="matrix"]')).toHaveText("(1, 13)");

  await page.getByRole("button", { name: "Stem", exact: true }).click();
  await expect(boardHit(native)).toHaveText("Enter");
  await expect(boardHit(qmk)).toHaveText("Enter");
  const x = page.getByLabel("Probe X (u)");
  const y = page.getByLabel("Probe Y (u)");
  await x.fill("");
  await page.getByRole("button", { name: "Probe point" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Enter a finite number for both coordinates",
  );
  await expect(x).toBeFocused();
  await expect(boardHit(native)).toHaveText("Enter");
  await expect(boardHit(qmk)).toHaveText("Enter");
  await x.fill("15.125");
  await y.fill("1.5");
  await page.getByRole("button", { name: "Probe point" }).click();
  await expect(page.getByRole("alert")).toBeEmpty();
  await expect(boardHit(native)).toHaveText("No hit");
  await expect(boardHit(qmk)).toHaveText("No hit");
  await reset.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(reset).toBeFocused();
  await expect(lip).toHaveAttribute("aria-pressed", "true");
  await expect(x).toHaveValue("13.625");
  await expect(qmk.locator('[data-readout="matrix"]')).toHaveText("(1, 13)");
  await notch.click();
  await expect(boardHit(qmk)).toHaveText("#");
}

async function checkKeyboardComparison(page: Page) {
  const wt = page.getByRole("region", { name: "WT60-D" });
  const planck = page.getByRole("region", { name: "Planck rev6" });
  const wtLayout = page.getByLabel("WT60-D layout");
  const planckLayout = page.getByLabel("Planck layout");
  const scale = page.getByLabel("Shared scale");
  const reset = page.getByRole("button", { name: "Reset", exact: true });
  const wtKey = wt.getByRole("button", { name: "`", exact: true });
  const planckKey = planck.getByRole("button", {
    name: "key m0-0",
    exact: true,
  });
  await expect(reset).toBeEnabled();
  await expect(wt.getByRole("button")).toHaveCount(61);
  await expect(planck.getByRole("button")).toHaveCount(47);
  await expect(wt.locator('[data-readout="size"]')).toHaveText(
    "61 keys · 15 × 5 u",
  );
  await expect(planck.locator('[data-readout="size"]')).toHaveText(
    "47 keys · 12 × 4 u",
  );

  async function checkScale(expected: number) {
    const pitch = (key: typeof wtKey) =>
      key
        .locator('[data-part="hit"]')
        .evaluate((hit) => hit.getBoundingClientRect().width);
    await expect.poll(() => pitch(wtKey)).toBeCloseTo(expected, 1);
    await expect.poll(() => pitch(planckKey)).toBeCloseTo(expected, 1);
    const wtWidth = (await wt.locator("svg").boundingBox())!.width;
    const planckWidth = (await planck.locator("svg").boundingBox())!.width;
    expect(wtWidth).toBeGreaterThan(planckWidth);
  }

  await checkScale(40);
  if (page.viewportSize()!.width === 375) {
    const rail = wt.getByRole("region", { name: "WT60-D keyboard viewport" });
    expect(await rail.evaluate((node) => node.scrollWidth)).toBeGreaterThan(
      375,
    );
    await rail.focus();
    await page.keyboard.press("ArrowRight");
    await expect(rail).toBeFocused();
    await expect
      .poll(() => rail.evaluate((node) => node.scrollLeft))
      .toBeGreaterThan(0);
  }
  await wtKey.focus();
  await page.keyboard.press("Space");
  await expect(wtKey).toBeFocused();
  await expect(wtKey).toHaveAttribute("aria-pressed", "true");
  await expect(planckKey).toHaveAttribute("aria-pressed", "false");
  await planckKey.locator('[data-part="hit"]').click();
  await expect(planckKey).toHaveAttribute("aria-pressed", "true");
  await expect(wtKey).toHaveAttribute("aria-pressed", "true");
  await expect(wt.locator('[data-readout="selection"]')).toContainText(
    "(0, 0)",
  );
  await expect(planck.locator('[data-readout="selection"]')).toContainText(
    "(0, 0)",
  );
  await planckLayout.focus();
  await planckLayout.selectOption("LAYOUT_ortho_4x12");
  await expect(planckLayout).toBeFocused();
  await expect(planck.getByRole("button")).toHaveCount(48);
  await expect(planckKey).toHaveAttribute("aria-pressed", "false");
  await expect(wtKey).toHaveAttribute("aria-pressed", "true");
  await scale.selectOption("18");
  await checkScale(18);
  for (const viewport of [wt, planck].map((board) =>
    board.getByRole("region", { name: /keyboard viewport/ }),
  )) {
    expect(
      await viewport.evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true);
  }
  await scale.selectOption("56");
  await checkScale(56);
  await wtLayout.selectOption("LAYOUT_60_iso");
  await expect(wt.getByRole("button")).toHaveCount(62);
  await expect(planck.getByRole("button")).toHaveCount(48);
  await reset.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(reset).toBeFocused();
  await expect(wtLayout).toHaveValue("LAYOUT_60_ansi");
  await expect(planckLayout).toHaveValue("LAYOUT_planck_1x2uC");
  await expect(wt.getByRole("button", { pressed: true })).toHaveCount(0);
  await expect(planck.getByRole("button", { pressed: true })).toHaveCount(0);
  await checkScale(40);
  await wtKey.focus();
  await page.keyboard.press("Enter");
  await expect(wtKey).toHaveAttribute("aria-pressed", "true");
  await expect(planckKey).toHaveAttribute("aria-pressed", "false");
}

const readyChecks: Record<string, (page: Page) => Promise<void>> = {
  "plain-html-embed": checkPlainHtmlEmbed,
  compact: checkCompact,
  "qmk-import": checkQmkImport,
  "keyboard-anatomy": checkKeyboardAnatomy,
  "keyboard-comparison": checkKeyboardComparison,
  "split-space": checkKeymaps,
  "layer-switching": checkLayerSwitching,
  "scene-inspector": checkSceneInspector,
  "renderer-keyboard": checkRendererKeyboard,
  "renderer-review": checkRendererReview,
  "appearance-themes": checkAppearanceThemes,
  "shared-keyboard-controls": checkSharedControls,
  "overview-detail": checkOverviewDetail,
  highlights: checkHighlights,
  controlled: checkControlledState,
};

async function observeLocalOnly(page: Page, origin = expo.origin) {
  const failures: string[] = [];
  await page.route(/.*/, (route) => {
    const url = new URL(route.request().url());
    if (
      url.origin === origin ||
      url.protocol === "data:" ||
      url.protocol === "blob:"
    )
      return route.continue();
    failures.push(`External request ${url.href}`);
    return route.abort();
  });
  page.on("pageerror", (error) => failures.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") failures.push(message.text());
  });
  page.on("response", (response) => {
    if (response.status() >= 400)
      failures.push(`${response.status()} ${response.url()}`);
  });
  return failures;
}

for (const viewport of [
  { width: 375, height: 812 },
  { width: 1280, height: 800 },
]) {
  test(`Expo browses and filters topics locally at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const failures = await observeLocalOnly(page);

    expect((await page.goto(expo.href))?.ok()).toBe(true);
    await expect(
      page.getByRole("heading", { name: "Keyviz Expo" }),
    ).toBeVisible();
    const topics = page.locator("#topics > ol > li");
    const results = page.locator("#results");
    const filter = page.getByRole("searchbox", { name: "Filter topics" });
    const clear = page.getByRole("button", { name: "Clear" });
    await expect(topics).toHaveCount(13);
    await expect(results).toHaveText("13 topics");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(viewport.width);

    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: "Browse topics" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new URL("#topics", expo).href);
    await expect(page.locator("#topics")).toBeFocused();

    await filter.fill("Keymaps");
    await expect(results).toHaveText("1 topic");
    await expect(topics.filter({ visible: true })).toHaveCount(1);
    await expect(page.getByRole("heading", { name: "Keymaps" })).toBeVisible();
    await clear.click();
    await expect(filter).toBeFocused();
    await expect(filter).toHaveValue("");
    await expect(results).toHaveText("13 topics");
    await expect(topics.filter({ visible: true })).toHaveCount(13);

    await filter.fill("zz-unknown-topic-zz");
    await expect(results).toHaveText(
      "No matching topics. Try another word or clear the filter.",
    );
    await expect(topics.filter({ visible: true })).toHaveCount(0);
    await clear.click();
    await expect(filter).toBeFocused();
    await expect(filter).toHaveValue("");
    await expect(results).toHaveText("13 topics");

    await filter.fill("Keymaps");
    await expect(results).toHaveText("1 topic");
    expect((await page.reload())?.ok()).toBe(true);
    await expect(filter).toHaveValue("");
    await expect(results).toHaveText("13 topics");
    await expect(topics.filter({ visible: true })).toHaveCount(13);
    expect(failures).toEqual([]);
  });
}

test("Expo links all staged ready routes and serves just the staged site", async ({
  page,
  request,
}) => {
  test.slow();
  const response = await request.get(new URL("inventory.json", expo).href);
  expect(response.ok()).toBe(true);
  const { topics, pages }: Inventory = await response.json();
  expect(pages.map(({ testId }) => testId).sort()).toEqual(
    Object.keys(readyChecks).sort(),
  );
  const failures = await observeLocalOnly(page);
  expect((await page.goto(expo.href))?.ok()).toBe(true);
  const cards = page.locator("#topics > ol > li");
  await expect(cards.locator("h3")).toHaveText(
    topics.map(({ title }) => title),
  );
  await expect(cards.locator(":scope > p")).toHaveText(
    topics.map(({ description }) => description),
  );
  const links = cards.getByRole("link");
  await expect(links).toHaveCount(pages.length);
  for (const { route, title, testId, sources } of pages) {
    await test.step(testId, async () => {
      const url = new URL(route, expo).href;
      const link = cards.locator(`a[href="${route}"]`);
      await expect(link).toHaveAccessibleName(title);
      await link.click();
      await expect(page).toHaveURL(url);
      expect((await page.goto(url))?.ok()).toBe(true);
      expect((await page.reload())?.ok()).toBe(true);
      const check = readyChecks[testId];
      if (!check) throw new Error(`Missing Expo browser check ${testId}`);
      await check(page);
      await checkSources(page, sources, route);
      await page.setViewportSize({ width: 375, height: 812 });
      await check(page);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(375);
      await page.goto(url);
      await expect(page.locator("#source pre code")).not.toBeEmpty();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(375);
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(expo.href);
    });
  }
  expect(failures).toEqual([]);
  for (const path of [
    "package.json",
    "src/index.ts",
    "dist/index.js",
    "expo/index.html",
    "lib/index.js",
  ]) {
    expect((await request.get(new URL(path, expo).href)).status(), path).toBe(
      404,
    );
  }
});

test("the QMK named layout import works in the Expo shell and standalone at both widths", async ({
  page,
  request,
}) => {
  const route = "imports/qmk/";
  const failures = await observeLocalOnly(page);
  const fixture = await request.get(new URL(route + "planck.json", expo).href);
  expect(await fixture.body()).toEqual(
    await readFile("tests/fixtures/keyboards/planck-rev6/qmk-keyboard.json"),
  );
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 812 });
    for (const file of ["", "example.html"]) {
      const url = new URL(route + file, expo);
      expect((await page.goto(url.href))?.ok()).toBe(true);
      await checkQmkImport(page);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
  }
  expect(failures).toEqual([]);
});

for (const [route, check, fixture] of [
  ["layouts/anatomy/", checkKeyboardAnatomy, "wt60-d-native-iso.json"],
  ["layouts/comparison/", checkKeyboardComparison, "planck.json"],
] as const) {
  test(`E4 ${route} works in the shell and standalone at both widths`, async ({
    page,
    request,
  }) => {
    const failures = await observeLocalOnly(page);
    const staged = await request.get(new URL(route + "wt60-d.json", expo).href);
    expect(staged.ok()).toBe(true);
    expect(await staged.body()).toEqual(
      await readFile("tests/fixtures/keyboards/wt60-d/qmk-keyboard.json"),
    );
    const notice = await request.get(
      new URL(route + "QMK-GPL-2.0.txt", expo).href,
    );
    expect(await notice.body()).toEqual(
      await readFile("tests/fixtures/keyboards/LICENSES/QMK-GPL-2.0.txt"),
    );
    const second = await request.get(new URL(route + fixture, expo).href);
    expect(second.ok()).toBe(true);
    if (fixture === "wt60-d-native-iso.json") {
      expect(await second.json()).toEqual(wt60NativeReference("iso"));
    } else {
      expect(await second.body()).toEqual(
        await readFile(
          "tests/fixtures/keyboards/planck-rev6/qmk-keyboard.json",
        ),
      );
    }
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 812 });
      for (const file of ["", "example.html"]) {
        expect((await page.goto(new URL(route + file, expo).href))?.ok()).toBe(
          true,
        );
        await check(page);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
      }
    }
    expect(failures).toEqual([]);
  });

  test(`E4 ${route} retains navigation and recovers after a missing input`, async ({
    page,
  }) => {
    const asset = new URL(route + fixture, expo).href;
    for (const [width, file] of [
      [375, ""],
      [375, "example.html"],
      [1280, ""],
      [1280, "example.html"],
    ] as const) {
      await page.setViewportSize({ width, height: 812 });
      await page.route(asset, (request) => request.fulfill({ status: 503 }));
      const response = await page.goto(new URL(route + file, expo).href);
      expect(response?.ok()).toBe(true);
      await expect(page.getByRole("alert")).toContainText(
        `Could not load ${fixture}`,
      );
      await expect(page.getByRole("alert")).toContainText("reload");
      await expect(
        page.getByRole("button", { name: "Reset", exact: true }),
      ).toBeDisabled();
      await expect(
        page.getByRole("link", { name: "Topic index", exact: true }),
      ).toBeVisible();
      if (!file) {
        await expect(page.locator("#source pre code")).toContainText("import");
        await page
          .locator("#source")
          .getByRole("button", { name: fixture, exact: true })
          .click();
        await expect(page.locator("#source").getByRole("status")).toContainText(
          "Could not load",
        );
      }
      await page.unroute(asset);
      await page.reload();
      await expect(
        page.getByRole("button", { name: "Reset", exact: true }),
      ).toBeEnabled();
      await expect(page.getByRole("alert")).toBeEmpty();
    }
  });
}

test("the renderer example works in the Expo shell and as a standalone page on desktop and mobile", async ({
  page,
  browser,
}) => {
  const route = "renderers/keyboard/";
  const failures = await observeLocalOnly(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(expo.href);
  await page
    .getByRole("link", { name: "Compare SVG and HTML keyboards" })
    .click();
  await expect(page).toHaveURL(new URL(route, expo).href);
  await checkRendererKeyboard(page);
  await checkSources(
    page,
    ["index.html", "example.js", "layout.json", "keymap.json"],
    route,
  );
  await page.setViewportSize({ width: 375, height: 812 });
  await checkRendererKeyboard(page);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  expect(failures).toEqual([]);

  const mobile = await browser.newPage({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const failures = await observeLocalOnly(mobile);
    await mobile.goto(new URL(route, expo).href);
    const vol = mobile
      .locator("#svg-view")
      .getByRole("button", { name: /Clockwise: Vol\+/ });
    await vol.tap();
    await expect(mobile.locator("#result")).toHaveText(
      "SVG · encoder-0 · pointer · 1 activation",
    );
    const htmlEnter = mobile
      .locator("#html-view")
      .getByRole("button", { name: "Enter", exact: true });
    await htmlEnter.tap();
    await expect(mobile.locator("#result")).toHaveText(
      "HTML · k2 · pointer · 2 activations",
    );
    expect(failures).toEqual([]);
  } finally {
    await mobile.close();
  }
});

test("synchronized layer switching also works in the phone Expo shell and desktop standalone", async ({
  page,
}) => {
  const route = "keymaps/layer-switching/";
  const failures = await observeLocalOnly(page);
  for (const [width, target] of [
    [375, route],
    [1280, route + "example.html"],
  ] as const) {
    await page.setViewportSize({ width, height: 812 });
    await page.goto(new URL(target, expo).href);
    await checkLayerSwitching(page);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  expect(failures).toEqual([]);
});

test("composable controls work in the phone Expo shell and desktop standalone", async ({
  page,
}) => {
  const route = "controls/shared-keyboard/";
  const failures = await observeLocalOnly(page);
  for (const [width, target] of [
    [375, route],
    [1280, route + "example.html"],
  ] as const) {
    await page.setViewportSize({ width, height: 812 });
    await page.goto(new URL(target, expo).href);
    await checkSharedControls(page);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  expect(failures).toEqual([]);
});

for (const [route, check] of [
  ["integrations/plain-html/", checkPlainHtmlEmbed],
  ["appearance/themes/", checkAppearanceThemes],
  ["views/overview-detail/", checkOverviewDetail],
  ["interaction/highlights/", checkHighlights],
  ["interaction/controlled/", checkControlledState],
] as const) {
  for (const width of [375, 1280]) {
    for (const [context, target] of [
      ["Expo shell", route],
      ["standalone", route + "example.html"],
    ] as const) {
      test(`${route} works in the ${context} at ${width}px`, async ({
        page,
      }) => {
        const failures = await observeLocalOnly(page);
        await page.setViewportSize({ width, height: 812 });
        expect((await page.goto(new URL(target, expo).href))?.ok()).toBe(true);
        await check(page);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        expect(failures).toEqual([]);
      });
    }
  }
}

test("the plain HTML embed copied from Expo works at a separate local origin", async ({
  page,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: expo.origin,
  });
  await page.goto(new URL("integrations/plain-html/", expo).href);
  const files = new Map<string, string | Buffer>();
  const source = page.locator("#source");
  for (const name of ["index.html", "example.js"]) {
    await source.getByRole("button", { name, exact: true }).click();
    await source.getByRole("button", { name: "Copy file" }).click();
    await expect(source.getByRole("status")).toHaveText("File copied.");
    files.set(
      `/demo/embed/${name}`,
      await page.evaluate(() => navigator.clipboard.readText()),
    );
  }
  for (const entry of await readdir("expo/public/lib")) {
    if (entry.endsWith(".js"))
      files.set(`/lib/${entry}`, await readFile(`expo/public/lib/${entry}`));
  }

  // Serve only the two pasted files and staged browser ESM, not the Expo root.
  const server = createServer((request, response) => {
    const path = request.url ?? "";
    const content = files.get(path);
    if (content === undefined) return response.writeHead(404).end();
    return response
      .writeHead(200, {
        "Content-Type": path.endsWith(".html")
          ? "text/html"
          : "text/javascript",
      })
      .end(content);
  });
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("Expected local TCP server");
    const origin = `http://127.0.0.1:${address.port}`;
    const failures = await observeLocalOnly(page, origin);
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 812 });
      expect((await page.goto(`${origin}/demo/embed/index.html`))?.ok()).toBe(
        true,
      );
      await expect(
        page.getByRole("link", { name: /Keyviz Expo|View source/ }),
      ).toHaveCount(0);
      await expect(page.locator("#source")).toHaveCount(0);
      await checkPlainHtmlEmbed(page);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
    expect(failures).toEqual([]);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});

test("the theme studio copies only applied JSON and offers manual copy on denial", async ({
  page,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: expo.origin,
  });
  const failures = await observeLocalOnly(page);
  await page.goto(new URL("appearance/themes/", expo).href);
  await page.getByRole("button", { name: "Use Lagoon" }).click();
  await page.getByText("Edit the complete theme JSON", { exact: true }).click();
  const draft = page.getByLabel("Theme JSON", { exact: true });
  const theme = JSON.parse(await draft.inputValue());
  theme.dark.roles.alpha.fill = "#39445D";
  await draft.fill(JSON.stringify(theme));
  await page.getByRole("button", { name: "Apply theme" }).click();
  await draft.fill("{");
  await page.getByRole("button", { name: "Apply theme" }).click();
  const copy = page.getByRole("button", { name: "Copy applied theme JSON" });
  const status = page.locator("#theme-copy-status");
  await copy.click();
  await expect(status).toHaveText("Applied theme JSON copied.");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(JSON.parse(copied)).toEqual(theme);
  await expect(draft).toHaveValue("{");
  await expect(page.getByRole("alert")).toContainText("Invalid JSON");

  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("Denied"));
  });
  await copy.click();
  await expect(status).toContainText("Text selected");
  const applied = page.getByLabel("Applied theme JSON", { exact: true });
  await expect(applied).toBeFocused();
  await expect(applied).toHaveValue(copied);
  expect(
    await applied.evaluate((input: HTMLTextAreaElement) =>
      input.value.slice(input.selectionStart, input.selectionEnd),
    ),
  ).toBe(copied);
  await expect(draft).toHaveValue("{");
  await draft.fill(copied);
  await page.getByRole("button", { name: "Apply theme" }).click();
  await expect(page.getByRole("alert")).toBeEmpty();
  await page.getByLabel("Keyboard mode").selectOption("dark");
  await expect(
    page.locator('#svg-view [data-key-id="k1"] [data-part="body"]'),
  ).toHaveCSS("fill", "rgb(57, 68, 93)");
  expect(failures).toEqual([]);
});

test("the plain HTML embed explains a missing module and recovers after reload", async ({
  page,
}) => {
  const dependency = new URL("lib/svg.js", expo).href;
  await page.route(dependency, (route) => route.fulfill({ status: 503 }));
  await page.goto(new URL("integrations/plain-html/", expo).href);
  await expect(page.getByRole("alert")).toContainText(
    "Check example.js and the local lib/ paths",
  );
  await expect(page.getByLabel("Physical layout")).toBeDisabled();
  await expect(page.getByRole("link", { name: /Keyviz Expo/ })).toBeVisible();
  await expect(page.locator("#source pre code")).toContainText(
    'from "keyviz/renderers/svg"',
  );
  await page.unroute(dependency);
  await page.reload();
  await expect(page.getByRole("alert")).toBeEmpty();
  await checkPlainHtmlEmbed(page);
});

test("the built package also resolves in Node without the browser shell", () => {
  execFileSync(process.execPath, ["tests/consumer/native.mjs"]);
  execFileSync(process.execPath, ["tests/consumer/svg.mjs"]);
});

for (const [route, fixture] of [
  ["layouts/compact/", "compact.json"],
  ["imports/qmk/", "planck.json"],
  ["keymaps/split-space/", "layout.json"],
  ["keymaps/layer-switching/", "layout.json"],
  ["layouts/scene-inspector/", "layout.json"],
  ["renderers/keyboard/", "layout.json"],
  ["appearance/themes/", "layout.json"],
  ["controls/shared-keyboard/", "layout.json"],
  ["views/overview-detail/", "layout.json"],
  ["interaction/highlights/", "layout.json"],
  ["interaction/controlled/", "keymap.json"],
] as const) {
  test(`Expo keeps ${route} source and navigation available when data fails to load`, async ({
    page,
  }) => {
    const data = new URL(route + fixture, expo).href;
    await page.route(data, (request) => request.fulfill({ status: 503 }));
    await page.goto(new URL(route + "index.html", expo).href);
    const error = page.getByRole("alert", { includeHidden: true }).first();
    await expect(error).toContainText(`Could not load ${fixture}`);
    const source = page.locator("#source");
    await expect(source.locator("pre code")).toContainText("import");
    await source.getByRole("button", { name: fixture, exact: true }).click();
    await expect(source.getByRole("status")).toContainText("Could not load");
    await expect(
      source.getByRole("button", { name: "Copy file" }),
    ).toBeDisabled();
    await expect(
      page.getByRole("link", { name: "Topic index", exact: true }),
    ).toBeVisible();

    await page.unroute(data);
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Reset", exact: true }),
    ).toBeEnabled();
    await expect(error).toBeEmpty();
  });
}

test("the staged Expo is excluded from the private package", () => {
  const npm = process.env.npm_execpath;
  const output = execFileSync(
    npm ? process.execPath : "npm",
    [...(npm ? [npm] : []), "pack", "--dry-run", "--json", "--ignore-scripts"],
    { encoding: "utf8" },
  );
  const [pack]: { files: { path: string }[] }[] = JSON.parse(output);
  const paths = pack?.files.map(({ path }) => path);
  expect(paths).toContain("dist/index.js");
  expect(paths).toContain("dist/adapters/qmk.js");
  expect(paths).toContain("dist/adapters/qmk.d.ts");
  expect(paths).toContain("dist/renderers/svg.js");
  expect(paths).toContain("dist/renderers/svg.d.ts");
  expect(paths).toContain("dist/controls/index.js");
  expect(paths).toContain("dist/controls/index.d.ts");
  expect(paths).toContain("dist/controls/controls.css");
  expect(paths?.filter((path) => /^(expo|site|tests)\//.test(path))).toEqual(
    [],
  );
  expect(paths?.filter((path) => path.endsWith(".schema.json"))).toHaveLength(
    3,
  );
});
