import { useState, useEffect } from "react";
import { advance, empty, gap } from "./tracking";

declare global {
  interface Window {
    TurfGPS?: {
      savePng?(encoded: string, download: boolean): void;
      begin(): void;
      stop(): void;
      read(): string;
      status(): string;
    };
  }
}
export function useGPS(enabled: boolean, sport: number) {
  const [track, set] = useState(empty);
  const [attempt, restart] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const lost = (message: string) => {
      if (alive) set((t) => gap(t, message));
    };
    const native = window.TurfGPS;
    if (native) {
      lost("Waiting for phone GPS…");
      native.begin();
      let last = Date.now();
      const drain = () => {
        const error = native.status();
        const fixes: number[][] = JSON.parse(native.read());
        if (fixes.length) {
          last = Date.now();
          set((t) =>
            fixes.reduce(
              (v, [lat, lng, accuracy, time]) =>
                advance(v, { xy: [lat, lng], accuracy, time }, sport, time),
              t,
            ),
          );
        }
        if (error || Date.now() - last > 20000)
          lost(error || "Waiting for phone GPS…");
      };
      const timer = setInterval(drain, 750);
      document.addEventListener("visibilitychange", drain);
      return () => {
        alive = false;
        clearInterval(timer);
        document.removeEventListener("visibilitychange", drain);
        native.stop();
      };
    }
    if (!window.isSecureContext || !navigator.geolocation) {
      lost("GPS needs HTTPS or localhost and a supported browser");
      return;
    }
    lost("Finding GPS…");
    let timeout: number, interruption: number | undefined;
    const watch = navigator.geolocation.watchPosition(
      (p) => {
        if (!alive) return;
        clearTimeout(interruption);
        interruption = undefined;
        const { latitude, longitude, accuracy } = p.coords;
        const now = Date.now();
        if (p.timestamp < now - 15000) {
          lost("Stale location · retry GPS");
          return;
        }
        set((t) =>
          advance(
            t,
            { xy: [latitude, longitude], accuracy, time: p.timestamp },
            sport,
            now,
          ),
        );
        clearTimeout(timeout);
        timeout = window.setTimeout(
          () => lost("Signal lost · waiting for GPS"),
          18000,
        );
      },
      (e) => {
        if (e.code === 1) {
          clearTimeout(timeout);
          clearTimeout(interruption);
          lost(
            "Location blocked · allow in site settings, then pause and resume",
          );
          return;
        }
        // Some providers signal a transient error when switching fixes.
        if (!interruption)
          interruption = window.setTimeout(() => {
            clearTimeout(timeout);
            lost("GPS unavailable · move outdoors or pause and resume");
          }, 3000);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
    return () => {
      alive = false;
      clearTimeout(interruption);
      clearTimeout(timeout);
      navigator.geolocation.clearWatch(watch);
    };
  }, [enabled, sport, attempt]);
  return {
    track,
    retry: () => restart((x) => x + 1),
    reset: () => set(empty()),
  };
}
