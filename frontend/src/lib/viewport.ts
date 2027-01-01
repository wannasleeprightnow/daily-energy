/** The visual viewport already excludes the keyboard; never subtract it again. */
export function usableViewportHeight(browser: number, telegram?: number, visual?: number, scale = 1): number {
  const candidates = [browser, telegram, Math.abs(scale - 1) < 0.05 ? visual : undefined]
    .filter((height): height is number => typeof height === "number" && Number.isFinite(height) && height > 0);

  return Math.min(...candidates);
}
