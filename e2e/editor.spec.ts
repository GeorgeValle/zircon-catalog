import { expect, test, type Page } from "@playwright/test";

async function editor(page: Page) {
  await page.goto("/");
  await page.getByText("Administrar catálogo", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Nuevo producto" }),
  ).toBeEnabled();
}

async function simulate(page: Page, failure: string) {
  await page.getByText("Simular demoras y errores", { exact: true }).click();
  await page.getByLabel("Próxima operación").selectOption(failure);
}

test("creates, edits and deletes with a URL; previews the shared catalogue and detail", async ({
  page,
}) => {
  await editor(page);
  const opener = page.getByRole("button", { name: "Nuevo producto" });
  await opener.click();
  const form = page.getByRole("dialog", { name: "Nuevo producto" });
  await expect(form.getByLabel("Título")).toBeFocused();
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(form.getByLabel("Título")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await form.getByLabel("Título").fill("Taza de demo");
  await form.getByLabel("Importe").fill("12,50");
  await form.getByLabel("Moneda").selectOption("JPY");
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(form.getByLabel("Importe")).toHaveValue("12,50");
  await expect(form.getByLabel("Importe")).toBeFocused();
  await form.getByLabel("Importe").fill("0");
  await form.getByRole("radio", { name: "Usar una URL" }).check();
  await form.getByLabel("URL de la foto").fill("/catalog/camera.webp");
  await form.getByLabel("Texto alternativo").fill("Foto enlazada");
  await expect(form.getByRole("img", { name: "Foto enlazada" })).toBeVisible();
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(form).toHaveCount(0);
  await expect(opener).toBeFocused();
  const grid = page.getByRole("region", { name: "standard" });
  await expect(
    grid.getByRole("heading", { name: "Taza de demo" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Editar Taza de demo" }).click();
  const edit = page.getByRole("dialog", { name: "Editar producto" });
  await edit.getByLabel("Título").fill("Taza actualizada");
  await edit.getByRole("radio", { name: "Sin foto" }).check();
  await edit.getByRole("button", { name: "Guardar" }).click();
  const detailLink = grid
    .getByRole("heading", { name: "Taza actualizada" })
    .getByRole("link");
  const detailPath = (await detailLink.getAttribute("href"))!;
  await detailLink.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Taza actualizada" }),
  ).toBeVisible();
  await expect(page.getByText("Sin foto")).toBeVisible();
  await page.getByRole("link", { name: "Volver al catálogo" }).click();
  await page.getByText("Administrar catálogo", { exact: true }).click();
  const remove = page.getByRole("button", {
    name: "Eliminar Taza actualizada",
  });
  await remove.click();
  const confirm = page.getByRole("dialog", { name: "¿Eliminar producto?" });
  await expect(confirm.getByRole("button", { name: "Cancelar" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(remove).toBeFocused();
  await remove.click();
  await confirm.getByRole("button", { name: "Eliminar producto" }).click();
  await expect(remove).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Nuevo producto" }),
  ).toBeFocused();
  await page.evaluate((path) => {
    window.history.pushState(null, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, detailPath);
  await expect(
    page.getByRole("heading", { name: "Producto no encontrado" }),
  ).toBeVisible();
});

test("keeps the old photo after a rejected save and the uploaded photo after closing", async ({
  page,
}) => {
  await editor(page);
  await simulate(page, "save");
  await page.getByRole("button", { name: "Editar Mochila Senda" }).click();
  const form = page.getByRole("dialog", { name: "Editar producto" });
  await form.getByRole("radio", { name: "Seleccionar archivo" }).check();
  await form
    .locator('input[type="file"]')
    .setInputFiles("public/catalog/camera.webp");
  await form.getByLabel("Texto alternativo").fill("Foto nueva");
  const draft = form.getByRole("img", { name: "Foto nueva" });
  await expect(draft).toHaveJSProperty("naturalWidth", 724);
  const temporary = await draft.getAttribute("src");
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(form.getByRole("alert")).toContainText("rechazó el guardado");
  const grid = page.locator("section").filter({
    has: page.getByRole("heading", { name: "standard", exact: true }),
  });
  await expect(
    grid.locator('img[alt="Mochila de lona caqui con correas marrones"]'),
  ).toHaveCount(1);
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(form).toHaveCount(0);
  const confirmed = grid.getByRole("img", { name: "Foto nueva" });
  await expect(confirmed).toHaveJSProperty("naturalWidth", 724);
  expect(await confirmed.getAttribute("src")).not.toBe(temporary);
  await expect(
    page
      .locator("li")
      .filter({
        has: page.getByRole("button", { name: "Editar Mochila Senda" }),
      })
      .getByRole("img"),
  ).toHaveJSProperty("naturalWidth", 724);
  await grid
    .getByRole("heading", { name: "Mochila Senda" })
    .getByRole("link")
    .click();
  await expect(page.getByRole("img", { name: "Foto nueva" })).toHaveJSProperty(
    "naturalWidth",
    724,
  );
  await page.reload();
  await expect(
    page.getByRole("img", {
      name: "Mochila de lona caqui con correas marrones",
    }),
  ).toBeVisible();
});

test("reviews a lost create confirmation without creating again", async ({
  page,
}) => {
  await editor(page);
  await simulate(page, "lost-create");
  await page.getByRole("button", { name: "Nuevo producto" }).click();
  const form = page.getByRole("dialog", { name: "Nuevo producto" });
  await form.getByLabel("Título").fill("Alta sin respuesta");
  await form.getByLabel("Importe").fill("10");
  await form.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(form.getByRole("alert")).toContainText(
    "No se pudo confirmar el alta",
  );
  await expect(
    form.getByRole("button", { name: "Guardar", exact: true }),
  ).toBeDisabled();
  await form
    .getByRole("button", { name: "Actualizar y revisar lista" })
    .click();
  await expect(
    form.getByText("Alta sin respuesta", { exact: false }),
  ).toHaveCount(1);
  await expect(form.getByLabel("Título")).toHaveValue("Alta sin respuesta");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Descartar cambios" }).click();
  await expect(
    page
      .getByRole("region", { name: "standard" })
      .getByRole("heading", { name: "Alta sin respuesta" }),
  ).toHaveCount(1);
});

test("consults the current version before allowing an explicit conflict retry", async ({
  page,
}) => {
  await editor(page);
  await simulate(page, "conflict");
  await page.getByRole("button", { name: "Editar Mochila Senda" }).click();
  const form = page.getByRole("dialog", { name: "Editar producto" });
  await form.getByLabel("Descripción").fill("Mi borrador");
  await form.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(form.getByRole("alert")).toContainText("El producto cambió");
  await expect(
    form.getByRole("button", { name: "Guardar", exact: true }),
  ).toBeDisabled();
  await form.getByRole("button", { name: "Consultar versión vigente" }).click();
  await expect(
    form.getByText("Descripción actualizada en otra sesión simulada."),
  ).toBeVisible();
  await expect(form.getByLabel("Descripción")).toHaveValue("Mi borrador");
  await form
    .getByRole("button", { name: "Guardar sobre la versión vigente" })
    .click();
  await expect(form).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "standard" }).getByText("Mi borrador"),
  ).toBeVisible();
});

test("keeps the file on upload failure and accepts only one repeated submit", async ({
  page,
}) => {
  await editor(page);
  await simulate(page, "upload");
  await page.getByLabel("Demora al guardar").check();
  await page.getByRole("button", { name: "Nuevo producto" }).click();
  const form = page.getByRole("dialog", { name: "Nuevo producto" });
  await form.getByLabel("Título").fill("Carga reintentada");
  await form.getByLabel("Importe").fill("5");
  await form.getByRole("radio", { name: "Seleccionar archivo" }).check();
  await form
    .locator('input[type="file"]')
    .setInputFiles("public/catalog/camera.webp");
  await form.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    form.getByText("La demo interrumpió la carga. Podés reintentar."),
  ).toBeVisible();
  await expect(form.getByLabel("Título")).toHaveValue("Carga reintentada");
  await expect(form.getByText("camera.webp")).toBeVisible();
  await form.locator("form").evaluate((node) => {
    (node as HTMLFormElement).requestSubmit();
    (node as HTMLFormElement).requestSubmit();
  });
  await expect(form).toHaveCount(0);
  await expect(
    page
      .getByRole("region", { name: "standard" })
      .getByRole("heading", { name: "Carga reintentada" }),
  ).toHaveCount(1);
});

test.describe("mobile editor", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("fits the viewport, retains draft on Escape, and returns focus on discard", async ({
    page,
  }) => {
    await editor(page);
    const opener = page.getByRole("button", { name: "Nuevo producto" });
    await opener.tap();
    const form = page.getByRole("dialog", { name: "Nuevo producto" });
    await expect(form.getByLabel("Título")).toBeFocused();
    expect((await form.boundingBox())?.width).toBe(390);
    await page.keyboard.press("Tab");
    await expect(form.getByLabel("Descripción")).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await form.getByLabel("Título").fill("Borrador");
    await page.keyboard.press("Escape");
    const confirmation = page.getByRole("dialog", {
      name: "¿Descartar cambios?",
    });
    await expect(
      confirmation.getByRole("button", { name: "Cancelar" }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(form.getByLabel("Título")).toBeFocused();
    await expect(form.getByLabel("Título")).toHaveValue("Borrador");
    await page.keyboard.press("Escape");
    await confirmation
      .getByRole("button", { name: "Descartar cambios" })
      .click();
    await expect(form).toHaveCount(0);
    await expect(opener).toBeFocused();
  });
});
