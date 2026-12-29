// Plays real games against a running server (npm run dev:server) with several players at once.
import assert from "node:assert/strict";

const BASE = process.argv[2] || "http://localhost:8790";
const api = (path, options = {}, token) =>
  fetch(`${BASE}/api/rooms${path}`, {
    ...options,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
const post = (path, body, token) => api(path, { method: "POST", body: JSON.stringify(body) }, token);
const jpeg = (size = 2000) => {
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes.subarray(0, 65_536));
  bytes.set([0xff, 0xd8, 0xff]);
  return bytes;
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class Client {
  constructor(session) {
    Object.assign(this, session);
    this.errors = [];
    this.reported = 0;
    this.loadPhoto = async () => {}; // replaced to imitate a slow phone
  }
  // like the app: report "ready" once the photo of the round is here
  async reportReady({ phase, round, photoId }) {
    if (phase !== "ready" || this.reported === round) return;
    this.reported = round;
    await this.loadPhoto(photoId);
    if (this.ws.readyState === 1) this.send("ready", { round });
  }
  connect(token = this.token) {
    this.view = null;
    this.ws = new WebSocket(`${BASE.replace("http", "ws")}/api/rooms/${this.code}/live`);
    const { ws } = this;
    ws.onopen = () => this.send("auth", { token });
    // like the app: without this the server treats a quiet player as gone after 30 seconds
    const ping = setInterval(() => ws.readyState === 1 && ws.send("ping"), 10_000);
    ws.addEventListener("close", () => clearInterval(ping));
    ws.onmessage = ({ data }) => {
      if (data === "pong") return;
      const message = JSON.parse(data);
      if (message.type === "error") this.errors.push(message.error);
      else {
        this.view = message;
        this.reportReady(message.room);
      }
    };
    this.closed = new Promise((resolve) => (this.ws.onclose = (event) => resolve(event.code)));
    return this;
  }
  send(type, data = {}) {
    this.ws.send(JSON.stringify({ type, ...data }));
  }
  async until(check, label, ms = 5000) {
    const deadline = Date.now() + ms;
    while (!(this.view && check(this.view))) {
      if (Date.now() > deadline) throw new Error(`timeout: ${label}`);
      await sleep(20);
    }
    return this.view;
  }
  async error(code) {
    for (let i = 0; i < 100 && !this.errors.includes(code); i += 1) await sleep(20);
    assert.ok(this.errors.includes(code), `expected error ${code}, got ${this.errors}`);
    this.errors = [];
  }
}

async function openRoom(names, photosEach, photoBytes) {
  const host = new Client(await (await post("", { name: names[0] })).json());
  const clients = [host];
  for (const name of names.slice(1)) {
    clients.push(new Client(await (await post(`/${host.code}/join`, { name })).json()));
  }
  for (const client of clients) {
    client.connect();
    client.photos = [];
    for (let i = 0; i < photosEach; i += 1) {
      const response = await api(`/${host.code}/photos`, { method: "POST", body: jpeg(photoBytes) }, client.token);
      client.photos.push((await response.json()).id);
    }
  }
  const total = names.length * photosEach;
  const count = (view) => view.players.reduce((sum, p) => sum + p.photoCount, 0);
  await Promise.all(clients.map((c) => c.until((v) => count(v) === total && v.players.every((p) => p.online), "lobby")));
  return clients;
}

const ownerIn = (clients, photoId) => clients.find((c) => c.photos.includes(photoId));

async function fullGame() {
  const clients = await openRoom(["Host", "Two", "Three", "Four"], 2);
  const [host, two] = clients;
  host.send("photosPerPlayer", { count: 3 }); // more than anyone uploaded: all photos are played
  const { code } = host;

  two.send("start");
  await two.error("host_only");
  assert.equal((await api(`/${code}/photos/${host.photos[0]}`, {}, two.token)).status, 404);
  assert.equal((await api(`/${code}/photos/${host.photos[0]}`)).status, 401);

  host.send("start");
  for (let round = 1; round <= 8; round += 1) {
    await Promise.all(clients.map((c) => c.until((v) => v.room.phase === "play" && v.room.round === round, `round ${round}`)));
    const { photoId } = host.view.room;
    const owner = ownerIn(clients, photoId);
    for (const client of clients) {
      const { room, guesses, players } = client.view;
      assert.equal(room.ownerId, null, "owner must stay hidden");
      assert.equal(guesses.length, 0);
      const secrets = clients.filter((c) => c !== client).map((c) => c.token);
      assert.ok(secrets.every((t) => !JSON.stringify(client.view).includes(t)), "token leaked");
      assert.equal(players.length, 4);
      const photo = await api(`/${code}/photos/${photoId}`, {}, client.token);
      assert.equal(photo.status, 200);
      assert.equal((await photo.arrayBuffer()).byteLength, 2000);
    }
    const guessers = clients.filter((c) => c !== owner);
    guessers[0].send("guess", { round, targetId: owner.playerId });
    guessers[0].send("guess", { round, targetId: owner.playerId });
    await guessers[0].error("already_guessed");
    guessers[1].send("guess", { round, targetId: guessers[0].playerId });
    guessers[2].send("guess", { round, targetId: owner.playerId });
    owner.send("guess", { round, targetId: owner.playerId }); // guesses too, or the round would wait
    const view = await host.until((v) => v.room.phase === "reveal", "reveal");
    assert.equal(view.room.ownerId, owner.playerId);
    assert.equal(view.guesses.filter((g) => g.correct).length, 3);
    host.send("next", { round });
    host.send("next", { round });
  }
  const end = await host.until((v) => v.room.phase === "finished", "finished");
  assert.ok(end.players.reduce((sum, p) => sum + p.score, 0) > 8 * 2 * 150);
  host.send("again");
  const lobby = await two.until((v) => v.room.phase === "lobby", "play again");
  assert.ok(lobby.players.every((p) => p.score === 0 && p.photoCount === 2));

  host.send("kick", { playerId: two.playerId });
  assert.equal(await two.closed, 4001);
  assert.equal(await two.connect().closed, 4003);
  clients.forEach((c) => c.ws.close());
}

async function hostDrops() {
  const clients = await openRoom(["Host", "Two", "Three"], 1);
  const [host, two, three] = clients;
  host.send("seconds", { seconds: 15 });
  await two.until((v) => v.room.roundSeconds === 15, "seconds");
  host.send("start");
  await two.until((v) => v.room.phase === "play", "play");
  host.ws.close();
  await two.until((v) => v.room.phase === "reveal", "reveal without the host", 18_000);
  await two.until((v) => v.room.hostId === two.playerId, "new host", 5000);
  host.connect(); // comes back in the middle and sees the same game
  const back = await host.until((v) => v.players.every((p) => p.online), "host is back");
  assert.equal(back.room.hostId, two.playerId);
  await three.until((v) => v.room.round === 2, "round 2 starts by itself", 15_000);
  clients.forEach((c) => c.ws.close());
}

// Ten players on uneven networks: photos arrive at different speeds, one phone gets stuck
// once and one loses its connection. The clock must start only with the photo in hand.
async function tenPlayers() {
  const ROUNDS = 12;
  const names = Array.from({ length: 10 }, (_, i) => `Player ${i + 1}`);
  const clients = await openRoom(names, 5, 300_000);
  const [host] = clients;
  const loaded = new Map(clients.map((c) => [c, new Set()]));
  for (const client of clients) {
    client.loadPhoto = async (id) => {
      await sleep(Math.random() * 700);
      const response = await api(`/${host.code}/photos/${id}`, {}, client.token);
      assert.equal((await response.arrayBuffer()).byteLength, 300_000);
      loaded.get(client).add(id);
      if (client === clients[9] && client.view.room.round === 2) await new Promise(() => {}); // stuck
    };
  }
  host.send("start");
  for (let round = 1; round <= ROUNDS; round += 1) {
    const playing = (v) => v.room.phase === "play" && v.room.round === round;
    if (round === 5) clients[8].ws.close();
    if (round === 6) clients[8].connect();
    const here = round === 5 ? clients.filter((c) => c !== clients[8]) : clients;
    const views = await Promise.all(here.map((c) => c.until(playing, `ten players, round ${round}`, 10_000)));
    const { photoId, endsAt, roundSeconds } = views[0].room;
    assert.ok(endsAt - views[0].serverNow > roundSeconds * 1000 - 1500, "full time to guess");
    if (round !== 5 && round !== 6) here.forEach((c) => assert.ok(loaded.get(c).has(photoId), "photo before clock"));
    const owner = ownerIn(clients, photoId);
    here.forEach((c) => c.send("guess", { round, targetId: owner.playerId }));
    await host.until((v) => v.room.phase === "reveal" && v.room.round === round, "reveal", 4000);
    host.send("next", { round });
  }
  clients.forEach((c) => c.ws.close());
}

async function badInput() {
  assert.equal((await api("/ABCDEF")).status, 404);
  assert.equal((await api("/nope")).status, 404);
  assert.equal((await post("", { name: "x" })).status, 400);
  assert.equal((await api("", { method: "POST", body: "{" })).status, 400);
  const [host, two] = await openRoom(["Host", "Two"], 0);
  const upload = (body) => api(`/${host.code}/photos`, { method: "POST", body }, host.token);
  assert.equal((await upload(new Uint8Array(100))).status, 415);
  assert.equal((await upload(jpeg(65_536))).status, 200);
  assert.equal((await upload(new Uint8Array(1_600_000))).status, 413);
  const uploadId = crypto.randomUUID();
  for (let i = 0; i < 2; i += 1) {
    const repeated = await fetch(`${BASE}/api/rooms/${host.code}/photos`, {
      method: "POST",
      body: jpeg(),
      headers: { Authorization: `Bearer ${host.token}`, "X-Upload-Id": uploadId },
    });
    assert.equal((await repeated.json()).id, uploadId); // sent twice, stored once
  }
  for (let i = 0; i < 3; i += 1) assert.equal((await upload(jpeg())).status, 200);
  assert.equal((await upload(jpeg())).status, 409);
  host.send("start");
  await host.error("not_enough_players");
  two.ws.send("not json");
  two.ws.send("null");
  two.send("bogus");
  await two.error("unknown_message");
  for (let i = 3; i <= 10; i += 1) assert.equal((await post(`/${host.code}/join`, { name: `P${i}` })).status, 200);
  assert.equal((await post(`/${host.code}/join`, { name: "P11" })).status, 409);
  const again = await (await post(`/${host.code}/join`, { name: "Renamed" }, two.token)).json();
  assert.equal(again.playerId, two.playerId);
  const stranger = new Client({ code: "ABCDEF", token: "x" }).connect();
  assert.equal(await stranger.closed, 4004);
  [host, two].forEach((c) => c.ws.close());
}

// One person, two browsers: no second player with the same name, and the seat can be taken back.
async function sameName() {
  const [host, two] = await openRoom(["Host", "Two"], 1);
  const join = async (body, token) => {
    const response = await post(`/${host.code}/join`, body, token);
    return { status: response.status, ...(await response.json()) };
  };
  assert.equal((await join({ name: "two" })).error, "name_taken");
  assert.equal((await join({ name: "Two", returning: true })).error, "name_taken"); // connected: not yours
  assert.equal((await join({ name: "Host" }, two.token)).error, "name_taken"); // renaming
  assert.equal((await join({ name: "Two" }, two.token)).playerId, two.playerId);
  two.ws.close();
  await host.until((v) => !v.players.find((p) => p.id === two.playerId).online, "two left");
  assert.equal((await join({ name: "Two" })).error, "name_away");
  const back = new Client(await join({ name: "Two", returning: true }));
  assert.equal(back.playerId, two.playerId);
  const view = await back.connect().until((v) => v.players.every((p) => p.online), "two is back");
  assert.deepEqual([view.players.length, view.myPhotos.length], [2, 1]);
  [host, back].forEach((c) => c.ws.close());
}

const results = await Promise.allSettled([fullGame(), hostDrops(), badInput(), tenPlayers(), sameName()]);
["full game", "host drops", "bad input", "ten players", "same name"].forEach((name, i) => {
  const { status, reason } = results[i];
  console.log(status === "fulfilled" ? "ok  " : "FAIL", name, reason?.stack || "");
});
process.exit(results.every((r) => r.status === "fulfilled") ? 0 : 1);
