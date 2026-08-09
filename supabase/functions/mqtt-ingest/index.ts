import { createClient } from "npm:@supabase/supabase-js@2.110.7";

import { sendIntrusionPushNotification } from "../_shared/sendExpoPush.ts";
import { shouldNotifyIntrusion } from "../_shared/notificationRules.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-mqtt-ingest-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const estadosPermitidos = new Set(["ABIERTO", "CERRADO", "DESCONOCIDO"]);
const estadosComandoPermitidos = new Set(["EJECUTADO", "ERROR"]);
const canonicalDeviceId = "esp32_alarma_01";
const managedTopicPrefix = "alarma/esp32_01/";
const deviceAliases: Record<string, string> = {
  emqx_cloudbf4868: canonicalDeviceId,
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return json({ ok: true }, 200);
  }

  if (req.method !== "POST") {
    return json({ error: "Metodo no permitido" }, 405);
  }

  const expectedSecret = Deno.env.get("MQTT_INGEST_SECRET");
  const authSecret = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  const urlSecret = new URL(req.url).searchParams.get("secret");
  const receivedSecret = req.headers.get("x-mqtt-ingest-secret") ?? authSecret ?? urlSecret;

  if (!expectedSecret) {
    console.error("MQTT_INGEST_SECRET no configurado");
    return json({ error: "Servidor no configurado" }, 500);
  }

  if (!receivedSecret || receivedSecret !== expectedSecret) {
    console.warn("mqtt-ingest no autorizado", {
      hasHeaderSecret: Boolean(req.headers.get("x-mqtt-ingest-secret")),
      hasAuthorization: Boolean(req.headers.get("authorization")),
      hasUrlSecret: Boolean(urlSecret),
      contentType: req.headers.get("content-type"),
    });
    return json({ error: "No autorizado" }, 401);
  }

  const length = Number(req.headers.get("content-length") ?? "0");
  if (length > 8192) {
    return json({ error: "Payload demasiado grande" }, 413);
  }

  try {
    const supabase = adminClient();
    const rawBody = await req.text();

    if (!rawBody.trim()) {
      return json({ ok: true, tipo: "healthcheck" }, 200);
    }

    const body = parseJsonObject(rawBody);

    if (!body) {
      console.warn("mqtt-ingest JSON invalido", {
        bodySize: rawBody.length,
        preview: rawBody.slice(0, 180),
      });
      await logDebug(supabase, {
        autorizado: true,
        status: 400,
        tipo: "json_invalido",
        detalle: "No se pudo parsear el body como JSON",
        bodyPreview: rawBody,
      });
      return json({ error: "JSON invalido", hint: "Revisa el Body template de la accion HTTP en EMQX." }, 400);
    }

    if (Object.keys(body).length === 0) {
      return json({ ok: true, tipo: "healthcheck" }, 200);
    }

    const payload = normalizePayload(body);

    if (!payload || typeof payload !== "object") {
      await logDebug(supabase, {
        autorizado: true,
        status: 400,
        tipo: "payload_invalido",
        topic: readString(body.topic),
        detalle: "No se pudo obtener payload usable",
        bodyPreview: rawBody,
      });
      return json({ error: "JSON invalido" }, 400);
    }

    const topic = readString(body.topic);
    const dispositivoRecibido =
      readString(payload.dispositivo) ??
      readString(payload.clientid) ??
      readString(payload.client_id) ??
      readString(body.clientid) ??
      readString(body.client_id);
    const dispositivo = resolveDeviceId(dispositivoRecibido, topic);
    if (!dispositivo) {
      await logDebug(supabase, {
        autorizado: true,
        status: 400,
        tipo: "sin_dispositivo",
        topic,
        detalle: "Payload sin campo dispositivo",
        bodyPreview: rawBody,
        payloadPreview: payload,
      });
      return json({ error: "dispositivo requerido" }, 400);
    }

    const { data: device, error: deviceError } = await supabase
      .from("dispositivos")
      .select("id, sistema_id, mqtt_client_id")
      .eq("mqtt_client_id", dispositivo)
      .eq("activo", true)
      .maybeSingle();

    if (deviceError) {
      throw deviceError;
    }

    if (!device) {
      await logDebug(supabase, {
        autorizado: true,
        status: 403,
        tipo: "dispositivo_no_registrado",
        topic,
        detalle: dispositivoRecibido,
        bodyPreview: rawBody,
        payloadPreview: payload,
      });
      return json({ error: "dispositivo no registrado" }, 403);
    }

    const commandId = readNumber(payload.command_id) ?? readNumber(payload.id) ?? readNumber(body.command_id);
    const commandStatus = readString(payload.estado) ?? readString(payload.status);
    const commandName = readString(payload.comando);
    if ((commandId || commandName) && commandStatus && estadosComandoPermitidos.has(commandStatus)) {
      const resolvedCommandId =
        commandId ?? (await findLatestPendingCommandId(supabase, device.id, commandName));

      if (!resolvedCommandId) {
        await logDebug(supabase, {
          autorizado: true,
          status: 200,
          tipo: "ack_ignorado",
          topic: readString(body.topic),
          detalle: "Sin comando pendiente para confirmar",
          bodyPreview: rawBody,
          payloadPreview: payload,
        });
        return json({ ok: true, tipo: "confirmacion_comando_ignorada", motivo: "sin_comando_pendiente" }, 200);
      }

      const { error } = await supabase
        .from("comandos")
        .update({
          estado: commandStatus,
          ejecutado_en: new Date().toISOString(),
          datos_adicionales: {
            comando_confirmado: commandName,
            origen_confirmacion: "mqtt",
            command_id_recibido: commandId,
          },
        })
        .eq("id", resolvedCommandId)
        .eq("dispositivo_id", device.id);

      if (error) {
        throw error;
      }

      await logDebug(supabase, {
        autorizado: true,
        status: 200,
        tipo: "ack_comando",
        topic: readString(body.topic),
        detalle: `Comando ${resolvedCommandId} ${commandStatus}`,
        bodyPreview: rawBody,
        payloadPreview: payload,
      });

      return json({ ok: true, tipo: "confirmacion_comando", command_id: resolvedCommandId }, 200);
    }

    if (
      typeof payload.conectado === "boolean" &&
      (typeof payload.sistema_armado === "boolean" ||
        typeof payload.sirena_activa === "boolean" ||
        payload.sensores)
    ) {
      const updatesSistema: Record<string, unknown> = { actualizado_en: new Date().toISOString() };
      if (typeof payload.sistema_armado === "boolean") {
        updatesSistema.armado = payload.sistema_armado;
      }
      if (typeof payload.sirena_activa === "boolean") {
        updatesSistema.sirena_activa = payload.sirena_activa;
      }

      const { error: sistemaError } = await supabase
        .from("sistemas_alarma")
        .update(updatesSistema)
        .eq("id", device.sistema_id);

      if (sistemaError) {
        throw sistemaError;
      }

      if (payload.sensores && typeof payload.sensores === "object") {
        const sensores = payload.sensores as Record<string, unknown>;
        for (const [sensorKey, estadoValue] of Object.entries(sensores)) {
          const estadoSensor = readString(estadoValue);
          if (!estadoSensor || !estadosPermitidos.has(estadoSensor)) {
            continue;
          }

          await supabase.rpc("registrar_evento_sensor", {
            p_mqtt_client_id: dispositivo,
            p_estado_sensor: estadoSensor,
            p_gpio: null,
            p_sensor_id: sensorKey,
            p_event_id: null,
            p_origen: "mqtt_estado",
            p_datos_adicionales: { origen_estado_retenido: true },
          });
        }
      }
    }

    if (typeof payload.conectado === "boolean" && !payload.estado) {
      const { error } = await supabase
        .from("dispositivos")
        .update({
          conectado: payload.conectado,
          ultima_conexion: payload.conectado ? new Date().toISOString() : null,
          actualizado_en: new Date().toISOString(),
        })
        .eq("id", device.id);

      if (error) {
        throw error;
      }

      await logDebug(supabase, {
        autorizado: true,
        status: 200,
        tipo: "estado_dispositivo",
        topic: readString(body.topic),
        detalle: `conectado=${payload.conectado}`,
        bodyPreview: rawBody,
        payloadPreview: payload,
      });

      return json({ ok: true, tipo: "estado_dispositivo" }, 200);
    }

    const estado = readString(payload.estado);
    if (!estado || !estadosPermitidos.has(estado)) {
      await logDebug(supabase, {
        autorizado: true,
        status: 400,
        tipo: "estado_sensor_invalido",
        topic: readString(body.topic),
        detalle: `estado=${estado ?? "null"}`,
        bodyPreview: rawBody,
        payloadPreview: payload,
      });
      return json({ error: "estado_sensor invalido" }, 400);
    }

    const gpio = readNumber(payload.gpio);
    const sensorId = readString(payload.sensor);

    if (!gpio && !sensorId) {
      await logDebug(supabase, {
        autorizado: true,
        status: 400,
        tipo: "sensor_requerido",
        topic: readString(body.topic),
        detalle: "Sin sensor ni gpio",
        bodyPreview: rawBody,
        payloadPreview: payload,
      });
      return json({ error: "sensor o gpio requerido" }, 400);
    }

    const { data, error } = await supabase.rpc("registrar_evento_sensor", {
      p_mqtt_client_id: dispositivo,
      p_estado_sensor: estado,
      p_gpio: gpio,
      p_sensor_id: sensorId,
      p_event_id: readString(payload.event_id),
      p_origen: "mqtt",
      p_datos_adicionales: {
        topic: readString(body.topic),
        timestamp: readString(payload.timestamp),
        tipo: readString(payload.tipo),
        sistema_armado: typeof payload.sistema_armado === "boolean" ? payload.sistema_armado : null,
        alarma_activada: typeof payload.alarma_activada === "boolean" ? payload.alarma_activada : null,
      },
    });

    if (error) {
      console.error("Error registrando evento", error.message);
      await logDebug(supabase, {
        autorizado: true,
        status: 400,
        tipo: "evento_rechazado",
        topic: readString(body.topic),
        detalle: error.message,
        bodyPreview: rawBody,
        payloadPreview: payload,
      });
      return json({ error: "evento rechazado", detail: error.message }, 400);
    }

    await logDebug(supabase, {
      autorizado: true,
      status: 200,
      tipo: "evento_sensor",
      topic: readString(body.topic),
      detalle: JSON.stringify(data),
      bodyPreview: rawBody,
      payloadPreview: payload,
    });

    if (shouldNotifyIntrusion(data)) {
      const pushResult = await sendPushForIntrusionEvent(supabase, data);

      await logDebug(supabase, {
        autorizado: true,
        status: pushResult.failed > 0 ? 502 : 200,
        tipo: "push_intrusion",
        topic: readString(body.topic),
        detalle: JSON.stringify({
          evento_id: data.evento_id,
          attempted: pushResult.attempted,
          delivered: pushResult.delivered,
          failed: pushResult.failed,
          skipped: pushResult.skipped,
          errors: pushResult.errors,
        }),
        bodyPreview: null,
        payloadPreview: {
          evento_id: data.evento_id,
          sensor_id: data.sensor_id,
        },
      });
    }

    return json({ ok: true, resultado: data }, 200);
  } catch (error) {
    console.error("mqtt-ingest error", error instanceof Error ? error.message : String(error));
    return json({ error: "Error interno" }, 500);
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

function normalizePayload(body: Record<string, unknown>): Record<string, unknown> | null {
  const payloadCandidates = [
    body.payload,
    body.payload_str,
    body.payloadString,
    body.message,
    body.event,
  ];

  for (const candidate of payloadCandidates) {
    const directPayload = parseUnknownPayload(candidate);

    if (directPayload) {
      return directPayload;
    }

    if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
      const nested = candidate as Record<string, unknown>;
      const nestedPayload = parseUnknownPayload(nested.payload) ?? parseUnknownPayload(nested.payload_str);

      if (nestedPayload) {
        return nestedPayload;
      }

      if (nested.payload && typeof nested.payload === "object" && !Array.isArray(nested.payload)) {
        return nested.payload as Record<string, unknown>;
      }
    }
  }

  if (body.payload && typeof body.payload === "object") {
    return body.payload as Record<string, unknown>;
  }

  return body;
}

