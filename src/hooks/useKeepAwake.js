import { useEffect } from "react";

// Phones turn the screen off after a few idle seconds, which would drop a player mid-game.
export default function useKeepAwake() {
  useEffect(() => {
    if (!navigator.wakeLock) return undefined;
    let lock = null;
    let closed = false;

    const hold = async () => {
      if (closed || document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (closed) next.release();
        else lock = next;
      } catch {
        /* low battery or not allowed: the game works without it */
      }
    };

    hold();
    // the browser drops the lock whenever the player switches to another app
    document.addEventListener("visibilitychange", hold);
    return () => {
      closed = true;
      document.removeEventListener("visibilitychange", hold);
      lock?.release().catch(() => {});
    };
  }, []);
}
