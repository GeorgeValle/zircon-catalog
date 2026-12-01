import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type {
  CatalogImageUploader,
  CatalogRepository,
  CatalogResult,
  ProductDraft,
} from "../contracts.js";
import { CatalogEditor } from "./index.js";

function ok<T>(value: T): CatalogResult<T> {
  return { ok: true, value };
}
function unavailable<T>(): CatalogResult<T> {
  return { ok: false, error: { code: "UNAVAILABLE" } };
}

beforeEach(() => {
  const original = window.HTMLDialogElement;
  Object.defineProperties(original.prototype, {
    showModal: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true;
      },
    },
    close: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false;
      },
    },
  });
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = vi.fn(() => "blob:temporary-preview");
      static revokeObjectURL = vi.fn();
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window.HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(window.HTMLDialogElement.prototype, "close");
});

const current = {
  id: "one",
  title: "Original",
  description: "Descripción",
  price: { amountMinor: 1500, currency: "ARS" },
  image: { kind: "linked" as const, src: "/old.webp", alt: "Foto original" },
};

function makeRepository(): CatalogRepository {
  return {
    listProducts: async () => ok([current]),
    getProduct: async () => ok(current),
    createProduct: async (draft) => ok({ ...draft, id: "new" }),
    updateProduct: async (id, draft) => ok({ ...draft, id }),
    deleteProduct: async () => ok(undefined),
  };
}

test("preserves the same confirmed assetId after update failure and revokes only the temporary preview", async () => {
  const repository = makeRepository();
  const update = vi
    .spyOn(repository, "updateProduct")
    .mockResolvedValueOnce(unavailable());
  const uploadImage = vi
    .fn<CatalogImageUploader["uploadImage"]>()
    .mockResolvedValue(
      ok({
        kind: "stored",
        assetId: "confirmed-asset",
        src: "/assets/confirmed-asset",
        alt: "Inicial",
      }),
    );
  const changed = vi.fn();
  render(
    <CatalogEditor
      repository={repository}
      imageUploader={{ uploadImage }}
      currencyOptions={["ARS"]}
      defaultCurrency="ARS"
      onChange={changed}
    />,
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Editar Original" }),
  );
  const form = within(screen.getByRole("dialog", { name: "Editar producto" }));
  fireEvent.click(form.getByRole("radio", { name: "Seleccionar archivo" }));
  const input = screen.getByRole("dialog").querySelector('input[type="file"]')!;
  fireEvent.change(input, {
    target: {
      files: [new File(["image"], "photo.png", { type: "image/png" })],
    },
  });
  fireEvent.click(form.getByRole("button", { name: "Guardar" }));
  await form.findByRole("alert");
  expect(changed).not.toHaveBeenCalled();
  expect(
    within(
      screen.getByText("Original", { exact: true }).closest("li")!,
    ).getByRole("img", { name: "Foto original" }),
  ).toHaveAttribute("src", "/old.webp");
  fireEvent.change(form.getByLabelText("Texto alternativo"), {
    target: { value: "Nuevo alt" },
  });
  fireEvent.click(form.getByRole("button", { name: "Guardar" }));
  await screen.findByText("Producto guardado.");
  expect(uploadImage).toHaveBeenCalledTimes(1);
  expect(update.mock.calls.map(([, draft]) => draft.image)).toEqual([
    {
      kind: "stored",
      assetId: "confirmed-asset",
      src: "/assets/confirmed-asset",
      alt: "Foto original",
    },
    {
      kind: "stored",
      assetId: "confirmed-asset",
      src: "/assets/confirmed-asset",
      alt: "Nuevo alt",
    },
  ]);
  expect(changed).toHaveBeenCalledTimes(1);
  expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith(
    "blob:temporary-preview",
  );
});

test("shows loading, a retryable list failure, and the empty state; retries a confirmed create rejection", async () => {
  const repository = makeRepository();
  vi.spyOn(repository, "listProducts")
    .mockResolvedValueOnce(unavailable())
    .mockResolvedValue(ok([]));
  const create = vi.spyOn(repository, "createProduct").mockResolvedValueOnce({
    ok: false,
    error: { code: "INVALID_INPUT" },
  });
  render(
    <CatalogEditor
      repository={repository}
      currencyOptions={["ARS"]}
      defaultCurrency="ARS"
    />,
  );
  expect(screen.getByText("Cargando productos…")).toBeVisible();
  fireEvent.click(
    await screen.findByRole("button", { name: "Reintentar lista" }),
  );
  await screen.findByText("No hay productos. Creá el primero.");
  fireEvent.click(screen.getByRole("button", { name: "Nuevo producto" }));
  const form = within(screen.getByRole("dialog"));
  fireEvent.change(form.getByLabelText("Título"), {
    target: { value: "Taza" },
  });
  fireEvent.change(form.getByLabelText("Importe"), { target: { value: "0" } });
  fireEvent.click(form.getByRole("button", { name: "Guardar" }));
  await form.findByRole("alert");
  fireEvent.click(form.getByRole("button", { name: "Guardar" }));
  await screen.findByText("Producto guardado.");
  expect(create).toHaveBeenCalledTimes(2);
  expect(create).toHaveBeenLastCalledWith({
    title: "Taza",
    description: "",
    price: { currency: "ARS", amountMinor: 0 },
  } satisfies ProductDraft);
});

test("reconciles a deletion when its response is lost and checking its state reports NOT_FOUND", async () => {
  const repository = makeRepository();
  const productIds = new Set([current.id]);
  const remove = vi
    .spyOn(repository, "deleteProduct")
    .mockImplementation(async (id) => {
      if (!productIds.delete(id)) {
        return { ok: false, error: { code: "NOT_FOUND" } };
      }
      throw new Error("Deletion response lost");
    });
  const read = vi
    .spyOn(repository, "getProduct")
    .mockImplementation(async (id) =>
      productIds.has(id)
        ? ok(current)
        : { ok: false, error: { code: "NOT_FOUND" } },
    );
  const changed = vi.fn();
  render(
    <CatalogEditor
      repository={repository}
      currencyOptions={["ARS"]}
      defaultCurrency="ARS"
      onChange={changed}
    />,
  );

  fireEvent.click(
    await screen.findByRole("button", { name: "Eliminar Original" }),
  );
  const dialog = within(
    screen.getByRole("dialog", { name: "¿Eliminar producto?" }),
  );
  const confirm = dialog.getByRole("button", { name: "Eliminar producto" });
  fireEvent.click(confirm);
  await dialog.findByRole("alert");

  expect(productIds.has(current.id)).toBe(false);
  expect(screen.getByRole("listitem")).toHaveTextContent(current.title);
  expect(changed).not.toHaveBeenCalled();

  expect(confirm).toBeDisabled();
  fireEvent.click(dialog.getByRole("button", { name: "Comprobar estado" }));
  await screen.findByText("Producto eliminado.");

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  expect(remove.mock.calls).toEqual([[current.id]]);
  expect(read.mock.calls).toEqual([[current.id]]);
  expect(changed).toHaveBeenCalledExactlyOnceWith({
    type: "deleted",
    id: current.id,
  });
});
