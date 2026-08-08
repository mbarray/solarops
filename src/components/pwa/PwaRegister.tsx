"use client";

import { useEffect } from "react";

/** Registers the SolarOps service worker (production + secure contexts). */
export function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    // Local http://localhost is secure for SW; keep enabled in prod builds.
    const ready =
      process.env.NODE_ENV === "production" ||
      window.location.hostname === "localhost";
    if (!ready) return;

    const register = async () => {
      try {
        await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
      } catch (error) {
        console.warn("SolarOps SW registration failed", error);
      }
    };

    register();
  }, []);

  return null;
}
