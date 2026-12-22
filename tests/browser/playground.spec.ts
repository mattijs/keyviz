import { expect, test } from "@playwright/test";

test("the built playground checks package privacy", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));

  const response = await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Keyviz playground" }),
  ).toBeVisible();

  const status = page.getByRole("status");
  await expect(status).toHaveText("Package privacy check pending.");
  await page.getByRole("button", { name: "Check package privacy" }).click();
  await expect(status).toHaveText("Keyviz is a private package.");
  expect(response?.ok()).toBe(true);
  expect(errors).toEqual([]);
});
