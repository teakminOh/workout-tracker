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
        bg: '#050607',
        surface: '#101215',
        raised: '#191C20',
        line: '#292E34',
        cream: '#F5F7F8',
        muted: '#8E969F',
        faint: '#5D646D',
        accent: {
          DEFAULT: '#FF6B35',
          pressed: '#E8511D',
          soft: 'rgba(255, 107, 53, 0.15)',
          on: '#050607',
        },
        steps: '#22D3EE',
        calories: '#F7C948',
        training: '#B7FF3C',
        strength: '#A78BFA',
        danger: '#FF5D68',
      },
      borderRadius: {
        10: '18px',
      },
    },
  },
  plugins: [],
}
