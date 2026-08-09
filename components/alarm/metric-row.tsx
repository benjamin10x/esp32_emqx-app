import { Text, View } from "react-native";

import { spacing, typography } from "@/theme/tokens";
import { useTheme } from "@/hooks/use-theme";

type Props = {
  label: string;
  value: string;
  accent?: "success" | "danger" | "warning" | "neutral";
};

export function MetricRow({ label, value, accent = "neutral" }: Props) {
  const { palette } = useTheme();
  const color =
    accent === "success"
      ? palette.success
      : accent === "danger"
        ? palette.danger
        : accent === "warning"
          ? palette.warning
          : palette.text;

  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        gap: spacing.md,
        alignItems: "center",
      }}>
      <Text style={{ color: palette.textMuted, fontSize: typography.label }}>{label}</Text>
      <Text
        selectable
        style={{
          color,
          flex: 1,
          textAlign: "right",
          fontSize: typography.label,
          fontWeight: "700",
        }}>
        {value}
      </Text>
    </View>
  );
}
