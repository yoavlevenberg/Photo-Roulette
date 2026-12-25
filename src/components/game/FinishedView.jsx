import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { celebrateWin, prefersCalm, sounds } from "@/lib/effects";
import PlayerChip from "./PlayerChip";
import RoomHeader from "./RoomHeader";
import Podium, { placeOf } from "./Podium";

const PLACE_MS = 750;

export default function FinishedView({ room, players, me, send }) {
  const isHost = room.hostId === me.id;
  const ranked = [...players].sort((a, b) => b.score - a.score);
  const winner = ranked[0];
  const tied = ranked.filter((p) => p.score === winner.score);

  const iWon = tied.some((p) => p.id === me.id);
  const places = Math.min(3, ranked.length);

  // the podium fills up from the last place to the first
  const [opened, setOpened] = useState(() => (prefersCalm() ? places : 0));
  const done = opened >= places;
  useEffect(() => {
    if (done) {
      sounds.win();
      return celebrateWin(iWon);
    }
    const timer = setTimeout(() => {
      sounds.drum(places - opened);
      setOpened(opened + 1);
    }, PLACE_MS);
    return () => clearTimeout(timer);
  }, [done, opened, places, iWon]);

  let title = "ומי ניצח?";
  if (done) title = iWon && tied.length === 1 ? "ניצחת!" : tied.map((p) => p.name).join(" ו");

  return (
    <div>
      <RoomHeader code={room.code} />

      <motion.div
        className="text-center"
        animate={done ? { scale: [0.8, 1.12, 1] } : { scale: 1 }}
        transition={{ duration: 0.5 }}
        aria-live="polite"
      >
        <h1
          className={`break-words font-display font-bold leading-[0.85] ${done ? "text-brass" : ""} ${
            title.length > 14 ? "text-6xl" : "text-[92px]"
          }`}
        >
          {title}
        </h1>
        <p className="mt-2 text-lg text-cream-soft">
          {done ? `${tied.length > 1 ? "תיקו" : "ניצחון"} עם ${winner.score} נקודות` : "עוד רגע נדע…"}
        </p>
      </motion.div>

      <Podium ranked={ranked} opened={opened} />

      {ranked.length > 3 && (
        <ol
          className={`mt-5 divide-y divide-felt-line/25 transition-opacity duration-500 ${done ? "" : "invisible opacity-0"}`}
        >
          {ranked.slice(3).map((player) => (
            <li key={player.id} className="flex items-center gap-3 py-2">
              <span className="w-5 text-lg font-bold text-cream-soft">{placeOf(ranked, player)}</span>
              <PlayerChip name={player.name} size="sm" />
              <p className="min-w-0 flex-1 truncate font-semibold">{player.name}</p>
              <span className="text-xl font-bold tabular-nums">{player.score}</span>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-7 space-y-4 text-center">
        {isHost ? (
          <button type="button" onClick={() => send("again")} className="btn-red">
            עוד משחק
          </button>
        ) : (
          <p className="text-cream-soft">המארח/ת יכולים לפתוח עוד משחק עם אותן תמונות.</p>
        )}
        <Link to="/" className="btn-line">
          יציאה למסך הבית
        </Link>
        <p className="text-sm text-cream-soft">החדר והתמונות נמחקים לבד כ־10 דקות אחרי סוף המשחק.</p>
      </div>
    </div>
  );
}
