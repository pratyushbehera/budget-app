import { useEffect, useRef, useState } from "react";

const PER_SECOND = 90;

// Gemini sends a few large pieces. Reveal them at a steady pace, faster when far behind.
// Text already complete on first render, such as an earlier reply, appears at once.
export function useTyped(text, live) {
  const [count, setCount] = useState(live ? 0 : text.length);
  const shown = useRef(count);
  useEffect(() => {
    if (shown.current >= text.length) return undefined;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame, last;
    const step = (now) => {
      const behind = text.length - shown.current;
      const seconds = Math.min(0.1, (now - (last ?? now)) / 1000);
      last = now;
      shown.current = still ? text.length : Math.min(text.length, shown.current + seconds * Math.max(PER_SECOND, behind));
      setCount(Math.floor(shown.current));
      if (shown.current < text.length) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [text]);
  return text.slice(0, count);
}
