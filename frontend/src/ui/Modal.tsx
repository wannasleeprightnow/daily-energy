import type { ReactNode } from "react";

import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m } from "framer-motion";
import clsx from "clsx";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
  variant?: "fullscreen" | "sheet";
  className?: string;
}

const focusable = "button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex]:not([tabindex='-1'])";

/** Portalled outside animated routes so fixed geometry stays viewport-relative. */
export function Modal({ open, ...props }: ModalProps) {
  return createPortal(
    <AnimatePresence>{open && <ModalPanel key="modal" {...props} />}</AnimatePresence>,
    document.body,
  );
}

function ModalPanel({ onClose, label, children, variant = "fullscreen", className }: Omit<ModalProps, "open">) {
  const panel = useRef<HTMLDivElement>(null);

  // This component survives the exit animation: the background stays inert
  // until the panel has actually disappeared.
  useLayoutEffect(() => {
    const invoker = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const app = document.getElementById("root");
    const wasInert = app?.inert ?? false;
    const scrollY = window.scrollY;
    const body = document.body;
    const previous = { position: body.style.position, top: body.style.top, width: body.style.width, overflow: body.style.overflow };

    panel.current?.focus({ preventScroll: true });
    if (app) app.inert = true;
    Object.assign(body.style, { position: "fixed", top: `-${scrollY}px`, width: "100%", overflow: "hidden" });
    const revealInput = () => {
      const active = document.activeElement;

      if (active instanceof HTMLElement && panel.current?.contains(active) && active.matches("input,textarea,select")) {
        active.scrollIntoView({ block: "nearest", behavior: "instant" });
      }
    };

    window.visualViewport?.addEventListener("resize", revealInput);

    return () => {
      window.visualViewport?.removeEventListener("resize", revealInput);
      if (app) app.inert = wasInert;
      Object.assign(body.style, previous);
      window.scrollTo({ top: scrollY, behavior: "instant" });
      if (invoker?.isConnected) invoker.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div className={clsx("modal-viewport", variant === "sheet" && "items-end")}>
      {variant === "sheet" && <button aria-label="Закрыть окно" className="absolute inset-0 bg-black/60" tabIndex={-1} type="button" onClick={onClose} />}
      <m.div
        ref={panel}
        animate={{ opacity: 1 }}
        aria-label={label}
        aria-modal="true"
        className={clsx(
          "relative flex w-full max-w-app min-w-0 flex-col overflow-hidden bg-bg text-on",
          variant === "fullscreen" ? "modal-fullscreen h-full" : "safe-bottom max-h-[90%] rounded-t-card",
          className,
        )}
        exit={{ opacity: 0 }}
        initial={{ opacity: 0 }}
        role="dialog"
        tabIndex={-1}
        transition={{ duration: 0.16 }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
          if (event.key !== "Tab") return;
          const items = [...(panel.current?.querySelectorAll<HTMLElement>(focusable) ?? [])].filter((element) => element.getClientRects().length > 0);
          const first = items[0];
          const last = items.at(-1);

          if (!first) { event.preventDefault(); panel.current?.focus(); }
          else if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
            event.preventDefault(); last?.focus();
          } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panel.current)) {
            event.preventDefault(); first.focus();
          }
        }}
      >
        {children}
      </m.div>
    </div>
  );
}
