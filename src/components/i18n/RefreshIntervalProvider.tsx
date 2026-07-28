"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_REFRESH_SEC,
  REFRESH_INTERVAL_STORAGE_KEY,
  isRefreshIntervalSeconds,
  refreshIntervalMs,
} from "@/lib/refresh-interval";

interface RefreshIntervalContextValue {
  seconds: number;
  intervalMs: number;
  setSeconds: (seconds: number) => void;
}

const RefreshIntervalContext = createContext<RefreshIntervalContextValue | null>(
  null,
);

export function RefreshIntervalProvider({ children }: { children: ReactNode }) {
  const [seconds, setSecondsState] = useState(DEFAULT_REFRESH_SEC);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = Number(localStorage.getItem(REFRESH_INTERVAL_STORAGE_KEY));
    if (isRefreshIntervalSeconds(stored)) {
      setSecondsState(stored);
    }
    setReady(true);
  }, []);

  const setSeconds = useCallback((next: number) => {
    if (!isRefreshIntervalSeconds(next)) return;
    setSecondsState(next);
    localStorage.setItem(REFRESH_INTERVAL_STORAGE_KEY, String(next));
  }, []);

  const intervalMs = refreshIntervalMs(seconds);

  const value = useMemo(
    () => ({ seconds, intervalMs, setSeconds }),
    [seconds, intervalMs, setSeconds],
  );

  if (!ready) {
    return (
      <RefreshIntervalContext.Provider
        value={{
          seconds: DEFAULT_REFRESH_SEC,
          intervalMs: refreshIntervalMs(DEFAULT_REFRESH_SEC),
          setSeconds,
        }}
      >
        {children}
      </RefreshIntervalContext.Provider>
    );
  }

  return (
    <RefreshIntervalContext.Provider value={value}>
      {children}
    </RefreshIntervalContext.Provider>
  );
}

export function useRefreshInterval() {
  const ctx = useContext(RefreshIntervalContext);
  if (!ctx) {
    throw new Error("useRefreshInterval must be used within RefreshIntervalProvider");
  }
  return ctx;
}
