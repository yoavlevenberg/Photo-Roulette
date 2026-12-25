import { useEffect, useRef, useState } from "react";
import { animate } from "framer-motion";
import { prefersCalm } from "@/lib/effects";

export default function CountUp({ value }) {
  const [shown, setShown] = useState(value);
  const current = useRef(value);

  useEffect(() => {
    const update = (next) => {
      current.current = next;
      setShown(Math.round(next));
    };
    if (prefersCalm()) {
      update(value);
      return undefined;
    }
    const controls = animate(current.current, value, { duration: 0.8, ease: "easeOut", onUpdate: update });
    return () => controls.stop();
  }, [value]);

  return <span className="tabular-nums">{shown}</span>;
}
