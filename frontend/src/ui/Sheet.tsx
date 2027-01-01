import type { ReactNode } from "react";

import { Modal } from "./Modal";
import { GhostButton } from "./Button";
import { CrossIcon } from "./icons";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  className?: string;
}

/** Shared accessible sheet; scrolling never competes with drag-to-dismiss. */
export function Sheet({ open, onClose, title, children, className }: SheetProps) {
  return (
    <Modal className={className} label={title ?? "Диалог"} open={open} variant="sheet" onClose={onClose}>
      <header className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-3">
        <h2 className="text-h2">{title}</h2>
        <GhostButton aria-label="Закрыть" onClick={onClose}><CrossIcon /></GhostButton>
      </header>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
    </Modal>
  );
}
