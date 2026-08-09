# Nox

Nox es una alarma inteligente de intrusion con React Native, Expo Router, Supabase PostgreSQL, Edge Functions, EMQX Cloud y un ESP32 con dos sensores magneticos MC-38: puerta principal y ventana.

No usa sensores ambientales, LCD, ultrasonico ni sensor de movimiento.

## Arquitectura

```text
MC-38 -> ESP32 -> EMQX Cloud -> HTTP webhook -> mqtt-ingest -> Supabase -> Expo Push -> Android -> Nox
Nox -> register-push-token -> Supabase push_tokens
Nox -> publish-command -> EMQX HTTP API -> MQTT -> ESP32 -> ACK -> mqtt-ingest
```

La app movil no depende de MQTT directo ni de Supabase Realtime para entregar alertas push remotas. Realtime sigue usandose para refrescar la interfaz cuando la app esta abierta, pero las notificaciones de intrusion se envian desde backend mediante Expo Push API.

## Estructura

```text
app/(tabs)/                         Pantallas Inicio, Sensores, Historial, Configuracion
components/alarm/                   Componentes visuales
hooks/                              Hooks de datos, Realtime y tema
services/notification-service.ts    Registro de Expo Push Token y navegacion al tocar alertas
supabase/functions/mqtt-ingest      Webhook HTTP de EMQX
supabase/functions/register-push-token
supabase/functions/_shared          Reglas y envio Expo Push
supabase/migrations/005_push_notifications.sql
../esp32_alarma/alarma_esp32/       Firmware Arduino del ESP32
```

## Identidad visual

El nombre oficial en la interfaz, configuracion y documentacion es `Nox`.

Logos existentes:

```text
assets/images/logo.png
assets/images/logoVertical.png
```

`logo.png` se usa como simbolo compacto. `logoVertical.png` se usa en espacios horizontales y debe renderizarse con `contentFit="contain"` o `resizeMode="contain"` para no deformarlo.

El icono pequeno de notificaciones Android no debe usar un logo multicolor. Si se quiere personalizar, agrega una silueta monocromatica blanca con fondo transparente en:

```text
assets/images/notification-icon.png
```

Formato recomendado: PNG transparente, monocromatico blanco, 96 x 96 px o mayor siguiendo densidades Android. Luego agrega `icon` al plugin `expo-notifications`.

## App Expo

Instala dependencias:

```bash
npm install
```

