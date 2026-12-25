import { createContext, useContext, useEffect, useState } from "react";
import { codedError, fetchPhoto } from "@/lib/api";

// Sharp on a phone screen, and small enough to reach ten phones quickly.
const MAX_SIDE = 1080;
const MAX_BYTES = 500_000;

// Redrawing the photo shrinks it and leaves its metadata (location, device) behind.
export async function shrinkPhoto(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw codedError("bad_photo");
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff"; // transparent images would turn black in JPEG
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  for (const quality of [0.8, 0.65, 0.5, 0.35]) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= MAX_BYTES) return blob;
  }
  throw codedError("photo_too_big");
}

// Loads each photo of the room once and frees them all when the player leaves.
export function createPhotoStore(session) {
  const urls = new Map();
  let closed = false;

  const load = (id) => {
    if (!urls.has(id)) {
      const pending = fetchPhoto(session, id).then(async (blob) => {
        if (closed) throw codedError("closed");
        const url = URL.createObjectURL(blob);
        const image = new Image();
        image.src = url;
        // decoded ahead, so it appears at once; a hidden tab may never decode, so do not insist
        await Promise.race([image.decode().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
        return url;
      });
      pending.catch(() => urls.delete(id));
      urls.set(id, pending);
    }
    return urls.get(id);
  };

  return {
    load,
    // Keeps trying until the photo is here. Returns a function that stops it.
    keepLoading(id, onLoad) {
      let active = true;
      let retry;
      const attempt = (wait) =>
        load(id).then(
          (url) => active && onLoad(url),
          () => {
            if (active && !closed) retry = setTimeout(attempt, wait, Math.min(3000, wait * 2));
          }
        );
      attempt(400);
      return () => {
        active = false;
        clearTimeout(retry);
      };
    },
    close() {
      closed = true;
      urls.forEach((pending) => pending.then(URL.revokeObjectURL, () => {}));
      urls.clear();
    },
  };
}

export const PhotoStoreContext = createContext(null);

export function usePhotoUrl(id) {
  const store = useContext(PhotoStoreContext);
  const [loaded, setLoaded] = useState({ id: null, url: "" });

  useEffect(() => {
    if (!id || !store) return undefined;
    return store.keepLoading(id, (url) => setLoaded({ id, url }));
  }, [id, store]);

  return loaded.id === id ? loaded.url : "";
}
