import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      // Typography and density tokens (px, so they do not depend on the root size). No colour tokens here.
      fontSize: {
        "page-title": ["28px", { lineHeight: "36px", letterSpacing: "-0.015em", fontWeight: "700" }],
        "modal-title": ["18px", { lineHeight: "26px", fontWeight: "600" }],
        section: ["17px", { lineHeight: "24px", fontWeight: "600" }],
        label: ["13px", { lineHeight: "18px", fontWeight: "500" }],
        control: ["13px", { lineHeight: "20px" }],
        th: ["15px", { lineHeight: "22px", fontWeight: "600" }],
        helper: ["12px", { lineHeight: "16px" }],
      },
      height: { control: "36px", "control-sm": "32px" },
      minHeight: { row: "44px" },

      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        brand: {
          50: "#FFF5F2",
          100: "#FFE8E2",
          200: "#FFD0C4",
          300: "#FFA894",
          400: "#FF7D5F",
          500: "#FF6B4A",
          600: "#ED4A24",
          700: "#C83411",
          800: "#A52D12",
          900: "#882A14",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
