import { execFileSync } from "node:child_process";
import process from "node:process";
import { expect, test, type Page } from "@playwright/test";

const expo = new URL("http://127.0.0.1:4174/");
type Inventory = {
  topics: { id: string; title: string; description: string }[];
  pages: { route: string; title: string; testId: string }[];
};

// Each ready inventory entry must have a behavior check registered here by testId.
const readyChecks: Record<string, (page: Page) => Promise<void>> = {};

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
  for (const { route, title, testId } of pages) {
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
  expect(paths?.filter((path) => path.startsWith("expo/"))).toEqual([]);
});
