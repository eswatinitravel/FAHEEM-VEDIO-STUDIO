// Where FAHEEM VIDEO STUDIO keeps its data on this computer.
// Windows: %USERPROFILE%\.faheem-video  (keys.json, tokens.json, projects\, upload-log.json)
// Set FVS_HOME to use another folder (tests use a temp folder).
import os from "os";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

export const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const ASSETS = path.join(APP_DIR, "assets");
export const FONTS = path.join(ASSETS, "fonts");
export const PUBLIC = path.join(APP_DIR, "public");

export function HOME() {
  const h = process.env.FVS_HOME || path.join(os.homedir(), ".faheem-video");
  fs.mkdirSync(h, { recursive: true });
  return h;
}
export const PROJECTS = () => { const d = path.join(HOME(), "projects"); fs.mkdirSync(d, { recursive: true }); return d; };
export const PORT = Number(process.env.FVS_PORT || 4870);
