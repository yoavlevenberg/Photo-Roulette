import { useRef, useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { deletePhoto, errorText, uploadPhoto } from "@/lib/api";
import { shrinkPhoto } from "@/lib/photos";
import { PhotoThumb } from "./PhotoPrint";
import PhotoPreview from "./PhotoPreview";

const MAX_PHOTOS = 5;

export default function MyPhotos({ photos, session }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [viewing, setViewing] = useState(null);
  const inputRef = useRef(null);
  const replaceRef = useRef(null);

  const remaining = Math.max(0, MAX_PHOTOS - photos.length);

  const run = async (action) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  const pick = (event) => {
    const files = Array.from(event.target.files).slice(0, remaining);
    event.target.value = "";
    if (!files.length) return;
    run(async () => {
      let done = 0;
      let failure = null;
      setProgress(`0 מתוך ${files.length}`);
      // one at a time: decoding five full-size photos together can crash a phone browser
      for (const file of files) {
        try {
          await uploadPhoto(session, await shrinkPhoto(file));
          done += 1;
          setProgress(`${done} מתוך ${files.length}`);
        } catch (err) {
          failure = err;
        }
      }
      if (failure) throw failure;
    });
  };

  const remove = (id) =>
    run(async () => {
      await deletePhoto(session, id);
      setViewing(null);
    });

  const replace = (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file || !viewing) return;
    run(async () => {
      const blob = await shrinkPhoto(file); // a bad file must not cost the old photo
      await deletePhoto(session, viewing);
      setViewing(null);
      await uploadPhoto(session, blob);
    });
  };

  return (
    <section>
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">התמונות שלך</h2>
        <p className="text-sm text-cream-soft">
          {progress ? `מעלים ${progress}…` : `${photos.length} מתוך ${MAX_PHOTOS}`}
        </p>
      </div>

      <div className="mt-2 grid grid-cols-5 gap-2">
        {Array.from({ length: MAX_PHOTOS }).map((_, index) => {
          const photoId = photos[index];
          if (!photoId) {
            return (
              <button
                key={`empty-${index}`}
                type="button"
                disabled={busy}
                onClick={() => inputRef.current.click()}
                aria-label="הוספת תמונות"
                className="grid min-h-[76px] place-items-center rounded-[4px] border-2 border-dashed border-felt-line/60 text-cream"
              >
                {busy && index === photos.length ? (
                  <Loader2 className="h-6 w-6 animate-spin" />
                ) : (
                  <Plus className="h-6 w-6" />
                )}
              </button>
            );
          }
          return (
            <div key={photoId} className={`relative ${index % 2 ? "rotate-2" : "-rotate-2"}`}>
              <button
                type="button"
                onClick={() => setViewing(photoId)}
                aria-label="הצגת התמונה"
                className="block w-full"
              >
                <PhotoThumb photoId={photoId} />
              </button>
              {!busy && (
                <button
                  type="button"
                  onClick={() => remove(photoId)}
                  aria-label="מחיקת התמונה"
                  className="easy-tap absolute -left-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-ink text-cream"
                >
                  <X className="h-4 w-4" strokeWidth={3} />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {error ? (
        <p role="alert" className="mt-2 text-sm font-semibold text-coral">
          {error}
        </p>
      ) : (
        <p className="mt-2 text-sm text-cream-soft">רק מי שבחדר רואה אותן, והן נמחקות אחרי המשחק.</p>
      )}

      <input ref={inputRef} type="file" accept="image/*" multiple className="hidden" onChange={pick} />
      <input ref={replaceRef} type="file" accept="image/*" className="hidden" onChange={replace} />

      <PhotoPreview
        photoId={viewing}
        busy={busy}
        onClose={() => setViewing(null)}
        onReplace={() => replaceRef.current.click()}
        onDelete={() => remove(viewing)}
      />
    </section>
  );
}
