import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import useCountdown from "@/hooks/useCountdown";
import { sounds } from "@/lib/effects";
import PhotoPrint from "./PhotoPrint";
import PlayerChip from "./PlayerChip";
import RoomHeader from "./RoomHeader";
import TimerRing from "./TimerRing";
import { speedPoints } from "../../../worker/game.js";

export default function RoundView({ room, players, me, guesses, clockOffset, send }) {
  const [pending, setPending] = useState(null);
  const getReady = room.phase === "ready";
  const countdown = useCountdown(room.endsAt, clockOffset);
  const msLeft = getReady ? room.roundSeconds * 1000 : countdown;

  const isOwner = room.ownerId === me.id; // the server tells only the owner
  const options = players.filter((p) => p.photoCount > 0 && p.id !== me.id);
  const myGuess = guesses.find((g) => g.playerId === me.id);
  const hasGuessed = Boolean(myGuess || pending);
  const totalMs = room.roundSeconds * 1000;

  useEffect(() => setPending(null), [room.round]);

  // if the server never confirms, let the player try again
  useEffect(() => {
    if (!pending || myGuess) return undefined;
    const timer = setTimeout(() => setPending(null), 3000);
    return () => clearTimeout(timer);
  }, [pending, myGuess]);

  const secondsLeft = Math.ceil(msLeft / 1000);
  const potential = speedPoints(msLeft, totalMs);
  const timeUp = msLeft <= 0;
  const hurry = secondsLeft > 0 && secondsLeft <= 5;
  const waiting = isOwner || hasGuessed;

  useEffect(() => {
    if (hurry && !waiting) sounds.hurry();
  }, [hurry, waiting, secondsLeft]);

  const guess = (player) => {
    if (getReady || hasGuessed || timeUp) return;
    if (send("guess", { round: room.round, targetId: player.id })) {
      sounds.pick();
      setPending(player.id);
    }
  };

  const columns = options.length > 6 ? 3 : 2;
  // on a short phone the photo gives up height so that every name stays on screen
  const namesHeight = isOwner ? 60 : Math.ceil(options.length / columns) * 62;
  const photoHeight = `clamp(150px, calc(100svh - ${224 + namesHeight}px), 40svh)`;
  const pickedId = myGuess?.targetId || pending;
  const nameSize = (player) => {
    if (columns === 2 || player.name.length <= 8) return "text-[30px]";
    return pickedId === player.id ? "text-[15px]" : "text-[22px]";
  };

  return (
    <div className="sideways:grid sideways:grid-cols-2 sideways:gap-x-5">
      <RoomHeader code={room.code} />

      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-[44px] font-bold leading-[0.9]">
            {isOwner ? "זו התמונה שלך" : "של מי התמונה?"}
          </h1>
          <p className="text-cream-soft">
            סיבוב {room.round} מתוך {room.totalRounds}
          </p>
        </div>
        <TimerRing seconds={secondsLeft} part={Math.min(1, msLeft / totalMs)} hurry={hurry} />
      </div>

      <div className="mt-4 flex min-h-[calc(var(--photo)+20px)] items-center justify-center [--photo:var(--upright)] sideways:col-start-2 sideways:row-span-4 sideways:row-start-1 sideways:mt-0 sideways:[--photo:calc(100svh-68px)]" style={{ perspective: 1200, "--upright": photoHeight }}>
        {/* the print lies face down until everyone has it, then it is turned over */}
        {getReady ? (
          <div className="print grid aspect-[3/4] place-items-center p-6 text-center" style={{ height: "var(--photo)" }}>
            <div>
              <p className="font-display text-6xl font-bold leading-none">סיבוב {room.round}</p>
              <p className="mt-2 text-sm text-ink-soft">
                התמונה הגיעה אל {room.readyCount} מתוך {players.filter((p) => p.online).length}
              </p>
            </div>
          </div>
        ) : (
          <motion.div
            className="flex max-w-full justify-center"
            initial={{ rotateY: 80, rotate: 0 }}
            animate={{ rotateY: 0, rotate: room.round % 2 ? -1.2 : 1.2 }}
            transition={{ type: "spring", stiffness: 170, damping: 17 }}
          >
            <PhotoPrint photoId={room.photoId} alt="תמונת הסיבוב" height="var(--photo)" />
          </motion.div>
        )}
      </div>

      {isOwner ? (
        <p className="mt-6 text-center text-lg">כולם מנחשים עכשיו מי העלה אותה. בלי רמזים!</p>
      ) : (
        <div
          className="mt-4 grid gap-0.5 overflow-hidden rounded-xl border-2 border-cream bg-cream"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {options.map((player, index) => {
            const isRed = (Math.floor(index / columns) + (index % columns)) % 2 === 0;
            const picked = pickedId === player.id;
            const alone = index === options.length - 1 && index % columns === 0;
            return (
              <button
                key={player.id}
                type="button"
                onClick={() => guess(player)}
                disabled={getReady || timeUp || hasGuessed}
                aria-pressed={picked}
                style={alone ? { gridColumn: "1 / -1" } : undefined}
                className={`relative h-[60px] min-w-0 text-white transition-[padding] ${picked ? "pe-10 ps-1" : "px-2"} ${isRed ? "bg-red" : "bg-ink"}`}
              >
                <span
                  className={`line-clamp-2 break-words font-display font-bold leading-[0.9] transition-opacity ${nameSize(player)} ${
                    pickedId && !picked ? "opacity-65" : ""
                  }`}
                >
                  {player.name}
                </span>
                {picked && (
                  <motion.span
                    className="absolute inset-y-0 end-1 flex items-center"
                    initial={{ y: -90, scale: 1.7, rotate: -120 }}
                    animate={{ y: 0, scale: 1, rotate: 0 }}
                    transition={{ type: "spring", stiffness: 320, damping: 20 }}
                  >
                    <PlayerChip name={me.name} size="sm" />
                  </motion.span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <p className="mt-3 flex justify-between text-cream-soft" aria-live="polite">
        <span>
          {isOwner
            ? ""
            : timeUp && !hasGuessed
              ? "הזמן נגמר"
              : myGuess
                ? "הז׳יטון על השולחן"
                : getReady
                  ? ""
                  : `ניחוש נכון עכשיו: ${potential} נקודות`}
        </span>
        <span>
          {room.guessCount} מתוך {players.length - 1} ניחשו
        </span>
      </p>
    </div>
  );
}
