/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Outfit', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace']
      },
      colors: {
        cyber: {
          bg: "#0A0B10",
          card: "rgba(16, 18, 27, 0.7)",
          border: "rgba(255, 255, 255, 0.08)",
          accent: "#C084FC",
          green: "#10B981",
          amber: "#F59E0B",
          red: "#EF4444"
        }
      },
      animation: {
        'pulse-subtle': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'glow': 'glow 2s ease-in-out infinite alternate',
      },
      keyframes: {
        glow: {
          '0%': { 'box-shadow': '0 0 5px rgba(192, 132, 252, 0.2)' },
          '100%': { 'box-shadow': '0 0 20px rgba(192, 132, 252, 0.6)' },
        }
      }
    },
  },
  plugins: [],
}
