import { useEffect, useRef } from "react";

const IDLE_TIMEOUT = 15 * 60 * 1000; // 15 minutos
const WARNING_BEFORE = 60 * 1000; // aviso 1 min antes

const ACTIVITY_EVENTS = ["mousedown", "mousemove", "keydown", "scroll", "touchstart"];

export function useIdleTimeout(onTimeout, onWarning, enabled = true) {
  const timerRef = useRef(null);
  const warningRef = useRef(null);
  const lastActivity = useRef(Date.now());

  const resetTimers = () => {
    lastActivity.current = Date.now();
    if (timerRef.current) clearTimeout(timerRef.current);
    if (warningRef.current) clearTimeout(warningRef.current);

    if (enabled) {
      warningRef.current = setTimeout(() => {
        onWarning?.();
      }, IDLE_TIMEOUT - WARNING_BEFORE);

      timerRef.current = setTimeout(() => {
        onTimeout();
      }, IDLE_TIMEOUT);
    }
  };

  useEffect(() => {
    if (!enabled) return;

    const handleActivity = () => {
      const now = Date.now();
      if (now - lastActivity.current > 1000) {
        resetTimers();
      }
    };

    ACTIVITY_EVENTS.forEach((evt) =>
      window.addEventListener(evt, handleActivity, { passive: true })
    );

    resetTimers();

    return () => {
      ACTIVITY_EVENTS.forEach((evt) =>
        window.removeEventListener(evt, handleActivity)
      );
      if (timerRef.current) clearTimeout(timerRef.current);
      if (warningRef.current) clearTimeout(warningRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
}