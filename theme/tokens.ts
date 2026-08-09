export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 18,
} as const;

export const typography = {
  title: 28,
  subtitle: 20,
  body: 15,
  small: 12,
  label: 13,
} as const;

export const palettes = {
  light: {
    mode: "light",
    background: "#F4F7FA",
    surface: "#FFFFFF",
    surfaceMuted: "#EAF0F4",
    text: "#14212B",
    textMuted: "#667684",
    border: "#D8E1E8",
    primary: "#008C89",
    primarySoft: "#DDF5F3",
    success: "#168451",
    successSoft: "#E2F6EC",
    warning: "#A36408",
    warningSoft: "#FFF4D8",
    danger: "#C92A2A",
    dangerSoft: "#FDE5E5",
    graphite: "#263643",
    tab: "#52616D",
    cardShadow: "0 10px 30px rgba(28, 45, 58, 0.08)",
  },
  dark: {
    mode: "dark",
    background: "#101A24",
    surface: "#172532",
    surfaceMuted: "#213342",
    text: "#EEF6FA",
    textMuted: "#A8B7C3",
    border: "#2D4353",
    primary: "#19C2B8",
    primarySoft: "#123B42",
    success: "#2DD075",
    successSoft: "#143B2B",
    warning: "#FFC857",
    warningSoft: "#3B3217",
    danger: "#FF5A5F",
    dangerSoft: "#421D24",
    graphite: "#D9E7EE",
    tab: "#9BAEBA",
    cardShadow: "0 14px 40px rgba(0, 0, 0, 0.25)",
  },
} as const;

export type AppThemeName = keyof typeof palettes;
export type AppPalette = (typeof palettes)[AppThemeName];
