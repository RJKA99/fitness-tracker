/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'media',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        sand: {
          50: '#FBF9F4',
          100: '#F3EEE3',
          200: '#E6DDC8',
          300: '#D3C4A0',
        },
        ink: {
          DEFAULT: '#232B20',
          soft: '#3D4A38',
          muted: '#6B7566',
          faint: '#8B937C',
          whisper: '#C3BFAA',
        },
        terracotta: {
          DEFAULT: '#A8502E',
          300: '#DCA07D',
          400: '#C97B50',
        },
        forest: {
          DEFAULT: '#3E5842',
          100: '#E1E8DD',
          700: '#28392C',
        },
      },
    },
  },
  plugins: [],
};
