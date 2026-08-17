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
        bg: '#000000',
        surface: '#0A0A0A',
        raised: '#171717',
        line: '#2A2A2A',
        cream: '#F5F5F5',
        muted: '#A3A3A3',
        faint: '#666666',
        accent: {
          DEFAULT: '#FFFFFF',
          pressed: '#D4D4D4',
          soft: 'rgba(255, 255, 255, 0.10)',
          on: '#000000',
        },
        steps: '#B8B8B8',
        calories: '#F5F5F5',
        training: '#D4D4D4',
        strength: '#A3A3A3',
        danger: '#FF5D68',
      },
      borderRadius: {
        10: '18px',
      },
    },
  },
  plugins: [],
}
