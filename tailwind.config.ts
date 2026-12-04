import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";
// Design System SUBIDO: fonte Geist, cores da sidebar (eyebrow, icon, meta), raios do DS.
import dsPreset from "./src/styles/ds/tailwind.preset.cjs";

export default {
  presets: [dsPreset],
  darkMode: ["class", "[data-theme='dark']"],
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],
  theme: {
    container: { center: true, padding: "2rem", screens: { "2xl": "1400px" } },
    extend: {
      fontFamily: {
        sans: ["'Geist'", "system-ui", "-apple-system", "sans-serif"],
        mono: ["'Geist Mono'", "ui-monospace", "monospace"],
        display: ["'Geist'", "system-ui", "sans-serif"],
      },
      colors: {
        border:      "hsl(var(--border))",
        input:       "hsl(var(--input))",
        ring:        "hsl(var(--ring))",
        background:  "hsl(var(--background))",
        foreground:  "hsl(var(--foreground))",
        primary:     { DEFAULT: "hsl(var(--primary))", foreground: "hsl(var(--primary-foreground))" },
        secondary:   { DEFAULT: "hsl(var(--secondary))", foreground: "hsl(var(--secondary-foreground))" },
        destructive: { DEFAULT: "hsl(var(--destructive))", foreground: "hsl(var(--destructive-foreground))" },
        success:     { DEFAULT: "hsl(var(--success))", foreground: "hsl(var(--success-foreground))" },
        warning:     { DEFAULT: "hsl(var(--warning))", foreground: "hsl(var(--warning-foreground))" },
        muted:       { DEFAULT: "hsl(var(--muted))", foreground: "hsl(var(--muted-foreground))" },
        popover:     { DEFAULT: "hsl(var(--popover))", foreground: "hsl(var(--popover-foreground))" },
        card:        { DEFAULT: "hsl(var(--card))", foreground: "hsl(var(--card-foreground))" },
        sidebar: {
          DEFAULT:             "hsl(var(--sidebar-background))",
          foreground:          "hsl(var(--sidebar-foreground))",
          primary:             "hsl(var(--sidebar-primary))",
          "primary-foreground":"hsl(var(--sidebar-primary-foreground))",
          accent:              "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border:              "hsl(var(--sidebar-border))",
          ring:                "hsl(var(--sidebar-ring))",
        },
        accent: {
          DEFAULT:    "hsl(var(--accent-primary))",
          hover:      "hsl(var(--accent-primary-hover))",
          light:      "hsl(var(--accent-primary-light))",
          foreground: "hsl(var(--accent-foreground))",
        },
        // Tokens VIA diretos (para usar como bg-via-navy, text-via-navy etc)
        via: {
          navy:      "#0A1F3B",
          "navy-deep":"#02162A",
          blue:      "#1E3A5F",
          white:     "#FFFFFF",
          gray: {
            50:  "#F7F8FA", 100: "#F0F2F5", 200: "#E4E7EC",
            300: "#D0D5DD", 400: "#98A2B3", 500: "#667085",
            600: "#475467", 700: "#344054", 800: "#1D2939", 900: "#101828",
          },
          coral:   "#B85C5C",
          // Fundo para texto branco: coral puro dá 3.7:1 (reprova WCAG AA);
          // o deep dá 5.9:1. Mesmo valor de --via-coral-deep no index.css.
          "coral-deep": "#A14848",
          // Mesmo valor de --via-success no index.css: 5.3:1 com branco.
          // O anterior (#1F8A5B) dava 4.3:1 e reprovava no axe.
          success: "#187A4F",
          danger:  "#B83A3A",
        },
      },
      borderRadius: {
        lg:   "var(--radius)",
        md:   "calc(var(--radius) - 2px)",
        sm:   "calc(var(--radius) - 4px)",
        "2xl":"var(--via-radius-2xl)",
        pill: "var(--via-radius-pill)",
      },
      boxShadow: {
        "via-xs":    "var(--via-shadow-xs)",
        "via-sm":    "var(--via-shadow-sm)",
        "via-md":    "var(--via-shadow-md)",
        "via-lg":    "var(--via-shadow-lg)",
        "via-xl":    "var(--via-shadow-xl)",
        "via-focus": "var(--via-shadow-focus)",
        "elevation-1": "0 1px 2px rgba(10,31,59,0.04)",
        "elevation-2": "0 2px 8px rgba(10,31,59,0.05)",
        "elevation-3": "0 4px 16px rgba(10,31,59,0.07)",
        "elevation-4": "0 8px 32px rgba(10,31,59,0.09)",
        "elevation-5": "0 16px 48px rgba(10,31,59,0.12)",
      },
      keyframes: {
        "accordion-down": { from: { height: "0" }, to: { height: "var(--radix-accordion-content-height)" } },
        "accordion-up":   { from: { height: "var(--radix-accordion-content-height)" }, to: { height: "0" } },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up":   "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [tailwindcssAnimate],
} satisfies Config;
