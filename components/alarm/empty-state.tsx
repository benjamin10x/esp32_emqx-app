import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import { spacing, typography } from "@/theme/tokens";
import { useTheme } from "@/hooks/use-theme";

type Props = {
  title: string;
  message: string;
  icon?: keyof typeof Ionicons.glyphMap;
};

export function EmptyState({ title, message, icon = "file-tray-outline" }: Props) {
  const { palette } = useTheme();

  return (
    <View style={{ alignItems: "center", gap: spacing.sm, padding: spacing.xl }}>
      <Ionicons name={icon} size={36} color={palette.textMuted} />
      <Text style={{ color: palette.text, fontSize: typography.body, fontWeight: "800" }}>
        {title}
      </Text>
      <Text style={{ color: palette.textMuted, textAlign: "center", fontSize: typography.label }}>
        {message}
      </Text>
    </View>
  );
}
