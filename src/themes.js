/**
 * Wallpaper + window chrome presets for rendered videos.
 * blobs: soft blurred color fields, positions/radius are fractions of the 1920px canvas.
 */
export const THEMES = {
  aurora: {
    base: ["#07070f", "#0c1024"],
    chrome: ["#2a2c36", "#1c1e26"],
    accent: "#7dd3fc",
    blobs: [
      { x: 0.12, y: 0.1, r: 0.28, color: "#6366f1", opacity: 0.55 },
      { x: 0.9, y: 0.2, r: 0.24, color: "#06b6d4", opacity: 0.45 },
      { x: 0.78, y: 0.95, r: 0.3, color: "#ec4899", opacity: 0.38 },
      { x: 0.2, y: 0.92, r: 0.22, color: "#0ea5e9", opacity: 0.32 },
    ],
  },
  midnight: {
    base: ["#04060c", "#0a1120"],
    chrome: ["#252a35", "#191d26"],
    accent: "#60a5fa",
    blobs: [
      { x: 0.15, y: 0.15, r: 0.3, color: "#1d4ed8", opacity: 0.5 },
      { x: 0.85, y: 0.85, r: 0.3, color: "#312e81", opacity: 0.55 },
      { x: 0.7, y: 0.1, r: 0.18, color: "#0ea5e9", opacity: 0.28 },
    ],
  },
  sunset: {
    base: ["#12070d", "#1d0b18"],
    chrome: ["#2e2630", "#1f1922"],
    accent: "#fdba74",
    blobs: [
      { x: 0.1, y: 0.2, r: 0.28, color: "#f97316", opacity: 0.5 },
      { x: 0.88, y: 0.15, r: 0.26, color: "#db2777", opacity: 0.48 },
      { x: 0.6, y: 0.98, r: 0.3, color: "#7c3aed", opacity: 0.42 },
    ],
  },
  graphite: {
    base: ["#0b0b0d", "#151518"],
    chrome: ["#2b2b30", "#1d1d21"],
    accent: "#e4e4e7",
    blobs: [
      { x: 0.2, y: 0.15, r: 0.28, color: "#52525b", opacity: 0.45 },
      { x: 0.85, y: 0.9, r: 0.3, color: "#3f3f46", opacity: 0.5 },
    ],
  },
};

export const THEME_NAMES = Object.keys(THEMES);

export function resolveTheme(name) {
  return THEMES[name] || THEMES.aurora;
}
