import assert from "node:assert/strict";
import { test } from "node:test";
import * as game from "../worker/game.js";

const all = new Set(["a", "b", "c"]);

function room(photos = 2) {
  const state = game.createState("ABCDEF", 0);
  for (const id of all) {
    game.addPlayer(state, { id, token: `t-${id}`, name: `Player ${id}` }, 0);
    for (let i = 0; i < photos; i += 1) game.addPhoto(state, id, { id: `${id}${i}`, type: "image/jpeg" }, 0);
  }
  return state;
}
const owner = (state) => game.currentPhoto(state).playerId;
const guessers = (state) => [...all].filter((id) => id !== owner(state));
// opens the round as if every phone loaded the photo at once
function start(state, now = 0) {
  game.startGame(state, "a", now - game.READY_MIN_MS);
  play(state, now);
}
function play(state, now) {
  for (const id of all) game.markReady(state, id, state.round);
  game.tick(state, now, all);
  assert.equal(state.phase, "play");
}
const code = (expected) => (error) => error.code === expected;

test("a full game ends with every photo shown once", () => {
  const state = room();
  game.startGame(state, "a", 0);
  const seen = [];
  let now = 0;
  while (state.phase !== "finished") {
    seen.push(game.currentPhoto(state).id);
    now += game.READY_MIN_MS;
    play(state, now);
    now = state.endsAt;
    game.tick(state, now, all);
    assert.equal(state.phase, "reveal");
    now = state.endsAt;
    game.tick(state, now, all);
  }
  assert.equal(new Set(seen).size, 6);
});

test("the deck never shows the same player twice in a row when counts are equal", () => {
  const photos = room(5).photos;
  const ownerOf = (id) => photos.find((p) => p.id === id).playerId;
  for (let i = 0; i < 500; i += 1) {
    const deck = game.buildDeck(photos);
    assert.equal(deck.length, 15);
    deck.slice(1).forEach((id, k) => assert.notEqual(ownerOf(id), ownerOf(deck[k])));
  }
});

test("a short game takes only some photos of each player", () => {
  const state = room(5);
  assert.throws(() => game.setPhotosPerPlayer(state, "b", 2, 0), code("host_only"));
  assert.throws(() => game.setPhotosPerPlayer(state, "a", 4, 0), code("bad_count"));
  game.setPhotosPerPlayer(state, "a", 2, 0);
  game.startGame(state, "a", 0);
  assert.equal(state.deck.length, 6);
  for (const id of all) assert.equal(state.deck.filter((photo) => photo.startsWith(id)).length, 2);
});

test("during a round nothing sent to a guesser hints at the owner", () => {
  const state = room();
  start(state);
  const [first, second] = guessers(state);
  game.submitGuess(state, first, { round: 1, targetId: owner(state) }, 100);
  const view = game.viewFor(state, second, all, 100);
  assert.equal(view.room.ownerId, null);
  assert.deepEqual(view.guesses, []);
  assert.ok(view.players.every((p) => p.score === 0));
  const mine = game.viewFor(state, first, all, 100);
  assert.deepEqual(Object.keys(mine.guesses[0]).sort(), ["playerId", "targetId"]);
  assert.ok(!JSON.stringify(view).includes("t-"));
});

test("points are added at the reveal, and faster answers earn more", () => {
  const state = room();
  start(state);
  const [fast, slow] = guessers(state);
  game.submitGuess(state, fast, { round: 1, targetId: owner(state) }, 0);
  game.submitGuess(state, slow, { round: 1, targetId: owner(state) }, 10_000);
  game.submitGuess(state, owner(state), { round: 1, targetId: fast }, 10_000);
  game.tick(state, 10_000, all);
  game.tick(state, 10_000 + game.ALL_GUESSED_MS, all);
  assert.equal(state.phase, "reveal");
  const score = (id) => state.players.find((p) => p.id === id).score;
  assert.equal(score(fast), 200);
  assert.ok(score(slow) > 50 && score(slow) < 200);
});

test("the clock waits until the photo is loaded for everyone", () => {
  const state = room();
  game.startGame(state, "a", 0);
  assert.throws(() => game.submitGuess(state, guessers(state)[0], { round: 1, targetId: owner(state) }, 1), code("wrong_phase"));
  game.markReady(state, "a", 1);
  game.markReady(state, "b", 1);
  game.markReady(state, "c", 7); // a report about another round does not count
  game.tick(state, 3000, all);
  assert.equal(state.phase, "ready");
  assert.equal(game.viewFor(state, guessers(state)[0], all, 3000).room.ownerId, null);
  game.markReady(state, "c", 1);
  game.tick(state, 3100, all);
  assert.equal(state.phase, "play");
  assert.equal(state.endsAt, 3100 + 20_000);
});

test("a phone that never loads or left does not hold up the round", () => {
  const state = room();
  game.startGame(state, "a", 0);
  game.markReady(state, "a", 1);
  game.tick(state, game.READY_MAX_MS - 1, all);
  assert.equal(state.phase, "ready");
  game.tick(state, game.READY_MAX_MS, all);
  assert.equal(state.phase, "play");

  const other = room();
  game.startGame(other, "a", 0);
  game.markReady(other, "a", 1);
  game.tick(other, 1000, new Set(["a"]));
  assert.equal(other.phase, "play");
});

test("invalid guesses are refused", () => {
  const state = room();
  start(state);
  const [one, two] = guessers(state);
  const targetId = owner(state);
  assert.throws(() => game.submitGuess(state, one, { round: 2, targetId }, 1), code("too_late"));
  assert.throws(() => game.submitGuess(state, one, { round: 1, targetId }, 20_001), code("too_late"));
  assert.throws(() => game.submitGuess(state, one, { round: 1, targetId: "nobody" }, 1), code("bad_target"));
  game.submitGuess(state, two, { round: 1, targetId }, 1);
  assert.throws(() => game.submitGuess(state, two, { round: 1, targetId }, 2), code("already_guessed"));
});

