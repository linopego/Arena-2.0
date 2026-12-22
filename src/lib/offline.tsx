"use client";

import { useEffect } from "react";

/** Dopo la prima apertura il sito parte anche senza rete. */
export function Offline() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
