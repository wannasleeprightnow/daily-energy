import { useEffect } from "react";

import { usableViewportHeight } from "@/lib/viewport";

/** Publish geometry once; screens never subscribe to Telegram separately. */
export function useTelegramViewport() {
  useEffect(() => {
    const app = window.Telegram?.WebApp;
    const root = document.documentElement;
    const visual = window.visualViewport;
    const events = ["viewportChanged", "safeAreaChanged", "contentSafeAreaChanged"];
    const update = () => {
      const height = usableViewportHeight(window.innerHeight, app?.viewportStableHeight || app?.viewportHeight, visual?.height, visual?.scale);

      root.style.setProperty("--app-viewport-height", `${height}px`);
      root.style.setProperty("--app-viewport-top", `${visual && Math.abs(visual.scale - 1) < 0.05 ? visual.offsetTop : 0}px`);
      for (const edge of ["top", "bottom", "left", "right"] as const) {
        const system = app?.safeAreaInset?.[edge];
        const content = app?.contentSafeAreaInset?.[edge];

        if (system !== undefined) root.style.setProperty(`--app-system-${edge}`, `${system}px`);
        if (content !== undefined) root.style.setProperty(`--app-content-${edge}`, `${content}px`);
      }
    };

    update();
    events.forEach((event) => app?.onEvent?.(event, update));
    window.addEventListener("resize", update);
    visual?.addEventListener("resize", update);
    visual?.addEventListener("scroll", update);

    return () => {
      events.forEach((event) => app?.offEvent?.(event, update));
      window.removeEventListener("resize", update);
      visual?.removeEventListener("resize", update);
      visual?.removeEventListener("scroll", update);
      root.style.removeProperty("--app-viewport-height");
      root.style.removeProperty("--app-viewport-top");
      for (const edge of ["top", "bottom", "left", "right"]) {
        root.style.removeProperty(`--app-system-${edge}`);
        root.style.removeProperty(`--app-content-${edge}`);
      }
    };
  }, []);
}
