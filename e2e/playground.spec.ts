import { expect, test } from "@playwright/test";

test("opens the styled primitives playground", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Zircon Catalog Playground" }),
  ).toBeVisible();
  const card = page.getByLabel("Primitives smoke test");
  await expect(card.getByText("Ready")).toBeVisible();
  await expect(card).toHaveCSS("border-top-style", "solid");
  await expect(card).toHaveCSS("padding-top", "24px");
});
