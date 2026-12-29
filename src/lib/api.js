const MESSAGES = {
  bad_name: "צריך שם של 2 עד 16 תווים",
  room_not_found: "לא מצאנו חדר עם הקוד הזה",
  name_taken: "יש כבר שחקן בשם הזה בחדר. בחרו שם אחר, ואם זה אתם מחלון אחר, סגרו אותו ונסו שוב",
  name_away: "יש כבר שחקן בשם הזה, והוא לא מחובר כרגע. אם זה לא אתם, בחרו שם אחר",
  room_full: "החדר מלא (עד 10 שחקנים)",
  not_enough_players: "צריך לפחות 2 שחקנים עם תמונות",
  too_many_photos: "אפשר להעלות עד 5 תמונות",
  photo_too_big: "התמונה גדולה מדי",
  bad_photo: "לא הצלחנו לפתוח את התמונה. נסו תמונה אחרת",
  wrong_phase: "המשחק כבר עבר לשלב הבא",
  host_only: "רק המארח יכול לעשות את זה",
  too_late: "הזמן נגמר",
  too_many_requests: "יותר מדי ניסיונות. נסו שוב בעוד דקה",
  daily_limit: "נפתחו היום המון חדרים. אפשר לפתוח חדר חדש מחר",
};

export const errorText = (error, fallback = "משהו השתבש, נסו שוב") => MESSAGES[error?.code] || fallback;

export function codedError(code) {
  return Object.assign(new Error(code), { code });
}

async function request(path, { token, headers: extra, ...options } = {}) {
  const headers = { ...extra, ...(token && { Authorization: `Bearer ${token}` }) };
  const response = await fetch(`/api/rooms${path}`, { ...options, headers });
  if (response.ok) return response;
  const body = await response.json().catch(() => ({}));
  throw codedError(body.error || "request_failed");
}

const postJson = async (path, body, token) =>
  (await request(path, { method: "POST", body: JSON.stringify(body), token })).json();

// ---- who am I in this room (kept on this device only)

const storageKey = (code) => `photo-roulette:${code.toUpperCase()}`;

export function loadSession(code) {
  try {
    return JSON.parse(localStorage.getItem(storageKey(code)));
  } catch {
    return null;
  }
}

function saveSession(session) {
  try {
    localStorage.setItem(storageKey(session.code), JSON.stringify(session));
  } catch {
    // private browsing: the session lasts until the page is closed
  }
  return session;
}

export function clearSession(code) {
  try {
    localStorage.removeItem(storageKey(code));
  } catch {
    // nothing was stored
  }
}

// ---- rooms and photos

export const createRoom = async (name) => saveSession(await postJson("", { name }));

export const joinRoom = async (code, name, returning = false) =>
  saveSession(await postJson(`/${code}/join`, { name, returning }, loadSession(code)?.token));

export async function roomExists(code) {
  try {
    await request(`/${code}`);
    return true;
  } catch (error) {
    if (error.code === "room_not_found") return false;
    throw error;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A dropped connection is tried again. The id lets the server ignore a repeat of an
// upload that did arrive, so a photo is never added twice.
export async function uploadPhoto({ code, token }, blob) {
  const headers = { "X-Upload-Id": crypto.randomUUID() };
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await request(`/${code}/photos`, {
        method: "POST",
        body: blob,
        token,
        headers,
        signal: AbortSignal.timeout(45_000),
      });
    } catch (error) {
      if (error.code?.length > 0 || attempt >= 4) throw error; // the server answered, or enough tries
      await sleep(700 * attempt);
    }
  }
}

export const deletePhoto = ({ code, token }, id) =>
  request(`/${code}/photos/${id}`, { method: "DELETE", token });

const STALL_MS = 6000;

// Gives up only when no data arrives for a while: a slow download may take its time,
// a stuck one is dropped so that it can start over.
export async function fetchPhoto({ code, token }, id) {
  const controller = new AbortController();
  let timer;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), STALL_MS);
  };
  alive();
  try {
    const response = await request(`/${code}/photos/${id}`, { token, signal: controller.signal });
    const reader = response.body.getReader();
    const chunks = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      alive();
    }
    return new Blob(chunks, { type: response.headers.get("Content-Type") });
  } finally {
    clearTimeout(timer);
  }
}

export const liveUrl = (code) =>
  `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/rooms/${code}/live`;
