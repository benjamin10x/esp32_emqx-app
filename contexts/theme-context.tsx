import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, PropsWithChildren, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";

import { palettes, type AppPalette, type AppThemeName } from "@/theme/tokens";
import type { ThemePreference } from "@/types/alarma";

type ThemeContextValue = {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => Promise<void>;
  themeName: AppThemeName;
  palette: AppPalette;
};

const STORAGE_KEY = "alarm-theme-preference";

export const ThemePreferenceContext = createContext<ThemeContextValue | null>(null);

export function ThemePreferenceProvider({ children }: PropsWithChildren) {
  const systemTheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>("system");

  useEffect(() => {
    let mounted = true;

    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => {
        if (
          mounted &&
          (value === "system" || value === "light" || value === "dark")
        ) {
          setPreferenceState(value);
        }
      })
      .catch(() => undefined);

    return () => {
      mounted = false;
    };
  }, []);

  const setPreference = async (nextPreference: ThemePreference) => {
    setPreferenceState(nextPreference);
    await AsyncStorage.setItem(STORAGE_KEY, nextPreference);
  };

  const themeName: AppThemeName =
    preference === "system" ? (systemTheme === "dark" ? "dark" : "light") : preference;

  const value = useMemo(
    () => ({
      preference,
      setPreference,
      themeName,
      palette: palettes[themeName],
    }),
    [preference, themeName],
  );

  return (
    <ThemePreferenceContext.Provider value={value}>
      {children}
    </ThemePreferenceContext.Provider>
  );
}
