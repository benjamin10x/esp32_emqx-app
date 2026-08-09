import { useCallback, useEffect, useRef, useState } from "react";

import { obtenerSensores } from "@/services/sensores-service";
import type { Sensor } from "@/types/alarma";

export function useSensores(dispositivoId?: string | null) {
  const mounted = useRef(true);
  const [sensores, setSensores] = useState<Sensor[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargarSensores = useCallback(async () => {
    try {
      setCargando(true);
      setError(null);
      const data = await obtenerSensores(dispositivoId);
      if (mounted.current) {
        setSensores(data);
      }
    } catch (currentError) {
      if (mounted.current) {
        setError(currentError instanceof Error ? currentError.message : "Error desconocido.");
      }
    } finally {
      if (mounted.current) {
        setCargando(false);
      }
    }
  }, [dispositivoId]);

  useEffect(() => {
    mounted.current = true;
    void cargarSensores();

    return () => {
      mounted.current = false;
    };
  }, [cargarSensores]);

  return { sensores, cargando, error, cargarSensores };
}
