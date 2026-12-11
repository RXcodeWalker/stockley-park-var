/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        mono: ['"JetBrains Mono"', '"Fira Code"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Barlow Condensed"', '"Inter"', 'system-ui', 'sans-serif'],
      },
      colors: {
        vor: {
          bg: '#06080d',
          panel: '#0d121c',
          elevated: '#141c2b',
          border: '#1f2b3e',
          cyan: '#00e5ff',
          amber: '#ffb300',
          red: '#ff2e4c',
          green: '#10b981',
          blue: '#3b82f6',
        },
      },
    },
  },
  plugins: [],
};
