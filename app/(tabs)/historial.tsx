import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { AppScreen } from "@/components/alarm/app-screen";
import { EmptyState } from "@/components/alarm/empty-state";
import { EventRow } from "@/components/alarm/event-row";
import { useSistemaAlarma } from "@/hooks/use-sistema-alarma";
import { useTheme } from "@/hooks/use-theme";
import { radius, spacing, typography } from "@/theme/tokens";
import type { Evento } from "@/types/alarma";

const filtros = [
  "Todos",
  "Intrusiones",
  "Aperturas",
  "Cierres",
  "Puerta principal",
  "Ventana",
] as const;

type Filtro = (typeof filtros)[number];

export default function Historial() {
  const { palette } = useTheme();
  const { eventos, cargando, refrescando, refrescar, error } = useSistemaAlarma();
  const [filtro, setFiltro] = useState<Filtro>("Todos");

  const eventosFiltrados = useMemo(
    () => eventos.filter((evento) => filtrarEvento(evento, filtro)),
    [eventos, filtro],
  );

  return (
    <AppScreen refreshing={refrescando} onRefresh={refrescar}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {filtros.map((item) => {
          const active = item === filtro;
          return (
            <Pressable
              key={item}
              accessibilityRole="button"
              accessibilityLabel={`Filtro ${item}`}
              onPress={() => setFiltro(item)}
              style={{
                borderRadius: radius.sm,
                borderWidth: 1,
                borderColor: active ? palette.primary : palette.border,
                backgroundColor: active ? palette.primarySoft : palette.surface,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.sm,
              }}>
              <Text
                style={{
                  color: active ? palette.primary : palette.textMuted,
                  fontWeight: "800",
                  fontSize: typography.label,
                }}>
                {item}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {error ? <EmptyState title="Error al cargar historial" message={error} icon="warning" /> : null}

      <View
        style={{
          backgroundColor: palette.surface,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: palette.border,
          paddingHorizontal: spacing.lg,
        }}>
        {eventosFiltrados.map((evento) => (
          <EventRow key={evento.id} evento={evento} />
        ))}
        {!cargando && eventosFiltrados.length === 0 ? (
          <EmptyState title="Sin resultados" message="No hay eventos para este filtro." icon="time" />
        ) : null}
      </View>
    </AppScreen>
  );
}

function filtrarEvento(evento: Evento, filtro: Filtro) {
  if (filtro === "Todos") {
    return true;
  }
  if (filtro === "Intrusiones") {
    return evento.tipo_evento === "INTRUSION";
  }
  if (filtro === "Aperturas") {
    return evento.tipo_evento === "APERTURA";
  }
  if (filtro === "Cierres") {
    return evento.tipo_evento === "CIERRE";
  }

  return evento.sensores?.ubicacion?.toLowerCase() === filtro.toLowerCase();
}
