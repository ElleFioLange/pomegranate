import type { Config } from "tailwindcss";

export default {
  content: [
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        "baby-powder": "rgb(var(--baby-powder) / <alpha-value>)",
        "raisin-black": "rgb(var(--raisin-black) / <alpha-value>)",
        pomegranate: "rgb(var(--pomegranate) / <alpha-value>)",
        rind: "rgb(var(--rind) / <alpha-value>)",
        pith: "rgb(var(--pith) / <alpha-value>)",
        husk: "rgb(var(--husk) / <alpha-value>)",
        celadon: "rgb(var(--celadon) / <alpha-value>)",
        amaranth: "rgb(var(--amaranth) / <alpha-value>)",
        // ===========================================
        fg: "rgb(var(--fg) / <alpha-value>)",
        bg: "rgb(var(--bg) / <alpha-value>)",
        // ===========================================
        accent: {
          fg: "rgb(var(--accent-fg) / <alpha-value>)",
          bg: "rgb(var(--accent-bg) / <alpha-value>)",
        },
        // ===========================================
        green: "rgb(var(--green) / <alpha-value>)",
        red: "rgb(var(--red) / <alpha-value>)",
      },
      fontFamily: {
        cormorant: ["var(--cormorant)"],
        "cormorant-uni": ["var(--cormorant-unicase)"],
      },
      animation: {
        "fade-in": "fade-in 1s ease-in-out",
        "fade-out": "fade-out 1s ease-in-out",
      },
      keyframes: {
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "fade-out": {
          "0%": { opacity: "1" },
          "100%": { opacity: "0" },
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
