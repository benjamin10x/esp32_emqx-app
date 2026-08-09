import { supabase } from "@/lib/supabase";
import type { Sensor } from "@/types/alarma";

export async function obtenerSensores(dispositivoId?: string | null): Promise<Sensor[]> {
  let query = supabase
    .from("sensores")
    .select("*")
    .eq("activo", true)
    .order("pin_gpio", { ascending: true });

  if (dispositivoId) {
    query = query.eq("dispositivo_id", dispositivoId);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(error.message);
  }

  return data ?? [];
}
