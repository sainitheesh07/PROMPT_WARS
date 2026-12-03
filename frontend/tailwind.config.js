/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        petrol: {
          DEFAULT: "#123C3A",
          dark: "#0D2D2B",
          light: "#1B524F",
        },
        ivory: {
          DEFAULT: "#F5F0E8",
          paper: "#FAF7F2",
          border: "#E3DBD0",
        },
        vermilion: {
          DEFAULT: "#F05A3A",
          hover: "#DC4929",
          soft: "#FDECE8",
        },
        marigold: {
          DEFAULT: "#E8B44A",
          soft: "#FCF4E1",
        },
        sage: {
          DEFAULT: "#9BAE91",
          dark: "#5D7552",
          soft: "#EDF3EA",
        },
        charcoal: {
          DEFAULT: "#252B29",
          muted: "#59625F",
        },
      },
      fontFamily: {
        serif: ['"Fraunces"', "Georgia", "serif"],
        sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
      boxShadow: {
        editorial: "0 1px 2px rgba(37, 43, 41, 0.05), 0 8px 24px -12px rgba(18, 60, 58, 0.10)",
      },
    },
  },
  plugins: [],
};
