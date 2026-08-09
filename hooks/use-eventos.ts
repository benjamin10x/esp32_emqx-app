import { useCallback, useEffect, useRef, useState } from "react";

import { obtenerEventos } from "@/services/eventos-service";
import type { Evento } from "@/types/alarma";

export function useEventos(sistemaId?: string | null) {
  const mounted = useRef(true);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargarEventos = useCallback(async () => {
    try {
      setCargando(true);
      setError(null);
      const data = await obtenerEventos(sistemaId);
      if (mounted.current) {
        setEventos(data);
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
  }, [sistemaId]);

  useEffect(() => {
    mounted.current = true;
    void cargarEventos();

    return () => {
      mounted.current = false;
    };
  }, [cargarEventos]);

  return { eventos, cargando, error, cargarEventos };
}
