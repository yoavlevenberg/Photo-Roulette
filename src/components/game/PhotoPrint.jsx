import { usePhotoUrl } from "@/lib/photos";

// A photo as a paper print. The paper hugs the photo, so nothing is cropped.
export default function PhotoPrint({ photoId, alt = "", height = "42svh", caption = null, className = "" }) {
  const url = usePhotoUrl(photoId);
  return (
    <div className={`print inline-block max-w-full p-2.5 ${className}`}>
      {url ? (
        <img
          src={url}
          alt={alt}
          draggable={false}
          className="mx-auto block w-auto max-w-full object-contain"
          style={{ maxHeight: height }}
        />
      ) : (
        <div
          className="grid aspect-[3/4] max-w-full animate-pulse place-items-center bg-ink/10 text-sm text-ink-soft"
          style={{ height }}
        >
          התמונה בדרך…
        </div>
      )}
      {caption}
    </div>
  );
}

export function PhotoThumb({ photoId }) {
  const url = usePhotoUrl(photoId);
  return (
    <span className="print block p-1 pb-3">
      {url ? (
        <img src={url} alt="" draggable={false} className="block aspect-square w-full object-cover" />
      ) : (
        <span className="block aspect-square w-full animate-pulse bg-ink/10" />
      )}
    </span>
  );
}
