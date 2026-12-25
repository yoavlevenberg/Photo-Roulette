import { useState } from "react";
import { Link } from "react-router-dom";
import { Home, Share2, Volume2, VolumeX } from "lucide-react";
import { isMuted, setMuted, sounds } from "@/lib/effects";

// `big` is the lobby version: the code is what everyone needs to see.
export default function RoomHeader({ code, big = false }) {
  const [copied, setCopied] = useState(false);
  const [quiet, setQuiet] = useState(isMuted);

  const toggleSound = () => {
    setMuted(!quiet);
    setQuiet(!quiet);
    if (quiet) sounds.pick();
  };

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard unavailable */
    }
  };

  const share = async () => {
    const url = `${location.origin}/room/${code}`;
    if (!navigator.share) return copy(url);
    try {
      await navigator.share({ title: "פוטו רולט", text: `בואו לשחק פוטו רולט! קוד החדר: ${code}`, url });
    } catch {
      /* the share sheet was closed */
    }
    return undefined;
  };

  const icon = "grid h-11 w-11 place-items-center rounded-full text-cream-soft hover:text-cream";
  return (
    <div>
      <div className="flex items-center">
        {big ? (
          <img src="/icon.svg" alt="" className="h-9 w-9" />
        ) : (
          <button
            type="button"
            onClick={() => copy(code)}
            aria-label={`העתקת קוד החדר ${code}`}
            className="h-11 text-cream-soft"
          >
            {copied ? "הועתק" : <>חדר <b className="text-cream">{code}</b></>}
          </button>
        )}
        <button
          type="button"
          onClick={toggleSound}
          aria-label={quiet ? "הפעלת צלילים" : "השתקת צלילים"}
          className={`ms-auto ${icon}`}
        >
          {quiet ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>
        <Link to="/" aria-label="מסך הבית" className={icon}>
          <Home className="h-5 w-5" />
        </Link>
      </div>

      {big && (
        <div className="mt-2 text-center">
          <p className="text-cream-soft">קוד החדר</p>
          <button
            type="button"
            dir="ltr"
            onClick={() => copy(code)}
            aria-label={`העתקת קוד החדר ${code}`}
            className="text-[56px] font-bold leading-none tracking-[0.08em]"
          >
            {code}
          </button>
          <button type="button" onClick={share} className="btn-line mx-auto mt-3">
            <Share2 className="h-5 w-5" />
            {copied ? "הועתק" : "שליחת קישור לחברים"}
          </button>
        </div>
      )}
    </div>
  );
}
