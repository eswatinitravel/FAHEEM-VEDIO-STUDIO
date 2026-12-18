// Dubbing tool: video -> transcript (faster-whisper, CPU) -> translation (Groq, user's key) -> user edits and
// APPROVES the script -> Edge TTS per segment, time-fitted with atempo (0.75..1.6) into each segment's slot ->
// mixed over the original (duck or replace) -> optional burned captions + .srt.
// Each dub lives in %USERPROFILE%\.faheem-video\tools\<id>\ (input file, dub.json, outputs).
import { execFile } from "child_process";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { HOME, APP_DIR, FONTS } from "./paths.js";
import { FF, ffmpeg, probeDuration } from "./ff.js";
import { findPython, hasModule, pyLabel } from "./python.js";
import { groqChat } from "./script.js";
import { edgeSpeak } from "./voice.js";
import { buildAss, buildSrt, chunkCaption } from "./captions.js";
import { filterDir } from "./motion.js";
import { voiceFilter, hasRubberband, PRESETS } from "./voicefx.js";

export const WHISPER_INSTALL = "Dubbing needs faster-whisper (free, runs on the CPU). Install once in Command Prompt:  python -m pip install faster-whisper   (or: py -3 -m pip install faster-whisper), then restart the studio. INSTALL.bat can also do it.";
export const TEMPO_MIN = 0.75, TEMPO_MAX = 1.6;
export const DUB_LANGS = ["ur", "en"];
export const DUB_MODES = ["duck", "replace"];
const TOOL_ID = /^t[a-z0-9]{6,20}$/;

export function toolsDir(id) {
  if (!TOOL_ID.test(String(id))) throw Object.assign(new Error("Bad tool id"), { statusCode: 400 });
  const d = path.join(HOME(), "tools", id); fs.mkdirSync(d, { recursive: true }); return d;
}
export const newToolId = () => "t" + Date.now().toString(36) + crypto.randomBytes(2).toString("hex");

// ---------- segment timing (pure, unit tested without Python) ----------
// segs = [{ start, end }], tts = [seconds of generated speech per segment], total = video length.
// Returns per segment: slot (its own time), avail (time until the next segment starts), tempo (atempo factor,
// clamped 0.75..1.6), out (speech length after tempo), trimmed (still too long after max speed-up).
export function fitPlan(segs, tts, total) {
  return segs.map((s, i) => {
    const start = Math.max(0, Number(s.start) || 0);
    const end = Math.max(start + 0.2, Number(s.end) || start + 0.2);
    const nextStart = i < segs.length - 1 ? Math.max(end, Number(segs[i + 1].start) || end) : Math.max(end, Number(total) || end);
    const slot = end - start, avail = nextStart - start;
    const t = Math.max(0.05, Number(tts[i]) || 0.05);
    const ratio = t / slot;
    let tempo = ratio >= 0.9 && ratio <= 1 ? 1 : Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, ratio));
    tempo = Math.round(tempo * 1000) / 1000;
    const out = t / tempo;
    return { i, start: r3(start), end: r3(end), slot: r3(slot), avail: r3(avail), tempo, out: r3(out), trimmed: out > avail + 0.05 };
  });
}
const r3 = (n) => Math.round(n * 1000) / 1000;

// FFmpeg args turning one TTS file into a slot-exact WAV (speed-fit, then padded/cut to the slot).
export function segmentArgs(input, output, plan, voiceFx = "") {
  const len = Math.max(0.05, plan.avail);
  const fade = plan.trimmed ? `,afade=t=out:st=${Math.max(0, len - 0.12).toFixed(3)}:d=0.12` : "";
  const fx = voiceFx ? voiceFx + "," : "";
  const tempo = plan.tempo !== 1 ? `atempo=${plan.tempo},` : "";
  return ["-y", "-i", input, "-af", `${fx}${tempo}aresample=44100,aformat=sample_fmts=s16:channel_layouts=stereo,apad,atrim=0:${len.toFixed(3)}${fade}`, "-c:a", "pcm_s16le", "-ar", "44100", "-ac", "2", output];
}

