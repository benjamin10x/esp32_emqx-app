import {
  buildIntrusionPushMessage,
  type ExpoPushMessage,
  isExpoPushToken,
  normalizeIntrusionLocation,
} from "./notificationRules.ts";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_BATCH_SIZE = 100;

type SupabaseClientLike = {
  from: (table: string) => {
    select: (columns?: string) => unknown;
    insert: (values: unknown) => unknown;
    update: (values: unknown) => unknown;
  };
};

type QueryLike<T = unknown> = PromiseLike<{ data: T; error: null | { code?: string; message: string } }>;

type TokenRow = {
  token?: string | null;
  expo_push_token?: string | null;
};

type PushTicket = {
  status?: string;
  id?: string;
  message?: string;
  details?: {
    error?: string;
  };
};

export type ExpoPushSendResult = {
  attempted: number;
  delivered: number;
  failed: number;
  invalidTokens: string[];
  errors: string[];
  responses: unknown[];
};

export type IntrusionPushParams = {
  eventoId: string | number;
  sensorId: string;
  ubicacion: unknown;
};

export async function sendIntrusionPushNotification(
  supabase: SupabaseClientLike,
  params: IntrusionPushParams,
): Promise<ExpoPushSendResult & { skipped: boolean; deliveryId?: number | string | null }> {
  const deliveryInsert = await (supabase
    .from("push_notification_deliveries")
    .insert({
      evento_id: params.eventoId,
      tipo: "INTRUSION",
      estado: "PENDIENTE",
      datos: {
        sensor_id: params.sensorId,
        ubicacion: normalizeIntrusionLocation(params.ubicacion),
      },
    }) as {
      select: (columns: string) => { single: () => QueryLike<{ id: number | string }> };
    })
    .select("id")
    .single();

  if (deliveryInsert.error) {
    if (deliveryInsert.error.code === "23505") {
      return emptyResult({ skipped: true });
    }

    return {
      ...emptyResult({ skipped: true }),
      failed: 1,
      errors: [`No se pudo registrar la entrega push: ${deliveryInsert.error.message}`],
    };
  }

  const tokensQuery = supabase
    .from("push_tokens")
    .select("token, expo_push_token") as { eq: (column: string, value: unknown) => QueryLike<TokenRow[]> };
  const tokensResult = await tokensQuery.eq("activo", true);

  if (tokensResult.error) {
    await updateDelivery(supabase, deliveryInsert.data.id, {
      estado: "ERROR",
      ultimo_error: tokensResult.error.message,
      actualizado_en: new Date().toISOString(),
    });

    return {
      ...emptyResult({ skipped: false, deliveryId: deliveryInsert.data.id }),
      failed: 1,
      errors: [`No se pudieron consultar tokens push: ${tokensResult.error.message}`],
    };
  }

  const tokens = (tokensResult.data ?? [])
    .map((row) => row.token ?? row.expo_push_token)
    .filter(isExpoPushToken);

  if (tokens.length === 0) {
    await updateDelivery(supabase, deliveryInsert.data.id, {
      estado: "SIN_TOKENS",
      resultado: { attempted: 0 },
      actualizado_en: new Date().toISOString(),
    });

    return emptyResult({ skipped: false, deliveryId: deliveryInsert.data.id });
  }

  const messages = tokens.map((token) =>
    buildIntrusionPushMessage({
      token,
      eventoId: params.eventoId,
      sensorId: params.sensorId,
      ubicacion: params.ubicacion,
    })
  );

  const result = await sendExpoPushMessages(messages);

  if (result.invalidTokens.length > 0) {
    await markTokensInactive(supabase, result.invalidTokens);
  }

  await updateDelivery(supabase, deliveryInsert.data.id, {
    estado: result.failed > 0 ? "ERROR" : "ENVIADA",
    intentos: 1,
    ultimo_error: result.errors[0] ?? null,
    resultado: {
      attempted: result.attempted,
      delivered: result.delivered,
      failed: result.failed,
      invalidTokens: result.invalidTokens.length,
      responses: result.responses,
    },
    actualizado_en: new Date().toISOString(),
  });

  return {
    ...result,
    skipped: false,
    deliveryId: deliveryInsert.data.id,
  };
}

export async function sendExpoPushMessages(
  messages: ExpoPushMessage[],
  fetcher: typeof fetch = fetch,
): Promise<ExpoPushSendResult> {
  const result: ExpoPushSendResult = {
    attempted: messages.length,
    delivered: 0,
    failed: 0,
    invalidTokens: [],
    errors: [],
    responses: [],
  };

  for (const chunk of chunkMessages(messages, EXPO_BATCH_SIZE)) {
    try {
      const response = await fetcher(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(chunk.length === 1 ? chunk[0] : chunk),
      });

      const responseBody = await response.json().catch(() => null);
      result.responses.push(responseBody);

      if (!response.ok) {
        result.failed += chunk.length;
        result.errors.push(`Expo Push HTTP ${response.status}`);
        continue;
      }

      const tickets = Array.isArray(responseBody?.data) ? responseBody.data : [responseBody?.data];
      tickets.forEach((ticket: PushTicket | null, index: number) => {
        if (ticket?.status === "ok") {
          result.delivered += 1;
          return;
        }

        result.failed += 1;
        const message = ticket?.message ?? ticket?.details?.error ?? "Expo Push rechazo el mensaje";
        result.errors.push(message);

        if (ticket?.details?.error === "DeviceNotRegistered") {
          result.invalidTokens.push(chunk[index].to);
        }
      });
    } catch (error) {
      result.failed += chunk.length;
      result.errors.push(error instanceof Error ? error.message : String(error));
    }
  }

  return result;
}

function chunkMessages<T>(items: T[], size: number) {
  const chunks: T[][] = [];

  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }

  return chunks;
}

async function updateDelivery(
  supabase: SupabaseClientLike,
  deliveryId: string | number,
  values: Record<string, unknown>,
) {
  const result = await (supabase
    .from("push_notification_deliveries")
    .update(values) as { eq: (column: string, value: unknown) => QueryLike })
    .eq("id", deliveryId);

  if (result.error) {
    console.warn("No se pudo actualizar entrega push", result.error.message);
  }
}

async function markTokensInactive(supabase: SupabaseClientLike, tokens: string[]) {
  const result = await (supabase
    .from("push_tokens")
    .update({
      activo: false,
      actualizado_en: new Date().toISOString(),
    }) as { in: (column: string, values: unknown[]) => QueryLike })
    .in("token", tokens);

  if (result.error) {
    console.warn("No se pudieron desactivar tokens push invalidos", result.error.message);
  }
}

function emptyResult(options: { skipped: boolean; deliveryId?: string | number | null }) {
  return {
    attempted: 0,
    delivered: 0,
    failed: 0,
    invalidTokens: [],
    errors: [],
    responses: [],
    skipped: options.skipped,
    deliveryId: options.deliveryId ?? null,
  };
}
