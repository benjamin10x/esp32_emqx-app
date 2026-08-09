import { Text } from "react-native";

import { AppScreen } from "@/components/alarm/app-screen";
import { EmptyState } from "@/components/alarm/empty-state";
import { SensorCard } from "@/components/alarm/sensor-card";
import { useSistemaAlarma } from "@/hooks/use-sistema-alarma";
import { useTheme } from "@/hooks/use-theme";
import { spacing, typography } from "@/theme/tokens";

export default function Sensores() {
  const { palette } = useTheme();
  const { sensores, cargando, refrescando, refrescar, error } = useSistemaAlarma();

  return (
    <AppScreen refreshing={refrescando} onRefresh={refrescar}>
      <Text style={{ color: palette.textMuted, fontSize: typography.body }}>
        Contactos magneticos MC-38 preparados para crecer con mas sensores.
      </Text>

      {error ? <EmptyState title="Error al cargar sensores" message={error} icon="warning" /> : null}

      {sensores.map((sensor) => (
        <SensorCard key={sensor.id} sensor={sensor} />
      ))}

      {!cargando && sensores.length === 0 ? (
        <EmptyState
          title="No hay sensores"
          message="La migracion debe registrar puerta principal y ventana."
          icon="radio-button-off"
        />
      ) : null}

      <Text style={{ color: palette.textMuted, fontSize: typography.small, paddingTop: spacing.sm }}>
        Indicadores: ABIERTO, CERRADO o DESCONOCIDO. No depende solo del color.
      </Text>
    </AppScreen>
  );
}
