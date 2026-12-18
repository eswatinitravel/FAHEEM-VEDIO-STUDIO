// Settings and keys. Stored ONLY on this computer in %USERPROFILE%\.faheem-video\keys.json.
// Never inside the app folder, never committed. The browser only ever sees masked values.
import fs from "fs";
import path from "path";
import { HOME } from "./paths.js";

export const SECRET_KEYS = ["groqKey", "zhipuKey", "pollinationsKey", "cloudflareToken", "youtubeClientSecret", "tiktokClientSecret"];
export const DEFAULTS = {
  groqKey: "",
  groqModel: "llama-3.3-70b-versatile",
  zhipuKey: "",
  cogvideoEnabled: false,
  imageSource: "pollinations", // pollinations | cloudflare | placeholder
  pollinationsKey: "",
  cloudflareToken: "",
  cloudflareAccount: "",
  voiceUr: "ur-PK-UzmaNeural",
  voiceEn: "en-US-AriaNeural",
  music: true,
  musicVolume: 0.18,
  titleCard: true,
  res: "1080", // default for new projects; each project keeps its own render options
  realesrganPath: "", // optional: folder or full path of realesrgan-ncnn-vulkan(.exe)
  whisperModel: "base", // dubbing: base (faster) | small (better)
  rvcEnabled: false, // optional Applio/RVC hook (see lib/engines/rvc.js), off by default
  rvcCommand: "",
  lipsyncEnabled: false, // stub, always off (needs GPU)
  youtubeClientId: "",
  youtubeClientSecret: "",
  tiktokClientKey: "",
  tiktokClientSecret: "",
  uiLang: "en", // en | ru (Roman Urdu)
};
const VOICES = ["ur-PK-UzmaNeural", "ur-PK-AsadNeural", "en-US-AriaNeural", "en-US-GuyNeural", "en-GB-SoniaNeural", "en-IN-NeerjaNeural", "en-IN-PrabhatNeural"];
export const VOICE_LIST = VOICES;

export const keysFile = () => path.join(HOME(), "keys.json");
export const tokensFile = () => path.join(HOME(), "tokens.json");

function readJson(f, d) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } }
function writeJson(f, v) {
  const tmp = f + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(v, null, 2), { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmp, f);
}

export function readSettings() { return normSettings({ ...DEFAULTS, ...readJson(keysFile(), {}) }); }

export function normSettings(s) {
  const o = { ...DEFAULTS };
  for (const k of Object.keys(DEFAULTS)) {
    const v = s[k];
    if (v === undefined || v === null) continue;
    if (typeof DEFAULTS[k] === "boolean") o[k] = v === true || v === "true";
    else if (typeof DEFAULTS[k] === "number") { const n = Number(v); if (Number.isFinite(n)) o[k] = n; }
    else o[k] = String(v).trim().slice(0, 500);
  }
  if (!["pollinations", "cloudflare", "placeholder"].includes(o.imageSource)) o.imageSource = "pollinations";
  if (!VOICES.includes(o.voiceUr) || !o.voiceUr.startsWith("ur-")) o.voiceUr = DEFAULTS.voiceUr;
  if (!VOICES.includes(o.voiceEn) || !o.voiceEn.startsWith("en-")) o.voiceEn = DEFAULTS.voiceEn;
  if (!["480", "720", "1080", "1440", "2160"].includes(o.res)) o.res = "1080";
  if (!["base", "small", "tiny"].includes(o.whisperModel)) o.whisperModel = "base";
  if (!["en", "ru"].includes(o.uiLang)) o.uiLang = "en";
  o.musicVolume = Math.min(1, Math.max(0, o.musicVolume));
  // v1: the AI clip engine is a stub, so it can never be switched on.
  o.cogvideoEnabled = false;
  // v1.1: lip-sync is an honest stub (needs a GPU), so it can never be switched on.
  o.lipsyncEnabled = false;
  return o;
}

// patch: only known keys. A secret sent as "" keeps the old value unless clear:[key] is given.
export function saveSettings(patch = {}, clear = []) {
  const cur = readSettings();
  const next = { ...cur };
  for (const [k, v] of Object.entries(patch || {})) {
    if (!(k in DEFAULTS)) continue;
    if (SECRET_KEYS.includes(k) && (v === "" || v == null || /^\*+/.test(String(v)))) continue;
    next[k] = v;
  }
  for (const k of clear || []) if (SECRET_KEYS.includes(k)) next[k] = "";
  const n = normSettings(next);
  writeJson(keysFile(), n);
  return n;
}

const mask = (v) => (v ? "****" + String(v).slice(-4) : "");
export function publicSettings(s = readSettings()) {
  const o = { ...s };
  for (const k of SECRET_KEYS) o[k] = mask(s[k]);
  return o;
}

export function readTokens() { return readJson(tokensFile(), {}); }
export function saveToken(service, tok) { const t = readTokens(); t[service] = tok; writeJson(tokensFile(), t); return t[service]; }
export function clearToken(service) { const t = readTokens(); delete t[service]; writeJson(tokensFile(), t); }
