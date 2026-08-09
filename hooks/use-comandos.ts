import { useCallback, useEffect, useRef, useState } from "react";

import { obtenerComandos } from "@/services/comandos-service";
import type { Comando } from "@/types/alarma";

export function useComandos(sistemaId?: string | null) {
  const mounted = useRef(true);
  const [comandos, setComandos] = useState<Comando[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargarComandos = useCallback(async () => {
    try {
      setCargando(true);
      setError(null);
      const data = await obtenerComandos(sistemaId);
      if (mounted.current) {
        setComandos(data);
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
    void cargarComandos();

    return () => {
      mounted.current = false;
    };
  }, [cargarComandos]);

  return { comandos, cargando, error, cargarComandos };
}
