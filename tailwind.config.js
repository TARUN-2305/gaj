/** @type {import('tailwindcss').Config} */
const token = (name) => `oklch(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    // Only the system's colours exist. See DESIGN.md.
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      paper: token('paper'),
      surface: token('surface'),
      line: token('line'),
      ink: token('ink'),
      muted: token('muted'),
      tape: token('tape'),
      'tape-ink': token('tape-ink'),
      mark: token('mark'),
      alert: token('alert'),
      ok: token('ok'),
    },
    // 1.25 scale from a 20px base. Nothing smaller than 20px exists.
    fontSize: {
      xs: ['20px', '1.5'],
      sm: ['20px', '1.5'],
      base: ['20px', '1.5'],
      lg: ['25px', '1.35'],
      xl: ['31px', '1.25'],
      '2xl': ['39px', '1.15'],
      '3xl': ['49px', '1.05'],
      '4xl': ['61px', '1'],
    },
    fontFamily: {
      display: ['"Baloo 2"', '"Baloo Tamma 2"', 'sans-serif'],
      body: ['Hind', '"Hind Mysuru"', 'sans-serif'],
    },
    borderRadius: {
      none: '0',
      DEFAULT: '10px',
      lg: '10px',
      xl: '18px',
      full: '9999px',
    },
    extend: {
      minHeight: { tap: '56px' },
      minWidth: { tap: '56px' },
    },
  },
  plugins: [],
};
