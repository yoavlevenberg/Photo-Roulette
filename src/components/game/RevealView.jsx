import { useEffect } from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import useCountdown from "@/hooks/useCountdown";
import useRoulette from "@/hooks/useRoulette";
import { celebrateGuess, sounds } from "@/lib/effects";
import CountUp from "./CountUp";
import PhotoPrint from "./PhotoPrint";
import PlayerChip from "./PlayerChip";
import RoomHeader from "./RoomHeader";

export default function RevealView({ room, players, me, guesses, clockOffset, send }) {
  const msLeft = useCountdown(room.endsAt, clockOffset);
  const secondsLeft = Math.ceil(msLeft / 1000);
  const { shown, landed } = useRoulette(players, room.ownerId, msLeft < 9000);

  const owner = players.find((p) => p.id === room.ownerId) || null;
  const myGuess = guesses.find((g) => g.playerId === me.id);
  const isOwner = owner?.id === me.id;
  const isLast = room.round >= room.totalRounds;
  const isHost = room.hostId === me.id;
  const others = guesses.filter((g) => g.playerId !== room.ownerId);
  const correctCount = others.filter((g) => g.correct).length;

  const nameOf = (id) => players.find((p) => p.id === id)?.name || "—";

  const result = myGuess?.correct ? "correct" : isOwner && !myGuess ? "owner" : "wrong";
  useEffect(() => {
    if (!landed) return;
    if (result === "correct") {
      sounds.correct();
      celebrateGuess();
    } else if (result === "wrong") sounds.wrong();
    else sounds.land();
  }, [landed, result]);

  let title = "הזמן נגמר";
  let detail = "לא ניחשת בסיבוב הזה";
  if (!landed) {
    title = "של מי התמונה?";
    detail = "הרולטה מסתובבת…";
  } else if (isOwner) {
    title = myGuess && !myGuess.correct ? "שכחת? זו שלך!" : "זו התמונה שלך";
    detail = others.length ? `${correctCount} מתוך ${others.length} זיהו אותך` : "אף אחד אחר לא ניחש";
  } else if (myGuess?.correct) {
    title = "צדקת!";
    detail = `קיבלת ${myGuess.points} נקודות`;
  } else if (myGuess) {
    title = "לא הפעם";
    detail = `ניחשת: ${nameOf(myGuess.targetId)}`;
  }

  // the table opens with the old scores, then the points of this round are added
  const earned = (id) => guesses.find((g) => g.playerId === id)?.points || 0;
  const guessText = (id) => {
    if (!landed) return "";
    const target = guesses.find((g) => g.playerId === id)?.targetId;
    if (id === room.ownerId) {
      return target && target !== id ? `בעל/ת התמונה, ניחוש: ${nameOf(target)}` : "בעל/ת התמונה";
    }
    return target ? `ניחוש: ${nameOf(target)}` : "בלי ניחוש";
  };
  const ranked = players
    .map((p) => ({ ...p, shownScore: landed ? p.score : p.score - earned(p.id) }))
    .sort((a, b) => b.shownScore - a.shownScore);

  return (
    <div className="sideways:grid sideways:grid-cols-2 sideways:gap-x-5">
      <RoomHeader code={room.code} />

      <motion.div
        key={landed ? result : "spinning"}
        initial={landed && result === "correct" ? { scale: 0.7 } : false}
        animate={landed && result === "wrong" ? { x: [0, -7, 7, -4, 4, 0] } : { scale: 1 }}
        transition={
          landed && result === "correct" ? { type: "spring", stiffness: 420, damping: 13 } : { duration: 0.35 }
        }
        aria-live="polite"
        className="text-center"
      >
        <h1
          className={`font-display text-[64px] font-bold leading-[0.85] ${
            landed && result === "correct" ? "text-brass" : ""
          }`}
        >
          {title}
        </h1>
        <p className="mt-1 text-lg text-cream-soft">{detail}</p>
      </motion.div>

      <div className="mt-4 flex items-start justify-center [--photo:36svh] sideways:sticky sideways:top-4 sideways:col-start-2 sideways:row-span-4 sideways:row-start-1 sideways:mt-0 sideways:self-start sideways:[--photo:calc(100svh-120px)]">
        <PhotoPrint
          photoId={room.photoId}
          alt="התמונה שנחשפה"
          height="var(--photo)"
          caption={
            <motion.div
              className="flex min-w-[220px] items-center justify-center gap-3 pt-2.5"
              animate={landed ? { scale: [1, 1.18, 1] } : { scale: 1 }}
              transition={{ duration: 0.4 }}
              aria-hidden={!landed}
            >
              <PlayerChip name={shown?.name} size="md" />
              <span className="truncate font-display text-5xl font-bold leading-none">{shown?.name}</span>
            </motion.div>
          }
        />
      </div>

      <ol className="mt-6 divide-y divide-felt-line/25">
        {ranked.map((player) => (
          <motion.li layout="position" key={player.id} className="flex items-center gap-3 py-2">
            <PlayerChip name={player.name} size="sm" />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate font-semibold">{player.name}</p>
              <p className="h-5 truncate text-sm text-cream-soft">{guessText(player.id)}</p>
            </div>
            {landed && earned(player.id) > 0 && (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 400, damping: 16 }}
                className="flex items-center gap-1 rounded-md bg-brass px-2 py-0.5 text-sm font-bold text-ink"
              >
                <Check className="h-4 w-4" strokeWidth={3} aria-label="ניחוש נכון" />
                {earned(player.id)}
              </motion.span>
            )}
            <span className="w-14 text-end text-xl font-bold leading-none">
              <CountUp value={player.shownScore} />
            </span>
          </motion.li>
        ))}
      </ol>

      {isHost ? (
        <button
          type="button"
          onClick={() => send("next", { round: room.round })}
          className="btn-red stick-bottom mt-5"
        >
          {isLast ? "לתוצאות הסופיות" : "לסיבוב הבא"}
          <span className="tabular-nums opacity-80">({secondsLeft})</span>
        </button>
      ) : (
        <p className="mt-5 text-center text-cream-soft">
          {isLast ? "התוצאות הסופיות" : "הסיבוב הבא"} בעוד {secondsLeft} שניות
        </p>
      )}
    </div>
  );
}
