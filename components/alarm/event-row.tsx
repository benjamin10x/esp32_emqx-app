import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import { useTheme } from "@/hooks/use-theme";
import { radius, spacing, typography } from "@/theme/tokens";
import type { Evento } from "@/types/alarma";
import { shortDate } from "@/utils/format";

type Props = {
  evento: Evento;
};

export function EventRow({ evento }: Props) {
  const { palette } = useTheme();
  const isIntrusion = evento.tipo_evento === "INTRUSION";
  const isOpen = evento.tipo_evento === "APERTURA";
  const color = isIntrusion ? palette.danger : isOpen ? palette.warning : palette.success;
  const icon = isIntrusion ? "warning" : isOpen ? "lock-open" : "lock-closed";
  const sensorLabel = `${evento.sensores?.ubicacion ?? "Sensor"} - ${
    evento.estado_sensor ?? "DESCONOCIDO"
  }`;
  const gpioLabel = evento.sensores?.pin_gpio ? `GPIO ${evento.sensores.pin_gpio}` : "GPIO --";
  const sirenLabel = evento.alarma_activada ? "Sirena activada" : "No activo sirena";

  return (
    <View
      style={{
        flexDirection: "row",
        gap: spacing.md,
        paddingVertical: spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: palette.border,
      }}>
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: radius.sm,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: isIntrusion ? palette.dangerSoft : palette.surfaceMuted,
        }}>
        <Ionicons name={icon} size={20} color={color} />
      </View>
      <View style={{ flex: 1, gap: spacing.xs }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.sm }}>
          <Text style={{ color: palette.text, fontWeight: "800", fontSize: typography.body }}>
            {evento.tipo_evento}
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: typography.small }}>
            {shortDate(evento.fecha_evento)}
          </Text>
        </View>
        <Text style={{ color: palette.textMuted, fontSize: typography.label }}>
          {sensorLabel} - {gpioLabel}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <View
            style={{
              borderRadius: radius.sm,
              backgroundColor: evento.sistema_armado ? palette.primarySoft : palette.surfaceMuted,
              paddingHorizontal: spacing.sm,
              paddingVertical: spacing.xs,
            }}>
            <Text
              style={{
                color: evento.sistema_armado ? palette.primary : palette.textMuted,
                fontSize: typography.small,
                fontWeight: "800",
              }}>
              Sistema {evento.sistema_armado ? "armado" : "desarmado"}
            </Text>
          </View>
          <View
            style={{
              borderRadius: radius.sm,
              backgroundColor: evento.alarma_activada ? palette.dangerSoft : palette.surfaceMuted,
              paddingHorizontal: spacing.sm,
              paddingVertical: spacing.xs,
            }}>
            <Text
              style={{
                color: evento.alarma_activada ? palette.danger : palette.textMuted,
                fontSize: typography.small,
                fontWeight: "800",
              }}>
              {sirenLabel}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}
