import { createClient } from "npm:@supabase/supabase-js@2.110.7";

import { isExpoPushToken } from "../_shared/notificationRules.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const allowedPlatforms = new Set(["android", "ios"]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return json({ ok: true }, 200);
  }

  if (req.method !== "POST") {
    return json({ error: "Metodo no permitido" }, 405);
  }

  try {
    const body = await req.json().catch(() => null);

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ error: "JSON invalido" }, 400);
    }

    const token = readString((body as Record<string, unknown>).token);
    const plataforma = readString((body as Record<string, unknown>).plataforma)?.toLowerCase() ?? "android";
    const dispositivo = readOptionalString((body as Record<string, unknown>).dispositivo, 120);

    if (!isExpoPushToken(token)) {
      return json({ error: "Expo Push Token invalido" }, 400);
    }

    if (!allowedPlatforms.has(plataforma)) {
      return json({ error: "Plataforma invalida" }, 400);
    }

    const supabase = adminClient();
    const user = await resolveUser(req.headers.get("authorization"));

    const { data, error } = await supabase
      .from("push_tokens")
      .upsert(
        {
          token,
          expo_push_token: token,
          plataforma,
          dispositivo,
          usuario_id: user?.id ?? null,
          activo: true,
          actualizado_en: new Date().toISOString(),
        },
        { onConflict: "token" },
      )
      .select("id, plataforma, activo, actualizado_en")
      .single();

    if (error) {
      console.error("register-push-token upsert error", error.message);
      return json({ error: "No se pudo registrar el token" }, 500);
    }

    return json({ ok: true, registro: data }, 200);
  } catch (error) {
    console.error("register-push-token error", error instanceof Error ? error.message : String(error));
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

function readString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function readOptionalString(value: unknown, maxLength: number) {
  const stringValue = readString(value);

  if (!stringValue) {
    return null;
  }

  return stringValue.slice(0, maxLength);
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
