export const MQTT_CLIENT_ID = "esp32_alarma_01";

export const MQTT_TOPICS = {
  telemetry: "alarma/esp32_01/telemetria",
  state: "alarma/esp32_01/estado",
  commands: "alarma/esp32_01/comandos",
} as const;

export const EXPECTED_SENSORS = [
  {
    id: "puerta_principal",
    nombre: "Sensor puerta principal",
    ubicacion: "Puerta principal",
    tipo: "MC-38",
    pin_gpio: 27,
  },
  {
    id: "ventana",
    nombre: "Sensor ventana",
    ubicacion: "Ventana",
    tipo: "MC-38",
    pin_gpio: 26,
  },
] as const;
