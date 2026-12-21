// FAHEEM VIDEO STUDIO v1.1.0 - local server (this computer only: binds 127.0.0.1).
// Open http://localhost:4870 (START.bat opens it as an Edge app window).
import http from "http";
import fs from "fs";
import path from "path";
import { URL } from "url";
import { PORT, PUBLIC, HOME, FONTS } from "./lib/paths.js";
import { readSettings, saveSettings, publicSettings, readTokens, clearToken, VOICE_LIST } from "./lib/settings.js";
import { writeScript, normDoc } from "./lib/script.js";
import { saveProject, readProject, editProject, listProjects, saveUpload, sub, projDir, setOptions, saveLogo } from "./lib/projects.js";
import { renderAspect, aspectTag } from "./lib/render.js";
import { ffReady, FF, FF_HINT } from "./lib/ff.js";
import { edgeReady, EDGE_INSTALL } from "./lib/voice.js";
import { fontsReady } from "./lib/captions.js";
import { readLog, addLog } from "./lib/uploadlog.js";
import { COGVIDEOX_AVAILABLE } from "./lib/engines/cogvideox.js";
import * as yt from "./lib/publish/youtube.js";
import * as tt from "./lib/publish/tiktok.js";
import * as O from "./lib/options.js";
import { LIPSYNC_AVAILABLE } from "./lib/engines/lipsync.js";
import { rvcReady, rvcConvert } from "./lib/engines/rvc.js";
import { findRealEsrgan } from "./lib/upscale.js";
import { findPython, pyLabel } from "./lib/python.js";
import { PRESETS as VOICE_PRESETS, applyVoiceFx, hasRubberband, isVideo } from "./lib/voicefx.js";
import { toolsDir, newToolId, startDub, readDub, editDub, renderDub, whisperReady, WHISPER_INSTALL } from "./lib/dub.js";

export const VERSION = "1.2.0";
const jobs = new Map();
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".mp4": "video/mp4", ".srt": "text/plain; charset=utf-8", ".ico": "image/x-icon", ".ttf": "font/ttf", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4", ".webm": "video/webm", ".mov": "video/quicktime" };
const MEDIA_EXT = /^\.(mp4|mov|mkv|webm|avi|m4v|mp3|wav|m4a|aac|ogg|flac)$/i;

