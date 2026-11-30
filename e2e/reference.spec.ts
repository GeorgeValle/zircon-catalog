import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test as base, expect, type Page } from "@playwright/test";
import { createServer } from "vite";
import { startReferenceServer } from "../examples/reference-server/testing";

const api = "/api/catalog/products";
const draft = {
  title: "Taza original",
  description: "Morada",
  price: { amountMinor: 1234, currency: "ARS" },
};

const test = base.extend<{ reference: { url: string; apiUrl: string } }>({
  reference: async ({ browser }, provide) => {
    if (!browser.isConnected()) throw new Error("Chromium no está conectado.");
    const directory = await mkdtemp(join(tmpdir(), "zircon-reference-e2e-"));
    try {
      const backend = await startReferenceServer(directory);
      try {
        const vite = await createServer({
          mode: "reference",
          server: {
            host: "127.0.0.1",
            port: 0,
            proxy: {
              "/api/catalog": { target: backend.url, changeOrigin: false },
              "/media/catalog": { target: backend.url, changeOrigin: false },
            },
          },
        });
        try {
          await vite.listen();
          const address = vite.httpServer?.address();
          if (!address || typeof address === "string")
            throw new Error("Vite no inició.");
          await provide({
            url: `http://127.0.0.1:${address.port}`,
            apiUrl: backend.url,
          });
        } finally {
          await vite.close();
        }
      } finally {
        await backend.stop();
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  },
});

async function admin(page: Page, url: string) {
  await page.goto(url);
  await page.getByText("Administrar catálogo", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Nuevo producto" }),
  ).toBeEnabled();
}

async function newProduct(page: Page, title: string) {
  await page.getByRole("button", { name: "Nuevo producto" }).click();
  const form = page.getByRole("dialog", { name: "Nuevo producto" });
  await form.getByLabel("Título").fill(title);
  await form.getByLabel("Importe").fill("10,25");
  return form;
}

test("creates, displays, replaces and deletes a photo through the real server", async ({
  page,
  reference,
}) => {
  await admin(page, reference.url);
  const form = await newProduct(page, "Taza persistente");
  await form.getByRole("radio", { name: "Seleccionar archivo" }).check();
  await form
    .locator('input[type="file"]')
    .setInputFiles("public/catalog/camera.webp");
  await form.getByLabel("Texto alternativo").fill("Primera foto");
  await form.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(form).toHaveCount(0);
  const grid = page.getByRole("region", { name: "standard" });
  const first = grid.getByRole("img", { name: "Primera foto" });
  await expect(first).toHaveJSProperty("naturalWidth", 724);
  const firstSrc = await first.getAttribute("src");
  expect(firstSrc).toMatch(/^\/media\/catalog\//);
  const link = grid
    .getByRole("heading", { name: "Taza persistente" })
    .getByRole("link");
  const detail = (await link.getAttribute("href"))!;
  await link.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Taza persistente" }),
  ).toBeVisible();
  await expect(page.getByRole("img", { name: "Primera foto" })).toHaveAttribute(
    "src",
    firstSrc!,
  );

  await admin(page, reference.url);
  await page.getByRole("button", { name: "Editar Taza persistente" }).click();
  const edit = page.getByRole("dialog", { name: "Editar producto" });
  await edit.getByRole("radio", { name: "Seleccionar archivo" }).check();
  await edit
    .locator('input[type="file"]')
    .setInputFiles("public/catalog/backpack.webp");
  await edit.getByLabel("Texto alternativo").fill("Nueva foto");
  await edit.getByRole("button", { name: "Guardar", exact: true }).click();
  const replacement = grid.getByRole("img", { name: "Nueva foto" });
  await expect(replacement).toHaveJSProperty("naturalWidth", 724);
  const replacementSrc = (await replacement.getAttribute("src"))!;
  expect(replacementSrc).not.toBe(firstSrc);
  await page.goto(reference.url + detail);
  await expect(page.getByRole("img", { name: "Nueva foto" })).toHaveAttribute(
    "src",
    replacementSrc,
  );

  await admin(page, reference.url);
  await page.getByRole("button", { name: "Eliminar Taza persistente" }).click();
  await page
    .getByRole("dialog", { name: "¿Eliminar producto?" })
    .getByRole("button", { name: "Eliminar producto" })
    .click();
  await expect(grid.getByText("No hay productos.")).toBeVisible();
  await page.goto(reference.url + detail);
  await expect(
    page.getByRole("heading", { name: "Producto no encontrado" }),
  ).toBeVisible();
});

test("pins the edit and delete version despite a newer detail read", async ({
  page,
  context,
  request,
  reference,
}) => {
  const created = await request.post(reference.apiUrl + api, { data: draft });
  const endpoint = reference.apiUrl + created.headers().location;
  const product = await created.json();
  const tags: string[] = [];
  page.on("request", (sent) => {
    if (["PUT", "DELETE"].includes(sent.method()))
      tags.push(sent.headers()["if-match"]);
  });

  await admin(page, reference.url);
  await page.getByRole("button", { name: "Editar Taza original" }).click();
  const form = page.getByRole("dialog", { name: "Editar producto" });
  await expect(form.getByLabel("Descripción")).toHaveValue("Morada");
  await form.getByLabel("Descripción").fill("Mi borrador");
  const other = await request.put(endpoint, {
    headers: { "If-Match": created.headers().etag },
    data: { ...draft, description: "Versión externa" },
  });
  expect(other.status()).toBe(200);
  const samePageRead = await page.evaluate(async (modulePath) => {
    const { httpCatalog } = await import(modulePath);
    return httpCatalog.repository.getProduct(locationForProduct());
    function locationForProduct() {
      const card = document.querySelector<HTMLAnchorElement>("h3 a");
      return card?.pathname.split("/").at(-1);
    }
  }, "/src/playground-http.ts");
  expect(samePageRead).toMatchObject({
    ok: true,
    value: { description: "Versión externa" },
  });

  const detail = await context.newPage();
  await detail.goto(reference.url + "/productos/" + product.id);
  await expect(detail.getByText("Versión externa")).toBeVisible();
  await detail.close();
  await form.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(form.getByRole("alert")).toContainText("El producto cambió");
  expect(tags).toEqual([created.headers().etag]);
  await form.getByRole("button", { name: "Consultar versión vigente" }).click();
  await expect(form.getByText("Versión externa")).toBeVisible();
  await expect(form.getByLabel("Descripción")).toHaveValue("Mi borrador");
  expect(tags).toHaveLength(1);
  await form
    .getByRole("button", { name: "Guardar sobre la versión vigente" })
    .click();
  await expect(form).toHaveCount(0);
  expect(tags[1]).toBe(other.headers().etag);

  const deletion = page.getByRole("dialog", { name: "¿Eliminar producto?" });
  await page.getByRole("button", { name: "Eliminar Taza original" }).click();
  await expect(
    deletion.getByText("Se eliminará «Taza original» del catálogo."),
  ).toBeVisible();
  const editingResult = await request.get(endpoint);
  const renamed = await request.put(endpoint, {
    headers: { "If-Match": editingResult.headers().etag },
    data: { ...draft, title: "Taza renombrada" },
  });
  expect(renamed.ok()).toBeTruthy();
  await deletion.getByRole("button", { name: "Eliminar producto" }).click();
  expect(tags[2]).toBe(editingResult.headers().etag);
  await deletion.getByRole("button", { name: "Comprobar estado" }).click();
  await expect(
    deletion.getByText("Se eliminará «Taza renombrada» del catálogo."),
  ).toBeVisible();
  expect(tags).toHaveLength(3);
  await deletion.getByRole("button", { name: "Eliminar producto" }).click();
  await expect(deletion).toHaveCount(0);
  expect(tags[3]).toBe(renamed.headers().etag);
});

test("reconciles lost create and delete responses without replaying mutations", async ({
  page,
  reference,
}) => {
  let writes = 0;
  await page.route("**/api/catalog/products**", async (route) => {
    if (!["POST", "DELETE"].includes(route.request().method()))
      return route.continue();
    const committed = await route.fetch();
    expect(committed.ok()).toBeTruthy();
    writes += 1;
    await route.abort();
  });
  await admin(page, reference.url);
  const form = await newProduct(page, "Alta incierta");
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
  await expect(form.getByText(/Alta incierta ·/)).toBeVisible();
  expect(writes).toBe(1);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Descartar cambios" }).click();

  await page.getByRole("button", { name: "Eliminar Alta incierta" }).click();
  const deletion = page.getByRole("dialog", { name: "¿Eliminar producto?" });
  await deletion.getByRole("button", { name: "Eliminar producto" }).click();
  await deletion.getByRole("button", { name: "Comprobar estado" }).click();
  await expect(deletion).toHaveCount(0);
  await expect(
    page
      .getByRole("region", { name: "standard" })
      .getByText("No hay productos."),
  ).toBeVisible();
  expect(writes).toBe(2);
});

function deferredRead() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

for (const action of ["editar", "eliminar"] as const) {
  test(`replaces an unfinished catalog read after ${action} without restoring stale products`, async ({
    page,
    request,
    reference,
  }) => {
    const endpoint = reference.apiUrl + api;
    for (const title of ["Taza original", "Producto existente"]) {
      const created = await request.post(endpoint, {
        data: { ...draft, title },
      });
      expect(created.status()).toBe(201);
    }

    const stale = await request.get(endpoint);
    expect(stale.ok()).toBeTruthy();
    const staleProducts = await stale.json();
    const releaseStale = deferredRead();
    const releaseFresh = deferredRead();
    const initialReads = deferredRead();
    const freshRead = deferredRead();
    let count = 0;
    await page.route(`**${api}`, async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      const read = ++count;
      // StrictMode runs each mount effect twice, with the editor's effect
      // before the surrounding App's effect in each pass.
      if (read <= 4) {
        if (read % 2 === 1) return route.continue();
        if (read === 4) initialReads.resolve();
        await releaseStale.promise;
        return route.fulfill({
          json: staleProducts,
          headers: { "X-Test-Catalog-Read": String(read) },
        });
      }
      freshRead.resolve();
      await releaseFresh.promise;
      return route.continue();
    });

    try {
      await admin(page, reference.url);
      await initialReads.promise;
      const grid = page.getByRole("region", { name: "standard" });
      await expect(page.getByText("Cargando catálogo…")).toBeVisible();

      if (action === "editar") {
        await page
          .getByRole("button", { name: "Editar Taza original" })
          .click();
        const form = page.getByRole("dialog", { name: "Editar producto" });
        await form.getByLabel("Título").fill("Taza editada");
        await form
          .getByRole("button", { name: "Guardar", exact: true })
          .click();
        await expect(page.getByText("Producto guardado.")).toBeVisible();
      } else {
        await page
          .getByRole("button", { name: "Eliminar Taza original" })
          .click();
        const dialog = page.getByRole("dialog", {
          name: "¿Eliminar producto?",
        });
        await dialog.getByRole("button", { name: "Eliminar producto" }).click();
        await expect(page.getByText("Producto eliminado.")).toBeVisible();
      }

      await expect(page.getByText("Cargando catálogo…")).toBeVisible();
      await expect(grid).toHaveCount(0);
      await freshRead.promise;
      releaseFresh.resolve();
      const expected =
        action === "editar"
          ? ["Taza editada", "Producto existente"]
          : ["Producto existente"];
      const titles = grid.getByRole("heading", { level: 3 });
      await expect(titles).toHaveText(expected);

      const oldRead = page.waitForResponse(
        (response) =>
          response.url().endsWith(api) &&
          response.request().method() === "GET" &&
          response.headers()["x-test-catalog-read"] === "4",
      );
      releaseStale.resolve();
      await (await oldRead).finished();
      await page.evaluate(() => new Promise(requestAnimationFrame));
      await expect(titles).toHaveText(expected);
    } finally {
      releaseStale.resolve();
      releaseFresh.resolve();
    }
  });
}
