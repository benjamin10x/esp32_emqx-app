import { supabase, supabaseConfig } from "@/lib/supabase";
import type { Comando, ComandoAlarma } from "@/types/alarma";

export async function obtenerComandos(sistemaId?: string | null, limit = 20): Promise<Comando[]> {
  let query = supabase
    .from("comandos")
    .select("*")
    .order("solicitado_en", { ascending: false })
    .limit(limit);

  if (sistemaId) {
    query = query.eq("sistema_id", sistemaId);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(error.message);
  }

  return data ?? [];
}

export async function publicarComando(params: {
  sistemaId?: string | null;
  dispositivoId?: string | null;
  comando: ComandoAlarma;
}): Promise<Comando> {
  const response = await fetch(`${supabaseConfig.url}/functions/v1/publish-command`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: supabaseConfig.anonKey,
      Authorization: `Bearer ${supabaseConfig.anonKey}`,
    },
    body: JSON.stringify({
      sistema_id: params.sistemaId,
      dispositivo_id: params.dispositivoId,
      comando: params.comando,
    }),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const detail = data?.detail ? `: ${data.detail}` : "";
    const hint = data?.hint ? ` (${data.hint})` : "";
    throw new Error(data?.error ? `${data.error}${detail}${hint}` : `HTTP ${response.status}`);
  }

  if (!data?.comando) {
    throw new Error("La funcion publish-command no devolvio el comando registrado.");
  }

  return data.comando as Comando;
}
