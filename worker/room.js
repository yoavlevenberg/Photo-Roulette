import { DurableObject } from "cloudflare:workers";
import * as game from "./game.js";

const { GameError } = game;
const MAX_PHOTO_BYTES = 1_500_000;
const STALE_MS = 30_000; // the client pings every 10 seconds
export const CLOSE = { KICKED: 4001, BAD_TOKEN: 4003, GONE: 4004 };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const photoKey = (id) => `photo:${id}`;

function imageType(bytes) {
  const ascii = (from, to) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (ascii(1, 4) === "PNG") return "image/png";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

// One instance per room code. Holds the game state, the photos and the live connections.
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.state = ctx.storage.kv.get("state") || null;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  // ---- called by the Worker. Errors cross as values, because classes do not survive RPC.

  create(code, name) {
    return this.attempt(async () => {
      if (this.state) throw new GameError("code_taken", 409);
      const now = Date.now();
      const state = game.createState(code, now);
      const player = game.addPlayer(state, this.newIdentity(name), now);
      this.state = state;
      await this.commit();
      return { code, playerId: player.id, token: player.token };
    });
  }

  exists() {
    return Boolean(this.state);
  }

  // Whoever comes back from another browser has no token. If the player with that name is not
  // connected, `returning` (the person said "that is me") gives the same seat back.
  join(name, token, returning) {
    return this.attempt(async () => {
      this.requireRoom();
      const clean = game.cleanName(name);
      let player = token && this.state.players.find((p) => p.token === token);
      const holder = game.playerNamed(this.state, clean);
      if (holder && holder !== player) {
        if (player || this.online().has(holder.id)) throw new GameError("name_taken", 409);
        if (!returning) throw new GameError("name_away", 409);
        player = holder;
      }
      if (player) player.name = clean;
      else player = game.addPlayer(this.state, this.newIdentity(clean), Date.now());
      await this.commit();
      return { code: this.state.code, playerId: player.id, token: player.token };
    });
  }

  // `uploadId` comes from the client, so an upload that is sent again is stored only once.
  addPhoto(token, buffer, uploadId) {
    return this.attempt(async () => {
      const player = this.authenticate(token);
      const id = UUID.test(uploadId) ? uploadId : crypto.randomUUID();
      const existing = this.state.photos.find((p) => p.id === id);
      if (existing?.playerId === player.id) return { id };
      if (existing) throw new GameError("bad_photo", 409);
      const bytes = new Uint8Array(buffer);
      if (bytes.length > MAX_PHOTO_BYTES) throw new GameError("photo_too_big", 413);
      const type = imageType(bytes);
      if (!type) throw new GameError("bad_photo", 415);
      game.addPhoto(this.state, player.id, { id, type }, Date.now());
      this.ctx.storage.kv.put(photoKey(id), bytes);
      await this.commit();
      return { id };
    });
  }

  removePhoto(token, photoId) {
    return this.attempt(async () => {
      const player = this.authenticate(token);
      game.removePhoto(this.state, player.id, photoId, Date.now());
      this.ctx.storage.kv.delete(photoKey(photoId));
      await this.commit();
      return {};
    });
  }

  getPhoto(token, photoId) {
    return this.attempt(async () => {
      const player = this.authenticate(token);
      if (!game.canSeePhoto(this.state, player.id, photoId)) throw new GameError("photo_not_found", 404);
      const { type } = this.state.photos.find((p) => p.id === photoId);
      return { type, bytes: this.ctx.storage.kv.get(photoKey(photoId)) };
    });
  }

  // ---- live connection

  fetch() {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    if (!this.state) server.close(CLOSE.GONE, "room_not_found");
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== "string" || raw.length > 1000) return;
    let message;
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    if (!message || typeof message !== "object") return;
    if (!this.state) return ws.close(CLOSE.GONE, "room_not_found");

    const now = Date.now();
    if (message.type === "auth") {
      const player = this.state.players.find((p) => p.token === message.token);
      if (!player) return ws.close(CLOSE.BAD_TOKEN, "bad_token");
      ws.serializeAttachment({ playerId: player.id, since: now });
      player.lastSeen = now;
      return this.commit();
    }

    const playerId = ws.deserializeAttachment()?.playerId;
    if (!playerId) return ws.close(CLOSE.BAD_TOKEN, "bad_token");

    try {
      this.handle(playerId, message, now);
    } catch (error) {
      if (!(error instanceof GameError)) throw error;
      ws.send(JSON.stringify({ type: "error", error: error.code }));
      return;
    }
    await this.commit();
  }

  handle(playerId, message, now) {
    switch (message.type) {
      case "seconds":
        return game.setRoundSeconds(this.state, playerId, message.seconds, now);
      case "photosPerPlayer":
        return game.setPhotosPerPlayer(this.state, playerId, message.count, now);
      case "kick": {
        const photoIds = game.kickPlayer(this.state, playerId, message.playerId, now);
        photoIds.forEach((id) => this.ctx.storage.kv.delete(photoKey(id)));
        for (const socket of this.ctx.getWebSockets()) {
          if (socket.deserializeAttachment()?.playerId === message.playerId) {
            socket.close(CLOSE.KICKED, "kicked");
          }
        }
        return undefined;
      }
      case "start":
        return game.startGame(this.state, playerId, now);
      case "ready":
        return game.markReady(this.state, playerId, message.round);
      case "guess":
        return game.submitGuess(this.state, playerId, message, now);
      case "next":
        return game.skipReveal(this.state, playerId, message.round, now);
      case "again":
        return game.playAgain(this.state, playerId, now);
      default:
        throw new GameError("unknown_message");
    }
  }

  async webSocketClose(ws) {
    const playerId = ws.deserializeAttachment()?.playerId;
    ws.serializeAttachment(null);
    ws.close();
    if (!this.state || !playerId) return;
    const player = this.state.players.find((p) => p.id === playerId);
    if (player) player.lastSeen = Date.now();
    await this.commit();
  }

  webSocketError(ws) {
    return this.webSocketClose(ws);
  }

  async alarm() {
    if (!this.state) return;
    if (Date.now() >= game.expiresAt(this.state, this.online())) {
      for (const ws of this.ctx.getWebSockets()) ws.close(CLOSE.GONE, "room_closed");
      this.state = null;
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.commit();
  }

  // ---- helpers

  // Every change ends here: advance the game, save, tell everyone, set the next wake-up.
  async commit() {
    const online = this.online();
    const now = Date.now();
    game.tick(this.state, now, online);
    this.ctx.storage.kv.put("state", this.state);
    for (const ws of this.ctx.getWebSockets()) {
      const playerId = ws.deserializeAttachment()?.playerId;
      if (!playerId || !this.state.players.some((p) => p.id === playerId)) continue;
      try {
        ws.send(JSON.stringify({ type: "state", ...game.viewFor(this.state, playerId, online, now) }));
      } catch {
        // the socket is closing; its close event will update the room
      }
    }
    await this.ctx.storage.setAlarm(game.nextWake(this.state, now, online));
  }

  online() {
    const now = Date.now();
    const ids = new Set();
    for (const ws of this.ctx.getWebSockets()) {
      const info = ws.deserializeAttachment();
      if (!info?.playerId || ws.readyState !== 1) continue;
      const ping = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() || 0;
      if (now - Math.max(info.since, ping) < STALE_MS) ids.add(info.playerId);
    }
    return ids;
  }

  newIdentity(name) {
    return { id: crypto.randomUUID(), token: crypto.randomUUID(), name };
  }

  requireRoom() {
    if (!this.state) throw new GameError("room_not_found", 404);
  }

  authenticate(token) {
    this.requireRoom();
    const player = token && this.state.players.find((p) => p.token === token);
    if (!player) throw new GameError("bad_token", 401);
    return player;
  }

  async attempt(action) {
    try {
      return { ok: true, value: await action() };
    } catch (error) {
      if (!(error instanceof GameError)) throw error;
      return { ok: false, error: error.code, status: error.status };
    }
  }
}
