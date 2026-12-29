import { useState } from "react";
import { Loader2 } from "lucide-react";
import ReturnButton from "@/components/ReturnButton";
import { Input } from "@/components/ui/input";

const TABS = [
  { id: "create", label: "חדר חדש" },
  { id: "join", label: "יש לי קוד" },
];

export default function JoinCreateForm({ onCreate, onJoin, busy = false, serverError = "", awayName = "", onReturn }) {
  const [mode, setMode] = useState("create");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  const submit = (event) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setError("צריך שם של לפחות 2 אותיות");
      return;
    }
    if (mode === "join" && code.trim().length !== 6) {
      setError("קוד חדר הוא 6 תווים");
      return;
    }
    setError("");
    if (mode === "join") onJoin(code.trim().toUpperCase(), cleanName);
    else onCreate(cleanName);
  };

  return (
    <div className="print w-full p-5 sm:p-7">
      <div className="mb-5 grid grid-cols-2 border-b-2 border-ink/15">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            onClick={() => {
              setMode(id);
              setError("");
            }}
            className={`-mb-0.5 border-b-4 pb-2 font-display text-3xl font-bold leading-none ${
              mode === id ? "border-red text-ink" : "border-transparent text-ink-soft"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="space-y-4">
        {mode === "join" && (
          <div>
            <label htmlFor="room-code" className="mb-1.5 block text-sm font-semibold">
              קוד החדר
            </label>
            <Input
              id="room-code"
              value={code}
              onChange={(e) =>
                setCode(e.target.value.replace(/[^a-zA-Z0-9]/g, "").slice(0, 6).toUpperCase())
              }
              placeholder="A1B2C3"
              dir="ltr"
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              className="text-center text-2xl font-bold uppercase tracking-[0.3em]"
            />
          </div>
        )}

        <div>
          <label htmlFor="player-name" className="mb-1.5 block text-sm font-semibold">
            איך קוראים לך?
          </label>
          <Input
            id="player-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="למשל: נועה"
            maxLength={16}
          />
        </div>

        {(error || serverError) && (
          <p role="alert" className="text-sm font-semibold text-red">
            {error || serverError}
          </p>
        )}

        {mode === "join" && awayName && <ReturnButton name={awayName} onClick={onReturn} />}

        <button type="submit" disabled={busy} className="btn-red">
          {busy && <Loader2 className="h-5 w-5 animate-spin" />}
          {busy ? "רק רגע…" : mode === "create" ? "פתיחת חדר" : "הצטרפות למשחק"}
        </button>
      </form>
    </div>
  );
}
