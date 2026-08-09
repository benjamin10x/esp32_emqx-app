import { useEffect, useRef } from "react";
import { Alert, Vibration } from "react-native";

import { useSistemaAlarma } from "@/hooks/use-sistema-alarma";

export function AlarmNotifier() {
  const { sistema, eventos, enviarComando } = useSistemaAlarma();
  const lastIntrusionEventId = useRef<number | null>(null);
  const sirenWasActive = useRef(false);

  const ultimoEvento = eventos[0];
  const sirenaActiva = Boolean(sistema?.sirena_activa);

  useEffect(() => {
    if (!sirenaActiva) {
      sirenWasActive.current = false;
      return;
    }

    const intrusionEvent =
      ultimoEvento?.tipo_evento === "INTRUSION" ? ultimoEvento : null;

    if (intrusionEvent && lastIntrusionEventId.current === intrusionEvent.id) {
      sirenWasActive.current = true;
      return;
    }

    if (!intrusionEvent && sirenWasActive.current) {
      return;
    }

    if (intrusionEvent) {
      lastIntrusionEventId.current = intrusionEvent.id;
    }

    sirenWasActive.current = true;
    Vibration.vibrate([0, 700, 250, 700, 250, 1000]);
    Alert.alert(
      "INTRUSION DETECTADA",
      intrusionEvent?.sensores?.ubicacion
        ? `${intrusionEvent.sensores.ubicacion} fue abierto con el sistema armado.`
        : "La sirena esta activa. Revisa puerta principal y ventana.",
      [
        {
          text: "Apagar sirena",
          onPress: () => {
            void enviarComando("APAGAR_SIRENA");
          },
        },
        {
          text: "Desactivar alarma",
          style: "destructive",
          onPress: () => {
            void enviarComando("DESARMAR");
          },
        },
      ],
    );
  }, [enviarComando, sirenaActiva, ultimoEvento]);

  return null;
}
