import { supabase } from "@/lib/supabase";
import type { Evento } from "@/types/alarma";

export async function obtenerEventos(sistemaId?: string | null, limit = 50): Promise<Evento[]> {
  let query = supabase
    .from("eventos")
    .select(
      "*, sensores(nombre, ubicacion, pin_gpio)",
    )
    .order("fecha_evento", { ascending: false })
    .limit(limit);

  if (sistemaId) {
    query = query.eq("sistema_id", sistemaId);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as Evento[];
}
