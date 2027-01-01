/**
 * Design tokens extracted from the "Daily Energy — Copy" Figma file.
 * These are the single source of truth for colours, radii, spacing and
 * typography used across the app. Prefer these over ad-hoc values.
 */

export const colors = {
  bg: "#212121",
  surface: "#303030",
  surface2: "#4a4a4a",
  card: "#272727",
  field: "#161616",
  accent: "#f08629",
  "accent-soft": "#f0a15c",
  "on-accent": "#181818",
  on: "#ffffff",
  muted: "#b5b5b5",
  success: "#7cc782",
  danger: "#ff767b",
  black: "#000000",
} as const;

export const radii = {
  card: 15,
  pill: 20,
  input: 15,
} as const;

export const spacing = {
  screenX: 20, // horizontal inset for screens
  screenTop: 24,
} as const;

export const type = {
  h1: { fontSize: 28, lineHeight: 34, fontWeight: 500 },
  h2: { fontSize: 22, lineHeight: 28, fontWeight: 500 },
  h3: { fontSize: 24, lineHeight: 32, fontWeight: 500 },
  body: { fontSize: 17, lineHeight: 25, fontWeight: 400 },
  bodySm: { fontSize: 16, lineHeight: 24, fontWeight: 400 },
  caption: { fontSize: 14, lineHeight: 20, fontWeight: 400 },
} as const;

export const fontFaces = {
  family: "'TT Firs Neue Trial Var', 'TT Firs Neue', Arial, sans-serif",
} as const;

/** Frame size in Figma — used to scale relative sizes on larger viewports. */
export const canvas = {
  width: 393,
  height: 852,
} as const;
