import { Button, Skeleton } from "@zircon-labs/primitives";
import { useEffect, useRef, useState } from "react";
import type { CatalogProduct } from "../contracts.js";
import { formatCatalogPrice } from "../format-price.js";
import { Confirm } from "./Confirm.js";
import { ProductForm } from "./ProductForm.js";
import { request } from "./request.js";
import type {
  CatalogChange,
  CatalogEditorProps,
  PreparedProduct,
} from "./types.js";
import styles from "./editor.module.css";

export function CatalogEditor(props: CatalogEditorProps) {
  const {
    repository,
    prepareProduct,
    resolveImageSrc,
    locale,
    onChange,
    onListRefresh,
  } = props;
  const [products, setProducts] = useState<readonly CatalogProduct[]>();
  const [listError, setListError] = useState("");
  const [reload, setReload] = useState(0);
  const [form, setForm] = useState<{
    product?: CatalogProduct;
    prepared?: PreparedProduct;
  }>();
  const [deleting, setDeleting] = useState<{
    product: CatalogProduct;
    prepared?: PreparedProduct;
  }>();
  const [preparing, setPreparing] = useState(false);
  const [deleteReview, setDeleteReview] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const locked = useRef(false);
  const newButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    void request(() => repository.listProducts()).then((result) => {
      if (!active) return;
      if (result.ok) setProducts(result.value);
      else setListError(result.error.message ?? "No se pudo cargar la lista.");
    });
    return () => {
      active = false;
    };
  }, [repository, reload]);

  function closeForm() {
    setForm(undefined);
    requestAnimationFrame(() =>
      (opener.current?.isConnected
        ? opener.current
        : newButton.current
      )?.focus(),
    );
  }

  function applyChange(change: CatalogChange) {
    setProducts((previous) => {
      const list = previous ?? [];
      if (change.type === "deleted")
        return list.filter(({ id }) => id !== change.id);
      if (change.type === "created") return [...list, change.product];
      return list.map((item) =>
        item.id === change.product.id ? change.product : item,
      );
    });
    setNotice(
      change.type === "deleted" ? "Producto eliminado." : "Producto guardado.",
    );
    onChange?.(change);
  }

  function finishDelete(id: string) {
    setDeleting(undefined);
    applyChange({ type: "deleted", id });
    requestAnimationFrame(() => newButton.current?.focus());
  }

  async function openProduct(
    product: CatalogProduct,
    action: "edit" | "delete",
  ) {
    if (locked.current) return;
    setNotice("");
    setDeleteError("");
    setDeleteReview(false);
    let selected = {
      product,
      prepared: undefined as PreparedProduct | undefined,
    };
    if (prepareProduct) {
      locked.current = true;
      setPreparing(true);
      try {
        const result = await request(() => prepareProduct(product.id));
        if (!result.ok) {
          setNotice(
            result.error.message ??
              "No se pudo consultar el producto. Podés reintentar.",
          );
          return;
        }
        selected = { product: result.value.product, prepared: result.value };
      } finally {
        locked.current = false;
        setPreparing(false);
      }
    }
    if (action === "edit") setForm(selected);
    else setDeleting(selected);
  }

  async function remove(review = false) {
    if (!deleting || locked.current) return;
    locked.current = true;
    setBusy(true);
    setDeleteError("");
    const id = deleting.product.id;
    try {
      if (review) {
        const prepare = prepareProduct;
        const result = await request<NonNullable<typeof deleting>>(async () => {
          if (prepare) {
            const current = await prepare(id);
            return current.ok
              ? {
                  ok: true as const,
                  value: {
                    product: current.value.product,
                    prepared: current.value,
                  },
                }
              : current;
          }
          const current = await repository.getProduct(id);
          return current.ok
            ? { ok: true as const, value: { product: current.value } }
            : current;
        });
        if (result.ok) {
          setDeleting(result.value);
          setDeleteReview(false);
        } else if (result.error.code === "NOT_FOUND") finishDelete(id);
        else
          setDeleteError(
            "No se pudo comprobar el borrado. Reintentá la consulta.",
          );
        return;
      }
      const result = await request(
        () => deleting.prepared?.remove() ?? repository.deleteProduct(id),
      );
      if (result.ok || result.error.code === "NOT_FOUND") finishDelete(id);
      else if (
        result.error.code === "CONFLICT" ||
        result.error.code === "UNAVAILABLE"
      ) {
        setDeleteReview(true);
        setDeleteError(
          "Comprobá el estado del producto antes de volver a eliminarlo.",
        );
      } else
        setDeleteError(
          result.error.message ??
            "No se pudo eliminar el producto. Podés reintentar.",
        );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <div className={styles.editor}>
      <div className={styles.header}>
        <h2>Productos</h2>
        <Button
          ref={newButton}
          onClick={(event) => {
            opener.current = event.currentTarget;
            setForm({});
          }}
          disabled={!products || preparing}
        >
          Nuevo producto
        </Button>
      </div>
      {listError ? (
        <div role="alert">
          <p>{listError}</p>
          <Button
            variant="secondary"
            onClick={() => {
              setListError("");
              setReload((value) => value + 1);
            }}
          >
            Reintentar lista
          </Button>
        </div>
      ) : !products ? (
        <div role="status">
          Cargando productos…
          <Skeleton variant="block" fullWidth height={48} />
        </div>
      ) : products.length === 0 ? (
        <p>No hay productos. Creá el primero.</p>
      ) : (
        <ul className={styles.rows} role="list">
          {products.map((product) => (
            <li className={styles.row} key={product.id}>
              {product.image && (
                <img
                  className={styles.thumbnail}
                  src={resolveImageSrc?.(product.image) ?? product.image.src}
                  alt={product.image.alt}
                />
              )}
              <strong>{product.title}</strong>
              <span>{formatCatalogPrice(product.price, locale)}</span>
              <Button
                size="sm"
                variant="secondary"
                aria-label={`Editar ${product.title}`}
                onClick={(event) => {
                  opener.current = event.currentTarget;
                  void openProduct(product, "edit");
                }}
              >
                Editar
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Eliminar ${product.title}`}
                onClick={() => void openProduct(product, "delete")}
              >
                Eliminar
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div role="status">{preparing ? "Consultando producto…" : notice}</div>
      {form && (
        <ProductForm
          {...props}
          product={form.product}
          prepared={form.prepared}
          onClose={closeForm}
          onSaved={(change) => {
            applyChange(change);
            closeForm();
          }}
          onRefreshed={(refresh) => {
            setProducts(refresh);
            onListRefresh?.(refresh);
          }}
        />
      )}
      {deleting && (
        <Confirm
          title="¿Eliminar producto?"
          action="Eliminar producto"
          busy={busy}
          blocked={deleteReview}
          onCancel={() => setDeleting(undefined)}
          onConfirm={() => void remove()}
        >
          <p>Se eliminará «{deleting.product.title}» del catálogo.</p>
          {busy && (
            <p role="status">
              {deleteReview ? "Consultando producto…" : "Eliminando producto…"}
            </p>
          )}
          {deleteReview && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void remove(true)}
            >
              Comprobar estado
            </Button>
          )}
          {deleteError && (
            <p role="alert" className={styles.error}>
              {deleteError}
            </p>
          )}
        </Confirm>
      )}
    </div>
  );
}