const send = (res, code, obj) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); };
const html = (res, code, msg) => { res.writeHead(code, { "Content-Type": "text/html; charset=utf-8" }); res.end(`<!doctype html><meta charset="utf-8"><title>Faheem Video Studio</title><body style="font-family:Segoe UI,Arial;background:#0f1115;color:#e7e9ee;padding:40px"><h2>${msg}</h2><p>You can close this tab and go back to Faheem Video Studio.</p><script>setTimeout(()=>{try{window.close()}catch(e){}},2500)</script>`); };
function body(req, limit = 25 << 20) {
  return new Promise((res, rej) => { let n = 0; const ch = []; req.on("data", (c) => { n += c.length; if (n > limit) { rej(Object.assign(new Error("Too large (max 25 MB)"), { statusCode: 413 })); req.destroy(); } else ch.push(c); }); req.on("end", () => { try { res(ch.length ? JSON.parse(Buffer.concat(ch).toString("utf8")) : {}); } catch { rej(Object.assign(new Error("Bad JSON"), { statusCode: 400 })); } }); });
}
// Raw file upload (audio/video for the tools), streamed to disk. Max 1 GB.
function rawUpload(req, file, limit = 1024 << 20) {
  return new Promise((res, rej) => {
    let n = 0; const ws = fs.createWriteStream(file);
    req.on("data", (c) => { n += c.length; if (n > limit) { req.destroy(); ws.destroy(); try { fs.unlinkSync(file); } catch {} rej(Object.assign(new Error("File too large (max 1 GB)"), { statusCode: 413 })); } });
    req.pipe(ws);
    ws.on("finish", () => (n > 0 ? res(n) : rej(Object.assign(new Error("Empty upload"), { statusCode: 400 }))));
    ws.on("error", rej); req.on("error", rej);
  });
}
function startJob(kind, fn) {
  const id = "j" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const j = { id, kind, status: "running", progress: { pct: 0 }, result: null, error: null, at: Date.now() };
  jobs.set(id, j);
  fn((p) => { j.progress = { ...j.progress, ...p }; }).then((r) => { j.status = "done"; j.result = r; }).catch((e) => { j.status = "error"; j.error = String(e.message || e); console.error(`[${kind}] failed: ${j.error}`); });
  return j;
}
function serveFile(req, res, file, download) {
  if (!fs.existsSync(file)) return send(res, 404, { error: "Not found" });
  const st = fs.statSync(file); const type = MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
  const headers = { "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": "no-store" };
  if (download) headers["Content-Disposition"] = `attachment; filename="${download}"`;
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
  if (m) {
    const start = m[1] ? Number(m[1]) : 0, end = m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
    res.writeHead(206, { ...headers, "Content-Range": `bytes ${start}-${end}/${st.size}`, "Content-Length": end - start + 1 });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...headers, "Content-Length": st.size });
  fs.createReadStream(file).pipe(res);
}
// Test-only fakes (FVS_TEST_FAKES=1, set by test/run.js): tone instead of Edge TTS, fixed transcript instead of
// Whisper. Never set in normal use.
async function testDeps() { if (process.env.FVS_TEST_FAKES !== "1") return {}; return (await import("./test/fakes.js")).default; }
const safeName = (s) => String(s || "video").replace(/[^A-Za-z0-9 _-]/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "video";

export const CHOICES = { resolutions: O.RESOLUTIONS, slowRes: O.SLOW_RES, aspects: O.ASPECT_CHOICES, fps: O.FPS_LIST, quality: O.QUALITY, imageStyles: O.IMAGE_STYLES, camera: O.CAMERA, shots: O.SHOTS, transitions: O.TRANSITIONS, colorFilters: O.COLOR_FILTERS, captionSizes: O.CAPTION_SIZES, captionColors: O.CAPTION_COLORS, captionPos: O.CAPTION_POS, corners: O.CORNERS, targetLengths: O.TARGET_LENGTHS, voicePresets: VOICE_PRESETS, defaults: O.DEFAULT_OPTIONS };
export const defaultOptions = (s = readSettings()) => O.normOptions({ res: s.res, music: s.music, musicVolume: s.musicVolume, titleCard: s.titleCard });

async function status() {
  const s = readSettings(); const tok = readTokens();
  const [ff, edge, py, whisper, rubberband] = await Promise.all([ffReady(), edgeReady(true), findPython(true), whisperReady(), hasRubberband()]);
  const esrgan = findRealEsrgan(s.realesrganPath);
  return { version: VERSION, home: HOME(), choices: CHOICES, defaults: defaultOptions(s),
    tools: { ffmpeg: ff, ffmpegPath: FF, ffmpegHint: ff ? "" : FF_HINT, edge, edgeHint: edge ? "" : EDGE_INSTALL, fonts: fontsReady(), cogvideox: COGVIDEOX_AVAILABLE,
      python: pyLabel(py), whisper, whisperHint: whisper ? "" : WHISPER_INSTALL, rubberband, realesrgan: !!esrgan, lipsync: LIPSYNC_AVAILABLE, rvc: rvcReady(s) },
    settings: publicSettings(s), voices: VOICE_LIST, connected: { youtube: !!tok.youtube, tiktok: !!tok.tiktok }, redirects: { youtube: yt.redirectUri(PORT), tiktok: tt.redirectUri(PORT) } };
}

export async function handle(req, res) {
  const u = new URL(req.url, `http://localhost:${PORT}`);
  const p = u.pathname;
  try {
    // ---- pages / static ----
    if (req.method === "GET" && (p === "/" || p === "/index.html")) return serveFile(req, res, path.join(PUBLIC, "index.html"));
    if (req.method === "GET" && /^\/static\/[A-Za-z0-9._-]+$/.test(p)) return serveFile(req, res, path.join(PUBLIC, p.slice(8)));
    if (req.method === "GET" && /^\/fonts\/[A-Za-z0-9._-]+\.ttf$/.test(p)) return serveFile(req, res, path.join(FONTS, p.slice(7)));
    // ---- API ----
    if (p === "/api/status" && req.method === "GET") return send(res, 200, await status());
    if (p === "/api/health" && req.method === "GET") return send(res, 200, { ok: true, app: "faheem-video-studio", version: VERSION });
    if (p === "/api/settings" && req.method === "POST") { const b = await body(req); return send(res, 200, { settings: publicSettings(saveSettings(b.patch || {}, b.clear || [])) }); }
    if (p === "/api/disconnect" && req.method === "POST") { const b = await body(req); if (["youtube", "tiktok"].includes(b.service)) clearToken(b.service); return send(res, 200, { ok: true }); }
    if (p === "/api/projects" && req.method === "GET") return send(res, 200, { projects: listProjects() });
    if (p === "/api/log" && req.method === "GET") return send(res, 200, { log: readLog() });
    if (p === "/api/script" && req.method === "POST") {
      const b = await body(req);
      const doc0 = normDoc({});
      let photo = null;
      if (b.photo && b.photo.data) { fs.mkdirSync(projDir(doc0.id), { recursive: true }); photo = saveUpload(doc0.id, b.photo.name || "photo.jpg", Buffer.from(String(b.photo.data).replace(/^data:[^,]+,/, ""), "base64")); }
      const mode = photo && b.mode !== "script" ? "photo" : b.mode;
      const settings = readSettings();
      const options = O.normOptions(b.options || {}, defaultOptions(settings));
      const aspects = b.aspect ? O.aspectsOf(b.aspect) : b.aspects;
      const doc = await writeScript({ mode, input: b.input, lang: b.lang, aspects, photo, options }, settings);
      return send(res, 200, { doc: saveProject({ ...doc, id: doc0.id }) });
    }
    let m;
    if ((m = p.match(/^\/api\/project\/(p[a-z0-9]{6,20})$/))) {
      if (req.method === "GET") return send(res, 200, { doc: readProject(m[1]) });
      if (req.method === "POST") { const b = await body(req); return send(res, 200, { doc: editProject(m[1], b) }); }
    }
    if ((m = p.match(/^\/api\/project\/(p[a-z0-9]{6,20})\/options$/)) && req.method === "POST") { const b = await body(req); return send(res, 200, { doc: setOptions(m[1], b) }); }
    if ((m = p.match(/^\/api\/project\/(p[a-z0-9]{6,20})\/logo$/)) && req.method === "POST") {
      const b = await body(req, 8 << 20);
      if (b.remove) return send(res, 200, { doc: setOptions(m[1], { logo: null }) });
      return send(res, 200, { doc: saveLogo(m[1], Buffer.from(String(b.data || "").replace(/^data:[^,]+,/, ""), "base64")) });
    }
    if ((m = p.match(/^\/api\/render\/(p[a-z0-9]{6,20})$/)) && req.method === "POST") {
      const doc = readProject(m[1]);
      if (!doc.approved) return send(res, 400, { error: "Approve the script first (press Approve)." });
      const settings = readSettings();
      const dirs = { img: sub(doc.id, "img"), out: sub(doc.id, "out"), work: sub(doc.id, "work") };
      const fakes = await testDeps();
      const j = startJob("render", async (prog) => {
        const results = [];
        for (let k = 0; k < doc.aspects.length; k++) {
          const a = doc.aspects[k];
          const r = await renderAspect(doc, a, dirs, settings, { ...fakes, progress: (x) => prog({ ...x, aspect: a, part: k + 1, parts: doc.aspects.length }) });
          results.push(r);
        }
        const cur = readProject(doc.id);
        saveProject({ ...cur, renders: [...results, ...cur.renders.filter((r) => !results.some((x) => x.aspect === r.aspect))] });
        return { renders: results };
      });
      return send(res, 200, { job: j.id });
    }
    if ((m = p.match(/^\/api\/job\/(j[a-z0-9]+)$/))) { const j = jobs.get(m[1]); return j ? send(res, 200, { job: j }) : send(res, 404, { error: "Job not found" }); }
    if ((m = p.match(/^\/media\/(p[a-z0-9]{6,20})\/(img|out)\/([A-Za-z0-9._-]+)$/)) && req.method === "GET") {
      const file = path.join(projDir(m[1]), m[2], m[3]);
      const dl = u.searchParams.get("download") ? `${safeName(readProject(m[1]).title)}-${m[3]}` : null;
      return serveFile(req, res, file, dl);
    }
    // ---- tools: upload, voice changer, dubbing ----
    if (p === "/api/upload" && req.method === "POST") {
      const ext = path.extname(String(u.searchParams.get("name") || "")).toLowerCase();
      if (!MEDIA_EXT.test(ext)) return send(res, 400, { error: "Upload an audio or video file (mp4, mov, mkv, webm, mp3, wav, m4a...)." });
      const id = newToolId(); const file = path.join(toolsDir(id), "input" + ext);
      const bytes = await rawUpload(req, file);
      return send(res, 200, { id, input: "input" + ext, bytes, video: isVideo(file) });
    }
    if (p === "/api/voicefx" && req.method === "POST") {
      const b = await body(req); const dir = toolsDir(b.id);
      const input = fs.readdirSync(dir).find((f) => /^input\./.test(f));
      if (!input) return send(res, 400, { error: "Upload a file first." });
      const preset = String(b.preset || "normal");
      const settings = readSettings();
      if (preset !== "rvc" && !VOICE_PRESETS.includes(preset)) return send(res, 400, { error: "Unknown voice preset" });
      if (preset === "rvc" && !rvcReady(settings)) return send(res, 400, { error: "RVC hook is off. Turn it on in Settings and set the program path." });
      const vid = isVideo(input);
      const outName = `voice-${preset}.${vid ? "mp4" : "mp3"}`;
      const j = startJob("voicefx", async (prog) => {
        prog({ step: "voice", pct: 10 });
        if (preset === "rvc") {
          const { ffmpeg: ff } = await import("./lib/ff.js");
          await ff(["-y", "-i", input, "-vn", "-ac", "1", "-ar", "44100", "rvc-in.wav"], { cwd: dir });
          await rvcConvert(path.join(dir, "rvc-in.wav"), path.join(dir, "rvc-out.wav"), settings);
          if (vid) await ff(["-y", "-i", input, "-i", "rvc-out.wav", "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", outName], { cwd: dir });
          else await ff(["-y", "-i", "rvc-out.wav", "-c:a", "libmp3lame", "-b:a", "160k", outName], { cwd: dir });
        } else await applyVoiceFx(path.join(dir, input), path.join(dir, outName), preset);
        prog({ step: "done", pct: 100 });
        return { id: b.id, file: outName, video: vid, url: `/tools-media/${b.id}/${outName}` };
      });
      return send(res, 200, { job: j.id });
    }
    if (p === "/api/dub/start" && req.method === "POST") {
      const b = await body(req); const dir = toolsDir(b.id);
      const input = fs.readdirSync(dir).find((f) => /^input\./.test(f));
      if (!input) return send(res, 400, { error: "Upload a video first." });
      const fakes = await testDeps();
      if (!fakes.transcribe && !(await whisperReady())) return send(res, 400, { error: WHISPER_INSTALL, code: "whisper-missing" });
      const settings = readSettings();
      const j = startJob("dub-transcribe", (prog) => startDub({ id: b.id, input, target: b.target, model: b.model || settings.whisperModel, language: b.language || "" }, settings, { ...fakes, progress: prog }).then((doc) => ({ doc })));
      return send(res, 200, { job: j.id });
    }
    if ((m = p.match(/^\/api\/dub\/(t[a-z0-9]{6,20})$/))) {
      if (req.method === "GET") return send(res, 200, { doc: readDub(m[1]) });
      if (req.method === "POST") { const b = await body(req); return send(res, 200, { doc: editDub(m[1], b) }); }
    }
    if ((m = p.match(/^\/api\/dub\/(t[a-z0-9]{6,20})\/render$/)) && req.method === "POST") {
      const d = readDub(m[1]);
      if (!d.approved) return send(res, 400, { error: "Approve the dub script first (press Approve)." });
      const fakes = await testDeps();
      const j = startJob("dub-render", (prog) => renderDub(m[1], readSettings(), { ...fakes, progress: prog }));
      return send(res, 200, { job: j.id });
    }
    if ((m = p.match(/^\/tools-media\/(t[a-z0-9]{6,20})\/([A-Za-z0-9._-]+)$/)) && req.method === "GET") {
      if (/^(dub\.json)$/.test(m[2])) return send(res, 404, { error: "Not found" });
      return serveFile(req, res, path.join(toolsDir(m[1]), m[2]), u.searchParams.get("download") ? `faheem-${m[2]}` : null);
    }
    // ---- publish (only when the user presses Publish) ----
    if (p === "/api/publish/youtube" && req.method === "POST") {
      const b = await body(req); const doc = readProject(b.project);
      const r = doc.renders.find((x) => x.aspect === b.aspect) || doc.renders[0];
      if (!r) return send(res, 400, { error: "Render the video first." });
      const file = path.join(projDir(doc.id), "out", r.file);
      const meta = { title: b.title || doc.title, description: b.description ?? doc.description, tags: doc.tags, privacyStatus: b.privacyStatus, madeForKids: !!b.madeForKids };
      const j = startJob("youtube", async (prog) => {
        try {
          const up = await yt.uploadVideo(file, meta, readSettings(), { progress: prog });
          const embed = yt.embedSnippet(up.id, { vertical: r.aspect === "9:16", title: meta.title });
          addLog({ what: meta.title, file: r.file, where: "YouTube", link: up.url, privacy: up.privacy });
          return { ...up, embed };
        } catch (e) { addLog({ what: meta.title, file: r.file, where: "YouTube", status: "failed", note: e.message }); throw e; }
      });
      return send(res, 200, { job: j.id });
    }
    if (p === "/api/publish/tiktok" && req.method === "POST") {
      const b = await body(req); const doc = readProject(b.project);
      const r = doc.renders.find((x) => x.aspect === (b.aspect || "9:16")) || doc.renders[0];
      if (!r) return send(res, 400, { error: "Render the video first." });
      const file = path.join(projDir(doc.id), "out", r.file);
      const j = startJob("tiktok", async (prog) => {
        try {
          const up = await tt.uploadDraft(file, readSettings(), { progress: prog });
          addLog({ what: doc.title, file: r.file, where: "TikTok (draft inbox)", link: "", privacy: "draft", note: `publish_id ${up.publish_id}` });
          return up;
        } catch (e) { addLog({ what: doc.title, file: r.file, where: "TikTok", status: "failed", note: e.message }); throw e; }
      });
      return send(res, 200, { job: j.id });
    }
    if (p === "/api/log/website" && req.method === "POST") { const b = await body(req); return send(res, 200, { entry: addLog({ what: b.what, where: "Website (embed copied)", link: b.link }) }); }
    // ---- OAuth ----
    if (p === "/oauth/youtube/start") { res.writeHead(302, { Location: yt.authUrl(readSettings(), PORT) }); return res.end(); }
    if (p === "/oauth/youtube/callback") { await yt.handleCallback(Object.fromEntries(u.searchParams), readSettings(), PORT); return html(res, 200, "YouTube connected."); }
    if (p === "/oauth/tiktok/start") { res.writeHead(302, { Location: tt.authUrl(readSettings(), PORT) }); return res.end(); }
    if (p === "/oauth/tiktok/callback/" || p === "/oauth/tiktok/callback") { await tt.handleCallback(Object.fromEntries(u.searchParams), readSettings(), PORT); return html(res, 200, "TikTok connected."); }
    return send(res, 404, { error: "Not found" });
  } catch (e) {
    if (p.startsWith("/oauth/")) return html(res, e.statusCode || 400, "Could not connect: " + String(e.message).replace(/</g, "&lt;"));
    if (!e.statusCode || e.statusCode >= 500) console.error(`${req.method} ${p} failed:`, e.message || e);
    return send(res, e.statusCode || 500, { error: String(e.message || e) });
  }
}

export function start(port = PORT) {
  const srv = http.createServer((req, res) => {
    // Only this computer may talk to the studio.
    const host = String(req.headers.host || "").split(":")[0];
    if (!["localhost", "127.0.0.1"].includes(host)) { res.writeHead(403); return res.end("Local only"); }
    handle(req, res);
  });
  return new Promise((r, rej) => {
    srv.once("error", rej);
    srv.listen(port, "127.0.0.1", () => { srv.off("error", rej); console.log(`Faheem Video Studio ${VERSION} running: http://localhost:${port}`); r(srv); });
  });
}