test("the owner guesses like everyone else and is told nothing", () => {
  const state = room();
  start(state);
  const id = owner(state);
  const [other, last] = guessers(state);
  const same = (view) => JSON.stringify({ ...view, meId: null, myPhotos: null });
  assert.equal(same(game.viewFor(state, id, all, 1)), same(game.viewFor(state, other, all, 1)));
  game.submitGuess(state, other, { round: 1, targetId: other }, 0); // a wrong guess: themselves
  game.submitGuess(state, last, { round: 1, targetId: id }, 0);
  game.tick(state, 1, all);
  assert.equal(state.endsAt, 20_000); // the round waits for the owner too
  game.submitGuess(state, id, { round: 1, targetId: id }, 1);
  game.tick(state, 1, all);
  game.tick(state, 1 + game.ALL_GUESSED_MS, all);
  assert.equal(state.phase, "reveal");
  assert.equal(game.viewFor(state, other, all, 1000).room.ownerId, id);
  const score = (who) => state.players.find((p) => p.id === who).score;
  assert.deepEqual([score(id), score(other)], [200, 0]);
});

test("two players cannot have the same name", () => {
  const state = room();
  for (const name of ["Player a", " player  A ", "Player\u200f a"]) {
    assert.throws(() => game.addPlayer(state, { id: "x", token: "x", name }, 0), code("name_taken"));
  }
  assert.equal(game.addPlayer(state, { id: "x", token: "x", name: "Player aa" }, 0).id, "x");
});

test("only the host controls the game", () => {
  const state = room();
  assert.throws(() => game.startGame(state, "b", 0), code("host_only"));
  assert.throws(() => game.kickPlayer(state, "b", "c", 0), code("host_only"));
  assert.throws(() => game.setRoundSeconds(state, "a", 1, 0), code("bad_seconds"));
});

test("when the host drops, the game goes on and someone else becomes host", () => {
  const state = room();
  start(state);
  const online = new Set(["b", "c"]);
  game.tick(state, game.HOST_GRACE_GAME_MS - 1, online);
  assert.equal(state.hostId, "a");
  game.tick(state, game.HOST_GRACE_GAME_MS, online);
  assert.equal(state.hostId, "b");
  game.tick(state, 20_000, online);
  assert.equal(state.phase, "reveal");
  game.tick(state, 20_000 + game.REVEAL_MS, online);
  assert.equal(state.phase, "ready");
  assert.equal(state.round, 2);
});

test("a round does not wait for players who left", () => {
  const state = room();
  start(state);
  const [stays] = guessers(state);
  game.submitGuess(state, stays, { round: 1, targetId: owner(state) }, 1000);
  game.submitGuess(state, owner(state), { round: 1, targetId: stays }, 1000);
  game.tick(state, 1000, new Set([stays, owner(state)]));
  assert.equal(state.endsAt, 1000 + game.ALL_GUESSED_MS);
});

test("a double click on next does not skip a round", () => {
  const state = room();
  start(state);
  game.tick(state, 20_000, all);
  game.skipReveal(state, "a", 1, 20_001);
  assert.throws(() => game.skipReveal(state, "a", 1, 20_002), code("wrong_phase"));
  assert.equal(state.round, 2);
});

test("photos are visible only to their owner until their turn", () => {
  const state = room();
  assert.ok(game.canSeePhoto(state, "a", "a0"));
  assert.ok(!game.canSeePhoto(state, "b", "a0"));
  start(state);
  const [current, next, later] = state.deck;
  const viewer = [...all].find((id) => !later.startsWith(id) && !next.startsWith(id));
  assert.ok(game.canSeePhoto(state, viewer, current));
  assert.ok(!game.canSeePhoto(state, viewer, next));
  game.tick(state, 20_000, all);
  assert.ok(game.canSeePhoto(state, viewer, next));
  assert.ok(!game.canSeePhoto(state, viewer, later));
});

test("kicking a player returns the photos to erase", () => {
  const state = room();
  assert.deepEqual(game.kickPlayer(state, "a", "b", 0), ["b0", "b1"]);
  assert.equal(state.photos.length, 4);
});

test("play again resets the scores and keeps the photos", () => {
  const state = room(1);
  game.startGame(state, "a", 0);
  state.phase = "finished";
  state.players[0].score = 90;
  game.playAgain(state, "a", 5);
  assert.equal(state.phase, "lobby");
  assert.equal(state.players[0].score, 0);
  assert.equal(state.photos.length, 3);
});

test("rooms expire", () => {
  const state = room();
  assert.equal(game.expiresAt(state, all), game.IDLE_TTL_MS);
  assert.equal(game.expiresAt(state, new Set()), game.EMPTY_TTL_MS);
  assert.ok(game.nextWake(state, 0, new Set()) <= game.EMPTY_TTL_MS);
});

test("limits on players, names and photos", () => {
  const state = room(5);
  assert.throws(() => game.addPhoto(state, "a", { id: "x" }, 0), code("too_many_photos"));
  assert.throws(() => game.cleanName(" a "), code("bad_name"));
  for (let i = 3; i < 10; i += 1) game.addPlayer(state, { id: `p${i}`, token: `${i}`, name: `Extra ${i}` }, 0);
  assert.throws(() => game.addPlayer(state, { id: "z", token: "z", name: "Extra" }, 0), code("room_full"));
});
