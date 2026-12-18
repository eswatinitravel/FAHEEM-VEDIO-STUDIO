// Voice with Microsoft Edge "Read aloud" voices via the edge-tts Python CLI (no key). Urdu: Uzma / Asad.
// UNOFFICIAL: Microsoft can change it; fix with `pip install -U edge-tts`. If it fails the scene is silent and the
// render continues (a note says so). Adapted from Faheem AI Dashboard v3.68.0 (lib/media/edge-tts.js, voice.js).
import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { HOME } from "./paths.js";
import { probeDuration } from "./ff.js";
import { spokenText, langOf } from "./script.js";
import { findPython } from "./python.js";

export const EDGE_INSTALL = "For the voice, install Python once, then run: python -m pip install edge-tts  (or: py -3 -m pip install edge-tts; if it breaks later add -U)";
const VOICE_RE = /^[a-z]{2,3}-[A-Z]{2}-[A-Za-z]+Neural$/;

let ready = null, at = 0;
export async function edgeReady(fresh = false) {
  if (!fresh && ready !== null && Date.now() - at < 300000) return ready;
  const py = await findPython(fresh);
  if (!py) { ready = false; at = Date.now(); return false; }
  return new Promise((res) => execFile(py.cmd, [...py.pre, "-c", "import edge_tts"], { timeout: 30000, windowsHide: true }, (e) => { ready = !e; at = Date.now(); res(ready); }));
}

export async function edgeSpeak(text, voice, outFile, { rate, timeoutMs = 60000 } = {}) {
  if (!VOICE_RE.test(String(voice))) throw new Error("Bad voice name");
  if (!(await edgeReady())) throw Object.assign(new Error(EDGE_INSTALL), { code: "edge-missing" });
  const inF = outFile + ".txt";
  fs.writeFileSync(inF, String(text).slice(0, 3000), "utf8");
  const py = await findPython();
  const args = [...py.pre, "-m", "edge_tts", "-f", inF, "-v", voice, "--write-media", outFile];
  if (rate && /^[+-]\d{1,2}%$/.test(rate)) args.push(`--rate=${rate}`);
  try {
    await new Promise((res, rej) => execFile(py.cmd, args, { timeout: timeoutMs, windowsHide: true, maxBuffer: 1 << 20, env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" } }, (e, _o, err) => (e ? rej(new Error("Edge TTS failed (try: python -m pip install -U edge-tts). " + String(err || e.message).slice(-200))) : res())));
    if (!fs.existsSync(outFile) || fs.statSync(outFile).size < 200) throw new Error("Edge TTS sent no audio. Try: python -m pip install -U edge-tts");
    return outFile;
  } finally { try { fs.unlinkSync(inF); } catch {} }
}

export const estimateSeconds = (text, lang) => Math.max(1.2, String(text).length / (lang === "ur" ? 13 : 15));
export const LEAD = 0.35, TAIL = 0.6;
export function sceneLength(scene, voiceSec) {
  if (voiceSec > 0) return Math.round((LEAD + voiceSec + TAIL) * 100) / 100;
  return Math.max(2, Number(scene.seconds) || 4);
}

// { file|null, seconds, voice, note }. Cached by text+voice.
export async function sceneVoice(scene, doc, settings = {}, deps = {}) {
  const text = spokenText(scene);
  if (!text) return { file: null, seconds: 0, voice: "", note: "" };
  const lang = langOf(text) === "ur" ? "ur" : doc.lang === "ur" ? "ur" : "en";
  const voice = lang === "ur" ? settings.voiceUr || "ur-PK-UzmaNeural" : settings.voiceEn || "en-US-AriaNeural";
  const dir = path.join(HOME(), "voice-cache"); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, crypto.createHash("sha1").update(JSON.stringify([text, voice])).digest("hex").slice(0, 20) + ".mp3");
  try {
    if (!(fs.existsSync(f) && fs.statSync(f).size > 200)) await (deps.speak || edgeSpeak)(text, voice, f);
    const s = await probeDuration(f);
    return { file: f, seconds: s || estimateSeconds(text, lang), voice, note: "" };
  } catch (e) {
    return { file: null, seconds: 0, voice: "", note: `Scene ${scene.n}: no voice (${String(e.message).slice(0, 120)}); scene is silent.` };
  }
}
