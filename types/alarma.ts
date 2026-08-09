export type SensorEstado = "ABIERTO" | "CERRADO" | "DESCONOCIDO";

export type TipoEvento = "APERTURA" | "CIERRE" | "INTRUSION";

export type ComandoAlarma =
  | "ARMAR"
  | "DESARMAR"
  | "APAGAR_SIRENA"
  | "PROBAR_SIRENA";

export type EstadoComando = "PENDIENTE" | "EJECUTADO" | "ERROR";

export type ThemePreference = "system" | "light" | "dark";

export type SistemaAlarma = {
  id: string;
  nombre: string | null;
  armado: boolean;
  sirena_activa: boolean;
  creado_en: string | null;
  actualizado_en: string | null;
};

export type Dispositivo = {
  id: string;
  sistema_id: string;
  nombre: string | null;
  mqtt_client_id: string;
  activo: boolean;
  conectado: boolean;
  ultima_conexion: string | null;
  creado_en: string | null;
  actualizado_en: string | null;
};

export type Sensor = {
  id: string;
  dispositivo_id: string;
  nombre: string | null;
  ubicacion: string | null;
  tipo: string | null;
  pin_gpio: number | null;
  estado_actual: SensorEstado;
  activo: boolean;
  ultimo_cambio: string | null;
  creado_en: string | null;
  actualizado_en: string | null;
};

export type Evento = {
  id: number;
  sistema_id: string;
  dispositivo_id: string | null;
  sensor_id: string | null;
  tipo_evento: TipoEvento;
  estado_sensor: SensorEstado | null;
  sistema_armado: boolean | null;
  alarma_activada: boolean | null;
  origen: string | null;
  fecha_evento: string;
  datos_adicionales: Record<string, unknown> | null;
  sensores?: Pick<Sensor, "nombre" | "ubicacion" | "pin_gpio"> | null;
};

export type Comando = {
  id: number;
  sistema_id: string;
  dispositivo_id: string | null;
  comando: ComandoAlarma;
  estado: EstadoComando;
  solicitado_en: string;
  ejecutado_en: string | null;
  datos_adicionales: Record<string, unknown> | null;
};

export type DashboardAlarma = {
  sistema: SistemaAlarma | null;
  dispositivo: Dispositivo | null;
  sensores: Sensor[];
  eventos: Evento[];
  comandos: Comando[];
};
