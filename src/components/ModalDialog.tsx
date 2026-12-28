import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}

/**
 * Accessible modal dialog powered by native <dialog> + showModal() + closedby="any"
 * with backdrop light-dismiss fallback for browsers without closedBy support (Safari).
 */
export function ModalDialog({ open, onClose, title, description, children }: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;

    if (open) {
      if (!el.open && typeof el.showModal === "function") {
        el.showModal();
      } else if (!el.open) {
        // Fallback for test environments (jsdom) without native showModal()
        el.setAttribute("open", "");
      }
    } else if (el.open) {
      if (typeof el.close === "function") {
        el.close();
      } else {
        el.removeAttribute("open");
      }
    }
  }, [open]);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;

    const handleClose = () => onClose();
    el.addEventListener("close", handleClose);

    // Fallback light-dismiss when browser does not support <dialog closedby="any">
    const supportsClosedBy =
      typeof HTMLDialogElement !== "undefined" && "closedBy" in HTMLDialogElement.prototype;

    const handleBackdropClick = (event: MouseEvent) => {
      if (supportsClosedBy || event.target !== el) return;
      const rect = el.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) {
        if (typeof el.close === "function") {
          el.close();
        } else {
          onClose();
        }
      }
    };

    el.addEventListener("click", handleBackdropClick);
    return () => {
      el.removeEventListener("close", handleClose);
      el.removeEventListener("click", handleBackdropClick);
    };
  }, [onClose]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      className="mvp-dialog"
    >
      <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
        <div>
          <h2 id={titleId} className="text-base font-bold text-[var(--text)]">
            {title}
          </h2>
          {description && <p className="mt-1 text-xs text-[var(--text-muted)]">{description}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="關閉視窗"
          className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="px-5 py-4">{children}</div>
    </dialog>
  );
}
