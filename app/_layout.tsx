import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import "react-native-reanimated";

import { AlarmNotifier } from "@/components/alarm/alarm-notifier";
import { ThemePreferenceProvider } from "@/contexts/theme-context";
import { useTheme } from "@/hooks/use-theme";
import { useRemoteNotifications } from "@/services/notification-service";

export const unstable_settings = {
  anchor: "(tabs)",
};

export default function RootLayout() {
  return (
    <ThemePreferenceProvider>
      <RootNavigation />
    </ThemePreferenceProvider>
  );
}

function RootNavigation() {
  const { themeName, palette } = useTheme();
  const baseTheme = themeName === "dark" ? DarkTheme : DefaultTheme;
  useRemoteNotifications();

  return (
    <ThemeProvider
      value={{
        ...baseTheme,
        colors: {
          ...baseTheme.colors,
          background: palette.background,
          card: palette.surface,
          text: palette.text,
          border: palette.border,
          primary: palette.primary,
        },
      }}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="modal" options={{ presentation: "modal", title: "Acerca de" }} />
      </Stack>
      <AlarmNotifier />
      <StatusBar style={themeName === "dark" ? "light" : "dark"} />
    </ThemeProvider>
  );
}
