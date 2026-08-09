# ESP32Alarma

Alarma inteligente de intrusion con React Native, Expo Router, Supabase PostgreSQL, Edge Functions, EMQX Cloud y un ESP32 con dos sensores magneticos MC-38.

## Arquitectura

ESP32 publica cambios por MQTT TLS en EMQX Cloud. EMQX Data Integration envia esos mensajes por HTTP a la Edge Function `mqtt-ingest`. La funcion valida el secreto, valida dispositivo/sensor y ejecuta la RPC transaccional `registrar_evento_sensor` en Supabase. La app movil no se conecta a MQTT: lee Supabase y recibe cambios con Supabase Realtime.

Para comandos, la app invoca `publish-command`; la Edge Function valida el comando, inserta una fila `PENDIENTE`, publica el comando con la API HTTP de EMQX y el ESP32 confirma por MQTT para marcar `EJECUTADO` o `ERROR`.

Flujo:

```text
ESP32 -> MQTT TLS -> EMQX -> HTTP webhook -> mqtt-ingest -> PostgreSQL -> Realtime -> Expo
Expo -> publish-command -> comandos PENDIENTE -> EMQX HTTP API -> MQTT -> ESP32 -> ACK -> mqtt-ingest
```

## Estructura

```text
app/(tabs)/              Pantallas Inicio, Sensores, Historial, Configuracion
components/alarm/        Componentes visuales reutilizables
contexts/                Preferencia de tema
hooks/                   Hooks de datos, Realtime y tema
services/                Consultas Supabase y Edge Functions
types/                   Tipos de alarma
theme/                   Colores, espaciado y tipografia
supabase/functions/      Edge Functions
supabase/migrations/     Migracion aditiva MC-38
../esp32_alarma/alarma_esp32/ Firmware Arduino del ESP32
```

## Requisitos

- Node.js compatible con Expo SDK 54.
- Expo CLI mediante `npx expo`.
- Supabase CLI para migraciones y Edge Functions.
- Arduino IDE o Arduino CLI con ESP32, PubSubClient y ArduinoJson.

## App Expo

Instala dependencias si no existen:

```bash
npm install
```

Crea `.env` desde `.env.example`:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://TU_PROYECTO.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=TU_ANON_KEY
```

No pongas `service_role`, MQTT user/password ni secretos de EMQX en Expo.

Ejecucion:

```bash
npx expo start
npx expo start --android
```

## Supabase

Aplica la migracion sin borrar datos:

```bash
supabase db push
```

La migracion `supabase/migrations/migracion_sensores_mc38.sql`:

- Localiza `dispositivos.mqtt_client_id = 'esp32_alarma_01'`.
- Asegura puerta principal GPIO 27 y ventana GPIO 26 sin duplicar.
- Agrega indices.
- Agrega RPC `registrar_evento_sensor`.
- Habilita lectura RLS para app y deja escrituras sensibles detras de Edge Functions.
- Agrega tablas a `supabase_realtime` si existe la publicacion.

Consulta de verificacion:

```sql
select s.nombre, s.ubicacion, s.tipo, s.pin_gpio, s.estado_actual
from public.sensores s
join public.dispositivos d on d.id = s.dispositivo_id
where d.mqtt_client_id = 'esp32_alarma_01'
  and s.ubicacion in ('Puerta principal', 'Ventana')
