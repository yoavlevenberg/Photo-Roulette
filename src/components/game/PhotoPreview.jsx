import { Loader2, RefreshCw, Trash2, X } from "lucide-react";
import PhotoPrint from "./PhotoPrint";

export default function PhotoPreview({ photoId, busy, onClose, onReplace, onDelete }) {
  if (!photoId) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label="התמונה שלך" className="fixed inset-0 z-50 flex flex-col bg-felt-deep screen-pad">
      <button
        type="button"
        onClick={onClose}
        aria-label="סגירה"
        className="ms-auto grid h-11 w-11 place-items-center rounded-full"
      >
        <X className="h-6 w-6" />
      </button>

      <div className="flex min-h-0 flex-1 items-center justify-center">
        <PhotoPrint photoId={photoId} alt="התמונה שהעלית" height="62svh" />
      </div>

      <div className="mx-auto grid w-full max-w-md grid-cols-2 gap-3">
        <button type="button" onClick={onReplace} disabled={busy} className="btn-line">
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <RefreshCw className="h-5 w-5" />}
          החלפה
        </button>
        <button type="button" onClick={onDelete} disabled={busy} className="btn-line">
          <Trash2 className="h-5 w-5" />
          מחיקה
        </button>
      </div>
    </div>
  );
}
