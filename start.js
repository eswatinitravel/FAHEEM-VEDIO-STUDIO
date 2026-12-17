// Entry point: node start.js
import { start } from "./server.js";
start().catch((e) => { console.error("Could not start (is it already running on port 4870?)", e.message); process.exit(1); });