Variables publicas de Expo:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://TU_PROYECTO.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=TU_ANON_KEY
```

No coloques `SUPABASE_SERVICE_ROLE_KEY`, credenciales MQTT, credenciales EMQX ni credenciales Firebase privadas en Expo.

Desarrollo:

```bash
npx expo start
npx expo start --android
```

Las notificaciones push remotas no funcionan en Expo Go. Usa una development build o una build de produccion.

## Registro del telefono

`services/notification-service.ts`:

- Configura `Notifications.setNotificationHandler`.
- Crea el canal Android `alarmas` con prioridad maxima, sonido, vibracion y luz roja.
- Solicita permiso de notificaciones.
- Valida que se use un telefono fisico.
- Obtiene `Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId`.
- Registra el token con `register-push-token`.
- No imprime el token completo.
- Abre `/historial` al tocar una notificacion de intrusion.

## Supabase

Migracion nueva:

```text
supabase/migrations/005_push_notifications.sql
```

Tablas agregadas:

```text
public.push_tokens
public.push_notification_deliveries
```

`push_tokens` guarda Expo Push Tokens activos con token unico, plataforma, dispositivo, usuario opcional, fecha de creacion y fecha de actualizacion. RLS esta habilitado y no hay politicas de lectura publica.

`push_notification_deliveries` guarda una entrega unica por `eventos.id`. La restriccion `push_notification_deliveries_evento_id_unique` evita enviar dos veces la misma notificacion para el mismo evento.

Aplicar sin borrar datos:

```bash
npx supabase migration list
npx supabase db push
```

No uses `supabase db reset` contra el proyecto remoto.

## Edge Functions

Despliegue:

```bash
npx supabase functions deploy register-push-token
npx supabase functions deploy mqtt-ingest
npx supabase functions deploy publish-command
```

URLs esperadas:

```text
https://TU_PROYECTO.functions.supabase.co/register-push-token
https://TU_PROYECTO.functions.supabase.co/mqtt-ingest
https://TU_PROYECTO.functions.supabase.co/publish-command
```

Secretos requeridos en Supabase, sin valores reales:

```bash
npx supabase secrets set SUPABASE_URL=https://TU_PROYECTO.supabase.co
npx supabase secrets set SUPABASE_SERVICE_ROLE_KEY=TU_SERVICE_ROLE
npx supabase secrets set SUPABASE_ANON_KEY=TU_ANON_KEY
npx supabase secrets set MQTT_INGEST_SECRET=UN_SECRETO_LARGO
npx supabase secrets set EMQX_API_URL=https://TU_EMQX_API
npx supabase secrets set EMQX_API_KEY=TU_APP_ID
npx supabase secrets set EMQX_API_SECRET=TU_APP_SECRET
```

`register-push-token` acepta solo `POST` y `OPTIONS`, recibe solo `token`, `plataforma` y `dispositivo`, valida Expo Push Token, hace upsert con Service Role y no devuelve secretos ni el token completo.

`mqtt-ingest` envia push solo cuando `registrar_evento_sensor` devuelve un evento nuevo:

```json
{
  "insertado": true,
  "tipo_evento": "INTRUSION",
  "estado_sensor": "ABIERTO",
  "sistema_armado": true,
  "alarma_activada": true
}
```

Si Expo Push falla, el evento queda guardado y `mqtt-ingest` responde correctamente a EMQX.

## Firebase Android

Expo Push en Android requiere credenciales FCM para builds reales.

Pasos manuales:

1. Abre [Firebase Console](https://console.firebase.google.com/).
2. Crea o abre el proyecto Firebase de Nox.
3. En Project settings, abre General.
4. En Your apps, presiona Add app y selecciona Android.
5. En Android package name coloca exactamente:

```text
com.benylip.ESP32Alarma
```

6. Usa `Nox` como app nickname.
7. Descarga `google-services.json`.
8. Guarda el archivo en:

```text
google-services.json
```

9. No lo subas a Git; `.gitignore` ya lo excluye.
10. En `app.json`, agrega cuando el archivo exista:

```json
"android": {
  "googleServicesFile": "./google-services.json"
}
```

11. En Firebase Console, abre Project settings -> Cloud Messaging.
12. Verifica que Firebase Cloud Messaging API HTTP V1 este habilitada.
13. Registra la credencial en EAS:

```bash
npx eas-cli@latest credentials
```

Selecciona Android, elige el proyecto Nox, luego Push Notifications, y sube o vincula la credencial FCM que EAS solicite. Comprueba despues con:

```bash
npx eas-cli@latest credentials --platform android
```

## EAS

`eas.json` incluye perfiles `development`, `preview` y `production`.

Comandos:

```bash
npx eas-cli@latest login
npx eas-cli@latest build:configure
npx eas-cli@latest build --profile development --platform android
npx expo start --dev-client
```

No ejecutes builds remotos hasta tener Firebase/FCM configurado. El Project ID actual esta en `app.json`:

```text
0c414e90-eac7-4f59-9968-4095a5d89217
```

## EMQX Cloud

Topics actuales:

```text
alarma/esp32_01/telemetria
alarma/esp32_01/estado
alarma/esp32_01/comandos
```

`mqtt-ingest` acepta `x-mqtt-ingest-secret`, `Authorization: Bearer ...` o `?secret=...`, pero se recomienda el header `x-mqtt-ingest-secret`.

### Verificacion manual de EMQX Cloud

En la consola de EMQX Cloud revisa:

- Rule: escucha los topics de telemetria y estado.
- SQL de la regla: debe seleccionar `topic`, `clientid` y `payload`.
- Topics escuchados: `alarma/esp32_01/telemetria` y `alarma/esp32_01/estado`.
- Connector HTTP: debe apuntar a Supabase Edge Functions.
- URL base: `https://TU_PROYECTO.functions.supabase.co`.
- URL Path: `/mqtt-ingest`.
- Metodo: `POST`.
- Header `content-type`: `application/json`.
- Header `x-mqtt-ingest-secret`: `EL_MISMO_VALOR_CONFIGURADO_EN_SUPABASE`.
- Body enviado: debe incluir `topic`, `clientid` y `payload`.
- Estado del connector: conectado.
- Metricas: exitos incrementa en 2xx; error no debe incrementarse durante pruebas validas.

