import { expect, test } from "@playwright/test";

const productPath = "/productos/mochila-senda";

test("lays out the variants on desktop and opens detail by mouse and keyboard", async ({
  page,
}) => {
  await page.goto("/");
  const grid = page.getByRole("region", { name: "standard" });
  const cards = grid.getByRole("article");
  await expect(cards).toHaveCount(3);
  const first = await cards.nth(0).boundingBox();
  const second = await cards.nth(1).boundingBox();
  expect(second?.x).toBeGreaterThan(first!.x);
  expect(second?.y).toBe(first?.y);
  await expect(cards.first().getByRole("img")).toHaveJSProperty(
    "naturalWidth",
    724,
  );
  await cards
    .first()
    .getByRole("link", { name: "Mochila Senda" })
    .first()
    .click();
  await expect(page).toHaveURL(productPath);
  await expect(
    page.getByRole("heading", { level: 1, name: "Mochila Senda" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Volver al catálogo" }).click();
  await expect(
    page.getByRole("heading", { name: "Zircon Catalog Playground" }),
  ).toBeVisible();
  await page.keyboard.press("Tab");
  const photo = page
    .getByRole("region", { name: "basic" })
    .getByRole("link", { name: "Mochila Senda" })
    .first();
  await expect(photo).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page
      .getByRole("heading", { name: "Mochila Senda" })
      .first()
      .getByRole("link"),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(productPath);
  await page.reload();
  await expect(
    page.getByRole("heading", { level: 1, name: "Mochila Senda" }),
  ).toBeVisible();
});

test.describe("mobile touch", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("stacks cards and opens the detail from a tap on the title", async ({
    page,
  }) => {
    await page.goto("/");
    const cards = page
      .getByRole("region", { name: "standard" })
      .getByRole("article");
    await expect(cards).toHaveCount(3);
    const first = await cards.nth(0).boundingBox();
    const second = await cards.nth(1).boundingBox();
    expect(second?.y).toBeGreaterThan(first!.y);
    expect(second?.x).toBe(first?.x);
    await cards.first().getByRole("heading").getByRole("link").tap();
    await expect(page).toHaveURL(productPath);
    await expect(
      page.getByRole("heading", { level: 1, name: "Mochila Senda" }),
    ).toBeVisible();
  });
});
