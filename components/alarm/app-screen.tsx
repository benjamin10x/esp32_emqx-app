import type { PropsWithChildren } from "react";
import { RefreshControl, ScrollView, type ScrollViewProps } from "react-native";

import { spacing } from "@/theme/tokens";
import { useTheme } from "@/hooks/use-theme";

type Props = PropsWithChildren<
  ScrollViewProps & {
    refreshing?: boolean;
    onRefresh?: () => void;
  }
>;

export function AppScreen({ children, refreshing, onRefresh, ...props }: Props) {
  const { palette } = useTheme();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={{
        padding: spacing.lg,
        paddingBottom: spacing.xxl,
        gap: spacing.lg,
      }}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={Boolean(refreshing)}
            onRefresh={onRefresh}
            tintColor={palette.primary}
          />
        ) : undefined
      }
      {...props}>
      {children}
    </ScrollView>
  );
}
