/** @type {import('tailwindcss').Config} */
const defaultTheme = require("tailwindcss/defaultTheme");

/**
 * MyCloud dizayn tizimi.
 * - Neytral ranglar: Tailwind `slate` (standart palitra saqlanadi — avval u butunlay almashtirilgan edi).
 * - `brand`: asosiy harakat rangi (logotipdagi to'q ko'k #214263 ohangida, ammo yorqinroq).
 * - `accent`: logotipdagi to'q sariq (#FF9933) — urg'u uchun, kam ishlatiladi.
 */
module.exports = {
  darkMode: "class",
  content: ["./src/**/*.{js,jsx,ts,tsx}", "./public/index.html"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", ...defaultTheme.fontFamily.sans],
      },
      colors: {
        brand: {
          50: "#eef4ff",
          100: "#dce7fe",
          200: "#bacffd",
          300: "#8db0fa",
          400: "#5b86f5",
          500: "#3366ee",
          600: "#2350d6",
          700: "#1d41ae",
          800: "#1e398a",
          900: "#1e336d",
          950: "#152044",
        },
        accent: {
          50: "#fff7ed",
          100: "#ffedd5",
          200: "#fed7aa",
          300: "#ffc078",
          400: "#ffa94d",
          500: "#ff9933",
          600: "#f07c12",
          700: "#c75f0c",
          800: "#9e4a12",
          900: "#803f12",
        },
        logo: "#214263",
      },
      boxShadow: {
        card: "0 1px 2px 0 rgb(15 23 42 / 0.04), 0 1px 3px 0 rgb(15 23 42 / 0.06)",
        pop: "0 12px 32px -8px rgb(15 23 42 / 0.18), 0 4px 8px -4px rgb(15 23 42 / 0.08)",
        focus: "0 0 0 4px rgb(51 102 238 / 0.15)",
      },
      borderRadius: {
        xl: "0.875rem",
        "2xl": "1.125rem",
      },
      keyframes: {
        "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } },
        "slide-up": {
          from: { opacity: 0, transform: "translateY(8px)" },
          to: { opacity: 1, transform: "translateY(0)" },
        },
        "scale-in": {
          from: { opacity: 0, transform: "scale(0.97)" },
          to: { opacity: 1, transform: "scale(1)" },
        },
      },
      animation: {
        "fade-in": "fade-in 150ms ease-out",
        "slide-up": "slide-up 200ms ease-out",
        "scale-in": "scale-in 150ms ease-out",
      },
    },
  },
  plugins: [],
};
