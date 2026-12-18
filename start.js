// Entry point: node start.js  (START.bat runs this, minimised).
// Everything the server prints, and every error, is also written to %USERPROFILE%\.faheem-video\server.log
// (or FVS_HOME\server.log). The log is rotated at 2 MB. Keys and tokens are never logged.
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";

const home = process.env.FVS_HOME || path.join(os.homedir(), ".faheem-video");
let logFile = null;
try {
  fs.mkdirSync(home, { recursive: true });
  logFile = path.join(home, "server.log");
  if (fs.existsSync(logFile) && fs.statSync(logFile).size > 2 * 1024 * 1024) fs.renameSync(logFile, logFile + ".old");
} catch { logFile = null; }
const fmt = (a) => (a instanceof Error ? a.stack || a.message : typeof a === "string" ? a : JSON.stringify(a));
const write = (lvl, args) => { if (!logFile) return; try { fs.appendFileSync(logFile, `[${new Date().toLocaleString()}] ${lvl} ${args.map(fmt).join(" ")}\n`); } catch {} };
for (const [k, lvl] of [["log", "INFO"], ["warn", "WARN"], ["error", "ERROR"]]) {
  const orig = console[k].bind(console);
  console[k] = (...a) => { write(lvl, a); orig(...a); };
}
process.on("uncaughtException", (e) => console.error("Uncaught error (the studio keeps running):", e));
process.on("unhandledRejection", (e) => console.error("Unhandled error:", e));

const port = Number(process.env.FVS_PORT || 4870);
try {
  console.log(`Starting Faheem Video Studio (node ${process.version}, ${process.platform}) from ${path.dirname(fileURLToPath(import.meta.url))}`);
  const { start } = await import("./server.js");
  await start(port);
} catch (e) {
  if (e && e.code === "EADDRINUSE") console.error(`Port ${port} is already in use. Run STOP.bat (or close the other program), then START.bat again.`);
  else console.error("Could not start Faheem Video Studio:", e);
  process.exit(1);
}
