import { useContext } from "react";
import { SeatsContext } from "@/lib/seats";

const COLORS = [
  "#c1312a",
  "#2459c4",
  "#7a3db8",
  "#b85400",
  "#1b2422",
  "#c2387e",
  "#0c7489",
  "#8a6a00",
  "#7b4a2b",
  "#51647a",
];

const SIZES = {
  sm: "h-9 w-9 text-sm",
  md: "h-12 w-12 text-lg",
  lg: "h-[72px] w-[72px] text-3xl",
};

// Every player is a roulette chip: colored edge with cream marks, initial in the middle.
export default function PlayerChip({ name = "", size = "sm", className = "" }) {
  const seat = useContext(SeatsContext)[name] ?? (name.charCodeAt(0) || 0);
  const color = COLORS[seat % COLORS.length];
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full font-bold text-white shadow-[0_2px_4px_rgba(0,0,0,0.45)] ${SIZES[size]} ${className}`}
      style={{ background: `repeating-conic-gradient(from -15deg, #f8f4e6 0 30deg, ${color} 30deg 60deg)` }}
    >
      <span
        className="grid h-[74%] w-[74%] place-items-center rounded-full border border-white/40"
        style={{ background: color }}
      >
        {(name.trim()[0] || "?").toUpperCase()}
      </span>
    </span>
  );
}
