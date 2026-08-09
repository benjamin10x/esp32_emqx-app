import { useContext } from "react";

import { ThemePreferenceContext } from "@/contexts/theme-context";

export function useTheme() {
  const context = useContext(ThemePreferenceContext);

  if (!context) {
    throw new Error("useTheme debe usarse dentro de ThemePreferenceProvider.");
  }

  return context;
}
