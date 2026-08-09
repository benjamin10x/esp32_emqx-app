import { useEffect } from "react";

import { cancelarSuscripcion, suscribirAlarma } from "@/services/realtime-service";

export function useRealtimeAlarma(onChange: () => void) {
  useEffect(() => {
    const channel = suscribirAlarma(onChange);

    return () => {
      void cancelarSuscripcion(channel);
    };
  }, [onChange]);
}
