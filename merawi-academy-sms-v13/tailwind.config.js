/** @type {import('tailwindcss').Config} */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const shades = (color, list) => Object.fromEntries(list.map((s) => [s, v(`${color}-${s}`)]));

// Colours used by the app are CSS variables (see src/index.css) so that dark mode can swap them.
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        slate: shades('slate', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]),
        teal: shades('teal', [50, 100, 200, 700, 800]),
        cyan: shades('cyan', [50, 100, 200, 700, 800]),
        sky: shades('sky', [50, 100, 200, 700, 800]),
        emerald: shades('emerald', [50, 100, 200, 700, 800]),
        amber: shades('amber', [50, 100, 200, 700, 800]),
        rose: shades('rose', [50, 100, 200, 700, 800]),
      },
      // only backgrounds: "text-white" on coloured buttons must stay white
      backgroundColor: { white: v('surface') },
    },
  },
  plugins: [],
};
