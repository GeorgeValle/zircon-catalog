import { Button, Input, RadioGroup } from "@zircon-labs/primitives";
import { Drawer } from "@zircon-labs/primitives/drawer";
import { FileUpload } from "@zircon-labs/primitives/file-upload";
import { Textarea } from "@zircon-labs/primitives/textarea";
import { useEffect, useId, useRef, useState } from "react";
import { isImageSource, parseProductDraft } from "../parse-product-draft.js";
import type {
  CatalogError,
  CatalogProduct,
  ProductDraft,
  StoredCatalogImage,
} from "../contracts.js";
import { formatCatalogPrice } from "../format-price.js";
import { editableAmount, parseAmount } from "./price.js";
import { request } from "./request.js";
import { Confirm } from "./Confirm.js";
import type {
  CatalogEditorProps,
  CatalogChange,
  PreparedProduct,
} from "./types.js";
import styles from "./editor.module.css";

type Recovery =
  | { kind: "create"; products?: readonly CatalogProduct[] }
  | { kind: "edit"; current?: CatalogProduct; prepared?: PreparedProduct };

type PhotoMode = "keep" | "link" | "file" | "remove";

export function ProductForm({
  product,
  repository,
  prepareProduct,
  prepared,
  imageUploader,
  currencyOptions,
  defaultCurrency,
  locale,
  resolveImageSrc,
  onSaved,
  onClose,
  onRefreshed,
}: CatalogEditorProps & {
  product?: CatalogProduct;
  prepared?: PreparedProduct;
  onSaved: (
    change: Extract<CatalogChange, { product: CatalogProduct }>,
  ) => void;
  onClose: () => void;
  onRefreshed: (products: readonly CatalogProduct[]) => void;
}) {
  const [title, setTitle] = useState(product?.title ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [currency, setCurrency] = useState(
    product?.price.currency ?? defaultCurrency,
  );
  const initialAmount = product ? editableAmount(product.price) : "";
  const [amount, setAmount] = useState(initialAmount);
  const initialMode = product?.image ? "keep" : "remove";
  const [mode, setMode] = useState<PhotoMode>(initialMode);
  const [src, setSrc] = useState("");
  const [alt, setAlt] = useState(product?.image?.alt ?? "");
  const [file, setFile] = useState<File>();
  const [filePreview, setFilePreview] = useState("");
  const [previewError, setPreviewError] = useState("");
  const uploaded = useRef<{ file: File; image: StoredCatalogImage } | null>(
    null,
  );
  const [error, setError] = useState<{
    message: string;
    field?: keyof ProductDraft;
  }>();
  const [recovery, setRecovery] = useState<Recovery>();
  const [discard, setDiscard] = useState(false);
  const [progress, setProgress] = useState("");
  const locked = useRef(false);
  const updateTarget = useRef(prepared);
  const titleInput = useRef<HTMLInputElement>(null);
  const descriptionInput = useRef<HTMLTextAreaElement>(null);
  const amountInput = useRef<HTMLInputElement>(null);
  const sourceInput = useRef<HTMLInputElement>(null);
  const imageGroup = useRef<HTMLFieldSetElement>(null);
  const formId = useId();
  const imageErrorId = useId();

  useEffect(() => {
    const frame = requestAnimationFrame(() => titleInput.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);

  const previewUrl = useRef("");
  useEffect(
    () => () => {
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    },
    [],
  );

  function selectFile(next?: File) {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = next ? URL.createObjectURL(next) : "";
    setFilePreview(previewUrl.current);
    setFile(next);
    uploaded.current = null;
  }

  const dirty =
    title !== (product?.title ?? "") ||
    description !== (product?.description ?? "") ||
    currency !== (product?.price.currency ?? defaultCurrency) ||
    amount !== initialAmount ||
    mode !== initialMode ||
    Boolean(file || src) ||
    alt !== (product?.image?.alt ?? "");
  const currencies = [...new Set([currency, ...currencyOptions])].sort();
  const image =
    mode === "keep" && product?.image
      ? { ...product.image, alt }
      : mode === "link"
        ? { kind: "linked" as const, src: src.trim(), alt }
        : undefined;
  const price = { currency, amountMinor: parseAmount(amount, currency) };
  const draft = { title, description, price, image };
  const previewSrc =
    mode === "file" && file
      ? filePreview
      : image && isImageSource(image.src)
        ? (resolveImageSrc?.(image) ?? image.src)
        : "";

  function close() {
    if (locked.current) return;
    if (dirty) setDiscard(true);
    else onClose();
  }

  function showError(message: string, field?: keyof ProductDraft) {
    setError({ message, field });
    if (!field) return;
    requestAnimationFrame(() => {
      const imageControl =
        sourceInput.current ??
        imageGroup.current?.querySelector<HTMLElement>("input:checked, button");
      const targets = {
        title: titleInput.current,
        description: descriptionInput.current,
        price: amountInput.current,
        image: imageControl,
      };
      targets[field]?.focus();
    });
  }

  function backendError(failure: CatalogError, fallback: string) {
    showError(failure.message ?? fallback, failure.field);
  }

  async function save(reviewed = false) {
    if (locked.current || (recovery && !reviewed)) return;
    const validated = parseProductDraft(draft);
    if (!validated.ok) {
      const field = validated.error.field;
      showError(
        field === "price"
          ? "Ingresá un importe válido para esta moneda, sin separadores de miles."
          : field === "image"
            ? "Ingresá una URL HTTP(S) o una ruta local válida."
            : "Ingresá un título.",
        field,
      );
      return;
    }
    if (mode === "file" && (!file || !imageUploader)) {
      showError("Seleccioná un archivo de imagen.", "image");
      return;
    }
    locked.current = true;
    if (reviewed && recovery?.kind === "edit" && recovery.prepared)
      updateTarget.current = recovery.prepared;
    setError(undefined);
    setRecovery(undefined);
    try {
      let input = validated.value;
      if (mode === "file" && file && imageUploader) {
        let stored =
          uploaded.current?.file === file ? uploaded.current.image : undefined;
        if (!stored) {
          setProgress("Subiendo foto…");
          const result = await request(() =>
            imageUploader.uploadImage({ file, fileName: file.name, alt }),
          );
          if (!result.ok) {
            backendError(
              result.error,
              "No se pudo subir la foto. Volvé a guardar para reintentar.",
            );
            return;
          }
          stored = result.value;
          uploaded.current = { file, image: stored };
        }
        const withPhoto = parseProductDraft({
          ...input,
          image: { ...stored, alt },
        });
        if (!withPhoto.ok) {
          showError(
            "El proveedor devolvió una referencia de imagen inválida. Elegí otra foto.",
            "image",
          );
          return;
        }
        input = withPhoto.value;
      }
      setProgress("Guardando producto…");
      const result = await request(() =>
        product
          ? (updateTarget.current?.update(input) ??
            repository.updateProduct(product.id, input))
          : repository.createProduct(input),
      );
      if (result.ok) {
        onSaved({
          type: product ? "updated" : "created",
          product: result.value,
        });
        return;
      }
      if (!product && result.error.code === "UNAVAILABLE") {
        setRecovery({ kind: "create" });
        showError(
          "No se pudo confirmar el alta. Actualizá la lista y revisá si el producto ya existe.",
        );
      } else if (product && result.error.code === "CONFLICT") {
        setRecovery({ kind: "edit" });
        showError(
          "El producto cambió. Consultá la versión vigente antes de volver a guardar.",
        );
      } else {
        backendError(
          result.error,
          "No se pudo guardar el producto. Podés reintentar.",
        );
      }
    } finally {
      locked.current = false;
      setProgress("");
    }
  }

  async function review() {
    if (!recovery || locked.current) return;
    locked.current = true;
    setProgress("Consultando productos…");
    try {
      if (recovery.kind === "create") {
        const result = await request(() => repository.listProducts());
        if (result.ok) {
          onRefreshed(result.value);
          setRecovery({ kind: "create", products: result.value });
          setError(undefined);
        } else
          backendError(
            result.error,
            "No se pudo actualizar la lista. Reintentá la consulta.",
          );
      } else if (product) {
        if (prepareProduct) {
          const result = await request(() => prepareProduct(product.id));
          if (result.ok) {
            setRecovery({
              kind: "edit",
              current: result.value.product,
              prepared: result.value,
            });
            setError(undefined);
          } else
            backendError(
              result.error,
              "No se pudo consultar la versión vigente.",
            );
          return;
        }
        const result = await request(() => repository.getProduct(product.id));
        if (result.ok) {
          setRecovery({ kind: "edit", current: result.value });
          setError(undefined);
        } else
          backendError(
            result.error,
            "No se pudo consultar la versión vigente.",
          );
      }
    } finally {
      locked.current = false;
      setProgress("");
    }
  }

  const busy = Boolean(progress);
  const photoOptions = [
    ...(product?.image
      ? [{ value: "keep", label: "Conservar foto actual" }]
      : []),
    { value: "link", label: "Usar una URL" },
    ...(imageUploader ? [{ value: "file", label: "Seleccionar archivo" }] : []),
    { value: "remove", label: "Sin foto" },
  ];

  return (
    <Drawer
      open
      title={product ? "Editar producto" : "Nuevo producto"}
      closeLabel="Cerrar formulario"
      onOpenChange={(open) => {
        if (!open) close();
      }}
      footer={
        <div className={styles.actions}>
          <Button variant="secondary" disabled={busy} onClick={close}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={busy || Boolean(recovery)}
          >
            Guardar
          </Button>
        </div>
      }
    >
      <form
        id={formId}
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <fieldset
          className={styles.fields}
          disabled={busy}
          aria-label="Datos del producto"
        >
          <Input
            ref={titleInput}
            label="Título"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            error={error?.field === "title" ? error.message : undefined}
          />
          <Textarea
            ref={descriptionInput}
            label="Descripción"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            error={error?.field === "description" ? error.message : undefined}
          />
          <div className={styles.price}>
            <Input
              ref={amountInput}
              label="Importe"
              inputMode="decimal"
              value={amount}
              hint="Usá coma o punto decimal, sin separadores de miles."
              onChange={(event) => setAmount(event.target.value)}
              error={error?.field === "price" ? error.message : undefined}
            />
            <label className={styles.currency}>
              Moneda
              <select
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
              >
                {currencies.map((code) => (
                  <option key={code}>{code}</option>
                ))}
              </select>
            </label>
          </div>
          <fieldset
            ref={imageGroup}
            className={styles.fields}
            aria-describedby={
              error?.field === "image" ? imageErrorId : undefined
            }
          >
            <legend>Foto</legend>
            <RadioGroup
              name={imageErrorId}
              aria-label="Origen de la foto"
              value={mode}
              options={photoOptions}
              onValueChange={(value) => {
                setMode(value as PhotoMode);
                if (value !== "file") {
                  selectFile();
                }
              }}
            />
            {mode === "link" && (
              <Input
                ref={sourceInput}
                label="URL de la foto"
                value={src}
                onChange={(event) => setSrc(event.target.value)}
                error={error?.field === "image" ? error.message : undefined}
              />
            )}
            {mode === "file" && (
              <FileUpload
                files={file ? [file] : []}
                onFilesChange={([next]) => {
                  selectFile(next);
                  setError(undefined);
                }}
                onRejectedFiles={() =>
                  showError("Elegí un archivo de imagen.", "image")
                }
                accept="image/*"
                ariaLabel="Archivo de imagen"
                dropLabel="Soltá una imagen"
                selectLabel="Elegir archivo"
                loadingLabel="Subiendo foto…"
                status={progress === "Subiendo foto…" ? "loading" : "idle"}
                disabled={busy}
                aria-describedby={
                  error?.field === "image" ? imageErrorId : undefined
                }
              />
            )}
            {mode !== "remove" && (
              <Input
                label="Texto alternativo"
                value={alt}
                onChange={(event) => setAlt(event.target.value)}
                hint="Dejalo vacío si la foto es decorativa."
              />
            )}
            {previewSrc && previewError !== previewSrc ? (
              <img
                className={styles.preview}
                src={previewSrc}
                alt={alt}
                onError={() => setPreviewError(previewSrc)}
              />
            ) : (
              <span>
                {previewSrc ? "No se pudo mostrar la foto." : "Sin foto"}
              </span>
            )}
            {error?.field === "image" && mode !== "link" && (
              <p id={imageErrorId} className={styles.error}>
                {error.message}
              </p>
            )}
          </fieldset>
        </fieldset>
        <div role="status">{progress}</div>
        {error && !error.field && (
          <p role="alert" className={styles.error}>
            {error.message}
          </p>
        )}
        {recovery && (
          <div className={styles.form}>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void review()}
            >
              {recovery.kind === "create"
                ? "Actualizar y revisar lista"
                : "Consultar versión vigente"}
            </Button>
            {recovery.kind === "create" && recovery.products && (
              <div>
                <p>
                  Revisá si el alta ya aparece en la lista. Si ya se creó, cerrá
                  el formulario.
                </p>
                <ul>
                  {recovery.products.map((item) => (
                    <li key={item.id}>
                      {item.title} · {formatCatalogPrice(item.price, locale)}
                    </li>
                  ))}
                </ul>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void save(true)}
                >
                  Confirmo que no se creó · Volver a crear
                </Button>
              </div>
            )}
            {recovery.kind === "edit" && recovery.current && (
              <div>
                <h3>Versión vigente</h3>
                <p>
                  {recovery.current.title} ·{" "}
                  {formatCatalogPrice(recovery.current.price, locale)}
                </p>
                <p>{recovery.current.description}</p>
                {recovery.current.image && (
                  <img
                    className={styles.preview}
                    src={
                      resolveImageSrc?.(recovery.current.image) ??
                      recovery.current.image.src
                    }
                    alt={recovery.current.image.alt}
                  />
                )}
                <Button
                  variant="danger"
                  disabled={busy}
                  onClick={() => void save(true)}
                >
                  Guardar sobre la versión vigente
                </Button>
              </div>
            )}
          </div>
        )}
      </form>
      {discard && (
        <Confirm
          title="¿Descartar cambios?"
          action="Descartar cambios"
          onCancel={() => setDiscard(false)}
          onConfirm={onClose}
        >
          <p>Los cambios del formulario se perderán.</p>
        </Confirm>
      )}
    </Drawer>
  );
}
