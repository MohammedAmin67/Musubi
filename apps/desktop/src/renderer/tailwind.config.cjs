const path = require("node:path");

/** Tokens mirror the Musubi website (styles/index.css + tailwind config), plus semantic warn/danger. */
module.exports = {
  content: [path.join(__dirname, "index.html"), path.join(__dirname, "src/**/*.{ts,tsx}")],
  theme: {
    extend: {
      colors: {
        bg: "rgb(var(--bg) / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
        fg: "rgb(var(--fg) / <alpha-value>)",
        muted: "rgb(var(--muted) / <alpha-value>)",
        accent: "rgb(var(--accent) / <alpha-value>)",
        warn: "rgb(var(--warn) / <alpha-value>)",
        danger: "rgb(var(--danger) / <alpha-value>)",
        line: "rgb(var(--line) / var(--line-a))"
      },
      fontFamily: {
        display: ['"Shippori Mincho B1"', '"Yu Mincho"', '"Hiragino Mincho ProN"', "Georgia", "serif"],
        sans: ['"Hanken Grotesk"', '"Segoe UI"', "system-ui", "sans-serif"]
      }
    }
  },
  plugins: []
};
