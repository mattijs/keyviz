import { expect, test, type Page } from "@playwright/test";

const origin = "http://127.0.0.1:4175";
const sonsei = "/boards/sonsei.html";
const region = (page: Page) =>
  page.getByRole("region", { name: "Keyboard diagram" });
const key = (page: Page, id: string) =>
  region(page).locator(`[data-key-id="${id}"]`);
const layer = (page: Page) =>
  page.getByRole("combobox", { name: "Layer", exact: true });
const mode = (page: Page) => page.getByLabel("Color mode");
const backend = (page: Page) => page.getByLabel("Drawing");
const selection = (page: Page) =>
  page.getByRole("status").filter({ hasText: /^Selected:/ });

async function offline(page: Page) {
  const failures: string[] = [];
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin || url.protocol === "data:")
      return route.continue();
    failures.push(`External request: ${url}`);
    return route.abort();
  });
  page.on("pageerror", (error) => failures.push(error.message));
  return failures;
}

async function noPageOverflow(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
}

const names = [
  "0 · Base",
  "1 · Navigation",
  "2 · Numbers",
  "3 · Symbols",
  "4 · Function keys",
  "5 · Media",
  "6 · Editing",
  "7 · Windows",
  "8 · Browser",
  "9 · Code",
];
const probes = [
  ["k56", "Enter"],
  ["k56", "Esc"],
  ["k56", "0"],
  ["k1", "!"],
  ["k0", "F1"],
  ["k20", "Play"],
  ["k40", "Paste"],
  ["k56", "Close"],
  ["k56", "Open"],
  ["k13", "["],
] as const;

