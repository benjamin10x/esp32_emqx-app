import assert from "node:assert/strict";
import test from "node:test";

import {
  buildIntrusionPushMessage,
  containsEmoji,
  isExpoPushToken,
  PUSH_BODY_DOOR,
  PUSH_BODY_WINDOW,
  PUSH_TITLE_INTRUSION,
  shouldNotifyIntrusion,
} from "../supabase/functions/_shared/notificationRules.ts";
import { sendExpoPushMessages } from "../supabase/functions/_shared/sendExpoPush.ts";

const validToken = "ExponentPushToken[abcdefghijklmnopqrstuvwxyz123456]";

test("puerta abierta con alarma desarmada no notifica", () => {
  assert.equal(
    shouldNotifyIntrusion({
      insertado: true,
      evento_id: 1,
      tipo_evento: "APERTURA",
      estado_sensor: "ABIERTO",
      sistema_armado: false,
      alarma_activada: false,
    }),
    false,
  );
});

test("ventana abierta con alarma desarmada no notifica", () => {
  assert.equal(
    shouldNotifyIntrusion({
      insertado: true,
      evento_id: 2,
      tipo_evento: "APERTURA",
      estado_sensor: "ABIERTO",
      sistema_armado: false,
      alarma_activada: false,
    }),
    false,
  );
});

test("puerta abierta con alarma armada si notifica", () => {
  assert.equal(
    shouldNotifyIntrusion({
      insertado: true,
      evento_id: 3,
      tipo_evento: "INTRUSION",
      estado_sensor: "ABIERTO",
      sistema_armado: true,
      alarma_activada: true,
    }),
    true,
  );
});

test("ventana abierta con alarma armada si notifica", () => {
  assert.equal(
    shouldNotifyIntrusion({
      insertado: true,
      evento_id: 4,
      tipo_evento: "INTRUSION",
      estado_sensor: "ABIERTO",
      sistema_armado: true,
      alarma_activada: true,
    }),
    true,
  );
});

test("cierre no notifica", () => {
  assert.equal(
    shouldNotifyIntrusion({
      insertado: true,
      evento_id: 5,
      tipo_evento: "CIERRE",
      estado_sensor: "CERRADO",
      sistema_armado: true,
      alarma_activada: false,
    }),
    false,
  );
});

test("telemetria normal no notifica", () => {
  assert.equal(shouldNotifyIntrusion({ conectado: true, sistema_armado: true }), false);
});

test("evento duplicado no vuelve a notificar", () => {
  assert.equal(
    shouldNotifyIntrusion({
      insertado: false,
      motivo: "estado_sin_cambios",
      evento_id: 6,
      tipo_evento: "INTRUSION",
      estado_sensor: "ABIERTO",
      sistema_armado: true,
      alarma_activada: true,
    }),
    false,
  );
});

test("token invalido es rechazado", () => {
  assert.equal(isExpoPushToken("token-plano"), false);
  assert.equal(isExpoPushToken("ExpoPushToken[]"), false);
  assert.equal(isExpoPushToken(validToken), true);
});

test("payload de puerta es correcto", () => {
  const message = buildIntrusionPushMessage({
    token: validToken,
    eventoId: 7,
    sensorId: "sensor-puerta",
    ubicacion: "Puerta principal",
  });

  assert.equal(message.title, PUSH_TITLE_INTRUSION);
  assert.equal(message.body, PUSH_BODY_DOOR);
  assert.equal(message.channelId, "alarmas");
  assert.equal(message.priority, "high");
  assert.equal(message.sound, "default");
  assert.deepEqual(message.data, {
    tipo: "INTRUSION",
    eventoId: "7",
    sensorId: "sensor-puerta",
    ubicacion: "puerta_principal",
  });
});

test("payload de ventana es correcto", () => {
  const message = buildIntrusionPushMessage({
    token: validToken,
    eventoId: 8,
    sensorId: "sensor-ventana",
    ubicacion: "Ventana",
  });

  assert.equal(message.title, PUSH_TITLE_INTRUSION);
  assert.equal(message.body, PUSH_BODY_WINDOW);
  assert.deepEqual(message.data, {
    tipo: "INTRUSION",
    eventoId: "8",
    sensorId: "sensor-ventana",
    ubicacion: "ventana",
  });
});

test("no se utilizan emojis en titulo ni mensaje", () => {
  const doorMessage = buildIntrusionPushMessage({
    token: validToken,
    eventoId: 9,
    sensorId: "sensor-puerta",
    ubicacion: "Puerta principal",
  });
  const windowMessage = buildIntrusionPushMessage({
    token: validToken,
    eventoId: 10,
    sensorId: "sensor-ventana",
    ubicacion: "Ventana",
  });

  assert.equal(containsEmoji(doorMessage.title), false);
  assert.equal(containsEmoji(doorMessage.body), false);
  assert.equal(containsEmoji(windowMessage.title), false);
  assert.equal(containsEmoji(windowMessage.body), false);
});

test("falla de Expo Push no elimina el evento ni lanza error", async () => {
  const message = buildIntrusionPushMessage({
    token: validToken,
    eventoId: 11,
    sensorId: "sensor-puerta",
    ubicacion: "Puerta principal",
  });

  const result = await sendExpoPushMessages([message], async () =>
    new Response(JSON.stringify({ errors: [{ message: "Expo fallo" }] }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    })
  );

  assert.equal(result.attempted, 1);
  assert.equal(result.delivered, 0);
  assert.equal(result.failed, 1);
  assert.equal(result.errors.includes("Expo Push HTTP 500"), true);
});
