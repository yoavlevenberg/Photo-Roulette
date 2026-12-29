import { cleanName } from "./game.js";

export { DailyLimit } from "./daily-limit.js";
export { Room } from "./room.js";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32, so a random byte maps evenly
const MAX_BODY = 1_500_000;

const randomCode = () =>
  [...crypto.getRandomValues(new Uint8Array(6))].map((b) => CODE_CHARS[b % 32]).join("");

const fail = (error, status) => Response.json({ error }, { status });
const reply = (result) => (result.ok ? Response.json(result.value) : fail(result.error, result.status));

async function readJson(request) {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? body : {};
  } catch {
    return {};
  }
}

async function tooFast(limiter, request) {
  const key = request.headers.get("CF-Connecting-IP") || "unknown";
  return !(await limiter.limit({ key })).success;
}

async function createRoom(request, env) {
  if (await tooFast(env.CREATE_LIMIT, request)) return fail("too_many_requests", 429);
  const { name } = await readJson(request);
  try {
    cleanName(name);
  } catch (error) {
    return fail(error.code, 400); // a typo must not use up the daily allowance
  }
  if (!(await env.DAILY_LIMIT.getByName("rooms").take(Number(env.ROOMS_PER_DAY)))) {
    return fail("daily_limit", 503);
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = randomCode();
    const result = await env.ROOMS.getByName(code).create(code, name);
    if (result.ok || result.error !== "code_taken") return reply(result);
  }
  return fail("code_generation_failed", 503);
}

async function handleRoom(request, env, code, action, photoId) {
  const room = env.ROOMS.getByName(code);
  const token = request.headers.get("Authorization")?.replace(/^Bearer /, "");
  const route = `${request.method} ${action || ""}`;

  if (route === "GET ") {
    return (await room.exists()) ? Response.json({ code }) : fail("room_not_found", 404);
  }
  if (route === "POST join") {
    if (await tooFast(env.JOIN_LIMIT, request)) return fail("too_many_requests", 429);
    const { name, returning } = await readJson(request);
    return reply(await room.join(name, token, returning === true));
  }
  if (route === "GET live") {
    if (request.headers.get("Upgrade") !== "websocket") return fail("websocket_expected", 426);
    return room.fetch(request);
  }
  if (route === "POST photos" && !photoId) {
    if (await tooFast(env.PHOTO_LIMIT, request)) return fail("too_many_requests", 429);
    const size = Number(request.headers.get("Content-Length"));
    if (!size) return fail("length_required", 411);
    if (size > MAX_BODY) return fail("photo_too_big", 413);
    return reply(await room.addPhoto(token, await request.arrayBuffer(), request.headers.get("X-Upload-Id")));
  }
  if (route === "DELETE photos" && photoId) return reply(await room.removePhoto(token, photoId));
  if (route === "GET photos" && photoId) {
    const result = await room.getPhoto(token, photoId);
    if (!result.ok) return reply(result);
    return new Response(result.value.bytes, {
      headers: {
        "Content-Type": result.value.type,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  return fail("not_found", 404);
}

export default {
  async fetch(request, env) {
    const [, api, rooms, rawCode, action, photoId, extra] = new URL(request.url).pathname.split("/");
    if (api !== "api" || rooms !== "rooms" || extra) return fail("not_found", 404);
    if (!rawCode) {
      return request.method === "POST" ? createRoom(request, env) : fail("not_found", 404);
    }
    const code = rawCode.toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return fail("room_not_found", 404);
    return handleRoom(request, env, code, action, photoId);
  },
};
