import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Crown, X } from "lucide-react";
import { Choice } from "@/components/ui/choice";
import { sounds } from "@/lib/effects";
import MyPhotos from "./MyPhotos";
import PlayerChip from "./PlayerChip";
import RoomHeader from "./RoomHeader";

const TIMERS = [15, 20, 30].map((value) => ({ value, label: `${value} שניות` }));
const LENGTHS = [2, 3, 5].map((value) => ({ value, label: `${value} תמונות` }));
const BETWEEN_ROUNDS_SECONDS = 13; // the reveal and the short opening of the next round

function photoText(player) {
  if (!player.online) return "לא מחובר/ת";
  if (!player.photoCount) return "בלי תמונות";
  return player.photoCount === 1 ? "תמונה אחת" : `${player.photoCount} תמונות`;
}

export default function LobbyView({ room, players, me, myPhotos, session, send }) {
  const isHost = room.hostId === me.id;
  const canStart = players.filter((p) => p.photoCount > 0).length >= 2;
  const rounds = players.reduce((sum, p) => sum + Math.min(p.photoCount, room.photosPerPlayer), 0);
  const minutes = Math.ceil((rounds * (room.roundSeconds + BETWEEN_ROUNDS_SECONDS)) / 60);

  const playerCount = useRef(players.length);
  useEffect(() => {
    if (players.length > playerCount.current) sounds.join();
    playerCount.current = players.length;
  }, [players.length]);

  return (
    <div className="space-y-7">
      <RoomHeader code={room.code} big />

      <MyPhotos photos={myPhotos} session={session} />

      <section>
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">ליד השולחן</h2>
          <p className="text-sm text-cream-soft">{players.length} מתוך 10</p>
        </div>
        <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          <AnimatePresence initial={false}>
            {players.map((player) => (
              <motion.li
                key={player.id}
                layout="position"
                initial={{ scale: 0.6, y: -24 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 20 }}
                className={`flex min-w-0 items-center gap-2 ${player.online ? "" : "opacity-60"}`}
              >
                <PlayerChip name={player.name} size="md" />
                <div className="min-w-0 flex-1 leading-tight">
                  <p className="flex items-center gap-1 font-semibold">
                    <span className="truncate">{player.name}</span>
                    {player.id === room.hostId && (
                      <Crown className="h-4 w-4 shrink-0 text-brass" aria-label="מארח/ת" />
                    )}
                  </p>
                  <p className="whitespace-nowrap text-sm text-cream-soft">{photoText(player)}</p>
                </div>
                {isHost && player.id !== me.id && (
                  <button
                    type="button"
                    onClick={() => send("kick", { playerId: player.id })}
                    aria-label={`הסרת ${player.name} מהחדר`}
                    className="easy-tap relative -me-1 grid h-9 w-6 shrink-0 place-items-center text-cream-soft hover:text-coral"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </section>

      {isHost ? (
        <>
          <section className="space-y-5">
            <Choice
              title="זמן לכל סיבוב"
              options={TIMERS}
              value={room.roundSeconds}
              onChange={(seconds) => send("seconds", { seconds })}
            />
            <Choice
              title="כמה נכנסות למשחק מכל שחקן"
              options={LENGTHS}
              value={room.photosPerPlayer}
              onChange={(count) => send("photosPerPlayer", { count })}
            />
          </section>
          <div className="stick-bottom">
            <button type="button" onClick={() => send("start")} disabled={!canStart} className="btn-red disabled:opacity-100 disabled:saturate-[.35]">
              {canStart ? "מתחילים לשחק" : "מחכים לשני שחקנים עם תמונות"}
            </button>
          </div>
          {canStart && (
            <p className="!mt-3 text-center text-sm text-cream-soft">
              {rounds} סיבובים, עד {minutes} דקות בערך
            </p>
          )}
        </>
      ) : (
        <p className="text-center text-cream-soft">המשחק יתחיל כשהמארח/ת ילחצו על התחלה.</p>
      )}
    </div>
  );
}
