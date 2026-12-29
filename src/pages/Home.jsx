import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createRoom, errorText, joinRoom } from "@/lib/api";
import Brand from "@/components/Brand";
import DemoPrints from "@/components/home/DemoPrints";
import JoinCreateForm from "@/components/home/JoinCreateForm";
import HowItWorks from "@/components/home/HowItWorks";

export default function Home() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [away, setAway] = useState(null); // { code, name } taken by a player who is not connected

  const handleCreate = async (name) => {
    setBusy(true);
    setError("");
    try {
      const session = await createRoom(name);
      navigate(`/room/${session.code}`);
    } catch (err) {
      setError(errorText(err, "לא הצלחנו לפתוח חדר, נסו שוב"));
      setBusy(false);
    }
  };

  const handleJoin = async (code, name, returning = false) => {
    setBusy(true);
    setError("");
    setAway(null);
    try {
      const session = await joinRoom(code, name, returning);
      navigate(`/room/${session.code}`);
    } catch (err) {
      setError(errorText(err, "לא הצלחנו להצטרף, נסו שוב"));
      if (err.code === "name_away") setAway({ code, name });
      setBusy(false);
    }
  };

  return (
    <div className="table-felt min-h-svh overflow-clip">
      <div className="mx-auto screen-pad flex min-h-svh max-w-5xl flex-col">
        <Brand />

        <main className="grid flex-1 content-center items-center gap-5 py-5 lg:grid-cols-2 lg:gap-16 lg:py-10">
          <section className="text-center lg:text-start">
            <DemoPrints />
            <h1 className="mt-4 font-display text-[56px] font-bold leading-[0.85] sm:mt-8 sm:text-[92px]">
              של מי התמונה הזאת?
            </h1>
            <p className="mx-auto mt-3 max-w-md text-cream-soft sm:text-lg lg:mx-0">
              כולם מעלים תמונות מהטלפון, ומנחשים מי העלה מה. עד 10 חברים, בלי להתקין כלום.
            </p>
          </section>

          <JoinCreateForm
            onCreate={handleCreate}
            onJoin={handleJoin}
            busy={busy}
            serverError={error}
            awayName={away?.name}
            onReturn={() => handleJoin(away.code, away.name, true)}
          />
        </main>

        <HowItWorks />
      </div>
    </div>
  );
}