test("C1 Sonsei uses a native picker, preserves inspection and reaches every key in both backends", async ({
  page,
}) => {
  const failures = await offline(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(origin + sonsei);
  await expect(
    page.getByText("Example layers · Approximate thumb shapes", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(layer(page).locator("option")).toHaveText(names);

  for (const kind of ["svg", "html"]) {
    await backend(page).selectOption(kind);
    const keys = region(page).getByRole("button");
    await expect(keys).toHaveCount(56);
    expect(await keys.first().evaluate((node) => node.localName)).toBe(
      kind === "svg" ? "g" : "button",
    );
    await keys.first().focus();
    const visited = new Set<string>();
    for (let i = 0; i < 56; i++) {
      const id = await region(page)
        .locator(":focus[data-key-id]")
        .getAttribute("data-key-id", { timeout: 1000 });
      expect(id).toBeTruthy();
      visited.add(id!);
      await page.keyboard.press("Tab");
    }
    expect(visited.size).toBe(56);
    await expect(key(page, "k56")).toHaveAccessibleName("Enter");
    await key(page, "k56").focus();
    await page.keyboard.press("Space");
    await expect(selection(page)).toHaveText("Selected: Enter (k56)");
    await layer(page).focus();
    const positions = () =>
      keys.evaluateAll((nodes) =>
        nodes.map((node) => {
          const { x, y, width, height } = node.getBoundingClientRect();
          return {
            id: node.getAttribute("data-key-id"),
            bounds: [x, y + window.scrollY, width, height],
          };
        }),
      );
    const basePositions = await positions();
    async function expectFixedGeometry() {
      const current = await positions();
      expect(current.map(({ id }) => id)).toEqual(
        basePositions.map(({ id }) => id),
      );
      for (const [i, item] of current.entries()) {
        for (const [j, value] of item.bounds.entries()) {
          expect(
            Math.abs(value - basePositions[i]!.bounds[j]!),
            `${item.id} bounds component ${j}`,
          ).toBeLessThanOrEqual(0.5);
        }
      }
    }
    for (let i = 1; i < probes.length; i++) {
      if (i === 1) await page.keyboard.press("1");
      else await layer(page).selectOption(String(i));
      await expect(layer(page)).toHaveValue(String(i));
      await expect(layer(page)).toBeFocused();
      const [id, label] = probes[i]!;
      await expect(key(page, id)).toHaveAccessibleName(label);
      await expect(key(page, id)).toHaveText(label);
      await expect(key(page, "k56")).toHaveAttribute("aria-pressed", "true");
      await expectFixedGeometry();
      if (i === 1) {
        await expect(key(page, "k31")).toHaveAccessibleName("←");
        await expect(selection(page)).toHaveText("Selected: Esc (k56)");
        const light = await key(page, "k56").screenshot();
        await mode(page).selectOption("dark");
        await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
        expect((await key(page, "k56").screenshot()).equals(light)).toBe(false);
        await expect(layer(page)).toHaveValue("1");
        await expect(key(page, "k56")).toHaveAttribute("aria-pressed", "true");
        await mode(page).selectOption("system");
        await layer(page).focus();
      }
    }
    await layer(page).selectOption("0");
    await expect(key(page, "k56")).toHaveAccessibleName("Enter");
    await expect(key(page, "k31")).toHaveAccessibleName("J");
    await expect(key(page, "k56")).toHaveAttribute("aria-pressed", "true");
    await expectFixedGeometry();
  }
  await expect(backend(page)).toHaveValue("html");
  await layer(page).selectOption("1");
  await backend(page).focus();
  await page.keyboard.press("s");
  await expect(backend(page)).toBeFocused();
  await expect(layer(page)).toHaveValue("1");
  await expect(key(page, "k56")).toHaveAttribute("aria-pressed", "true");
  await expect(key(page, "k56")).toHaveAccessibleName("Esc");
  await noPageOverflow(page);
  expect(failures).toEqual([]);
});

test.describe("C1 phone-width touch", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 760 } });

  test("tap the thumb, change layer and return to Base without squeezing the drawing", async ({
    page,
  }) => {
    const failures = await offline(page);
    await page.goto(origin + sonsei);
    for (const kind of ["svg", "html"]) {
      await backend(page).selectOption(kind);
      const area = region(page);
      await expect(area.getByRole("button")).toHaveCount(56);
      expect(
        await area.evaluate((node) => node.scrollWidth - node.clientWidth),
      ).toBeGreaterThan(150);
      await area.focus();
      await area.press("ArrowRight");
      expect(await area.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
      await key(page, "k56").tap();
      await expect(key(page, "k56")).toHaveAttribute("aria-pressed", "true");
      await expect(selection(page)).toHaveText("Selected: Enter (k56)");
      // Playwright cannot drive a platform's native touch menu. Change the
      // real select value through its native control and tap the remapped key.
      await layer(page).selectOption("1");
      await expect(key(page, "k56")).toHaveAccessibleName("Esc");
      await key(page, "k31").tap();
      await expect(selection(page)).toHaveText("Selected: ← (k31)");
      await key(page, "k56").tap();
      await layer(page).selectOption("0");
      await expect(selection(page)).toHaveText("Selected: Enter (k56)");
      await noPageOverflow(page);
    }
    expect(failures).toEqual([]);
  });
});