// Final mix over the original video. hasAudio=false or mode "replace" -> only the dub.
export function mixArgs({ video, dub, out, mode = "duck", hasAudio = true, ass = null, fontsdir = null, duck = 0.25, duration = 0 }) {
  const a = ["-y", "-i", video, "-i", dub];
  let graph;
  if (mode === "duck" && hasAudio) graph = `[1:a]aresample=44100,apad,asplit=2[d][sc];[0:a]aresample=44100,aformat=channel_layouts=stereo[o];[o][sc]sidechaincompress=threshold=0.02:ratio=14:attack=10:release=350[od];[od]volume=${duck}[od2];[od2][d]amix=inputs=2:duration=first:normalize=0[a]`;
  else graph = `[1:a]aresample=44100,apad${duration > 0 ? `=whole_dur=${duration.toFixed(3)}` : ""}[a]`;
  if (ass) graph = `[0:v]ass=${ass}${fontsdir ? `:fontsdir=${fontsdir}` : ""}[v];` + graph;
  a.push("-filter_complex", graph, "-map", ass ? "[v]" : "0:v:0", "-map", "[a]");
  if (ass) a.push("-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p");
  else a.push("-c:v", "copy");
  a.push("-c:a", "aac", "-b:a", "160k");
  if (duration > 0) a.push("-t", duration.toFixed(3)); // a hard end: -shortest alone can hang with padded filter outputs
  a.push("-shortest", "-movflags", "+faststart", out);
  return a;
}

// ---------- dub document ----------
export function normDub(d = {}) {
  const segs = (Array.isArray(d.segments) ? d.segments : []).slice(0, 2000).map((s, i) => ({
    i, start: r3(Math.max(0, Number(s.start) || 0)), end: r3(Math.max(Number(s.start) || 0, Number(s.end) || 0)),
    text: String(s.text ?? "").slice(0, 2000), translated: String(s.translated ?? s.text ?? "").slice(0, 2000),
  }));
  return {
    id: TOOL_ID.test(d.id || "") ? d.id : newToolId(),
    input: typeof d.input === "string" && /^input\.[a-z0-9]{2,4}$/i.test(d.input) ? d.input : null,
    sourceLang: String(d.sourceLang || "").slice(0, 8),
    target: DUB_LANGS.includes(d.target) ? d.target : "ur",
    duration: Number(d.duration) || 0,
    segments: segs,
    mode: DUB_MODES.includes(d.mode) ? d.mode : "duck",
    captions: d.captions === true,
    voicePreset: PRESETS.includes(d.voicePreset) ? d.voicePreset : "normal",
    approved: d.approved === true && segs.length > 0,
    via: String(d.via || "").slice(0, 40), note: String(d.note || "").slice(0, 400),
    output: d.output || null, created: d.created || new Date().toISOString(),
  };
}
export const dubFile = (id) => path.join(toolsDir(id), "dub.json");
export function saveDub(d) { const n = normDub(d); fs.writeFileSync(dubFile(n.id), JSON.stringify(n, null, 2), "utf8"); return n; }
export function readDub(id) {
  const f = dubFile(id);
  if (!fs.existsSync(f)) throw Object.assign(new Error("Dub not found"), { statusCode: 404 });
  return normDub(JSON.parse(fs.readFileSync(f, "utf8")));
}
// Edits from the editor. ANY edit removes approval unless approve:true is sent (same gate as the video script).
export function editDub(id, patch = {}) {
  const cur = readDub(id);
  const next = { ...cur };
  if (Array.isArray(patch.segments)) next.segments = cur.segments.map((s, i) => ({ ...s, translated: patch.segments[i]?.translated ?? s.translated }));
  for (const k of ["mode", "captions", "voicePreset", "target"]) if (k in patch) next[k] = patch[k];
  next.approved = patch.approve === true;
  return saveDub(next);
}

// ---------- transcription ----------
export async function whisperReady() { return hasModule("faster_whisper"); }

