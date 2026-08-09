import type { RealtimeChannel } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabase";

type RealtimeHandler = () => void;

export function suscribirAlarma(onChange: RealtimeHandler): RealtimeChannel {
  const channelName = `alarma-realtime-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  return supabase
    .channel(channelName)
    .on("postgres_changes", { event: "*", schema: "public", table: "sistemas_alarma" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "dispositivos" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "sensores" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "eventos" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "comandos" }, onChange)
    .subscribe();
}

export async function cancelarSuscripcion(channel: RealtimeChannel) {
  await supabase.removeChannel(channel);
}
