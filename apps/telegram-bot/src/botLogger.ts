import * as Logger from "effect/Logger";

// Readable in a terminal, one JSON object per line for a log collector.
export const layer = Logger.layer([
  process.stdout.isTTY ? Logger.consolePretty() : Logger.consoleJson,
]);
