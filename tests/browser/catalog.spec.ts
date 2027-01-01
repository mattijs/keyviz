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

  test("all eight articles and the first three references remain directly navigable", async ({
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
});