export async function transcribe(input, { model = "base", language = "" } = {}) {
  const py = await findPython();
  if (!py) throw Object.assign(new Error("Python not found. " + WHISPER_INSTALL), { code: "whisper-missing", statusCode: 400 });
  if (!(await whisperReady())) throw Object.assign(new Error(WHISPER_INSTALL), { code: "whisper-missing", statusCode: 400 });
  const script = path.join(APP_DIR, "lib", "py", "transcribe.py");
  const args = [...py.pre, script, "--input", input, "--ffmpeg", FF, "--model", ["tiny", "base", "small"].includes(model) ? model : "base"];
  if (/^[a-z]{2}$/.test(language)) args.push("--language", language);
  const out = await new Promise((res, rej) => execFile(py.cmd, args, { timeout: 60 * 60000, windowsHide: true, maxBuffer: 64 << 20, env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" } }, (e, o, err) => {
    const txt = String(o || "").trim();
    try { const j = JSON.parse(txt.slice(txt.indexOf("{"))); if (j.error) return rej(new Error(j.error)); return res(j); } catch {}
    rej(new Error(`Transcription failed (${pyLabel(py)}): ` + String(err || e?.message || "no output").slice(-300)));
  }));
  return out;
}

// ---------- translation (Groq) ----------
export const TRANSLATE_SYSTEM = `You translate video subtitles for dubbing. Return ONLY JSON: {"items":[{"i":0,"t":"translation"}]}.
Keep each translation about the same length as the original so it fits the same time. Natural spoken style.
Urdu must be written in Urdu script. Keep names as they are. Never merge or drop items.`;

export async function translateSegments(segs, target, settings = {}, deps = {}) {
  if (!segs.length) return { segments: segs, via: "none", note: "" };
  if (!settings.groqKey) return { segments: segs.map((s) => ({ ...s, translated: s.text })), via: "none", note: "No Groq key (Settings): the original text was kept. Edit the lines yourself or add a free Groq key for translation." };
  const lang = target === "ur" ? "Urdu (Urdu script)" : "English";
  const out = segs.map((s) => ({ ...s, translated: s.text }));
  try {
    for (let k = 0; k < segs.length; k += 40) {
      const part = segs.slice(k, k + 40);
      const text = await groqChat({ key: settings.groqKey, model: settings.groqModel, system: TRANSLATE_SYSTEM, user: `Translate to ${lang}:\n` + JSON.stringify({ items: part.map((s) => ({ i: s.i, t: s.text })) }) }, deps.fetchImpl);
      const j = JSON.parse(String(text).slice(String(text).indexOf("{"), String(text).lastIndexOf("}") + 1));
      for (const it of j.items || []) if (out[it.i] && typeof it.t === "string" && it.t.trim()) out[it.i].translated = it.t.trim();
    }
    return { segments: out, via: "groq", note: "" };
  } catch (e) {
    return { segments: out, via: "none", note: `Translation failed (${String(e.message).slice(0, 140)}); original text kept, edit it yourself.` };
  }
}

// ---------- render the dub ----------
async function hasAudioStream(file) {
  const { FFPROBE } = await import("./ff.js");
  return new Promise((res) => execFile(FFPROBE, ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file], { timeout: 20000, windowsHide: true }, (e, o) => res(!e && String(o).trim().length > 0)));
}

