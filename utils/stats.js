// In-memory runtime counters behind the /stats endpoint.
//
// Everything lives in process memory on purpose: the numbers describe *this
// run* of the bot (and resetting on restart is the behaviour you want), and
// counting never touches disk or Mongo, so it can't slow message handling
// down or fail.
//
//   bumpMessage()        one incoming message reached the router
//   bumpCommand(name)    a message parsed as this command
//   bumpError()          a message handler threw
//   snapshot()           { startedAt, uptimeSec, seen, commands, errors, topCommands }
//
// The HTTP layer (index.js) merges snapshot() into /stats together with the
// live process/os numbers.

const startedAt = Date.now();

const counters = { seen: 0, commands: 0, errors: 0 };
const commandCounts = new Map(); // command name -> times run this session

function bumpMessage() {
  counters.seen += 1;
}

function bumpCommand(command) {
  counters.commands += 1;
  commandCounts.set(command, (commandCounts.get(command) || 0) + 1);
}

function bumpError() {
  counters.errors += 1;
}

// Most-used commands this session, newest knowledge first, capped so the
// /stats JSON stays small even after weeks of uptime.
function snapshot() {
  const topCommands = [...commandCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([command, count]) => ({ command, count }));

  return {
    startedAt: new Date(startedAt).toISOString(),
    uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    seen: counters.seen,
    commands: counters.commands,
    errors: counters.errors,
    topCommands,
  };
}

// Test helper — a fresh slate without needing a new module instance.
function reset() {
  counters.seen = 0;
  counters.commands = 0;
  counters.errors = 0;
  commandCounts.clear();
}

module.exports = { bumpMessage, bumpCommand, bumpError, snapshot, reset };
