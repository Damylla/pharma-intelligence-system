import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          '"SF Pro Display"',
          '"SF Pro Text"',
          '"Segoe UI"',
          "Roboto",
          "Helvetica",
          "Arial",
          "sans-serif",
        ],
        mono: [
          '"JetBrains Mono"',
          '"SF Mono"',
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "monospace",
        ],
      },
      colors: {
        canvas: "var(--bg-canvas)",
        rail: "var(--bg-rail)",
        sidebar: "var(--bg-sidebar)",
        surface: "var(--bg-surface)",
        "surface-subtle": "var(--bg-surface-subtle)",
        "surface-elevated": "var(--bg-surface-elevated)",
        titanium: "var(--bg-titanium)",
        ink: "var(--text-primary)",
        "ink-secondary": "var(--text-secondary)",
        "ink-tertiary": "var(--text-tertiary)",
        hairline: "var(--border-hairline)",
        "hairline-strong": "var(--border-strong)",
        brand: {
          DEFAULT: "var(--brand-primary)",
          hover: "var(--brand-primary-hover)",
          mist: "var(--brand-mist)",
          "mist-strong": "var(--brand-mist-strong)",
          ink: "var(--brand-ink)",
        },
        glacier: {
          DEFAULT: "var(--glacier-primary)",
          mist: "var(--glacier-mist)",
          ink: "var(--glacier-ink)",
        },
        semantic: {
          positive: "var(--semantic-positive)",
          "positive-bg": "var(--semantic-positive-bg)",
          warning: "var(--semantic-warning)",
          "warning-bg": "var(--semantic-warning-bg)",
          danger: "var(--semantic-danger)",
          "danger-bg": "var(--semantic-danger-bg)",
          info: "var(--semantic-info)",
          "info-bg": "var(--semantic-info-bg)",
        },
      },
      borderRadius: {
        xl: "12px",
        "2xl": "16px",
        "3xl": "20px",
      },
      boxShadow: {
        card: "var(--shadow-card)",
        "card-hover": "var(--shadow-card-hover)",
        elevated: "var(--shadow-elevated)",
      },
      transitionTimingFunction: {
        apple: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};

export default config;
