import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, Text } from "react-native";

import { radius, spacing, typography } from "@/theme/tokens";
import { useTheme } from "@/hooks/use-theme";

type Props = {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  tone?: "primary" | "danger" | "neutral";
  accessibilityLabel?: string;
};

export function ActionButton({
  label,
  icon,
  onPress,
  disabled,
  loading,
  tone = "primary",
  accessibilityLabel,
}: Props) {
  const { palette } = useTheme();
  const background =
    tone === "danger" ? palette.danger : tone === "neutral" ? palette.surfaceMuted : palette.primary;
  const foreground = tone === "neutral" ? palette.text : "#FFFFFF";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 48,
        borderRadius: radius.md,
        paddingHorizontal: spacing.lg,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "row",
        gap: spacing.sm,
        backgroundColor: disabled ? palette.surfaceMuted : background,
        opacity: pressed ? 0.82 : disabled ? 0.58 : 1,
      })}>
      {loading ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <Ionicons name={icon} size={20} color={foreground} />
      )}
      <Text
        style={{
          color: foreground,
          fontSize: typography.body,
          fontWeight: "700",
        }}>
        {label}
      </Text>
    </Pressable>
  );
}