Body recomendado para la accion HTTP:

```json
{
  "topic": "${topic}",
  "clientid": "${clientid}",
  "payload": ${payload}
}
```

Si EMQX requiere payload como texto, usa:

```json
{
  "topic": "${topic}",
  "clientid": "${clientid}",
  "payload": "${payload}"
}
```

Payload de prueba para puerta desde MQTT Client de EMQX:

```json
{
  "event_id": "test-puerta-001",
  "dispositivo": "esp32_alarma_01",
  "sensor": "puerta_principal",
  "gpio": 27,
  "tipo": "MC-38",
  "estado": "ABIERTO",
  "sistema_armado": true,
  "alarma_activada": true,
  "timestamp": "2026-08-09T12:00:00Z"
}
```

Publica en:

```text
alarma/esp32_01/telemetria
```

Payload de prueba para ventana:

```json
{
  "event_id": "test-ventana-001",
  "dispositivo": "esp32_alarma_01",
  "sensor": "ventana",
  "gpio": 26,
  "tipo": "MC-38",
  "estado": "ABIERTO",
  "sistema_armado": true,
  "alarma_activada": true,
  "timestamp": "2026-08-09T12:01:00Z"
}
```

Resultado esperado en Supabase: una fila nueva en `eventos` con `tipo_evento = 'INTRUSION'`, una fila en `push_notification_deliveries` y diagnostico `push_intrusion` en `mqtt_ingest_debug`.

Resultado esperado en Android: notificacion con titulo `Intrusión detectada`, sonido, vibracion, prioridad alta y apertura de Historial al tocarla.

Tabla de configuracion EMQX:

| Campo de EMQX | Valor que debo colocar |
| --- | --- |
| Rule SQL topics | `alarma/esp32_01/telemetria`, `alarma/esp32_01/estado` |
| Connector URL base | `https://TU_PROYECTO.functions.supabase.co` |
| URL Path | `/mqtt-ingest` |
| Metodo | `POST` |
| Header content-type | `application/json` |
| Header x-mqtt-ingest-secret | `EL_MISMO_VALOR_CONFIGURADO_EN_SUPABASE` |
| Body | JSON con `topic`, `clientid`, `payload` |

## Prueba completa

1. Instala una development build de Nox en un telefono Android fisico.
2. Acepta el permiso de notificaciones.
3. Verifica en Supabase:

```sql
select id, plataforma, dispositivo, activo, creado_en
from public.push_tokens
order by creado_en desc
limit 5;
```

4. Arma el sistema desde Nox.
5. Abre el MC-38 de puerta principal.
6. Confirma:

```sql
select id, tipo_evento, estado_sensor, sistema_armado, alarma_activada
from public.eventos
order by fecha_evento desc
limit 5;
```

7. Verifica que llegue la notificacion Android.
8. Toca la notificacion y confirma que Nox abre Historial.
9. Repite con el MC-38 de ventana.

Prueba sin hardware: publica los payloads de prueba desde MQTT Client de EMQX.

## Verificaciones locales

```bash
npx tsc --noEmit
npm run lint
npm test
npx expo-doctor
```

## Problemas frecuentes

- No aparece permiso de notificaciones: no estas usando development build o produccion.
- No hay token en `push_tokens`: revisa `extra.eas.projectId`, telefono fisico y permisos.
- Expo Push devuelve `DeviceNotRegistered`: reinstala la app y registra de nuevo; Nox desactiva ese token.
- No llegan eventos: revisa regla EMQX, header `x-mqtt-ingest-secret` y logs de `mqtt-ingest`.
- Comandos quedan `PENDIENTE`: verifica que EMQX envie ACK al webhook.
- No llegan push pero hay eventos: revisa FCM en Firebase y credenciales EAS.

## Secretos

No guardar en Git:

```text
.env
.env.*
google-services.json
*.pem
secrets.h
```

Secretos requeridos:

```text
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
SUPABASE_ANON_KEY
MQTT_INGEST_SECRET
EMQX_API_URL
EMQX_API_KEY
EMQX_API_SECRET
Credenciales FCM de Firebase/EAS
```
