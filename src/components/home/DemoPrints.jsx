import { motion } from "framer-motion";
import PlayerChip from "@/components/game/PlayerChip";

// Drawn scenes, not real photos.
const Sea = () => (
  <svg viewBox="0 0 100 100" className="block w-full">
    <rect width="100" height="100" fill="#f9a35b" />
    <circle cx="50" cy="56" r="17" fill="#fff0b8" />
    <rect y="56" width="100" height="44" fill="#1d6f8c" />
    <path d="M38 64h24M42 71h16M46 78h8" stroke="#fff0b8" strokeWidth="3" strokeLinecap="round" />
    <path d="M12 60h20l-4 6H16zM21 58V40l10 16z" fill="#fff" />
  </svg>
);
const Cat = () => (
  <svg viewBox="0 0 100 100" className="block w-full">
    <rect width="100" height="100" fill="#8fc7e8" />
    <path d="M22 100V44l8-20 14 13h14l14-13 8 20v56z" fill="#33302e" />
    <circle cx="40" cy="55" r="6" fill="#f5d547" />
    <circle cx="62" cy="55" r="6" fill="#f5d547" />
    <path d="M40 51v8M62 51v8" stroke="#33302e" strokeWidth="2.500" />
    <path d="M48 65h6l-3 4z" fill="#f29bb0" />
    <path d="M12 62l20 3M12 72l20-2M90 62l-20 3M90 72l-20-2" stroke="#fff" strokeWidth="1.500" />
  </svg>
);
const Pizza = () => (
  <svg viewBox="0 0 100 100" className="block w-full">
    <rect width="100" height="100" fill="#d9553f" />
    <path d="M16 26q34-18 68 0L50 92z" fill="#ffd36b" />
    <path d="M16 26q34-18 68 0" fill="none" stroke="#b86b2c" strokeWidth="9" strokeLinecap="round" />
    <circle cx="42" cy="42" r="7" fill="#b3281e" />
    <circle cx="60" cy="48" r="7" fill="#b3281e" />
    <circle cx="49" cy="66" r="6" fill="#b3281e" />
    <path d="M55 34l6-3M36 54l5 3" stroke="#3f7d3a" strokeWidth="4" strokeLinecap="round" />
  </svg>
);

const PRINTS = [
  { id: "cat", Scene: Cat, rotate: 9, x: "58%", y: 10 },
  { id: "sea", Scene: Sea, rotate: -10, x: "-58%", y: 12 },
  { id: "pizza", Scene: Pizza, rotate: 1, x: "0%", y: 0 },
];

export default function DemoPrints() {
  return (
    <div className="relative mx-auto h-[142px] w-full max-w-sm sm:h-[230px]" aria-hidden="true">
      {PRINTS.map(({ id, Scene, rotate, x, y }, index) => (
        <motion.div
          key={id}
          className="absolute inset-x-0 top-0 mx-auto w-[108px] sm:w-[176px]"
          initial={{ x, y: y - 24, rotate: rotate / 2 }}
          animate={{ x, y, rotate }}
          transition={{ type: "spring", stiffness: 130, damping: 15, delay: 0.1 * index }}
        >
          <div className="print p-2 pb-0">
            <Scene />
            <p className="py-0.5 text-center font-display text-2xl font-bold leading-tight sm:text-4xl">של מי?</p>
          </div>
        </motion.div>
      ))}
      <PlayerChip name="נועה" size="md" className="absolute bottom-0 start-[8%]" />
      <PlayerChip name="איתי" size="md" className="absolute bottom-0 end-[8%]" />
    </div>
  );
}
