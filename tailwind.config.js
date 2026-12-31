/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Bricolage Grotesque"', '"Hind Siliguri"', 'system-ui', 'sans-serif'],
        sans: ['"IBM Plex Sans"', '"Hind Siliguri"', 'system-ui', '-apple-system', 'sans-serif'],
        bangla: ['"Hind Siliguri"', '"IBM Plex Sans"', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        main: 'var(--color-main)',
        brand: 'var(--color-brand)',
        forest: '#0E473A',
        mint: '#D6FFE1',
        'mint-wash': '#EEF8F1',
        signal: '#D93829',
        ink: '#14221E',
        muted: '#5A6B65',
        paper: '#F7F9F8',
        rule: '#E2E8E5',
      },
    },
  },
  plugins: [],
};
