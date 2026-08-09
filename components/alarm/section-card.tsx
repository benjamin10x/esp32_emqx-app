import type { PropsWithChildren } from "react";
import { Text, View } from "react-native";

import { radius, spacing, typography } from "@/theme/tokens";
import { useTheme } from "@/hooks/use-theme";

type Props = PropsWithChildren<{
  title?: string;
  subtitle?: string;
}>;

export function SectionCard({ title, subtitle, children }: Props) {
  const { palette } = useTheme();

  return (
    <View
      style={{
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: palette.border,
        padding: spacing.lg,
        gap: spacing.md,
      }}>
      {title ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ color: palette.text, fontSize: typography.subtitle, fontWeight: "800" }}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={{ color: palette.textMuted, fontSize: typography.label }}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}
