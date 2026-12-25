import { useEffect, useRef, useState } from "react";
import { prefersCalm, sounds } from "@/lib/effects";

const STEPS = 15;

// Runs through the players, slows down and stops on the owner.
// `skip` shows the answer at once (for someone who reconnects late in the reveal).
export default function useRoulette(players, ownerId, skip) {
  const candidates = useRef(players.filter((p) => p.photoCount > 0 || p.id === ownerId)).current;
  const [step, setStep] = useState(() => (skip || prefersCalm() || candidates.length < 2 ? STEPS : 0));
  const landed = step >= STEPS;

  useEffect(() => {
    if (landed) return undefined;
    const delay = 45 + 190 * (step / STEPS) ** 2.5;
    const timer = setTimeout(() => {
      if (step + 1 < STEPS) sounds.spin();
      setStep(step + 1);
    }, delay);
    return () => clearTimeout(timer);
  }, [step, landed]);

  const ownerIndex = candidates.findIndex((p) => p.id === ownerId);
  const count = Math.max(1, candidates.length);
  const index = (((ownerIndex - (STEPS - step)) % count) + count) % count;
  return { shown: candidates[index] || null, landed };
}
