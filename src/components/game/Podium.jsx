import { motion } from "framer-motion";
import PlayerChip from "./PlayerChip";

const STEPS = {
  1: "h-36 bg-brass text-ink",
  2: "h-24 bg-cream text-ink",
  3: "h-16 bg-red text-white",
};

// Players with the same score share a place.
export const placeOf = (ranked, player) => 1 + ranked.filter((p) => p.score > player.score).length;

export default function Podium({ ranked, opened }) {
  const top = ranked.slice(0, 3);
  // on screen: 2nd, 1st, 3rd
  const columns = [2, 1, 3].filter((position) => top[position - 1]);

  return (
    <div className="mt-6 flex items-end justify-center overflow-clip pt-2">
      {columns.map((position) => {
        const player = top[position - 1];
        const place = placeOf(ranked, player);
        const isOpen = position > top.length - opened;
        return (
          <motion.div
            key={player.id}
            className="flex min-w-0 max-w-[180px] flex-1 flex-col items-center"
            initial={false}
            animate={isOpen ? { opacity: 1, y: 0 } : { opacity: 0, y: 120 }}
            transition={{ type: "spring", stiffness: 260, damping: 20 }}
            aria-hidden={!isOpen}
          >
            <PlayerChip name={player.name} size={place === 1 ? "lg" : "md"} />
            <p className="mt-1.5 max-w-full truncate px-1 pb-1.5 font-semibold">{player.name}</p>
            <div className={`flex w-full flex-col items-center pt-2 ${STEPS[place]}`}>
              <span className="text-3xl font-bold leading-none tabular-nums">{player.score}</span>
              <span className="mt-1 text-sm">מקום {place}</span>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
