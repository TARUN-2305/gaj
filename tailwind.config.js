/** @type {import('tailwindcss').Config} */
const token = (name) => `oklch(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      paper: token('paper'),
      surface: token('surface'),
      line: token('line'),
      ink: token('ink'),
      muted: token('muted'),
      accent: token('accent'),
      'on-accent': token('on-accent'),
      mark: token('mark'),
      alert: token('alert'),
      ok: token('ok'),
    },
    fontSize: {
      xs: ['12px', '1.4'],
      sm: ['14px', '1.45'],
      base: ['16px', '1.5'],
      lg: ['18px', '1.4'],
      xl: ['20px', '1.35'],
      '2xl': ['24px', '1.25'],
      '3xl': ['30px', '1.15'],
    },
    fontFamily: {
      body: ['Hind', '"Hind Mysuru"', 'system-ui', 'sans-serif'],
    },
    borderRadius: {
      none: '0',
      DEFAULT: '8px',
      lg: '12px',
      full: '9999px',
    },
    extend: {
      minHeight: { tap: '44px' },
      minWidth: { tap: '44px' },
    },
  },
  plugins: [],
};
