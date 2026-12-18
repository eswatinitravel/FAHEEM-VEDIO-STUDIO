// FFmpeg / FFprobe. Order: FFMPEG_PATH env -> ffmpeg-static (npm, bundled) -> "ffmpeg" on PATH.
// Reused from Faheem AI Dashboard v3.68.0 Video Studio (lib/video-studio/ff.js), adapted for a standalone app.
import { execFile } from "child_process";
import { createRequire } from "module";
import fs from "fs";

const require = createRequire(import.meta.url);
function pick(envName, pkg, field, fallback) {
  if (process.env[envName] && fs.existsSync(process.env[envName])) return process.env[envName];
  try { const m = require(pkg); const p = field ? m[field] : m; if (p && fs.existsSync(p)) return p; } catch {}
  return process.platform === "win32" ? fallback + ".exe" : fallback;
}
export const FF = pick("FFMPEG_PATH", "ffmpeg-static", null, "ffmpeg");
export const FFPROBE = pick("FFPROBE_PATH", "ffprobe-static", "path", "ffprobe");
export const FF_HINT = "FFmpeg not found. Run INSTALL.bat again (it installs ffmpeg-static), or: winget install Gyan.FFmpeg";
export const CPU_PRESET = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-r", "25"];
export const AAC = ["-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2"];

export function ffReady() {
  return new Promise((res) => execFile(FF, ["-version"], { timeout: 15000, windowsHide: true }, (e, out) => res(e ? null : String(out).split("\n")[0])));
}

export function ffmpeg(args, { cwd, timeoutMs = 30 * 60000 } = {}) {
  return new Promise((res, rej) => execFile(FF, ["-hide_banner", "-loglevel", "error", ...args], { cwd, timeout: timeoutMs, windowsHide: true, maxBuffer: 16 << 20 }, (e, _o, err) => {
    if (e) return rej(Object.assign(new Error("ffmpeg: " + String(err || e.message).trim().split("\n").slice(-3).join(" | ").slice(0, 500)), { code: e.code === "ENOENT" ? "ffmpeg-missing" : "ffmpeg" }));
    res();
  }));
}

export function probeDuration(file) {
  return new Promise((res) => execFile(FFPROBE, ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", file], { timeout: 30000, windowsHide: true }, (e, out) => {
    const n = parseFloat(String(out || "").trim());
    res(e || !Number.isFinite(n) ? null : n);
  }));
}

export function probeSize(file) {
  return new Promise((res) => execFile(FFPROBE, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", file], { timeout: 20000, windowsHide: true }, (e, out) => {
    const m = String(out || "").match(/(\d+),(\d+)/);
    res(e || !m ? null : { w: Number(m[1]), h: Number(m[2]) });
  }));
}

// Path inside a filter: "C:\a\b" -> 'C\:/a/b'
export function ffPath(p) {
  return "'" + String(p).replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "'\\''") + "'";
}
export const exists = (f) => { try { return fs.statSync(f).size > 0; } catch { return false; } };
