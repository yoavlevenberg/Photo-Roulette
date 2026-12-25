import { useEffect, useMemo } from "react";
import { useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Loader2, WifiOff } from "lucide-react";
import FinishedView from "@/components/game/FinishedView";
import InRoomJoin from "@/components/game/InRoomJoin";
import LobbyView from "@/components/game/LobbyView";
import RevealView from "@/components/game/RevealView";
import RoundView from "@/components/game/RoundView";
import Shell, { MessageScreen } from "@/components/Shell";
import useKeepAwake from "@/hooks/useKeepAwake";
import useRoom from "@/hooks/useRoom";
import { SeatsContext } from "@/lib/seats";
import { createPhotoStore, PhotoStoreContext } from "@/lib/photos";

const VIEWS = { lobby: LobbyView, ready: RoundView, play: RoundView, reveal: RevealView, finished: FinishedView };

export default function Room() {
  const code = useParams().code.toUpperCase();
  return <RoomScreen key={code} code={code} />;
}

function RoomScreen({ code }) {
  const { session, view, status, connected, notice, send, join } = useRoom(code);
  useKeepAwake();
  const store = useMemo(() => (session ? createPhotoStore(session) : null), [session]);
  useEffect(() => () => store?.close(), [store]);

  // load the photo ahead of time so everyone starts the round together
  const upcoming = view?.room.nextPhotoId;
  useEffect(() => {
    if (!upcoming || !store) return undefined;
    return store.keepLoading(upcoming, () => {});
  }, [store, upcoming]);

  // the clock starts only after every phone reports that the photo is loaded
  const loadingId = view?.room.phase === "ready" ? view.room.photoId : null;
  const round = view?.room.round;
  useEffect(() => {
    if (!loadingId || !store || !connected) return undefined;
    return store.keepLoading(loadingId, () => send("ready", { round }));
  }, [store, loadingId, round, connected, send]);

  // every new screen starts from the top, also for whoever scrolled down to the scores
  const screen = view && `${view.room.phase === "ready" ? "play" : view.room.phase}:${view.room.round}`;
  useEffect(() => {
    window.scrollTo(0, 0); // returns a promise in new browsers, so it must not be returned here
  }, [screen]);

  if (status === "missing") {
    return <MessageScreen title="החדר לא נמצא" text="ייתכן שהקוד שגוי או שהמשחק כבר הסתיים ונמחק." />;
  }
  if (status === "kicked") {
    return <MessageScreen title="הוצאת מהחדר" text="המארח הסיר אותך, והתמונות שהעלית נמחקו." />;
  }
  if (status === "join") {
    return (
      <Shell>
        <InRoomJoin code={code} onJoined={join} />
      </Shell>
    );
  }
  const me = view?.players.find((p) => p.id === view.meId);
  if (status !== "ready" || !me) {
    return (
      <Shell>
        <div className="flex min-h-[70svh] flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-brass" />
          <p className="text-cream-soft">מתחברים לחדר…</p>
        </div>
      </Shell>
    );
  }

  const seats = Object.fromEntries(view.players.map((p, i) => [p.name, i]));
  const View = VIEWS[view.room.phase];
  const message = connected ? notice : "החיבור נותק, מתחברים מחדש…";

  return (
    <PhotoStoreContext.Provider value={store}>
      <SeatsContext.Provider value={seats}>
        <Shell>
          {/* the old screen goes away at once: an exit animation can hang on a busy phone */}
          <motion.div
            key={screen}
            initial={{ opacity: 0.3, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          >
            <View {...view} me={me} session={session} send={send} />
          </motion.div>
        </Shell>
      </SeatsContext.Provider>
      <div role="status" className="pointer-events-none fixed inset-x-0 top-[calc(1rem+env(safe-area-inset-top))] z-40 flex justify-center px-4">
        {message && (
          <p className="flex items-center gap-2 rounded-lg bg-ink px-4 py-3 text-sm font-semibold text-cream shadow-xl">
            {!connected && <WifiOff className="h-3.5 w-3.5 text-brass" />}
            {message}
          </p>
        )}
      </div>
    </PhotoStoreContext.Provider>
  );
}
