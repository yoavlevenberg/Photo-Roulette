import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clearSession, codedError, errorText, liveUrl, loadSession, roomExists } from "@/lib/api";

const PING_MS = 10_000;
const PONG_TIMEOUT_MS = 25_000;
const CLOSE = { KICKED: 4001, BAD_TOKEN: 4003, GONE: 4004 }; // same as worker/room.js

// status: loading | join (no identity in this room yet) | ready | missing | kicked
export default function useRoom(code) {
  const [session, setSession] = useState(() => loadSession(code));
  const [view, setView] = useState(null);
  const [status, setStatus] = useState("loading");
  const [connected, setConnected] = useState(false);
  const [notice, setNotice] = useState("");
  const socketRef = useRef(null);

  // no identity: only find out whether the room is there
  useEffect(() => {
    if (session) return undefined;
    let active = true;
    let retry;
    const check = () =>
      roomExists(code).then(
        (exists) => active && setStatus((s) => (s === "kicked" ? s : exists ? "join" : "missing")),
        () => {
          if (active) retry = setTimeout(check, 2000);
        }
      );
    check();
    return () => {
      active = false;
      clearTimeout(retry);
    };
  }, [code, session]);

  useEffect(() => {
    if (!session) return undefined;
    let active = true;
    let attempts = 0;
    let retry;
    let lastHeard = 0;

    const leave = (nextStatus) => {
      active = false;
      clearSession(code);
      setStatus(nextStatus);
      setSession(null);
    };

    const connect = () => {
      clearTimeout(retry);
      const socket = new WebSocket(liveUrl(code));
      socketRef.current = socket;
      lastHeard = Date.now();

      socket.onopen = () => socket.send(JSON.stringify({ type: "auth", token: session.token }));
      socket.onmessage = ({ data }) => {
        if (!active || socketRef.current !== socket) return;
        lastHeard = Date.now();
        if (data === "pong") return;
        const message = JSON.parse(data);
        if (message.type === "error") {
          if (message.error === "wrong_phase") return; // a double tap: the screen is about to change anyway
          setNotice(errorText(message.error && codedError(message.error)));
          return;
        }
        attempts = 0;
        // phone clocks are often wrong, so the timer follows the server's clock
        setView({ ...message, clockOffset: message.serverNow - Date.now() });
        setStatus("ready");
        setConnected(true);
      };
      socket.onclose = (event) => {
        if (!active || socketRef.current !== socket) return;
        setConnected(false);
        if (event.code === CLOSE.GONE) return leave("missing");
        if (event.code === CLOSE.KICKED) return leave("kicked");
        if (event.code === CLOSE.BAD_TOKEN) return leave("join");
        attempts += 1;
        retry = setTimeout(connect, Math.min(8000, 400 * 2 ** attempts) * (0.7 + Math.random() * 0.6));
      };
    };

    const reconnectNow = () => {
      const old = socketRef.current;
      socketRef.current = null;
      old?.close();
      setConnected(false);
      connect();
    };

    const check = () => {
      const socket = socketRef.current;
      if (socket?.readyState !== WebSocket.OPEN) return;
      if (Date.now() - lastHeard > PONG_TIMEOUT_MS) reconnectNow();
      else socket.send("ping");
    };

    // phones drop the connection in the background, so check as soon as we are back
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (socketRef.current?.readyState > WebSocket.OPEN) reconnectNow();
      else check();
    };

    connect();
    const timer = setInterval(check, PING_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      active = false;
      clearTimeout(retry);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [code, session]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  // Returns false when the message could not be sent.
  const send = useCallback((type, data = {}) => {
    const socket = socketRef.current;
    if (socket?.readyState !== WebSocket.OPEN) {
      setNotice("אין חיבור כרגע, מתחברים מחדש…");
      return false;
    }
    socket.send(JSON.stringify({ type, ...data }));
    return true;
  }, []);

  const join = useCallback((next) => {
    setStatus("loading");
    setSession(next);
  }, []);

  return useMemo(
    () => ({ session, view, status, connected, notice, send, join }),
    [session, view, status, connected, notice, send, join]
  );
}
