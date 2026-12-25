import { useEffect, useState } from "react";

// Milliseconds left until `endsAt` (server time).
export default function useCountdown(endsAt, clockOffset) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, [endsAt]);

  return Math.max(0, endsAt - (now + clockOffset));
}