function readString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function readNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function resolveDeviceId(deviceId: string | null, topic: string | null) {
  if (deviceId === canonicalDeviceId) {
    return canonicalDeviceId;
  }

  if (deviceId && deviceAliases[deviceId]) {
    return deviceAliases[deviceId];
  }

  if (topic?.startsWith(managedTopicPrefix)) {
    return canonicalDeviceId;
  }

  return deviceId;
}

function parseUnknownPayload(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "string" || value.trim().length === 0) {
    return null;
  }

  const trimmed = value.trim();
  const parsed = parseJsonObject(trimmed);
  if (parsed) {
    return parsed;
  }

  try {
    const decoded = atob(trimmed);
    return parseJsonObject(decoded);
  } catch {
    return null;
  }
}

function parseJsonObject(value: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(value);

    if (typeof parsed === "string") {
      return parseJsonObject(parsed);
    }

    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }

    return null;
  } catch {
    return null;
  }
}

async function findLatestPendingCommandId(
  supabase: ReturnType<typeof createClient>,
  deviceId: string,
  commandName: string | null,
) {
  if (!commandName) {
    return null;
  }

  const { data, error } = await supabase
    .from("comandos")
    .select("id")
    .eq("dispositivo_id", deviceId)
    .eq("comando", commandName)
    .eq("estado", "PENDIENTE")
    .order("solicitado_en", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return typeof data?.id === "number" ? data.id : null;
}

async function logDebug(
  supabase: ReturnType<typeof createClient>,
  params: {
    autorizado: boolean;
    status: number;
    tipo: string;
    topic?: string | null;
    detalle?: string | null;
    bodyPreview?: string | null;
    payloadPreview?: unknown;
  },
) {
  const payloadPreview =
    typeof params.payloadPreview === "string"
      ? params.payloadPreview
      : params.payloadPreview
        ? JSON.stringify(params.payloadPreview)
        : null;

  const { error } = await supabase.from("mqtt_ingest_debug").insert({
    autorizado: params.autorizado,
    status: params.status,
    tipo: params.tipo,
    topic: params.topic ?? null,
    detalle: params.detalle?.slice(0, 500) ?? null,
    body_preview: params.bodyPreview?.slice(0, 1000) ?? null,
    payload_preview: payloadPreview?.slice(0, 1000) ?? null,
  });

  if (error) {
    console.warn("No se pudo guardar mqtt_ingest_debug", error.message);
  }
}

async function sendPushForIntrusionEvent(
  supabase: ReturnType<typeof createClient>,
  eventResult: {
    evento_id?: unknown;
    sensor_id?: unknown;
  },
) {
  const eventoId = readNumber(eventResult.evento_id) ?? readString(eventResult.evento_id);
  const sensorId = readString(eventResult.sensor_id);

  if (!eventoId || !sensorId) {
    return {
      attempted: 0,
      delivered: 0,
      failed: 1,
      invalidTokens: [],
      errors: ["Evento de intrusion sin evento_id o sensor_id"],
      responses: [],
      skipped: true,
    };
  }

  const { data: eventData, error } = await supabase
    .from("eventos")
    .select("id, sensor_id, sensores(nombre, ubicacion)")
    .eq("id", eventoId)
    .maybeSingle();

  if (error) {
    return {
      attempted: 0,
      delivered: 0,
      failed: 1,
      invalidTokens: [],
      errors: [error.message],
      responses: [],
      skipped: true,
    };
  }

  const sensorRelation = Array.isArray(eventData?.sensores)
    ? eventData?.sensores[0]
    : eventData?.sensores;

  return await sendIntrusionPushNotification(supabase, {
    eventoId,
    sensorId,
    ubicacion: sensorRelation?.ubicacion ?? sensorRelation?.nombre ?? null,
  });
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
