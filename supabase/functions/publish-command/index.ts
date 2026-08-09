import { createClient } from "npm:@supabase/supabase-js@2.110.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const comandosPermitidos = new Set(["ARMAR", "DESARMAR", "APAGAR_SIRENA", "PROBAR_SIRENA"]);
const topicComandos = "alarma/esp32_01/comandos";
const defaultClientId = "esp32_alarma_01";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return json({ ok: true }, 200);
  }

  if (req.method !== "POST") {
    return json({ error: "Metodo no permitido" }, 405);
  }

  try {
    const supabase = adminClient();
    const authHeader = req.headers.get("authorization");
    const allowTestMode = Deno.env.get("ALLOW_TEST_COMMANDS") === "true";
    const user = allowTestMode ? null : await resolveUser(authHeader);

    if (!user && !allowTestMode) {
      return json(
        {
          error: "Usuario autenticado requerido",
          hint: "Como la app aun no tiene login, configura ALLOW_TEST_COMMANDS=true en Supabase Secrets y vuelve a desplegar publish-command.",
        },
        401,
      );
    }

    const body = await req.json();
    const comando = typeof body.comando === "string" ? body.comando.trim().toUpperCase() : "";

    if (!comandosPermitidos.has(comando)) {
      return json({ error: "Comando invalido" }, 400);
    }

    const { sistemaId, dispositivoId } = await resolveTargets(
      supabase,
      readString(body.sistema_id),
      readString(body.dispositivo_id),
    );

    const { data: comandoInsertado, error: insertError } = await supabase
      .from("comandos")
      .insert({
        sistema_id: sistemaId,
        dispositivo_id: dispositivoId,
        comando,
        estado: "PENDIENTE",
        datos_adicionales: {
          solicitado_por: user?.id ?? "modo_prueba",
          mqtt_topic: topicComandos,
        },
      })
      .select("*")
      .single();

    if (insertError) {
      throw insertError;
    }

    const mqttPayload = {
      id: comandoInsertado.id,
      comando,
    };

    const publishResult = await publishToEmqx(mqttPayload);

    if (!publishResult.ok) {
      await supabase
        .from("comandos")
        .update({
          estado: "ERROR",
          ejecutado_en: new Date().toISOString(),
          datos_adicionales: {
            ...(comandoInsertado.datos_adicionales ?? {}),
            emqx_status: publishResult.status,
            emqx_error: publishResult.message,
          },
        })
        .eq("id", comandoInsertado.id);

      return json({ error: "EMQX rechazo la publicacion", comando: { ...comandoInsertado, estado: "ERROR" } }, 502);
    }

    await applyRequestedSystemState(supabase, sistemaId, comando);

    return json({
      ok: true,
      comando: comandoInsertado,
      emqx: publishResult.body,
      modo_prueba: !user,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("publish-command error", message);

    if (
      message.includes("SUPABASE_URL") ||
      message.includes("SUPABASE_SERVICE_ROLE_KEY") ||
      message.includes("Secretos EMQX") ||
      message.includes("esp32_alarma_01")
    ) {
      return json({ error: "Configuracion incompleta", detail: message }, 500);
    }

    return json({ error: "Error interno", detail: message }, 500);
  }
});

function adminClient() {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !serviceRole) {
    throw new Error("SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY no configurados");
  }

  return createClient(supabaseUrl, serviceRole, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

async function resolveUser(authHeader: string | null) {
  if (!authHeader?.startsWith("Bearer ")) {
    return null;
  }

  const token = authHeader.replace("Bearer ", "").trim();
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");

  if (!supabaseUrl || !anonKey || !token) {
    return null;
  }

  const client = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data, error } = await client.auth.getUser();
  if (error || !data.user) {
    return null;
  }

  return data.user;
}

async function resolveTargets(
  supabase: ReturnType<typeof createClient>,
  sistemaId: string | null,
  dispositivoId: string | null,
) {
  if (sistemaId && dispositivoId) {
    return { sistemaId, dispositivoId };
  }

  const { data: device, error } = await supabase
    .from("dispositivos")
    .select("id, sistema_id")
    .eq("mqtt_client_id", defaultClientId)
    .eq("activo", true)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!device) {
    throw new Error("No existe el dispositivo esp32_alarma_01");
  }

  return {
    sistemaId: sistemaId ?? device.sistema_id,
    dispositivoId: dispositivoId ?? device.id,
  };
}

async function applyRequestedSystemState(
  supabase: ReturnType<typeof createClient>,
  sistemaId: string,
  comando: string,
) {
  const update: Record<string, unknown> = {
    actualizado_en: new Date().toISOString(),
  };

  if (comando === "ARMAR") {
    update.armado = true;
  }

  if (comando === "DESARMAR") {
    update.armado = false;
    update.sirena_activa = false;
  }

  if (comando === "APAGAR_SIRENA") {
    update.sirena_activa = false;
  }

  if (Object.keys(update).length <= 1) {
    return;
  }

  const { error } = await supabase
    .from("sistemas_alarma")
    .update(update)
    .eq("id", sistemaId);

  if (error) {
    throw error;
  }
}

async function publishToEmqx(payload: Record<string, unknown>) {
  const apiUrl = Deno.env.get("EMQX_API_URL");
  const apiKey = Deno.env.get("EMQX_API_KEY");
  const apiSecret = Deno.env.get("EMQX_API_SECRET");

  if (!apiUrl || !apiKey || !apiSecret) {
    throw new Error("Secretos EMQX incompletos");
  }

  const response = await fetch(`${apiUrl.replace(/\/$/, "")}/publish`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${apiKey}:${apiSecret}`)}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      topic: topicComandos,
      payload: JSON.stringify(payload),
      payload_encoding: "plain",
      qos: 1,
      retain: false,
    }),
  });

  const responseBody = await response.json().catch(() => null);

  return {
    ok: response.ok,
    status: response.status,
    body: responseBody,
    message: responseBody?.message ?? response.statusText,
  };
}

function readString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}
