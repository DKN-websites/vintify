"use client";
import { useEffect } from "react";

/** Registers /sw.js so Android can offer "Share → Vintify" once the app is installed. */
export function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
