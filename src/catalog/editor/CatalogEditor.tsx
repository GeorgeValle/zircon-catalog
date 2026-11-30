import { Button, Skeleton } from "@zircon-labs/primitives";
import { useEffect, useRef, useState } from "react";
import type { CatalogProduct } from "../contracts";
import { formatCatalogPrice } from "../format-price";
import { Confirm } from "./Confirm";
import { ProductForm } from "./ProductForm";
import { request } from "./request";
import type { CatalogChange, CatalogEditorProps } from "./types";
import styles from "./editor.module.css";

export function CatalogEditor(props: CatalogEditorProps) {
  const { repository, resolveImageSrc, locale, onChange, onListRefresh } =
    props;
  const [products, setProducts] = useState<readonly CatalogProduct[]>();
  const [listError, setListError] = useState("");
  const [reload, setReload] = useState(0);
  const [form, setForm] = useState<{ product?: CatalogProduct }>();
  const [deleting, setDeleting] = useState<CatalogProduct>();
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

  async function remove() {
    if (!deleting || locked.current) return;
    locked.current = true;
    setBusy(true);
    setDeleteError("");
    try {
      const result = await request(() => repository.deleteProduct(deleting.id));
      if (!result.ok && result.error.code !== "NOT_FOUND") {
        setDeleteError(
          result.error.message ??
            "No se pudo eliminar el producto. Podés reintentar.",
        );
        return;
      }
      setDeleting(undefined);
      applyChange({ type: "deleted", id: deleting.id });
      requestAnimationFrame(() => newButton.current?.focus());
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
          disabled={!products}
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
                  setForm({ product });
                }}
              >
                Editar
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Eliminar ${product.title}`}
                onClick={() => {
                  setDeleteError("");
                  setDeleting(product);
                }}
              >
                Eliminar
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div role="status">{notice}</div>
      {form && (
        <ProductForm
          {...props}
          product={form.product}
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
          onCancel={() => setDeleting(undefined)}
          onConfirm={() => void remove()}
        >
          <p>Se eliminará «{deleting.title}» del catálogo.</p>
          {busy && <p role="status">Eliminando producto…</p>}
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
