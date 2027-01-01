import type { ReactNode } from "react";

import { createPortal } from "react-dom";

/** Outside route transforms, directly above the shared navigation reservation. */
export function BottomAction({ children }: { children: ReactNode }) {
  return createPortal(<div className="bottom-action">{children}</div>, document.body);
}
