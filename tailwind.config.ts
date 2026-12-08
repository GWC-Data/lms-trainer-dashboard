import type { Config } from "tailwindcss";

const TERRACOTTA_SCALE = {
  50: "#FDF3F0",
  100: "#FAE1D9",
  200: "#F4C4B5",
  300: "#ECA08A",
  400: "#E5977B",
  500: "#DE896A",
  600: "#DE896A",
  700: "#D47B5C",
  800: "#C86653",
  900: "#8C4438",
  950: "#3F1C16",
};

const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      // Typography and density tokens (px, scaled slightly down for compact SaaS density).
      fontSize: {
        "page-title": ["20px", { lineHeight: "26px", letterSpacing: "-0.015em", fontWeight: "600" }],
        "modal-title": ["16.5px", { lineHeight: "22px", fontWeight: "600" }],
        section: ["15px", { lineHeight: "20px", fontWeight: "600" }],
        label: ["12px", { lineHeight: "17px", fontWeight: "500" }],
        control: ["12.5px", { lineHeight: "18px" }],
        th: ["12px", { lineHeight: "16px", fontWeight: "500" }],
        helper: ["11.5px", { lineHeight: "16px" }],
      },
      height: { control: "34px", "control-sm": "30px" },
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
          ...TERRACOTTA_SCALE,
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
          DEFAULT: "#DE896A",
          ...TERRACOTTA_SCALE,
        },
        tn: {
          red: "#9E0718",
          yellow: "#FACC15",
          amber: "#F59E0B",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "6px",
        sm: "4px",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "Inter", "system-ui", "-apple-system", "sans-serif"],
        serif: ["var(--font-sans)", "Inter", "system-ui", "-apple-system", "sans-serif"],
        display: ["var(--font-sans)", "Inter", "system-ui", "-apple-system", "sans-serif"],
      },
      boxShadow: {
        glow: "0 0 20px rgb(222 137 106 / 0.3)",
        "glow-sm": "0 0 10px rgb(222 137 106 / 0.2)",
        card: "0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)",
      },
      keyframes: {
        fadeIn: {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        slideIn: {
          from: { opacity: "0", transform: "translateX(-12px)" },
          to: { opacity: "1", transform: "translateX(0)" },
        },
      },
      animation: {
        "fade-in": "fadeIn 0.3s ease-in-out",
        "slide-in": "slideIn 0.3s ease-out",
      },
    },
  },
  plugins: [],
};

export default config;
