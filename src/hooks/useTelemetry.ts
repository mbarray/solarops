"use client";

import { useEffect, useRef, useState } from "react";
import { useRefreshInterval } from "@/components/i18n/RefreshIntervalProvider";
import type { TelemetryEvent } from "@/types";

export type ConnectionStatus = "connecting" | "connected" | "disconnected";

/**
 * Live telemetry via authenticated polling of /api/telemetry/live.
 * Poll interval follows the shared refresh-period control.
 */
export function useTelemetry(options?: {
  stationId?: number;
  onEvent?: (event: TelemetryEvent) => void;
}) {
  const { intervalMs } = useRefreshInterval();
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [lastEvent, setLastEvent] = useState<TelemetryEvent | null>(null);
  const onEventRef = useRef(options?.onEvent);
  const stationIdRef = useRef(options?.stationId);
  onEventRef.current = options?.onEvent;
  stationIdRef.current = options?.stationId;

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function poll() {
      try {
        const params = new URLSearchParams();
        if (stationIdRef.current) {
          params.set("station_id", String(stationIdRef.current));
        }
        const qs = params.toString();
        const res = await fetch(`/api/telemetry/live${qs ? `?${qs}` : ""}`, {
          credentials: "same-origin",
          cache: "no-store",
        });

        if (cancelled) return;

        if (!res.ok) {
          setStatus("disconnected");
          timer = setTimeout(poll, intervalMs);
          return;
        }

        const data = (await res.json()) as { events?: TelemetryEvent[] };
        setStatus("connected");
        const events = data.events ?? [];
        for (const event of events) {
          setLastEvent(event);
          onEventRef.current?.(event);
        }
      } catch {
        if (!cancelled) setStatus("disconnected");
      }

      if (!cancelled) {
        timer = setTimeout(poll, intervalMs);
      }
    }

    setStatus("connecting");
    void poll();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [intervalMs]);

  return { status, lastEvent };
}
