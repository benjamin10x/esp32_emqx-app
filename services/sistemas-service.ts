import { MQTT_CLIENT_ID } from "@/constants/alarm";
import { supabase } from "@/lib/supabase";
import type { Dispositivo, SistemaAlarma } from "@/types/alarma";

export async function obtenerSistemaPrincipal(): Promise<SistemaAlarma | null> {
  const { data, error } = await supabase
    .from("sistemas_alarma")
    .select("*")
    .order("creado_en", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

export async function obtenerDispositivoEsp32(): Promise<Dispositivo | null> {
  const { data, error } = await supabase
    .from("dispositivos")
    .select("*")
    .eq("mqtt_client_id", MQTT_CLIENT_ID)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data;
}
