// Starts its own temporary server with a daily limit of 3 rooms and checks every limit.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = 8796;
const API = `http://localhost:${PORT}/api/rooms`;
const post = (path, body, headers) => fetch(API + path, { method: "POST", body, headers });
const named = (name) => JSON.stringify({ name });

const server = spawn(
  process.execPath,
  ["node_modules/wrangler/bin/wrangler.js", "dev", "--local", "--port", PORT, "--inspector-port", 9796,
    "--var", "ROOMS_PER_DAY:3", "--persist-to", mkdtempSync(join(tmpdir(), "photo-roulette-"))],
  { env: { ...process.env, WRANGLER_SEND_METRICS: "false" }, stdio: ["pipe", "ignore", "ignore"] }
);

// Sends requests until one is refused with 429 and says how many got through.
async function countUntilLimited(send, max) {
  for (let i = 0; i <= max; i += 1) if ((await send()).status === 429) return i;
  return Infinity;
}

try {
  for (let i = 0; i < 60; i += 1) {
    if (await fetch(API).catch(() => null)) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.equal((await post("", named("x"))).status, 400); // bad names do not count as rooms
  const { code, token } = await (await post("", named("Host"))).json();
  assert.equal((await post("", named("Host"))).status, 200);
  assert.equal((await post("", named("Host"))).status, 200);
  const refused = await post("", named("Host"));
  assert.deepEqual([refused.status, (await refused.json()).error], [503, "daily_limit"]);
  console.log("ok   daily limit");

  assert.equal(await countUntilLimited(() => post("", named("Host")), 10), 5); // 5 of 10 used above
  console.log("ok   rooms per minute");
  assert.equal(await countUntilLimited(() => post(`/${code}/join`, named("Guest")), 40), 40);
  console.log("ok   joins per minute");
  const auth = { Authorization: `Bearer ${token}` };
  assert.equal(await countUntilLimited(() => post(`/${code}/photos`, "not a photo", auth), 120), 120);
  console.log("ok   photos per minute");
} finally {
  server.kill();
}
