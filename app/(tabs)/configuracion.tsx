import Constants from "expo-constants";
import { Image } from "expo-image";
import { Alert, Pressable, Text, View } from "react-native";

import { ActionButton } from "@/components/alarm/action-button";
import { AppScreen } from "@/components/alarm/app-screen";
import { MetricRow } from "@/components/alarm/metric-row";
import { SectionCard } from "@/components/alarm/section-card";
import { MQTT_CLIENT_ID, MQTT_TOPICS } from "@/constants/alarm";
import { useSistemaAlarma } from "@/hooks/use-sistema-alarma";
import { useTheme } from "@/hooks/use-theme";
import { radius, spacing, typography } from "@/theme/tokens";
import type { ThemePreference } from "@/types/alarma";
import { formatDate } from "@/utils/format";

const themeOptions: { label: string; value: ThemePreference }[] = [
  { label: "Sistema", value: "system" },
  { label: "Claro", value: "light" },
  { label: "Oscuro", value: "dark" },
];

export default function Configuracion() {
  const { palette, preference, setPreference } = useTheme();
  const { dispositivo, sistema, enviarComando, comandoEnCurso } = useSistemaAlarma();

  const probarSirena = () => {
    Alert.alert("Probar sirena", "La sirena sonara brevemente.", [
      { text: "Cancelar", style: "cancel" },
      { text: "Confirmar", onPress: () => void enviarComando("PROBAR_SIRENA") },
    ]);
  };

  return (
    <AppScreen>
      <SectionCard title="Tema">
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {themeOptions.map((option) => {
            const active = option.value === preference;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="button"
                accessibilityLabel={`Usar tema ${option.label}`}
                onPress={() => void setPreference(option.value)}
                style={{
                  flex: 1,
                  minHeight: 44,
                  borderRadius: radius.sm,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: active ? palette.primary : palette.surfaceMuted,
                }}>
                <Text
                  style={{
                    color: active ? "#FFFFFF" : palette.text,
                    fontWeight: "800",
                    fontSize: typography.label,
                  }}>
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </SectionCard>

      <SectionCard title="ESP32">
        <MetricRow label="Nombre" value={dispositivo?.nombre ?? "ESP32 alarma"} />
        <MetricRow label="MQTT Client ID" value={dispositivo?.mqtt_client_id ?? MQTT_CLIENT_ID} />
        <MetricRow
          label="Conexion"
          value={dispositivo?.conectado ? "Conectado" : "Desconectado"}
          accent={dispositivo?.conectado ? "success" : "danger"}
        />
        <MetricRow label="Ultima conexion" value={formatDate(dispositivo?.ultima_conexion)} />
      </SectionCard>

      <SectionCard title="Supabase y MQTT">
        <MetricRow label="Sistema" value={sistema?.nombre ?? "No registrado"} />
        <MetricRow label="Estado" value={sistema?.armado ? "Armado" : "Desarmado"} />
        <MetricRow label="Topic estado" value={MQTT_TOPICS.state} />
        <MetricRow label="Topic comandos" value={MQTT_TOPICS.commands} />
      </SectionCard>

      <SectionCard title="Herramientas">
        <ActionButton
          label="Probar sirena"
          icon="volume-high"
          onPress={probarSirena}
          loading={comandoEnCurso === "PROBAR_SIRENA"}
          disabled={Boolean(comandoEnCurso)}
          tone="neutral"
        />
      </SectionCard>

      <SectionCard title="Acerca de">
        <View style={{ alignItems: "center", gap: spacing.md }}>
          <Image
            source={require("@/assets/images/logo.png")}
            contentFit="contain"
            style={{ width: 112, height: 104 }}
          />
          <Text style={{ color: palette.text, fontWeight: "900", fontSize: typography.subtitle }}>
            ESP32Alarma
          </Text>
          <Text style={{ color: palette.textMuted, textAlign: "center", fontSize: typography.label }}>
            App movil para alarma inteligente de intrusion con ESP32, EMQX Cloud y Supabase.
          </Text>
          <Text selectable style={{ color: palette.textMuted, fontSize: typography.small }}>
            Version {Constants.expoConfig?.version ?? "1.0.0"}
          </Text>
        </View>
      </SectionCard>
    </AppScreen>
  );
}
