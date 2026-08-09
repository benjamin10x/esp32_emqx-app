import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import React from "react";

import { HapticTab } from '@/components/haptic-tab';
import { useTheme } from "@/hooks/use-theme";

export default function TabLayout() {
  const { palette } = useTheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: palette.primary,
        tabBarInactiveTintColor: palette.tab,
        tabBarStyle: {
          backgroundColor: palette.surface,
          borderTopColor: palette.border,
        },
        headerStyle: {
          backgroundColor: palette.surface,
        },
        headerTintColor: palette.text,
        headerTitleStyle: {
          fontWeight: "800",
        },
        headerShadowVisible: false,
        tabBarButton: HapticTab,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: "Inicio",
          tabBarIcon: ({ color, size }) => <Ionicons size={size} name="shield-checkmark" color={color} />,
        }}
      />
      <Tabs.Screen
        name="sensores"
        options={{
          title: "Sensores",
          tabBarIcon: ({ color, size }) => <Ionicons size={size} name="radio-button-on" color={color} />,
        }}
      />
      <Tabs.Screen
        name="historial"
        options={{
          title: "Historial",
          tabBarIcon: ({ color, size }) => <Ionicons size={size} name="time" color={color} />,
        }}
      />
      <Tabs.Screen
        name="configuracion"
        options={{
          title: "Configuracion",
          tabBarIcon: ({ color, size }) => <Ionicons size={size} name="settings" color={color} />,
        }}
      />
    </Tabs>
  );
}
