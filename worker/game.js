// Pure game rules. No network, storage or clock access: `now` is always passed in.

export const MAX_PLAYERS = 10;
export const MAX_PHOTOS = 5;
export const ROUND_SECONDS = [15, 20, 30];
export const PHOTOS_PER_PLAYER = [2, 3, 5]; // how many photos of each player enter a game

const MINUTE = 60_000;
export const READY_MIN_MS = 900; // a short "round 3" beat, even when every photo is already loaded
export const READY_MAX_MS = 8_000; // one slow phone must not hold up everyone
export const REVEAL_MS = 12_000;
export const ALL_GUESSED_MS = 700;
export const HOST_GRACE_LOBBY_MS = 45_000;
export const HOST_GRACE_GAME_MS = 15_000;
export const EMPTY_TTL_MS = 10 * MINUTE;
export const FINISHED_TTL_MS = 10 * MINUTE;
export const IDLE_TTL_MS = 30 * MINUTE;

export class GameError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export function cleanName(name) {
  const value = typeof name === "string" ? name.replace(/\s+/g, " ").trim() : "";
  if (value.length < 2 || value.length > 16) throw new GameError("bad_name");
  return value;
}

// "Dana", "dana" and a copy with hidden characters all look the same on screen.
const nameKey = (name) => name.normalize("NFKC").replace(/[\p{Cf}\p{Mn}]/gu, "").trim().toLowerCase();

export function createState(code, now) {
  return {
    code,
    phase: "lobby", // lobby | ready | play | reveal | finished
    hostId: null,
    roundSeconds: 20,
    photosPerPlayer: MAX_PHOTOS,
    round: 0,
    deck: [],
    startedAt: 0,
    endsAt: 0,
    players: [], // { id, token, name, score, lastSeen }
    photos: [], // { id, playerId, type }
    ready: [], // ids of players whose photo for this round has loaded
    guesses: [], // guesses of the current round only
    activeAt: now,
  };
}

const find = (state, id) => state.players.find((p) => p.id === id);
const photosOf = (state, playerId) => state.photos.filter((p) => p.playerId === playerId);
export const currentPhoto = (state) =>
  state.photos.find((p) => p.id === state.deck[state.round - 1]) || null;

export const playerNamed = (state, name) =>
  state.players.find((p) => nameKey(p.name) === nameKey(name)) || null;

export function addPlayer(state, { id, token, name }, now) {
  if (playerNamed(state, cleanName(name))) throw new GameError("name_taken", 409);
  if (state.players.length >= MAX_PLAYERS) throw new GameError("room_full", 409);
  const player = { id, token, name: cleanName(name), score: 0, lastSeen: now };
  state.players.push(player);
  if (!state.hostId) state.hostId = id;
  state.activeAt = now;
  return player;
}

function requireHost(state, playerId) {
  if (state.hostId !== playerId) throw new GameError("host_only", 403);
}

function requirePhase(state, ...phases) {
  if (!phases.includes(state.phase)) throw new GameError("wrong_phase", 409);
}

export function addPhoto(state, playerId, photo, now) {
  requirePhase(state, "lobby");
  if (photosOf(state, playerId).length >= MAX_PHOTOS) throw new GameError("too_many_photos", 409);
  state.photos.push({ ...photo, playerId });
  state.activeAt = now;
}

export function removePhoto(state, playerId, photoId, now) {
  requirePhase(state, "lobby");
  const index = state.photos.findIndex((p) => p.id === photoId && p.playerId === playerId);
  if (index < 0) throw new GameError("photo_not_found", 404);
  state.photos.splice(index, 1);
  state.activeAt = now;
}

export function setRoundSeconds(state, playerId, seconds, now) {
  requireHost(state, playerId);
  requirePhase(state, "lobby");
  if (!ROUND_SECONDS.includes(seconds)) throw new GameError("bad_seconds");
  state.roundSeconds = seconds;
  state.activeAt = now;
}

export function setPhotosPerPlayer(state, playerId, count, now) {
  requireHost(state, playerId);
  requirePhase(state, "lobby");
  if (!PHOTOS_PER_PLAYER.includes(count)) throw new GameError("bad_count");
  state.photosPerPlayer = count;
  state.activeAt = now;
}

