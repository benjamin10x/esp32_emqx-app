import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import { useTheme } from "@/hooks/use-theme";
import { radius, spacing, typography } from "@/theme/tokens";
import type { Sensor } from "@/types/alarma";
import { formatDate } from "@/utils/format";

type Props = {
  sensor: Sensor;
};

export function SensorCard({ sensor }: Props) {
  const { palette } = useTheme();
  const isOpen = sensor.estado_actual === "ABIERTO";
  const isClosed = sensor.estado_actual === "CERRADO";
  const color = isOpen ? palette.danger : isClosed ? palette.success : palette.warning;
  const icon = sensor.ubicacion?.toLowerCase().includes("ventana") ? "albums" : "exit-outline";
  const readableState = isOpen ? "Abierto" : isClosed ? "Cerrado" : "Desconocido";

  return (
    <View
      accessibilityRole="summary"
      style={{
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: isOpen ? palette.danger : palette.border,
        padding: spacing.lg,
        gap: spacing.md,
      }}>
      <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }}>
        <View
          style={{
            width: 46,
            height: 46,
            borderRadius: radius.md,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: isOpen ? palette.dangerSoft : palette.primarySoft,
          }}>
          <Ionicons name={icon} size={24} color={color} />
        </View>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text style={{ color: palette.text, fontWeight: "800", fontSize: typography.body }}>
            {sensor.nombre ?? "Sensor MC-38"}
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: typography.label }}>
            {sensor.ubicacion ?? "Ubicacion sin definir"}
          </Text>
        </View>
        <View
          style={{
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
            borderRadius: radius.sm,
            backgroundColor: isOpen ? palette.dangerSoft : isClosed ? palette.successSoft : palette.warningSoft,
          }}>
          <Text style={{ color, fontWeight: "800", fontSize: typography.small }}>
            {readableState}
          </Text>
        </View>
      </View>
      <View style={{ gap: spacing.sm }}>
        <Text style={{ color: palette.textMuted, fontSize: typography.label }}>
          GPIO {sensor.pin_gpio ?? "--"} - {sensor.tipo ?? "MC-38"} -{" "}
          {sensor.activo ? "Activo" : "Inactivo"}
        </Text>
        <Text style={{ color: palette.textMuted, fontSize: typography.label }}>
          Ultimo cambio: {formatDate(sensor.ultimo_cambio)}
        </Text>
      </View>
    </View>
  );
}
