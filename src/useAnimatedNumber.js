// src/useAnimatedNumber.js
import { useEffect, useRef, useState } from "react";

export function useAnimatedNumber(value, duration = 480) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  const frame = useRef(0);

  useEffect(() => {
    const start = performance.now();
    const begin = from.current;
    const delta = value - begin;
    cancelAnimationFrame(frame.current);

    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(begin + delta * eased);
      if (t < 1) frame.current = requestAnimationFrame(step);
      else from.current = value;
    };

    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [value, duration]);

  return shown;
}