test("C1 Zoom65 round SVG knob and native Prophet WKL remain geometry-only references", async ({
  page,
}) => {
  const failures = await offline(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(origin + "/boards/zoom65.html");
  await expect(region(page).getByRole("button")).toHaveCount(67);
  const knob = key(page, "k14");
  await expect(knob).toHaveAccessibleName(/Vol.*Clockwise.*Counterclockwise/);
  const edge = (await knob.boundingBox())!;
  await page.mouse.click(edge.x + 1, edge.y + 1);
  await expect(selection(page)).toHaveText("Selected: none");
  await page.mouse.click(edge.x + edge.width / 2, edge.y + edge.height / 2);
  await expect(knob).toHaveAttribute("aria-pressed", "true");
  await expect(selection(page)).toHaveText("Selected: Vol (k14)");
  await expect(key(page, "k0")).toHaveAccessibleName("key k0");
  await expect(key(page, "k0")).toHaveText("");

  await page.goto(origin + "/boards/prophet.html");
  await expect(region(page).getByRole("button")).toHaveCount(58);
  for (const id of ["p76", "p80"]) {
    const blocker = key(page, id);
    await expect(blocker).toBeVisible();
    await expect(blocker).not.toHaveAttribute("role", "button");
    expect(await blocker.evaluate((node) => node.localName)).not.toBe("button");
    expect(await blocker.getAttribute("tabindex")).toBeNull();
    const shape = (await blocker.boundingBox())!;
    await page.mouse.click(
      shape.x + shape.width / 2,
      shape.y + shape.height / 2,
    );
    await expect(selection(page)).toHaveText("Selected: none");
  }
  await expect(key(page, "p78")).toHaveAccessibleName("key p78");
  const space = (await key(page, "p78").boundingBox())!;
  const unit = (await key(page, "p2").boundingBox())!;
  expect(space.width / unit.width).toBeCloseTo(7, 1);
  await key(page, "p78").focus();
  await page.keyboard.press("Enter");
  await expect(selection(page)).toHaveText("Selected: key p78 (p78)");
  await expect(layer(page)).toHaveCount(0);
  await noPageOverflow(page);
  expect(failures).toEqual([]);
});

test("C1 missing or unreadable inputs preserve the article and never expose raw Sonsei legends", async ({
  page,
}) => {
  const failures = await offline(page);
  await page.setViewportSize({ width: 320, height: 760 });
  const input = "**/assets/keymaps/sonsei-example.json";
  await page.route(input, (route) => route.abort());
  await page.goto(origin + sonsei);
  await expect(
    page.getByText("Example layers unavailable", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Draft specifications" }),
  ).toBeVisible();
  await expect(layer(page)).toHaveCount(0);
  await expect(key(page, "k56")).toHaveAccessibleName("key k56");
  await expect(key(page, "k56")).toHaveText("");
  await expect(region(page)).not.toContainText(/1056|1116/);
  await noPageOverflow(page);
  await page.unroute(input);
  // A structurally valid but wrong response must not leak numeric fixture labels.
  const raw = await page.request.get(
    origin + "/assets/keymaps/sonsei-raw.json",
  );
  const rawMap = await raw.text();
  await page.route(input, (route) =>
    route.fulfill({ contentType: "application/json", body: rawMap }),
  );
  await page.reload();
  await expect(
    page.getByText("Example layers unavailable", { exact: true }),
  ).toBeVisible();
  await expect(layer(page)).toHaveCount(0);
  await page.unroute(input);
  await page.reload();
  await expect(layer(page)).toHaveValue("0");
  await expect(key(page, "k56")).toHaveAccessibleName("Enter");

  await page.route("**/assets/layouts/prophet-wkl.json", (route) =>
    route.abort(),
  );
  await page.goto(origin + "/boards/prophet.html");
  await expect(page.getByText(/Layout preview unavailable/)).toBeVisible();
  await expect(region(page)).toBeHidden();
  await expect(
    page.getByRole("link", { name: "Layout references", exact: true }),
  ).toBeVisible();
  await noPageOverflow(page);
  expect(failures).toEqual([]);
});

test("C1 layout library keeps the raw example separate and the embed runs by itself", async ({
  page,
}) => {
  const failures = await offline(page);
  await page.goto(origin);
  await page
    .getByRole("link", { name: "Layout references", exact: true })
    .click();
  await expect(page).toHaveURL(origin + "/layouts/index.html");
  await expect(
    page.getByRole("list", { name: "Fixture cases" }).getByRole("listitem"),
  ).toHaveCount(8);
  await page.getByRole("link", { name: "Dygma Sonsei", exact: true }).click();
  await expect(key(page, "k56")).toHaveAccessibleName("1056");
  await layer(page).selectOption("1");
  await expect(key(page, "k56")).toHaveAccessibleName("1116");
  await page.getByRole("link", { name: "Sonsei build profile" }).click();
  await expect(key(page, "k56")).toHaveAccessibleName("Enter");

  await page.getByRole("link", { name: "Embed recipe", exact: true }).click();
  const source = await page.locator("pre code").textContent();
  const response = await page.request.get(origin + "/embed-example.html");
  expect(source).toBe(await response.text());
  const isolated = origin + "/copied.html";
  const requests: string[] = [];
  page.on("request", (request) =>
    requests.push(new URL(request.url()).pathname),
  );
  await page.route(isolated, (route) =>
    route.fulfill({ contentType: "text/html", body: source! }),
  );
  await page.goto(isolated);
  await expect(page.getByRole("navigation")).toHaveCount(0);
  const esc = page.getByRole("button", { name: "Esc", exact: true });
  await esc.focus();
  await page.keyboard.press("Enter");
  await expect(esc).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("status")).toHaveText("Selected: Esc");
  expect(requests).toContain("/lib/svg.js");
  expect(
    requests.filter(
      (path) => path !== "/copied.html" && !path.startsWith("/lib/"),
    ),
  ).toEqual([]);
  expect(failures).toEqual([]);
});

test.describe("C1 without JavaScript", () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 375, height: 760 } });

  test("all eight articles and native references remain directly navigable", async ({
    page,
  }) => {
    await page.goto(origin);
    const builds = await page
      .locator('main a[href^="boards/"]')
      .evaluateAll((links) => [
        ...new Set(links.map((link) => link.getAttribute("href"))),
      ]);
    expect(builds).toHaveLength(8);
    for (const path of builds) {
      await page.goto(`${origin}/${path}`);
      await expect(
        page.getByRole("heading", { name: "Draft specifications" }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Owner-provided details" }),
      ).toBeVisible();
      await noPageOverflow(page);
    }
    for (const [board, title, fixture] of [
      ["zoom65", "Zoom65 Standard", "zoom65-standard"],
      ["prophet", "Prophet WKL", "prophet-wkl"],
      ["sonsei", "Dygma Sonsei", "dygma-sonsei"],
    ]) {
      await page.goto(`${origin}/boards/${board}.html`);
      await expect(page.getByText(/requires JavaScript/)).toBeVisible();
      await page.getByRole("link", { name: `Layout case: ${title}` }).click();
      await expect(page).toHaveURL(`${origin}/layouts/${fixture}.html`);
      await expect(
        page.getByRole("link", { name: "Native layout JSON" }),
      ).toBeVisible();
      await noPageOverflow(page);
    }
    await expect(
      page.getByRole("link", { name: "Raw synthetic map" }),
    ).toBeVisible();
  });

  test("C2 format notes, inputs and source notices remain navigable", async ({
    page,
  }) => {
    const failures = await offline(page);
    await page.goto(origin + "/compare.html");
    await expect(
      page.getByRole("heading", { name: "Three 60% studies" }),
    ).toBeVisible();
    await expect(mode(page)).toBeHidden();
    await page
      .getByRole("link", { name: "Layout references", exact: true })
      .click();
    const format = page.getByRole("region", { name: "Format reference" });
    await expect(format).toContainText(
      "QMK board definitions supply switch geometry",
    );
    for (const [name, path, input] of [
      ["WT60-D ANSI", "wt60-ansi", "QMK board JSON"],
      ["WT60-D ISO", "wt60-iso", "Native layout JSON"],
      ["Eon75 ANSI", "eon75", "QMK board JSON"],
      ["fixed WT65-F ANSI", "wt65-f", "QMK board JSON"],
    ] as const) {
      await format.getByRole("link", { name, exact: true }).click();
      await expect(page).toHaveURL(`${origin}/layouts/${path}.html`);
      await expect(
        page.getByRole("link", { name: input, exact: true }),
      ).toBeVisible();
      await expect(page.getByText(/requires JavaScript/)).toBeVisible();
      await noPageOverflow(page);
      await page
        .getByRole("link", { name: "Layout references", exact: true })
        .click();
    }
    await format
      .getByRole("link", { name: "Layout provenance and licenses" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Source notices" }),
    ).toBeVisible();
    expect(failures).toEqual([]);
  });
});

