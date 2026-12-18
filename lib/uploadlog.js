// Upload log: %USERPROFILE%\.faheem-video\upload-log.json  [{ what, file, when, where, link, privacy, status, note }]
import fs from "fs";
import path from "path";
import { HOME } from "./paths.js";

export const logFile = () => path.join(HOME(), "upload-log.json");
export function readLog() { try { const a = JSON.parse(fs.readFileSync(logFile(), "utf8")); return Array.isArray(a) ? a : []; } catch { return []; } }
export function addLog(e) {
  const entry = { what: String(e.what || "").slice(0, 200), file: String(e.file || "").slice(0, 200), when: new Date().toISOString(), where: String(e.where || ""), link: String(e.link || ""), privacy: String(e.privacy || ""), status: String(e.status || "ok"), note: String(e.note || "").slice(0, 300) };
  const a = [entry, ...readLog()].slice(0, 1000);
  fs.writeFileSync(logFile(), JSON.stringify(a, null, 2), "utf8");
  return entry;
}
