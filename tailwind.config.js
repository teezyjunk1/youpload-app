/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}', './shared/client/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Youpload design tokens. Roles: `accent` = actions only,
        // `block-*` = flat color for illustrations and status, never buttons.
        // Depth goes ink (page, inputs) < inset < surface (cards) < raised.
        ink: '#000000',
        page: '#000000',
        surface: '#242423',
        inset: '#161615',
        raised: '#363634',
        muted: '#BDBDB8',
        subtle: '#94948F',
        // The only two border tones: `line` outlines, `line-soft` separates rows inside a card.
        line: { DEFAULT: 'rgb(255 255 255 / 0.32)', soft: 'rgb(255 255 255 / 0.14)' },
        accent: { DEFAULT: '#FFE566', hover: '#FFD93D' },
        danger: '#F0736A',
        block: {
          sky: '#8CC8FF',
          mint: '#7FE0C4',
          sand: '#EBD9B8',
          yellow: '#FFE566',
        },
      },
      // Radii are concentric: a `control` inside a `tray` (p-1) or a `card` (p-2.5) follows its outer curve.
      borderRadius: {
        card: '20px',
        control: '10px',
        tray: '15px',
      },
      fontFamily: {
        sans: ['"DM Sans Variable"', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        heading: ['"DM Sans Variable"', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono Variable"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      animation: {
        'slide-up': 'slideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        'scale-in': 'scaleIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
        'pulse-subtle': 'pulseSubtle 3s ease-in-out infinite',
        'spin-slow': 'spinSlow 10s linear infinite',
      },
      keyframes: {
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        pulseSubtle: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.6' },
        },
        spinSlow: {
          '0%': { transform: 'rotate(0deg)' },
          '100%': { transform: 'rotate(360deg)' },
        },
      },
    },
  },
  plugins: [],
};
