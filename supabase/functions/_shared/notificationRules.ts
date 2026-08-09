export const PUSH_CHANNEL_ID = "alarmas";
export const PUSH_TITLE_INTRUSION = "Intrusión detectada";
export const PUSH_BODY_DOOR =
  "Se abrió la puerta principal mientras la alarma estaba activada.";
export const PUSH_BODY_WINDOW =
  "Se abrió la ventana mientras la alarma estaba activada.";
export const PUSH_BODY_GENERIC =
  "Se detectó una intrusión mientras la alarma estaba activada.";

export type IntrusionLocation = "puerta_principal" | "ventana" | "desconocida";

export type RegistrarEventoResult = {
  insertado?: unknown;
  evento_id?: unknown;
  tipo_evento?: unknown;
  sensor_id?: unknown;
  estado_sensor?: unknown;
  sistema_armado?: unknown;
  alarma_activada?: unknown;
};

export type ExpoPushMessage = {
  to: string;
  sound: "default";
  title: string;
  body: string;
  priority: "high";
  channelId: string;
  data: {
    tipo: "INTRUSION";
    eventoId: string;
    sensorId: string;
    ubicacion: IntrusionLocation;
  };
};

export function isExpoPushToken(token: unknown): token is string {
  if (typeof token !== "string") {
    return false;
  }

  if (token.length < 20 || token.length > 200) {
    return false;
  }

  return /^ExponentPushToken\[[A-Za-z0-9_-]+\]$/.test(token) ||
    /^ExpoPushToken\[[A-Za-z0-9_-]+\]$/.test(token);
}

export function shouldNotifyIntrusion(result: unknown): result is RegistrarEventoResult {
  if (!result || typeof result !== "object" || Array.isArray(result)) {
    return false;
  }

  const eventResult = result as RegistrarEventoResult;

  return eventResult.insertado === true &&
    eventResult.tipo_evento === "INTRUSION" &&
    eventResult.estado_sensor === "ABIERTO" &&
    eventResult.sistema_armado === true &&
    eventResult.alarma_activada === true &&
    eventResult.evento_id !== null &&
    eventResult.evento_id !== undefined;
}

export function normalizeIntrusionLocation(value: unknown): IntrusionLocation {
  if (typeof value !== "string") {
    return "desconocida";
  }

  const normalized = value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\s-]+/g, "_");

  if (
    normalized === "puerta" ||
    normalized === "puerta_principal" ||
    normalized.includes("puerta_principal")
  ) {
    return "puerta_principal";
  }

  if (normalized === "ventana" || normalized.includes("ventana")) {
    return "ventana";
  }

  return "desconocida";
}

export function intrusionBodyForLocation(location: IntrusionLocation) {
  if (location === "puerta_principal") {
    return PUSH_BODY_DOOR;
  }

  if (location === "ventana") {
    return PUSH_BODY_WINDOW;
  }

  return PUSH_BODY_GENERIC;
}

export function buildIntrusionPushMessage(params: {
  token: string;
  eventoId: string | number;
  sensorId: string;
  ubicacion: unknown;
}): ExpoPushMessage {
  const ubicacion = normalizeIntrusionLocation(params.ubicacion);

  return {
    to: params.token,
    sound: "default",
    title: PUSH_TITLE_INTRUSION,
    body: intrusionBodyForLocation(ubicacion),
    priority: "high",
    channelId: PUSH_CHANNEL_ID,
    data: {
      tipo: "INTRUSION",
      eventoId: String(params.eventoId),
      sensorId: params.sensorId,
      ubicacion,
    },
  };
}

export function containsEmoji(text: string) {
  return /[\p{Emoji_Presentation}\uFE0F]/u.test(text);
}