order by s.pin_gpio desc;
```

## Edge Functions

Despliega:

```bash
supabase functions deploy mqtt-ingest
supabase functions deploy publish-command
```

Configura secretos en Supabase:

```bash
supabase secrets set SUPABASE_URL=https://TU_PROYECTO.supabase.co
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=TU_SERVICE_ROLE
supabase secrets set SUPABASE_ANON_KEY=TU_ANON_KEY
supabase secrets set MQTT_INGEST_SECRET=UN_SECRETO_LARGO
supabase secrets set EMQX_API_URL=https://TU_EMQX_API
supabase secrets set EMQX_API_KEY=TU_APP_ID
supabase secrets set EMQX_API_SECRET=TU_APP_SECRET
```

Modo de prueba sin Auth:

```bash
supabase secrets set ALLOW_TEST_COMMANDS=true
```

Usalo solo durante pruebas. Cuando agregues Supabase Auth, elimina `ALLOW_TEST_COMMANDS` o ponlo en `false`.

## EMQX Cloud

Broker:

- Host: `u6e85626.ala.us-east-1.emqxsl.com`
- Puerto: `8883`
- Protocolo: MQTT sobre TLS
- Client ID: `esp32_alarma_01`

Topicos:

- Publica telemetria: `alarma/esp32_01/telemetria`
- Publica estado retained: `alarma/esp32_01/estado`
- Suscribe comandos: `alarma/esp32_01/comandos`

Configura una regla/Data Integration que envie POST a:

```text
https://TU_PROYECTO.functions.supabase.co/mqtt-ingest
```

Headers:

```text
content-type: application/json
x-mqtt-ingest-secret: EL_VALOR_DE_MQTT_INGEST_SECRET
```

Incluye como body el payload MQTT o un objeto con `payload` y `topic`. No uses retain en telemetria ni comandos.

## ESP32

Carpeta: `../esp32_alarma/alarma_esp32`.

Copia `secrets.example.h` a `secrets.h` y completa:

```cpp
#define WIFI_SSID "..."
#define WIFI_PASSWORD "..."
#define MQTT_USERNAME "..."
#define MQTT_PASSWORD "..."
```

`secrets.h` esta ignorado por Git. El certificado CA existente `emqxsl-ca.crt` fue convertido a `certificates.h` y se valida con `WiFiClientSecure.setCACert`; no se usa `setInsecure()`.

Mapa de pines final:

| Funcion | GPIO |
| --- | --- |
| MC-38 puerta principal | 27 |
| MC-38 ventana | 26 |
| LED verde | 14 |
| LED rojo | 12 |
| Buzzer | 4 |

Los MC-38 usan `INPUT_PULLUP`. Si abierto/cerrado aparece invertido, cambia `CONTACT_OPEN_LEVEL` en `config.h`.

Bibliotecas Arduino:

- WiFi
- WiFiClientSecure
- PubSubClient
- ArduinoJson
- time.h

## JSON MQTT

Telemetria:

```json
{
  "event_id": "esp32_alarma_01-12345-puerta_principal",
  "dispositivo": "esp32_alarma_01",
  "sensor": "puerta_principal",
  "gpio": 27,
  "tipo": "MC-38",
  "estado": "ABIERTO",
  "sistema_armado": true,
  "alarma_activada": true,
  "timestamp": "2026-08-08T12:00:00Z"
}
```

Comandos:

```json
{"comando":"ARMAR"}
{"comando":"DESARMAR"}
{"comando":"APAGAR_SIRENA"}
{"comando":"PROBAR_SIRENA"}
```

Si el comando incluye `id`, el ESP32 publica confirmacion para actualizar `comandos.estado`.

## Agregar un tercer MC-38

1. Agrega el pin en `config.h`.
2. Agrega un elemento en `SENSOR_CONFIGS`.
3. Crea una migracion aditiva para insertar el sensor si no existe.
4. Agrega el filtro visual si quieres destacarlo en Historial.

## Verificacion

App:

```bash
npx tsc --noEmit
npm run lint
npx expo-doctor
```

ESP32:

```bash
arduino-cli compile --fqbn esp32:esp32:esp32 ../esp32_alarma/alarma_esp32
```

## Problemas frecuentes

- `supabaseUrl is required`: revisa `.env` y reinicia Expo.
- No llegan eventos: verifica la regla de EMQX, el header `x-mqtt-ingest-secret` y logs de `mqtt-ingest`.
- Comandos quedan `PENDIENTE`: verifica que EMQX envie tambien el topic de estado/ACK a `mqtt-ingest`.
- Sensor invertido: cambia `CONTACT_OPEN_LEVEL`.
- TLS falla: revisa fecha NTP y que `certificates.h` contenga la CA correcta.
