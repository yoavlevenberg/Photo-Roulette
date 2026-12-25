import plugin from "tailwindcss/plugin";

const color = (name) => `hsl(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      // nothing smaller than 15px: most people play on a phone
      fontSize: { sm: ["15px", "20px"] },
      colors: {
        felt: { DEFAULT: color("felt"), deep: color("felt-deep"), line: color("felt-line") },
        cream: { DEFAULT: color("cream"), soft: color("cream-soft") },
        paper: color("paper"),
        ink: { DEFAULT: color("ink"), soft: color("ink-soft") },
        red: color("red"),
        brass: color("brass"),
        coral: color("coral"),
      },
      fontFamily: {
        body: ["var(--font-body)"],
        display: ["var(--font-display)"],
      },
    },
  },
  plugins: [
    // a phone held sideways
    plugin(({ addVariant }) => addVariant("sideways", "@media (orientation: landscape) and (max-height: 500px)")),
  ],
};