for (const width of [375, 1280]) {
  test(`C2 compatible 60% drawings are independent at ${width}px`, async ({
    page,
  }) => {
    const failures = await offline(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto(origin + "/compare.html");
    const fjell = page.getByRole("region", { name: "Fjell keyboard diagram" });
    const salvation = page.getByRole("region", {
      name: "Salvation keyboard diagram",
    });
    const klippe = page.getByRole("region", {
      name: "Klippe T keyboard diagram",
    });
    const buttons = (area: typeof fjell) => area.getByRole("button");
    await expect(buttons(fjell)).toHaveCount(61);
    await expect(buttons(salvation)).toHaveCount(61);
    await expect(buttons(klippe)).toHaveCount(62);
    expect(
      await buttons(fjell).evaluateAll((keys) =>
        keys.map((key) => key.getAttribute("data-key-id")),
      ),
    ).toEqual(
      await buttons(salvation).evaluateAll((keys) =>
        keys.map((key) => key.getAttribute("data-key-id")),
      ),
    );
    const first = buttons(fjell).first();
    const otherFirst = buttons(salvation).first();
    await expect(first).toHaveAccessibleName("`");
    const paint = (target: typeof first) =>
      target
        .locator('[data-part="body"]')
        .evaluate((node) => getComputedStyle(node).fill);
    await mode(page).selectOption("light");
    expect(await paint(first)).not.toBe(await paint(otherFirst));
    const qFjell = fjell.getByRole("button", { name: "Q", exact: true });
    const fjellAlpha = await paint(qFjell);
    const salvationAlpha = await paint(
      salvation.getByRole("button", { name: "Q", exact: true }),
    );
    expect(fjellAlpha).not.toBe(salvationAlpha);
    await first.press("Enter");
    await expect(first).toHaveAttribute("aria-pressed", "true");
    await expect(otherFirst).toHaveAttribute("aria-pressed", "false");
    const q = salvation.getByRole("button", { name: "Q", exact: true });
    await q.click();
    await expect(q).toHaveAttribute("aria-pressed", "true");
    await mode(page).selectOption("dark");
    await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
    await expect(first).toHaveAttribute("aria-pressed", "true");
    await expect(q).toHaveAttribute("aria-pressed", "true");
    await expect(qFjell).toHaveAttribute("aria-pressed", "false");
    expect(await paint(qFjell)).toBe(fjellAlpha);

    const enter = klippe.getByRole("button", { name: "Enter", exact: true });
    if (width === 375) {
      await klippe.press("ArrowRight");
      expect(await klippe.evaluate((node) => node.scrollLeft)).toBeGreaterThan(
        0,
      );
      expect(await fjell.evaluate((node) => node.scrollLeft)).toBe(0);
    }
    await enter.scrollIntoViewIfNeeded();
    const box = (await enter.boundingBox())!;
    await page.mouse.click(box.x + box.width / 12, box.y + box.height / 4);
    await expect(enter).toHaveAttribute("aria-pressed", "true");
    await page.mouse.click(
      box.x + box.width / 12,
      box.y + (3 * box.height) / 4,
    );
    await expect(
      klippe.getByRole("button", { name: "#", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await noPageOverflow(page);
    expect(failures).toEqual([]);
  });

  test(`C2 named QMK build references and Jules host layer controls at ${width}px`, async ({
    page,
  }) => {
    const failures = await offline(page);
    await page.setViewportSize({ width, height: 900 });
    for (const [id, count, name] of [
      ["fjell", 61, "LAYOUT_60_ansi"],
      ["salvation", 61, "LAYOUT_60_ansi"],
      ["klippe-t", 62, "Native ISO"],
      ["hmkb75", 83, "LAYOUT_ansi"],
      ["jules", 67, "LAYOUT_65_ansi_blocker"],
    ] as const) {
      await page.goto(origin + `/boards/${id}.html`);
      await expect(region(page).getByRole("button")).toHaveCount(count);
      await expect(
        page.locator("figcaption").filter({ hasText: name }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Pending owner review" }),
      ).toBeVisible();
      await noPageOverflow(page);
      if (id === "hmkb75") {
        await expect(key(page, "m1-7")).toHaveText("");
        await expect(key(page, "m1-7")).toHaveAccessibleName("key m1-7");
      }
    }
    const controls = page.getByRole("group", { name: "Example layer" });
    const base = controls.getByRole("button", { name: "Base", exact: true });
    const navigation = controls.getByRole("button", {
      name: "Navigation",
      exact: true,
    });
    const reset = controls.getByRole("button", { name: "Reset to Base" });
    const q = key(page, "m1-1");
    await expect(q).toHaveAccessibleName("Q");
    await expect(base).toHaveAttribute("aria-pressed", "true");
    await q.press("Enter");
    await navigation.press("Space");
    await expect(navigation).toBeFocused();
    await expect(navigation).toHaveAttribute("aria-pressed", "true");
    await expect(base).toHaveAttribute("aria-pressed", "false");
    await expect(q).toHaveAccessibleName("Home");
    await expect(q).toHaveAttribute("aria-pressed", "true");
    await mode(page).selectOption("dark");
    await expect(navigation).toHaveAttribute("aria-pressed", "true");
    await expect(q).toHaveAttribute("aria-pressed", "true");
    await reset.press("Enter");
    await reset.press("Enter");
    await expect(reset).toBeFocused();
    await expect(base).toHaveAttribute("aria-pressed", "true");
    await expect(q).toHaveAccessibleName("Q");
    await navigation.click();
    await expect(selection(page)).toHaveText("Selected: Home (m1-1)");
    await expect(layer(page)).toHaveCount(0);
    expect(failures).toEqual([]);
  });
}

test("C2 rejects invalid QMK geometry and recovers; an unavailable Jules map leaves reference labels", async ({
  page,
}) => {
  const failures = await offline(page);
  await page.setViewportSize({ width: 375, height: 760 });
  const board = "**/assets/layouts/wt65-f.json";
  const map = "**/assets/keymaps/jules-example.json";
  await page.route(board, async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.layouts.LAYOUT_65_ansi_blocker.layout[0].w = 0;
    await route.fulfill({ json });
  });
  await page.goto(origin + "/boards/jules.html");
  await expect(
    page.getByRole("status").filter({ hasText: /Layout preview unavailable/ }),
  ).toContainText(
    "INVALID_SHAPE at /layouts/LAYOUT_65_ansi_blocker/layout/0/w",
  );
  await expect(region(page)).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "Draft specifications" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Layout case: WT65-F/ }),
  ).toBeVisible();
  await page.unroute(board);
  await page.route(map, (route) => route.abort());
  await page.reload();
  await expect(
    page.getByText("Example layers unavailable", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("group", { name: "Example layer" })).toBeHidden();
  await expect(region(page).getByRole("button")).toHaveCount(67);
  await expect(key(page, "m1-1")).toHaveAccessibleName("Q");
  await page.unroute(map);
  await page.reload();
  await expect(
    page.getByRole("group", { name: "Example layer" }),
  ).toBeVisible();
  await expect(
    page.getByText("Example layers unavailable", { exact: true }),
  ).toBeHidden();
  const nativeIso = "**/assets/layouts/wt60-iso.json";
  await page.route(nativeIso, (route) => route.abort());
  await page.goto(origin + "/compare.html");
  await expect(
    page.getByText(/Layout preview unavailable.*wt60-iso/),
  ).toBeVisible();
  const fjell = page.getByRole("region", { name: "Fjell keyboard diagram" });
  await expect(fjell.getByRole("button")).toHaveCount(61);
  await fjell.getByRole("button", { name: "Q", exact: true }).press("Enter");
  await expect(
    fjell.getByRole("button", { name: "Q", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.unroute(nativeIso);
  await page.reload();
  await expect(
    page
      .getByRole("region", { name: "Klippe T keyboard diagram" })
      .getByRole("button"),
  ).toHaveCount(62);
  await noPageOverflow(page);
  expect(failures).toEqual([]);
});
