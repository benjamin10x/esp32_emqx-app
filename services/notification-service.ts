import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";

import { supabase } from "@/lib/supabase";

export const ALARM_NOTIFICATION_CHANNEL_ID = "alarmas";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    priority: Notifications.AndroidNotificationPriority.MAX,
  }),
});

export function useRemoteNotifications() {
  const initialized = useRef(false);
  const handledResponses = useRef(new Set<string>());

  useEffect(() => {
    if (initialized.current) {
      return;
    }

    initialized.current = true;
    let mounted = true;

    void registerForRemoteNotifications();

    const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
      handleNotificationResponse(response, handledResponses.current);
    });

    const initialResponse = Notifications.getLastNotificationResponse?.();
    if (initialResponse) {
      setTimeout(() => {
        if (mounted) {
          handleNotificationResponse(initialResponse, handledResponses.current);
        }
      }, 0);
    }

    return () => {
      mounted = false;
      responseSubscription.remove();
    };
  }, []);
}

async function registerForRemoteNotifications() {
  if (Platform.OS === "web") {
    return;
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(ALARM_NOTIFICATION_CHANNEL_ID, {
      name: "Alarmas",
      importance: Notifications.AndroidImportance.MAX,
      sound: "default",
      enableVibrate: true,
      vibrationPattern: [0, 700, 250, 700, 250, 1000],
      enableLights: true,
      lightColor: "#EF4444",
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }

  if (!Device.isDevice) {
    console.warn("Las notificaciones push remotas de Nox requieren un telefono fisico.");
    return;
  }

  const projectId = getProjectId();
  if (!projectId) {
    console.warn("No se encontro extra.eas.projectId para registrar Expo Push Token.");
    return;
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
    console.warn("Permiso de notificaciones rechazado.");
    return;
  }

  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });

    if (!token) {
      console.warn("Expo no devolvio Push Token.");
      return;
    }

    await registerTokenInSupabase(token);
  } catch (error) {
    console.warn(
      "No se pudo registrar Expo Push Token",
      error instanceof Error ? error.message : String(error),
    );
  }
}

async function registerTokenInSupabase(token: string) {
  const { error } = await supabase.functions.invoke("register-push-token", {
    body: {
      token,
      plataforma: Platform.OS,
      dispositivo: Device.modelName,
    },
  });

  if (error) {
    throw error;
  }

  console.log(`Expo Push Token registrado para Nox: ${maskToken(token)}`);
}

function handleNotificationResponse(
  response: Notifications.NotificationResponse,
  handledResponses: Set<string>,
) {
  const responseId = `${response.notification.request.identifier}:${response.actionIdentifier}`;

  if (handledResponses.has(responseId)) {
    return;
  }

  handledResponses.add(responseId);
  const data = response.notification.request.content.data ?? {};
  const tipo = readString(data.tipo);

  if (tipo !== "INTRUSION") {
    return;
  }

  const eventoId = readString(data.eventoId);
  const sensorId = readString(data.sensorId);
  const ubicacion = readString(data.ubicacion);

  router.push({
    pathname: "/historial",
    params: {
      ...(eventoId ? { eventoId } : {}),
      ...(sensorId ? { sensorId } : {}),
      ...(ubicacion ? { ubicacion } : {}),
    },
  });
}

function getProjectId() {
  return Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? null;
}

function readString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function maskToken(token: string) {
  if (token.length <= 18) {
    return "[oculto]";
  }

  return `${token.slice(0, 14)}...${token.slice(-4)}`;
}
