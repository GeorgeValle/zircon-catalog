import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "@zircon-labs/primitives";
import styles from "./editor.module.css";

export function Confirm({
  title,
  children,
  action,
  busy,
  blocked,
  onCancel,
  onConfirm,
}: {
  title: string;
  children: ReactNode;
  action: string;
  busy?: boolean;
  blocked?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    cancel.current?.focus();
    return () => {
      if (typeof dialog.close === "function") dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={styles.confirm}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!busy) onCancel();
      }}
    >
      <h3 id={id}>{title}</h3>
      {children}
      <div className={styles.actions}>
        <Button
          ref={cancel}
          variant="secondary"
          disabled={busy}
          onClick={onCancel}
        >
          Cancelar
        </Button>
        <Button variant="danger" disabled={busy || blocked} onClick={onConfirm}>
          {action}
        </Button>
      </div>
    </dialog>
  );
}
