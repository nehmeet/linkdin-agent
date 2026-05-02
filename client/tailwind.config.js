export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        linkedin: { DEFAULT: '#0A66C2', dark: '#004182', light: '#70B5F9' },
        surface: { DEFAULT: '#FFFFFF', secondary: '#F3F2EF', dark: '#1B1F23' }
      }
    },
  },
  plugins: [],
}
