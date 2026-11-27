/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontSize: {
        base: ['20px', '1.5'],
      },
      minHeight: { tap: '56px' },
      minWidth: { tap: '56px' },
    },
  },
  plugins: [],
};
