module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './packages/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-pretendard)', 'sans-serif'],
        pretendard: ['var(--font-pretendard)', 'sans-serif'],
        bmjua: ['var(--font-pretendard)', 'sans-serif'],
      },
      // Tailwind v4 색상은 app/globals.css의 @theme에서 관리합니다.
      zIndex: {
        opaqueLayer: 10,
        authModal: 9999,
        toolbar: 10,
        popup: 60,
        writeFooter: 10,
        publishScreen: 15,
        dragDropUpload: 100,
      },
      screens: {
        xlarge: '1200px',
        large: '1024px',
        medium: '768px',
        small: '576px',
      },
      keyframes: {
        slideDown: {
          '0%': {
            opacity: '0',
            transform: 'translateY(-10px)'
          },
          '100%': {
            opacity: '1',
            transform: 'translateY(0)'
          },
        },
        overlayIndeterminate: {
          '0%': { transform: 'translateX(-120%)' },
          '100%': { transform: 'translateX(320%)' },
        },
      },
      animation: {
        slideDown: 'slideDown 0.2s ease-out',
        overlayIndeterminate: 'overlayIndeterminate 1.35s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
