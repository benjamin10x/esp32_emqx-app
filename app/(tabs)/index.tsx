import { Image } from "expo-image";
import { useEffect, useMemo, useRef } from "react";
import { Alert, Animated, Text, View } from "react-native";

import { ActionButton } from "@/components/alarm/action-button";
import { AppScreen } from "@/components/alarm/app-screen";
import { EmptyState } from "@/components/alarm/empty-state";
import { EventRow } from "@/components/alarm/event-row";
import { MetricRow } from "@/components/alarm/metric-row";
import { SectionCard } from "@/components/alarm/section-card";
import { SensorCard } from "@/components/alarm/sensor-card";
import { useSistemaAlarma } from "@/hooks/use-sistema-alarma";
import { useTheme } from "@/hooks/use-theme";
import { radius, spacing, typography } from "@/theme/tokens";
import type { ComandoAlarma } from "@/types/alarma";
import { formatDate } from "@/utils/format";

export default function Inicio() {
  const { palette } = useTheme();
  const pulse = useRef(new Animated.Value(0)).current;
  const {
    sistema,
    dispositivo,
    sensores,
    eventos,
    comandos,
    cargando,
    refrescando,
    error,
    comandoEnCurso,
    refrescar,
    enviarComando,
  } = useSistemaAlarma();

  const intrusion = Boolean(sistema?.sirena_activa);
  const conectado = Boolean(dispositivo?.conectado);
  const ultimoEvento = eventos[0];
  const ultimoComando = comandos[0];
  const armandoPendiente =
    !sistema?.armado && ultimoComando?.comando === "ARMAR" && ultimoComando.estado === "PENDIENTE";
  const armadoOperativo = Boolean(sistema?.armado || armandoPendiente);
  const ultimoComandoEstadoVisible = useMemo(() => {
    if (!ultimoComando) {
      return null;
    }

    if (ultimoComando.estado !== "PENDIENTE") {
      return ultimoComando.estado;
    }

    if (ultimoComando.comando === "ARMAR" && sistema?.armado) {
      return "EJECUTADO";
    }

    if (ultimoComando.comando === "DESARMAR" && sistema && !sistema.armado && !sistema.sirena_activa) {
      return "EJECUTADO";
    }

    if (ultimoComando.comando === "APAGAR_SIRENA" && sistema && !sistema.sirena_activa) {
      return "EJECUTADO";
    }

    return ultimoComando.estado;
  }, [sistema, ultimoComando]);
  const sensorIntrusion = useMemo(
    () => sensores.find((sensor) => sensor.estado_actual === "ABIERTO"),
    [sensores],
  );

  const estado = useMemo(() => {
    if (!conectado) {
      return "SIN CONEXION";
    }
    if (intrusion) {
      return "INTRUSION";
    }
    if (armadoOperativo) {
      return "ARMADO";
    }
    if (armandoPendiente) {
      return "ARMANDO...";
    }
    return "DESARMADO";
  }, [armadoOperativo, armandoPendiente, conectado, intrusion]);

  useEffect(() => {
    if (!intrusion) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }

    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [intrusion, pulse]);

  const confirmar = (comando: ComandoAlarma) => {
    const requiereConfirmacion = comando === "DESARMAR" || comando === "PROBAR_SIRENA";

    if (!requiereConfirmacion) {
      void enviarComando(comando);
      return;
    }

    Alert.alert(
      comando === "DESARMAR" ? "Desarmar alarma" : "Probar sirena",
      comando === "DESARMAR"
        ? "Confirma que quieres desarmar el sistema."
        : "La sirena sonara brevemente.",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Confirmar", style: comando === "DESARMAR" ? "destructive" : "default", onPress: () => void enviarComando(comando) },
      ],
    );
  };

  const accionPrincipal: ComandoAlarma = armadoOperativo || intrusion ? "DESARMAR" : "ARMAR";

  return (
    <AppScreen refreshing={refrescando} onRefresh={refrescar}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Image
          source={require("@/assets/images/logo.png")}
          contentFit="contain"
          style={{ width: 58, height: 54 }}
        />
        <View style={{ flex: 1 }}>
          <Text style={{ color: palette.textMuted, fontSize: typography.label }}>
            Seguridad inteligente
          </Text>
          <Text style={{ color: palette.text, fontSize: typography.subtitle, fontWeight: "900" }}>
            {sistema?.nombre ?? "ESP32 Alarma"}
          </Text>
        </View>
      </View>

      {error ? <EmptyState title="No se pudo sincronizar" message={error} icon="cloud-offline" /> : null}

      <Animated.View
        style={{
          backgroundColor: intrusion ? palette.danger : palette.graphite,
          borderRadius: radius.lg,
          padding: spacing.xl,
          gap: spacing.lg,
          transform: [
            {
              scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.015] }),
            },
          ],
        }}>
        <Text style={{ color: "#FFFFFF", fontSize: typography.label, fontWeight: "700" }}>
          Estado del sistema
        </Text>
        <Text style={{ color: "#FFFFFF", fontSize: 34, fontWeight: "900" }}>{estado}</Text>
        <Text style={{ color: "rgba(255,255,255,0.78)", fontSize: typography.body }}>
          {intrusion
            ? `Intrusion detectada${sensorIntrusion?.ubicacion ? ` en ${sensorIntrusion.ubicacion}` : ""}. La sirena permanece activa hasta desactivar.`
            : armandoPendiente
              ? "Comando ARMAR enviado. Esperando confirmacion del ESP32."
            : conectado
              ? "Realtime activo con Supabase."
              : "El ESP32 no reporta conexion."}
        </Text>
        <View style={{ gap: spacing.sm }}>
          <ActionButton
            label={accionPrincipal === "ARMAR" ? "Armar" : "Desactivar alarma"}
            icon={accionPrincipal === "ARMAR" ? "lock-closed" : "lock-open"}
            onPress={() => confirmar(accionPrincipal)}
            loading={comandoEnCurso === accionPrincipal}
            disabled={Boolean(comandoEnCurso) || cargando}
            tone={accionPrincipal === "DESARMAR" ? "danger" : "primary"}
          />
          {intrusion ? (
            <ActionButton
              label="Apagar sirena"
              icon="volume-mute"
              onPress={() => confirmar("APAGAR_SIRENA")}
              loading={comandoEnCurso === "APAGAR_SIRENA"}
              disabled={Boolean(comandoEnCurso)}
              tone="neutral"
            />
          ) : null}
        </View>
      </Animated.View>

      <SectionCard title="Conexion y control">
        <MetricRow
          label="ESP32"
          value={conectado ? "Conectado" : "Desconectado"}
          accent={conectado ? "success" : "danger"}
        />
        <MetricRow label="Client ID" value={dispositivo?.mqtt_client_id ?? "No registrado"} />
        <MetricRow label="Ultima conexion" value={formatDate(dispositivo?.ultima_conexion)} />
        <MetricRow
          label="Ultimo comando"
          value={
            ultimoComando && ultimoComandoEstadoVisible
              ? `${ultimoComando.comando} - ${ultimoComandoEstadoVisible}`
              : "Sin comandos"
          }
          accent={
            ultimoComandoEstadoVisible === "ERROR"
              ? "danger"
              : ultimoComandoEstadoVisible === "PENDIENTE"
                ? "warning"
                : "success"
          }
        />
      </SectionCard>

      <View style={{ gap: spacing.md }}>
        {sensores.slice(0, 2).map((sensor) => (
          <SensorCard key={sensor.id} sensor={sensor} />
        ))}
        {!cargando && sensores.length === 0 ? (
          <EmptyState
            title="Sensores no registrados"
            message="Ejecuta la migracion para registrar puerta principal y ventana."
            icon="radio-button-off"
          />
        ) : null}
      </View>

      <SectionCard title="Ultimo evento">
        {ultimoEvento ? (
          <EventRow evento={ultimoEvento} />
        ) : (
          <EmptyState title="Sin eventos" message="La alarma aun no tiene historial." icon="time" />
        )}
      </SectionCard>
    </AppScreen>
  );
}
