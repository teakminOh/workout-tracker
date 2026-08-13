/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
    "./features/**/*.{js,jsx,ts,tsx}"
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        // Warm charcoal dark theme — single source of truth is constants/theme.ts (Palette)
        bg: '#0B0C0D',
        surface: '#141618',
        raised: '#202326',
        line: '#303438',
        cream: '#F4F2ED',
        muted: '#A5A8AA',
        faint: '#666B70',
        accent: {
          DEFAULT: '#E8743B',
          pressed: '#C95E2C',
          soft: 'rgba(232, 116, 59, 0.14)',
          on: '#231911',
        },
        danger: '#D9655B',
      },
      borderRadius: {
        10: '10px',
      },
    },
  },
  plugins: [],
}