export async function renderDub(id, settings = {}, deps = {}) {
  const progress = deps.progress || (() => {});
  const d = readDub(id);
  if (!d.approved) throw Object.assign(new Error("Approve the dub script first (press Approve)."), { statusCode: 400 });
  const dir = toolsDir(id);
  const video = path.join(dir, d.input || "");
  if (!d.input || !fs.existsSync(video)) throw Object.assign(new Error("The uploaded video is missing. Upload it again."), { statusCode: 400 });
  const work = path.join(dir, "work"); fs.rmSync(work, { recursive: true, force: true }); fs.mkdirSync(work, { recursive: true });
  const total = (await probeDuration(video)) || d.duration || 0;
  const voice = d.target === "ur" ? settings.voiceUr || "ur-PK-UzmaNeural" : settings.voiceEn || "en-US-AriaNeural";
  const segs = d.segments.filter((s) => s.translated.trim());
  if (!segs.length) throw Object.assign(new Error("All lines are empty."), { statusCode: 400 });
  const speak = deps.speak || edgeSpeak;
  const tts = [];
  for (let k = 0; k < segs.length; k++) {
    progress({ step: "voice", n: segs.length, scene: k + 1, pct: Math.round((k / segs.length) * 70) });
    const f = path.join(work, `tts-${k}.mp3`);
    await speak(segs[k].translated, voice, f);
    tts.push((await probeDuration(f)) || 0.5);
  }
  const plan = fitPlan(segs, tts, total);
  const fx = d.voicePreset !== "normal" ? voiceFilter(d.voicePreset, { rubberband: await hasRubberband() }) : "";
  const list = [];
  if (plan[0].start > 0.01) {
    await ffmpeg(["-y", "-f", "lavfi", "-t", plan[0].start.toFixed(3), "-i", "anullsrc=r=44100:cl=stereo", "-c:a", "pcm_s16le", "lead.wav"], { cwd: work });
    list.push("lead.wav");
  }
  for (let k = 0; k < plan.length; k++) {
    progress({ step: "fit", n: plan.length, scene: k + 1, pct: 70 + Math.round((k / plan.length) * 15) });
    await ffmpeg(segmentArgs(`tts-${k}.mp3`, `seg-${k}.wav`, plan[k], fx), { cwd: work });
    list.push(`seg-${k}.wav`);
  }
  fs.writeFileSync(path.join(work, "list.txt"), list.map((f) => `file '${f}'`).join("\n") + "\n");
  await ffmpeg(["-y", "-f", "concat", "-safe", "0", "-i", "list.txt", "-c", "copy", "dub.wav"], { cwd: work });
  const cues = [];
  for (let k = 0; k < plan.length; k++) {
    const end = Math.min(plan[k].start + Math.min(plan[k].out, plan[k].avail), total || Infinity);
    cues.push({ text: segs[k].translated, start: plan[k].start, end: Math.max(plan[k].start + 0.3, end) });
  }
  const srtName = "dub.srt";
  fs.writeFileSync(path.join(dir, srtName), buildSrt(cues), "utf8");
  let ass = null;
  if (d.captions) {
    const size = await (await import("./ff.js")).probeSize(video) || { w: 1280, h: 720 };
    const lines = cues.flatMap((c) => { const ch = chunkCaption(c.text, size.w > size.h ? 44 : 24); const span = (c.end - c.start) / ch.length; return ch.map((t, j) => ({ text: t, start: c.start + j * span, end: c.start + (j + 1) * span })); });
    fs.writeFileSync(path.join(work, "dub.ass"), buildAss({ w: size.w, h: size.h, lines, duration: total }));
    ass = "dub.ass";
  }
  progress({ step: "mix", pct: 90 });
  const hasAudio = await hasAudioStream(video);
  const outName = `dubbed-${d.target}.mp4`;
  await ffmpeg(mixArgs({ video: path.relative(work, video).split(path.sep).join("/"), dub: "dub.wav", out: path.join("..", outName), mode: d.mode, hasAudio, ass, fontsdir: ass ? filterDir(work, FONTS) : null, duration: total }), { cwd: work, timeoutMs: 60 * 60000 });
  if (!deps.keepWork) fs.rmSync(work, { recursive: true, force: true });
  const output = { file: outName, srt: srtName, seconds: (await probeDuration(path.join(dir, outName))) || total, trimmed: plan.filter((p) => p.trimmed).length, at: new Date().toISOString() };
  saveDub({ ...readDub(id), output });
  progress({ step: "done", pct: 100 });
  return { ...output, plan };
}

// Transcribe + translate -> a new (unapproved) dub document.
export async function startDub({ id, input, target = "ur", model = "base", language = "" }, settings = {}, deps = {}) {
  const progress = deps.progress || (() => {});
  const dir = toolsDir(id);
  progress({ step: "transcribe", pct: 5 });
  const tr = deps.transcribe ? await deps.transcribe(path.join(dir, input)) : await transcribe(path.join(dir, input), { model, language });
  progress({ step: "translate", pct: 80 });
  const segs = (tr.segments || []).map((s, i) => ({ i, start: s.start, end: s.end, text: s.text }));
  const same = (tr.language || "").startsWith(target);
  const t = same ? { segments: segs.map((s) => ({ ...s, translated: s.text })), via: "none", note: "The video is already in this language; lines kept for re-voicing." } : await translateSegments(segs, target, settings, deps);
  return saveDub({ id, input, sourceLang: tr.language || "", target, duration: tr.duration || 0, segments: t.segments, via: t.via, note: t.note, approved: false });
}
