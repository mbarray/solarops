"use client";

import { useEffect, useRef, useState } from "react";
import type { TelemetryEvent } from "@/types";

const WS_URL =
  process.env.NEXT_PUBLIC_TELEMETRY_WS_URL ?? "ws://localhost:3001";

export type ConnectionStatus = "connecting" | "connected" | "disconnected";

export function useTelemetry(options?: {
  stationId?: number;
  onEvent?: (event: TelemetryEvent) => void;
}) {
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [lastEvent, setLastEvent] = useState<TelemetryEvent | null>(null);
  const onEventRef = useRef(options?.onEvent);
  const stationIdRef = useRef(options?.stationId);
  onEventRef.current = options?.onEvent;
  stationIdRef.current = options?.stationId;

  useEffect(() => {
    let ws: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout>;
    let closed = false;

    function connect() {
      setStatus("connecting");
      ws = new WebSocket(WS_URL);

      ws.onopen = () => setStatus("connected");
      ws.onclose = () => {
        setStatus("disconnected");
        if (!closed) retryTimer = setTimeout(connect, 3000);
      };
      ws.onerror = () => ws?.close();

      ws.onmessage = (message) => {
        try {
          const data = JSON.parse(message.data as string);
          if (data.type !== "telemetry") return;
          const event = data as TelemetryEvent;
          if (
            stationIdRef.current &&
            event.station_id !== stationIdRef.current
          ) {
            return;
          }
          setLastEvent(event);
          onEventRef.current?.(event);
        } catch {
          // ignore malformed messages
        }
      };
    }

    connect();

    return () => {
      closed = true;
      clearTimeout(retryTimer);
      ws?.close();
    };
  }, []);

  return { status, lastEvent };
}
