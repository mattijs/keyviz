import { execFileSync } from "node:child_process";
import compactExpected from "../fixtures/compact.native.json" with { type: "json" };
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
  const files = [...sources, "example.css"];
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
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(choice).toBeFocused();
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

const readyChecks: Record<string, (page: Page) => Promise<void>> = {
  compact: checkCompact,
  "split-space": checkKeymaps,
};

async function observeLocalOnly(page: Page) {
  const failures: string[] = [];
  await page.route(/.*/, (route) => {
    const url = new URL(route.request().url());
    if (
      url.origin === expo.origin ||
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

test("the built package also resolves in Node without the browser shell", () => {
  execFileSync(process.execPath, ["tests/consumer/native.mjs"]);
});

for (const [route, fixture] of [
  ["layouts/compact/", "compact.json"],
  ["keymaps/split-space/", "layout.json"],
] as const) {
  test(`Expo keeps ${route} source and navigation available when data fails to load`, async ({
    page,
  }) => {
    const data = new URL(route + fixture, expo).href;
    await page.route(data, (request) => request.fulfill({ status: 503 }));
    await page.goto(new URL(route + "index.html", expo).href);
    const error = page.getByRole("alert");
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
  expect(paths?.filter((path) => /^(expo|site|tests)\//.test(path))).toEqual(
    [],
  );
  expect(paths?.filter((path) => path.endsWith(".schema.json"))).toHaveLength(
    3,
  );
});