// Returns the ids of the photos that must be erased.
export function kickPlayer(state, playerId, targetId, now) {
  requireHost(state, playerId);
  requirePhase(state, "lobby");
  if (targetId === state.hostId || !find(state, targetId)) throw new GameError("bad_target");
  const removed = photosOf(state, targetId).map((p) => p.id);
  state.players = state.players.filter((p) => p.id !== targetId);
  state.photos = state.photos.filter((p) => p.playerId !== targetId);
  state.activeAt = now;
  return removed;
}

function shuffled(list, random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// One photo per player per lap, so nobody's photos bunch up. When a lap would open
// with the player who closed the previous one, swap it with the next in line.
// `laps` limits the length: each player's photos are picked at random.
export function buildDeck(photos, laps = MAX_PHOTOS, random = Math.random) {
  const groups = new Map();
  for (const photo of photos) {
    if (!groups.has(photo.playerId)) groups.set(photo.playerId, []);
    groups.get(photo.playerId).push(photo);
  }
  const piles = [...groups.values()].map((pile) => shuffled(pile, random));
  const deck = [];
  for (let lap = 0; lap < laps && piles.some((pile) => pile.length > lap); lap += 1) {
    const turn = shuffled(piles.filter((pile) => pile.length > lap), random).map((pile) => pile[lap]);
    if (turn.length > 1 && deck.length && deck[deck.length - 1].playerId === turn[0].playerId) {
      [turn[0], turn[1]] = [turn[1], turn[0]];
    }
    deck.push(...turn);
  }
  return deck.map((photo) => photo.id);
}

// A round opens in "ready": the photo loads on every phone, and only then the clock starts.
function beginRound(state, round, now) {
  state.guesses = [];
  state.ready = [];
  if (round > state.deck.length) {
    state.phase = "finished";
    state.endsAt = 0;
    return;
  }
  state.phase = "ready";
  state.round = round;
  state.startedAt = now;
  state.endsAt = now + READY_MAX_MS;
}

export function markReady(state, playerId, round) {
  if (state.phase !== "ready" || round !== state.round) return; // arrived late, nothing to do
  if (!state.ready.includes(playerId)) state.ready.push(playerId);
}

export function startGame(state, playerId, now, random = Math.random) {
  requireHost(state, playerId);
  requirePhase(state, "lobby");
  if (new Set(state.photos.map((p) => p.playerId)).size < 2) {
    throw new GameError("not_enough_players", 409);
  }
  state.deck = buildDeck(state.photos, state.photosPerPlayer, random);
  state.players.forEach((p) => (p.score = 0));
  state.activeAt = now;
  beginRound(state, 1, now);
}

// ~200 points for an instant answer, 50 at the buzzer. The client uses it only for the on-screen hint.
export function speedPoints(msLeft, totalMs) {
  const ratio = Math.max(0, Math.min(1, msLeft / Math.max(1, totalMs)));
  return Math.round(50 + 150 * ratio ** 1.3);
}

// The owner of the photo guesses too, so that nobody can tell from a screen whose photo it is.
export function submitGuess(state, playerId, { round, targetId }, now) {
  requirePhase(state, "play");
  if (round !== state.round || now > state.endsAt) throw new GameError("too_late", 409);
  if (state.guesses.some((g) => g.playerId === playerId)) throw new GameError("already_guessed", 409);
  if (!photosOf(state, targetId).length) throw new GameError("bad_target");

  const correct = targetId === currentPhoto(state).playerId;
  state.guesses.push({
    playerId,
    targetId,
    correct,
    points: correct ? speedPoints(state.endsAt - now, state.roundSeconds * 1000) : 0,
  });
  state.activeAt = now;
}

function endRound(state, now) {
  for (const guess of state.guesses) {
    const player = find(state, guess.playerId);
    if (player) player.score += guess.points;
  }
  state.phase = "reveal";
  state.endsAt = now + REVEAL_MS;
}

export function skipReveal(state, playerId, round, now) {
  requireHost(state, playerId);
  requirePhase(state, "reveal");
  if (round !== state.round) return; // a double click must not skip a round
  state.activeAt = now;
  beginRound(state, state.round + 1, now);
  if (state.phase === "finished") state.finishedAt = now;
}

export function playAgain(state, playerId, now) {
  requireHost(state, playerId);
  requirePhase(state, "finished");
  Object.assign(state, { phase: "lobby", round: 0, deck: [], guesses: [], endsAt: 0, startedAt: 0 });
  state.players.forEach((p) => (p.score = 0));
  state.activeAt = now;
}

const inGame = (state) => ["ready", "play", "reveal"].includes(state.phase);
const hostGrace = (state) => (inGame(state) ? HOST_GRACE_GAME_MS : HOST_GRACE_LOBBY_MS);

export function expiresAt(state, online) {
  const lastSeen = Math.max(...state.players.map((p) => p.lastSeen), 0);
  const limits = [state.activeAt + IDLE_TTL_MS];
  if (!online.size) limits.push(lastSeen + EMPTY_TTL_MS);
  if (state.phase === "finished") limits.push(state.finishedAt + FINISHED_TTL_MS);
  return Math.min(...limits);
}

// Moves the game to where it should be at `now`. Safe to call at any time.
// `online` is the set of connected player ids.
export function tick(state, now, online) {
  for (const player of state.players) if (online.has(player.id)) player.lastSeen = now;

  const host = find(state, state.hostId);
  if (!online.has(state.hostId) && now - (host?.lastSeen ?? 0) >= hostGrace(state)) {
    const next = state.players.find((p) => online.has(p.id));
    if (next) state.hostId = next.id;
  }

  if (state.phase === "ready") {
    const waitingFor = state.players.filter((p) => online.has(p.id));
    if (waitingFor.length > 0 && waitingFor.every((p) => state.ready.includes(p.id))) {
      state.endsAt = Math.min(state.endsAt, Math.max(now, state.startedAt + READY_MIN_MS));
    }
    if (now >= state.endsAt) {
      state.phase = "play";
      state.startedAt = now;
      state.endsAt = now + state.roundSeconds * 1000;
    }
  } else if (state.phase === "play") {
    const waitingFor = state.players.filter((p) => online.has(p.id));
    const everyoneGuessed =
      waitingFor.length > 0 &&
      waitingFor.every((p) => state.guesses.some((g) => g.playerId === p.id));
    if (everyoneGuessed) state.endsAt = Math.min(state.endsAt, now + ALL_GUESSED_MS);
    if (now >= state.endsAt) endRound(state, now);
  } else if (state.phase === "reveal" && now >= state.endsAt) {
    beginRound(state, state.round + 1, now);
    if (state.phase === "finished") state.finishedAt = now;
  }
}

// When the room next needs to wake up.
export function nextWake(state, now, online) {
  const times = [expiresAt(state, online)];
  if (inGame(state)) times.push(state.endsAt);
  if (online.size) {
    const host = find(state, state.hostId);
    // Dropped phones do not always say goodbye, so look again now and then.
    times.push(online.has(state.hostId) ? now + 20_000 : (host?.lastSeen ?? 0) + hostGrace(state));
  }
  return Math.max(now + 50, Math.min(...times));
}

export function canSeePhoto(state, playerId, photoId) {
  const photo = state.photos.find((p) => p.id === photoId);
  if (!photo) return false;
  if (photo.playerId === playerId) return true;
  if (state.phase === "ready" || state.phase === "play") return state.deck[state.round - 1] === photoId;
  if (state.phase === "reveal") {
    return state.deck[state.round - 1] === photoId || state.deck[state.round] === photoId;
  }
  return false;
}

// What one player is allowed to know. During a round this must not hint at the owner,
// not even to the owner: no owner id, no list of who guessed, and scores only change at the reveal.
export function viewFor(state, playerId, online, now) {
  const playing = state.phase === "ready" || state.phase === "play";
  const inRound = inGame(state);
  return {
    serverNow: now,
    meId: playerId,
    room: {
      code: state.code,
      phase: state.phase,
      hostId: state.hostId,
      roundSeconds: state.roundSeconds,
      photosPerPlayer: state.photosPerPlayer,
      round: state.round,
      totalRounds: state.deck.length,
      endsAt: state.endsAt,
      photoId: inRound ? state.deck[state.round - 1] : null,
      nextPhotoId: state.phase === "reveal" ? state.deck[state.round] || null : null,
      ownerId: state.phase === "reveal" ? currentPhoto(state).playerId : null,
      readyCount: state.ready.filter((id) => online.has(id)).length,
      guessCount: state.guesses.length,
    },
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      score: p.score,
      photoCount: photosOf(state, p.id).length,
      online: online.has(p.id),
    })),
    guesses: playing
      ? state.guesses
          .filter((g) => g.playerId === playerId)
          .map((g) => ({ playerId: g.playerId, targetId: g.targetId }))
      : state.guesses,
    myPhotos: photosOf(state, playerId).map((p) => p.id),
  };
}
