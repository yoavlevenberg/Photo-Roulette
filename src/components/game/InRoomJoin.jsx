import { useState } from "react";
import { Loader2 } from "lucide-react";
import Brand from "@/components/Brand";
import ReturnButton from "@/components/ReturnButton";
import { Input } from "@/components/ui/input";
import { errorText, joinRoom } from "@/lib/api";

export default function InRoomJoin({ code, onJoined }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [awayName, setAwayName] = useState(""); // taken by a player who is not connected

  const join = async (as, returning) => {
    setBusy(true);
    setError("");
    setAwayName("");
    try {
      onJoined(await joinRoom(code, as, returning));
    } catch (err) {
      setError(errorText(err, "לא הצלחנו להצטרף לחדר"));
      if (err.code === "name_away") setAwayName(as);
      setBusy(false);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setError("צריך שם של לפחות 2 אותיות");
      return;
    }
    join(name.trim(), false);
  };

  return (
    <div className="flex min-h-[80svh] flex-col items-center justify-center">
      <Brand />
      <form onSubmit={submit} className="print mt-8 w-full max-w-sm space-y-4 p-6 text-center">
        <p>הוזמנת לחדר</p>
        <p dir="ltr" className="!mt-1 text-4xl font-bold tracking-[0.1em]">
          {code}
        </p>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="איך קוראים לך?"
          aria-label="איך קוראים לך?"
          maxLength={16}
          className="text-center"
        />
        {error && (
          <p role="alert" className="text-sm font-semibold text-red">
            {error}
          </p>
        )}
        {awayName && <ReturnButton name={awayName} onClick={() => join(awayName, true)} />}
        <button type="submit" disabled={busy} className="btn-red">
          {busy && <Loader2 className="h-5 w-5 animate-spin" />}
          {busy ? "מצטרפים…" : "הצטרפות למשחק"}
        </button>
      </form>
    </div>
  );
}
