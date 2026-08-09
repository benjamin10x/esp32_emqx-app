import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";

import { obtenerComandos, publicarComando } from "@/services/comandos-service";
import { obtenerEventos } from "@/services/eventos-service";
import { obtenerSensores } from "@/services/sensores-service";
import {
  obtenerDispositivoEsp32,
  obtenerSistemaPrincipal,
} from "@/services/sistemas-service";
import type {
  Comando,
  ComandoAlarma,
  DashboardAlarma,
  Dispositivo,
  Evento,
  Sensor,
  SistemaAlarma,
} from "@/types/alarma";

import { useRealtimeAlarma } from "./use-realtime-alarma";

export function useSistemaAlarma() {
  const mounted = useRef(true);
  const [sistema, setSistema] = useState<SistemaAlarma | null>(null);
  const [dispositivo, setDispositivo] = useState<Dispositivo | null>(null);
  const [sensores, setSensores] = useState<Sensor[]>([]);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [comandos, setComandos] = useState<Comando[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [comandoEnCurso, setComandoEnCurso] = useState<ComandoAlarma | null>(null);

  const cargar = useCallback(async (silent = false) => {
    try {
      if (!silent) {
        setCargando(true);
      }
      setError(null);

      const [sistemaActual, dispositivoActual] = await Promise.all([
        obtenerSistemaPrincipal(),
        obtenerDispositivoEsp32(),
      ]);

      const [sensoresActuales, eventosActuales, comandosActuales] = await Promise.all([
        obtenerSensores(dispositivoActual?.id),
        obtenerEventos(sistemaActual?.id),
        obtenerComandos(sistemaActual?.id),
      ]);

      if (!mounted.current) {
        return;
      }

      setSistema(sistemaActual);
      setDispositivo(dispositivoActual);
      setSensores(sensoresActuales);
      setEventos(eventosActuales);
      setComandos(comandosActuales);
    } catch (currentError) {
      if (mounted.current) {
        setError(currentError instanceof Error ? currentError.message : "Error desconocido.");
      }
    } finally {
      if (mounted.current) {
        setCargando(false);
        setRefrescando(false);
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void cargar();

    return () => {
      mounted.current = false;
    };
  }, [cargar]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (mounted.current && AppState.currentState === "active") {
        void cargar(true);
      }
    }, 4000);

    return () => {
      clearInterval(interval);
    };
  }, [cargar]);

  useRealtimeAlarma(
    useCallback(() => {
      void cargar(true);
    }, [cargar]),
  );

  const refrescar = useCallback(() => {
    setRefrescando(true);
    void cargar(true);
  }, [cargar]);

  const enviarComando = useCallback(
    async (comando: ComandoAlarma) => {
      if (comandoEnCurso) {
        return null;
      }

      try {
        setComandoEnCurso(comando);
        setError(null);
        const comandoCreado = await publicarComando({
          sistemaId: sistema?.id,
          dispositivoId: dispositivo?.id,
          comando,
        });
        await cargar(true);
        return comandoCreado;
      } catch (currentError) {
        const message =
          currentError instanceof Error ? currentError.message : "No se pudo enviar el comando.";
        setError(message);
        return null;
      } finally {
        if (mounted.current) {
          setComandoEnCurso(null);
        }
      }
    },
    [cargar, comandoEnCurso, dispositivo?.id, sistema?.id],
  );

  const dashboard: DashboardAlarma = useMemo(
    () => ({
      sistema,
      dispositivo,
      sensores,
      eventos,
      comandos,
    }),
    [comandos, dispositivo, eventos, sensores, sistema],
  );

  return {
    ...dashboard,
    cargando,
    refrescando,
    error,
    comandoEnCurso,
    cargar,
    refrescar,
    enviarComando,
  };
}
