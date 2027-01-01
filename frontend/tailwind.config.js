import { colors, radii, type, fontFaces } from "./src/design/tokens.ts";

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors,
      fontFamily: {
        firs: fontFaces.family.split(",").map((font) => font.trim()),
      },
      fontSize: Object.fromEntries(Object.entries(type).map(([name, value]) => [name, [`${value.fontSize}px`, { lineHeight: `${value.lineHeight}px`, fontWeight: String(value.fontWeight) }]])),
      borderRadius: Object.fromEntries(Object.entries(radii).map(([name, value]) => [name, `${value}px`])),
      maxWidth: {
        app: "430px",
      },
    },
  },
  plugins: [],
};
