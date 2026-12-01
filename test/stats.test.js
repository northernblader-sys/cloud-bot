// Offline tests for utils/stats.js — the in-memory counters behind /stats.
// No network, no bot: just bump and read back.

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const stats = require(path.join(__dirname, "..", "utils", "stats.js"));

test("snapshot starts at zero and is JSON-serializable", () => {
  stats.reset();
  const snap = stats.snapshot();

  assert.equal(snap.seen, 0);
  assert.equal(snap.commands, 0);
  assert.equal(snap.errors, 0);
  assert.deepEqual(snap.topCommands, []);
  assert.match(snap.startedAt, /^\d{4}-\d{2}-\d{2}T/); // ISO timestamp
  assert.ok(Number.isInteger(snap.uptimeSec) && snap.uptimeSec >= 0);

  // /stats stringifies the whole payload — make sure nothing breaks it.
  JSON.stringify(snap);
});

test("counters tally messages, commands and errors", () => {
  stats.reset();

  stats.bumpMessage();
  stats.bumpMessage();
  stats.bumpMessage();
  stats.bumpCommand("play");
  stats.bumpCommand("menu");
  stats.bumpCommand("play");
  stats.bumpError();

  const snap = stats.snapshot();
  assert.equal(snap.seen, 3);
  assert.equal(snap.commands, 3);
  assert.equal(snap.errors, 1);
  assert.deepEqual(snap.topCommands, [
    { command: "play", count: 2 },
    { command: "menu", count: 1 },
  ]);
});

test("topCommands sorts most-used first and breaks ties alphabetically", () => {
  stats.reset();

  for (let i = 0; i < 3; i++) stats.bumpCommand("sticker");
  for (let i = 0; i < 5; i++) stats.bumpCommand("play");
  stats.bumpCommand("about");
  stats.bumpCommand("calc");

  assert.deepEqual(stats.snapshot().topCommands, [
    { command: "play", count: 5 },
    { command: "sticker", count: 3 },
    { command: "about", count: 1 }, // tie on count -> alphabetical
    { command: "calc", count: 1 },
  ]);
});

test("topCommands caps at 10 entries so /stats stays small", () => {
  stats.reset();

  for (let i = 0; i < 15; i++) stats.bumpCommand(`cmd${String(i).padStart(2, "0")}`);

  const top = stats.snapshot().topCommands;
  assert.equal(top.length, 10);
  // The zero-count stragglers are cut, not the first commands seen.
  assert.equal(top[0].command, "cmd00");
  assert.equal(top[9].command, "cmd09");
});

test("each command name keeps its own running total", () => {
  stats.reset();

  stats.bumpCommand("menu");
  stats.bumpCommand("menu");
  stats.bumpCommand("menu");
  stats.bumpCommand("ping");
  stats.bumpCommand("menu");

  const snap = stats.snapshot();
  assert.equal(snap.commands, 5); // every bump counts as a command run
  assert.deepEqual(snap.topCommands, [
    { command: "menu", count: 4 },
    { command: "ping", count: 1 },
  ]);
});
