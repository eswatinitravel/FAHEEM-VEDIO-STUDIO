// node test/run.js  - test suite (no network needed). Uses a temp data folder.
// Set FVS_REAL_TTS=1 to also call the real Edge TTS (needs Python + edge-tts + internet).
// Set FVS_REAL_WHISPER=1 to also run a real faster-whisper transcription (needs Python + faster-whisper; the first
// run downloads the "tiny" model, about 75 MB). Without these the tests use fakes and never touch the internet.
import assert from "assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";

process.env.FVS_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "fvs-test-"));
process.env.FVS_PORT = String(48000 + Math.floor(Math.random() * 1000));
process.env.FVS_TEST_FAKES = "1"; // server uses test/fakes.js (tone voice, fixed transcript)
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const { parseScriptJson, writeScript, normDoc, splitScript } = await import("../lib/script.js");
const { chunkCaption, timeChunks, buildAss, buildSrt, fontsReady } = await import("../lib/captions.js");
const S = await import("../lib/settings.js");
const yt = await import("../lib/publish/youtube.js");
const tt = await import("../lib/publish/tiktok.js");
const { renderAspect } = await import("../lib/render.js");
const { FF, FFPROBE, ffReady } = await import("../lib/ff.js");
const { cogvideoxClip, COGVIDEOX_AVAILABLE } = await import("../lib/engines/cogvideox.js");
const { addLog, readLog } = await import("../lib/uploadlog.js");
const O = await import("../lib/options.js");
const F = await import("../lib/filters.js");
const M = await import("../lib/motion.js");
const VFX = await import("../lib/voicefx.js");
const D = await import("../lib/dub.js");
const P = await import("../lib/projects.js");
const RVC = await import("../lib/engines/rvc.js");
const LIP = await import("../lib/engines/lipsync.js");
const UP = await import("../lib/upscale.js");
const R = await import("../lib/render.js");
const SCR = await import("../lib/script.js");
const fakes = (await import("./fakes.js")).default;

let pass = 0, fail = 0;
async function test(name, fn) {
  if (process.env.FVS_ONLY && !name.includes(process.env.FVS_ONLY)) return; // run a subset: FVS_ONLY="server:" npm test
  const t0 = Date.now();
  try { await fn(); pass++; console.log(`  ok   ${name} (${Date.now() - t0} ms)`); }
  catch (e) { fail++; console.log(`  FAIL ${name}\n       ${e.stack || e}`); }
}
const probe = (f, entries) => execFileSync(FFPROBE, ["-v", "error", ...entries, "-of", "json", f]).toString();

console.log("FAHEEM VIDEO STUDIO tests  (data folder: " + process.env.FVS_HOME + ")");

// ---------- script -> scenes ----------
await test("script: parse Groq JSON (with code fences and extra words)", () => {
  const txt = 'Sure!\n```json\n{"title":"Lahore Food","description":"d","tags":["food"],"scenes":[{"text":"Hello","visual":"street food","seconds":4},{"text":"Bye","visual":"sunset","seconds":30}]}\n```';
  const r = parseScriptJson(txt);
  assert.equal(r.title, "Lahore Food");
  assert.equal(r.scenes.length, 2);
  assert.match(r.scenes[0].id, /^s[a-f0-9]{8}$/);
  assert.equal(r.scenes[1].seconds, 30);
  assert.equal(r.scenes[0].visual, "street food");
});
await test("script: parse bare array and reject junk", () => {
  assert.equal(parseScriptJson('[{"text":"a"},{"text":"b"}]').scenes.length, 2);
  assert.throws(() => parseScriptJson("no json here"));
});
await test("script: writeScript with Groq (mocked HTTP) builds an unapproved doc", async () => {
  let sent;
  const fetchImpl = async (url, opts) => { sent = { url, body: JSON.parse(opts.body), auth: opts.headers.Authorization }; return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: JSON.stringify({ title: "T", description: "D", tags: ["x"], scenes: [{ text: "سلام", visual: "v", seconds: 5 }] }) } }] }) }; };
  const doc = await writeScript({ mode: "prompt", input: "Urdu idea", lang: "ur", aspects: ["9:16", "16:9"] }, { groqKey: "gsk_test", groqModel: "llama-3.3-70b-versatile" }, { fetchImpl });
  assert.equal(sent.url, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(sent.auth, "Bearer gsk_test");
  assert.equal(sent.body.response_format.type, "json_object");
  assert.match(sent.body.messages[1].content, /Urdu/);
  assert.equal(doc.via, "groq"); assert.equal(doc.approved, false);
  assert.deepEqual(doc.aspects, ["9:16", "16:9"]);
  assert.equal(doc.scenes[0].text, "سلام");
});
await test("script: no key -> local fallback, script mode keeps user's words", async () => {
  const d = await writeScript({ mode: "script", input: "First line here.\n\nSecond paragraph is here.\n\nThird one.", lang: "en" }, {});
  assert.equal(d.via, "template");
  assert.ok(d.scenes.length >= 2);
  assert.match(d.scenes.map((s) => s.text).join(" "), /Second paragraph/);
  const p = await writeScript({ mode: "photo", input: "", lang: "ur", photo: "photo-x.jpg" }, {});
  assert.ok(p.scenes.every((s) => s.image === "photo-x.jpg"));
  assert.ok(splitScript("A. B. C.").length >= 1);
});
await test("script: normDoc drops approval when there are no scenes and filters aspects", () => {
  const d = normDoc({ approved: true, scenes: [], aspects: ["4:3"] });
  assert.equal(d.approved, false); assert.deepEqual(d.aspects, ["9:16"]);
});

// ---------- captions ----------
await test("captions: chunking, timing, ASS styles (Nastaliq for Urdu), SRT", () => {
  const ch = chunkCaption("This is a fairly long English sentence that should be split into parts", 24);
  assert.ok(ch.length >= 3 && ch.every((c) => c.length <= 34));
  const tm = timeChunks(ch, 0.35, 4.35);
  assert.ok(Math.abs(tm[0].start - 0.35) < 1e-9 && Math.abs(tm[tm.length - 1].end - 4.35) < 1e-6);
  const ass = buildAss({ w: 720, h: 1280, lines: [{ text: "یہ اردو ہے", start: 0, end: 2 }, { text: "English", start: 2, end: 3 }], duration: 3 });
  assert.match(ass, /Style: UR,Noto Nastaliq Urdu/);
  assert.match(ass, /Dialogue: 0,0:00:00\.00,0:00:02\.00,UR,/);
  assert.match(ass, /,EN,,0,0,0,,English/);
  const srt = buildSrt([{ text: "Hi", start: 0, end: 1.5 }, { text: "Two", start: 1.5, end: 3.25 }]);
  assert.match(srt, /^1\n00:00:00,000 --> 00:00:01,500\nHi\n\n2\n00:00:01,500 --> 00:00:03,250\nTwo\n$/);
  assert.ok(fontsReady(), "fonts missing in assets/fonts");
});

// ---------- settings ----------
await test("settings: save to %USERPROFILE%/.faheem-video/keys.json, masked, secrets kept on blank", () => {
  S.saveSettings({ groqKey: "gsk_ABCDEF123456", imageSource: "placeholder", cogvideoEnabled: true, bogus: "x", musicVolume: 5 });
  assert.equal(S.keysFile(), path.join(process.env.FVS_HOME, "keys.json"));
  const raw = JSON.parse(fs.readFileSync(S.keysFile(), "utf8"));
  assert.equal(raw.groqKey, "gsk_ABCDEF123456");
  assert.equal(raw.bogus, undefined);
  assert.equal(raw.cogvideoEnabled, false, "AI clip engine must stay off");
  assert.equal(raw.musicVolume, 1);
  S.saveSettings({ groqKey: "", imageSource: "pollinations" });
  assert.equal(S.readSettings().groqKey, "gsk_ABCDEF123456");
  assert.equal(S.publicSettings().groqKey, "****3456");
  S.saveSettings({}, ["groqKey"]);
  assert.equal(S.readSettings().groqKey, "");
});
await test("settings: keys file is outside the app folder (never committed)", () => {
  const app = APP;
  assert.ok(!path.resolve(S.keysFile()).startsWith(app));
  const gi = fs.readFileSync(path.join(app, ".gitignore"), "utf8");
  assert.match(gi, /keys\.json/);
});

// ---------- publish helpers (no network) ----------
await test("youtube: privacyStatus always explicit, default private", () => {
  assert.equal(yt.insertBody({ title: "a" }).status.privacyStatus, "private");
  assert.equal(yt.insertBody({ title: "a", privacyStatus: "weird" }).status.privacyStatus, "private");
  assert.equal(yt.insertBody({ title: "a", privacyStatus: "public" }).status.privacyStatus, "public");
  assert.equal(yt.insertBody({ title: "x".repeat(300) }).snippet.title.length, 100);
  assert.match(yt.embedSnippet("abc_DEF-123", { vertical: true }), /src="https:\/\/www\.youtube\.com\/embed\/abc_DEF-123".*/);
  S.saveSettings({ youtubeClientId: "cid.apps.googleusercontent.com", youtubeClientSecret: "sec" });
  const u = new URL(yt.authUrl(S.readSettings(), 4870));
  assert.equal(u.searchParams.get("redirect_uri"), "http://localhost:4870/oauth/youtube/callback");
  assert.equal(u.searchParams.get("scope"), "https://www.googleapis.com/auth/youtube.upload");
  assert.equal(u.searchParams.get("code_challenge_method"), "S256");
});
await test("tiktok: PKCE hex challenge, draft chunk plan", () => {
  const v = tt.verifier(); assert.ok(v.length >= 43 && v.length <= 128);
  assert.match(tt.challenge(v), /^[a-f0-9]{64}$/);
  assert.deepEqual(tt.chunkPlan(5_000_000), { chunk_size: 5_000_000, total_chunk_count: 1 });
  assert.equal(tt.chunkPlan(100 * 1024 * 1024).total_chunk_count, 10);
  S.saveSettings({ tiktokClientKey: "ck", tiktokClientSecret: "cs" });
  const u = new URL(tt.authUrl(S.readSettings(), 4870));
  assert.equal(u.searchParams.get("redirect_uri"), "http://localhost:4870/oauth/tiktok/callback/");
  assert.match(u.searchParams.get("scope"), /video\.upload/);
});
await test("youtube + tiktok: upload request shapes (mocked HTTP, no real upload)", async () => {
  const f = path.join(process.env.FVS_HOME, "fake.mp4"); fs.writeFileSync(f, Buffer.alloc(3000, 1));
  S.saveToken("youtube", { access_token: "ya29.test", refresh_token: "r", expires_at: Date.now() + 3600e3 });
  const calls = [];
  const ytFetch = async (url, o) => { calls.push({ url, o }); if (o.method === "POST") return { ok: true, status: 200, headers: { get: () => "https://upload.example/session1" } }; return { ok: true, status: 200, json: async () => ({ id: "VID123", status: { privacyStatus: "unlisted" } }) }; };
  const r = await yt.uploadVideo(f, { title: "T", privacyStatus: "unlisted" }, S.readSettings(), { fetchImpl: ytFetch });
  assert.match(calls[0].url, /uploadType=resumable&part=snippet,status/);
  assert.equal(JSON.parse(calls[0].o.body).status.privacyStatus, "unlisted");
  assert.equal(calls[1].o.method, "PUT"); assert.equal(r.url, "https://www.youtube.com/watch?v=VID123");
  S.saveToken("tiktok", { access_token: "act.test", expires_at: Date.now() + 3600e3 });
  const tc = [];
  const ttFetch = async (url, o) => { tc.push({ url, o }); if (o.method === "POST") return { ok: true, status: 200, json: async () => ({ data: { upload_url: "https://up.tiktok.example/x", publish_id: "v_inbox_1" }, error: { code: "ok" } }) }; return { ok: true, status: 201 }; };
  const d = await tt.uploadDraft(f, S.readSettings(), { fetchImpl: ttFetch });
  assert.equal(tc[0].url, "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/");
  assert.deepEqual(JSON.parse(tc[0].o.body).source_info, { source: "FILE_UPLOAD", video_size: 3000, chunk_size: 3000, total_chunk_count: 1 });
  assert.equal(tc[1].o.headers["Content-Range"], "bytes 0-2999/3000");
  assert.equal(d.publish_id, "v_inbox_1");
});
await test("cogvideox: honest stub (not available, throws)", async () => {
  assert.equal(COGVIDEOX_AVAILABLE, false);
  await assert.rejects(cogvideoxClip(), /not available/);
});
await test("upload log: append and read", () => {
  addLog({ what: "Test video", where: "YouTube", link: "https://youtu.be/x", privacy: "private" });
  const l = readLog(); assert.equal(l[0].where, "YouTube"); assert.ok(l[0].when);
});

// ---------- real FFmpeg render (5 seconds, Urdu caption, music) ----------
await test("render: real 5-second 9:16 sample with Urdu caption + voice track + music", async () => {
  assert.ok(await ffReady(), "ffmpeg not available: " + FF);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "fvs-r-"));
  const dirs = { img: path.join(work, "img"), out: path.join(work, "out"), work: path.join(work, "work") };
  Object.values(dirs).forEach((d) => fs.mkdirSync(d, { recursive: true }));
  // Fake voice: a 4.05 s tone made by ffmpeg (so the test needs no internet). 0.35 + 4.05 + 0.6 = 5.0 s.
  const speak = async (_text, _voice, out) => { execFileSync(FF, ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=4.05", "-c:a", "libmp3lame", "-b:a", "64k", out]); return out; };
  const doc = normDoc({ title: "Test", lang: "ur", approved: true, options: { res: "720", music: true, musicVolume: 0.2, titleCard: false, transition: "none" }, scenes: [{ text: "السلام علیکم، یہ ایک ٹیسٹ ویڈیو ہے", visual: "test card", seconds: 5 }] });
  const r = await renderAspect(doc, "9:16", dirs, { imageSource: "placeholder", voiceUr: "ur-PK-UzmaNeural" }, { speak, keepWork: false });
  const file = path.join(dirs.out, r.file);
  assert.ok(fs.statSync(file).size > 20000, "output too small");
  const info = JSON.parse(probe(file, ["-show_entries", "stream=codec_type,width,height:format=duration"]));
  const v = info.streams.find((s) => s.codec_type === "video"), a = info.streams.find((s) => s.codec_type === "audio");
  assert.ok(v && a, "needs video and audio streams");
  assert.equal(v.width, 720); assert.equal(v.height, 1280);
  const dur = Number(info.format.duration);
  assert.ok(dur > 4.6 && dur < 5.5, "duration " + dur);
  assert.ok(r.srt && fs.readFileSync(path.join(dirs.out, r.srt), "utf8").includes("السلام"));
  assert.equal(r.urdu, true);
  // keep a copy for manual viewing
  fs.copyFileSync(file, path.join(process.env.FVS_HOME, "sample-9x16.mp4"));
  console.log(`       rendered ${dur.toFixed(2)} s, ${(fs.statSync(file).size / 1024).toFixed(0)} KB -> ${path.join(process.env.FVS_HOME, "sample-9x16.mp4")}`);
});

if (process.env.FVS_REAL_TTS === "1") {
  await test("voice: real Edge TTS Urdu (Uzma)", async () => {
    const { edgeSpeak } = await import("../lib/voice.js");
    const out = path.join(process.env.FVS_HOME, "uzma.mp3");
    await edgeSpeak("السلام علیکم دوستو", "ur-PK-UzmaNeural", out);
    assert.ok(fs.statSync(out).size > 2000);
  });
}

// =====================================================================================================
// v1.1.0 tests
// =====================================================================================================
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || "value"}: ${a} not within ${tol} of ${b}`);
const ffprobeJson = (f) => JSON.parse(execFileSync(FFPROBE, ["-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate:format=duration", "-of", "json", f]).toString());
const mkTone = (out, secs = 2, freq = 330) => { execFileSync(FF, ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", `sine=frequency=${freq}:duration=${secs}`, "-c:a", "libmp3lame", "-b:a", "96k", out]); return out; };
const mkVideo = (out, secs = 3, size = "640x360") => { execFileSync(FF, ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", `testsrc2=s=${size}:d=${secs}:r=25`, "-f", "lavfi", "-i", `sine=frequency=500:duration=${secs}`, "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", out]); return out; };
const mkLogo = (out) => { execFileSync(FF, ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "color=c=yellow:s=200x100,format=rgba", "-frames:v", "1", out]); return out; };
const fps = (s) => { const [a, b] = String(s.r_frame_rate).split("/").map(Number); return a / (b || 1); };

// ---------- dimensions ----------
await test("options: frame size for every resolution x aspect (short side = resolution, even numbers)", () => {
  const known = { "1080|9:16": [1080, 1920], "1080|16:9": [1920, 1080], "1080|1:1": [1080, 1080], "1080|4:5": [1080, 1350], "1080|21:9": [2520, 1080],
    "480|16:9": [854, 480], "480|9:16": [480, 854], "480|21:9": [1120, 480], "480|4:5": [480, 600], "720|9:16": [720, 1280], "720|4:5": [720, 900], "720|1:1": [720, 720],
    "1440|16:9": [2560, 1440], "1440|4:5": [1440, 1800], "2160|9:16": [2160, 3840], "2160|16:9": [3840, 2160], "2160|21:9": [5040, 2160] };
  for (const [k, [w, h]] of Object.entries(known)) { const [r, a] = k.split("|"); assert.deepEqual(O.dims(a, r), { w, h }, k); }
  let n = 0;
  for (const r of O.RESOLUTIONS) for (const a of O.ASPECTS) {
    const { w, h } = O.dims(a, r); n++;
    assert.equal(w % 2, 0, `${r} ${a} width even`); assert.equal(h % 2, 0, `${r} ${a} height even`);
    assert.ok(Math.abs(Math.min(w, h) - Number(r)) <= 1, `${r} ${a} short side`);
    const [x, y] = a.split(":").map(Number);
    near(w / h, x / y, 0.01, `${r} ${a} ratio`);
  }
  assert.equal(n, 25);
  assert.deepEqual(O.aspectsOf("both"), ["9:16", "16:9"]); assert.deepEqual(O.aspectsOf("4:5"), ["4:5"]); assert.deepEqual(O.aspectsOf("x"), ["9:16"]);
  assert.equal(O.aspectTag("21:9"), "21x9");
  assert.deepEqual(M.dims("9:16", "720"), { w: 720, h: 1280 }, "motion.dims kept for compatibility");
});

await test("options: defaults, clamping, unknown values fall back", () => {
  const d = O.normOptions({});
  assert.equal(d.res, "1080"); assert.equal(d.fps, 30); assert.equal(d.quality, "standard"); assert.equal(d.transition, "fade"); assert.equal(d.targetLength, 30);
  const o = O.normOptions({ res: "9999", fps: 50, quality: "ultra", musicVolume: 7, voiceVolume: -2, logo: "../../evil.png", logoOpacity: 0, wordPop: "true", transition: "blur", colorFilter: "bw", targetLength: "180", aiUpscale: 1 });
  assert.equal(o.res, "1080"); assert.equal(o.fps, 30); assert.equal(o.quality, "standard");
  assert.equal(o.musicVolume, 1); assert.equal(o.voiceVolume, 0); assert.equal(o.logo, null); assert.equal(o.logoOpacity, 0.05);
  assert.equal(o.wordPop, true); assert.equal(o.transition, "blur"); assert.equal(o.colorFilter, "bw"); assert.equal(o.targetLength, 180); assert.equal(o.aiUpscale, true);
  assert.equal(O.normOptions({ logo: "logo-abc.png" }).logo, "logo-abc.png");
  assert.equal(O.normOptions({}, { res: "720" }).res, "720", "base defaults (from Settings) are used");
});

await test("options: quality presets and bitrate scale with resolution and fps", () => {
  const a = O.videoArgs({ w: 1080, h: 1920, fps: 30, quality: "high" });
  assert.equal(a[a.indexOf("-preset") + 1], "slow"); assert.equal(a[a.indexOf("-crf") + 1], "18"); assert.equal(a[a.indexOf("-r") + 1], "30");
  const d = O.videoArgs({ w: 480, h: 854, fps: 24, quality: "draft" });
  assert.equal(d[d.indexOf("-preset") + 1], "ultrafast"); assert.equal(d[d.indexOf("-crf") + 1], "28");
  const b480 = O.bitrateKbps(480, 854, 30), b1080 = O.bitrateKbps(1080, 1920, 30), b4k = O.bitrateKbps(2160, 3840, 30), b1080x60 = O.bitrateKbps(1080, 1920, 60);
  assert.ok(b480 < b1080 && b1080 < b4k && b1080 < b1080x60, `${b480} ${b1080} ${b4k} ${b1080x60}`);
  near(b1080, 5600, 200, "1080p30 standard bitrate kbps");
  assert.ok(O.bitrateKbps(1080, 1920, 30, "high") > b1080 && O.bitrateKbps(1080, 1920, 30, "draft") < b1080);
  assert.deepEqual(O.audioArgs("high").slice(0, 4), ["-c:a", "aac", "-b:a", "192k"]);
});

await test("options: picture size follows resolution, style words in the prompt, target length plan", () => {
  assert.deepEqual(O.imageGenSize(1080, 1920), { w: 1088, h: 1920 });
  assert.deepEqual(O.imageGenSize(854, 480), { w: 832, h: 512 });
  assert.deepEqual(O.imageGenSize(2160, 3840), { w: 1152, h: 2048 });
  const big = O.imageGenSize(3840, 2160); assert.ok(big.w <= 2048 && big.w % 64 === 0 && big.h % 64 === 0);
  for (const s of O.IMAGE_STYLES) assert.ok(O.stylePrompt("a lion", s).startsWith("a lion. ") && O.stylePrompt("a lion", s).includes("no text"), s);
  assert.match(O.stylePrompt("x", "anime"), /anime/); assert.match(O.stylePrompt("x", "watercolor"), /watercolor/);
  const p15 = O.lengthPlan(15), p180 = O.lengthPlan(180, "ur");
  assert.ok(p15.maxScenes <= 4 && p180.minScenes >= 14 && p180.words > 300);
  assert.match(SCR.systemPrompt(60), /6 to 10 scenes, total about 60 seconds/);
  assert.match(SCR.systemPrompt(15), /3 to 4 scenes, total about 15 seconds/);
  assert.equal(SCR.templateScript({ mode: "prompt", input: "Tea", lang: "en", targetLength: 180 }).scenes.length, 14);
  assert.equal(SCR.templateScript({ mode: "prompt", input: "Tea", lang: "en", targetLength: 15 }).scenes.length, 4);
});

await test("script: target length is passed to Groq and saved in project options", async () => {
  let sys;
  const fetchImpl = async (_u, o) => { sys = JSON.parse(o.body).messages[0].content; return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"title":"T","scenes":[{"text":"a","visual":"b"}]}' } }] }) }; };
  const doc = await writeScript({ mode: "prompt", input: "x", lang: "en", options: { targetLength: 180, res: "720" } }, { groqKey: "gsk_t" }, { fetchImpl });
  assert.match(sys, /about 180 seconds/); assert.equal(doc.options.targetLength, 180); assert.equal(doc.options.res, "720");
  assert.equal(normDoc({ scenes: [{ text: "a", motion: "still" }] }).scenes[0].motion, "static");
  assert.deepEqual(normDoc({ aspects: ["4:5", "21:9", "1:1"] }).aspects, ["4:5", "21:9", "1:1"]);
});

// ---------- v1.2.0: camera moves, shot angles, 2.5D depth ----------
await test("v1.2.0: new camera moves, shot framing, depth graph, shot in prompt", () => {
  for (const m of ["tiltup", "tiltdown", "pushin", "pullback", "rotate", "shake"]) {
    const f = M.imageFilter({ w: 720, h: 1280, seconds: 4, motion: m, fps: 24 });
    assert.match(f, /zoompan=z='[^']+':x='[^']+':y='[^']+':d=96:s=720x1280:fps=24/, m);
    assert.ok(f.endsWith("[v]"), m);
  }
  assert.match(M.imageFilter({ w: 720, h: 1280, seconds: 4, motion: "rotate", fps: 24 }), /rotate=a='-0\.05\+0\.1\*t\/4\.000':ow=iw:oh=ih/);
  assert.match(M.zoompanExpr("zoomin", 90, "closeup").z, /^1\.3\*\(/);
  assert.equal(M.zoompanExpr("zoomin", 90, "auto").z, M.zoompanExpr("zoomin", 90).z, "auto shot = v1.1 output");
  const st = M.imageFilter({ w: 720, h: 1280, seconds: 3, motion: "static", shot: "closeup", fps: 30 });
  assert.match(st, /zoompan=z='1\.3'/);
  assert.match(M.imageFilter({ w: 720, h: 1280, seconds: 3, motion: "panleft", shot: "dutch", fps: 30 }), /rotate=a='0\.07'/);
  const d = M.imageFilter({ w: 720, h: 1280, seconds: 3, motion: "depth", fps: 30 });
  assert.match(d, /split=2\[dbg\]\[dfg\]/); assert.match(d, /alphamerge/); assert.match(d, /loop=loop=90:size=1/); assert.ok(d.endsWith("[v]"));
  assert.equal(M.pickMotion({ motion: "depth" }, 0), "depth");
  assert.equal(normDoc({ scenes: [{ text: "a", motion: "shake", shot: "Close-up" }] }).scenes[0].shot, "closeup");
  assert.equal(normDoc({ scenes: [{ text: "a", shot: "sideways" }] }).scenes[0].shot, "auto");
  assert.equal(normDoc({ scenes: [{ text: "a", motion: "tiltup" }] }).scenes[0].motion, "tiltup");
  assert.match(O.stylePrompt("a cat", "cinematic", "lowangle"), /^a cat\. low angle shot/);
  assert.equal(O.stylePrompt("a cat", "cinematic"), O.stylePrompt("a cat", "cinematic", "auto"));
});

// ---------- filter graph builders ----------
await test("motion: camera choices and scene filter graph (fps, colour, upscale, logo)", () => {
  assert.equal(M.pickMotion({ motion: "panleft" }, 0), "panleft");
  assert.equal(M.pickMotion({ motion: "still" }, 0), "static");
  assert.equal(M.pickMotion({ motion: "auto" }, 1), "panright");
  for (const m of ["zoomin", "zoomout", "panleft", "panright", "parallax"]) {
    const f = M.imageFilter({ w: 720, h: 1280, seconds: 4, motion: m, fps: 24 });
    assert.match(f, /zoompan=z='[^']+':x='[^']+':y='[^']+':d=96:s=720x1280:fps=24/, m);
    assert.ok(f.endsWith("[v]"));
  }
  const st = M.imageFilter({ w: 720, h: 1280, seconds: 4, motion: "static", fps: 30 });
  assert.ok(!st.includes("zoompan") && st.includes("scale=720:1280") && st.includes("fps=30"));
  const full = M.imageFilter({ w: 1920, h: 1080, seconds: 3, motion: "zoomin", fps: 30, color: "warm", upscale: true, logo: { idx: 2, corner: "bottom-left", opacity: 0.5 }, ass: "s1.ass", fontsdir: "fonts" });
  assert.match(full, /flags=lanczos/); assert.match(full, /unsharp=/); assert.match(full, /colorbalance=rs=0\.08/);
  assert.match(full, /ass=s1\.ass:fontsdir=fonts\[vw\];\[2:v\]scale=268:-2,format=rgba,colorchannelmixer=aa=0\.50\[lg\];\[vw\]\[lg\]overlay=32:H-h-32:format=auto\[v\]$/);
  assert.ok(!M.imageFilter({ w: 720, h: 720, seconds: 2, motion: "zoomin", upscale: false }).includes("lanczos"));
  assert.equal(M.workScale(1920, 1080), 2); assert.equal(M.workScale(3840, 2160), 1.5);
});

await test("filters: colour looks, transitions (xfade offsets), watermark corners", () => {
  assert.equal(F.colorFilter("none"), "");
  for (const c of ["warm", "cool", "vintage", "cinematic", "bw"]) assert.ok(F.colorFilter(c).length > 5, c);
  assert.match(F.colorFilter("bw"), /hue=s=0/); assert.match(F.colorFilter("vintage"), /curves=preset=vintage/);
  assert.deepEqual(Object.keys(F.XFADE), ["fade", "slide", "zoom", "blur"]);
  assert.equal(F.xfadeName("slide"), "slideleft"); assert.equal(F.xfadeName("blur"), "hblur"); assert.equal(F.xfadeName("zoom"), "zoomin"); assert.equal(F.xfadeName("none"), null);
  const clips = [{ seconds: 2.5 }, { seconds: 4 }, { seconds: 3 }];
  const g = F.xfadeGraph(clips, "fade", 0.5);
  assert.match(g.graph, /\[0:v\]\[1:v\]xfade=transition=fade:duration=0\.5:offset=2\.000\[vx1\]/);
  assert.match(g.graph, /\[vx1\]\[2:v\]xfade=transition=fade:duration=0\.5:offset=5\.500\[vout\]/);
  assert.match(g.graph, /\[0:a\]atrim=0:2\.000.*\[1:a\]atrim=0:3\.500.*\[ac0\]\[ac1\]\[ac2\]concat=n=3:v=0:a=1\[aout\]/);
  assert.deepEqual(F.clipOffsets(clips, "fade", 0.5), { starts: [0, 2, 5.5], total: 8.5 });
  assert.deepEqual(F.clipOffsets(clips, "none"), { starts: [0, 2.5, 6.5], total: 9.5 });
  assert.throws(() => F.xfadeGraph(clips, "none"));
  const pos = { "top-left": "overlay=22:22", "top-right": "overlay=W-w-22:22", "bottom-left": "overlay=22:H-h-22", "bottom-right": "overlay=W-w-22:H-h-22" };
  for (const [c, want] of Object.entries(pos)) assert.ok(F.watermarkGraph({ w: 720, h: 1280, corner: c, opacity: 0.8 }).includes(want), c);
  assert.match(F.watermarkGraph({ w: 720, h: 1280, opacity: 3 }), /aa=1\.00/);
  const ja = R.joinArgs([{ file: "a.mp4", seconds: 3 }, { file: "b.mp4", seconds: 3 }], "slide", { vArgs: ["-c:v", "libx264"], aArgs: ["-c:a", "aac"] });
  assert.ok(ja.includes("a.mp4") && ja.join(" ").includes("slideleft"));
  assert.deepEqual(R.joinArgs([{ file: "a.mp4", seconds: 3 }, { file: "b.mp4", seconds: 3 }], "none").slice(0, 6), ["-y", "-f", "concat", "-safe", "0", "-i"]);
});

await test("captions: size, colour, position and word-pop (Nastaliq kept for Urdu)", () => {
  const base = buildAss({ w: 720, h: 1280, lines: [{ text: "Hi", start: 0, end: 1 }], duration: 1 });
  const big = buildAss({ w: 720, h: 1280, lines: [{ text: "Hi", start: 0, end: 1 }], duration: 1, cap: { size: "xl", color: "yellow", pos: "top" } });
  const sz = (a) => Number(a.match(/Style: EN,Andika,(\d+),/)[1]);
  assert.ok(sz(big) > sz(base) * 1.4, "xl bigger");
  assert.match(big, /Style: EN,Andika,\d+,&H0000FFFF,/); assert.match(big, /Style: EN,(?:[^,]*,){17}8,/, "top = alignment 8");
  assert.match(buildAss({ w: 720, h: 1280, cap: { pos: "middle" } }), /Style: UR,(?:[^,]*,){17}5,/);
  const pop = buildAss({ w: 720, h: 1280, lines: [{ text: "one two three", start: 0, end: 3 }, { text: "یہ اردو ہے", start: 3, end: 4 }], duration: 4, cap: { wordPop: true, color: "cyan" } });
  const ev = pop.split("\n").filter((l) => l.startsWith("Dialogue: 0"));
  assert.equal(ev.length, 4, "3 word events + 1 Urdu line");
  assert.match(ev[1], /one \{\\c&H00FFFF00&\\fscx118\\fscy118\\t\(0,120,\\fscx100\\fscy100\)\}two\{\\r\} three/);
  assert.match(ev[3], /,UR,,0,0,0,,\{\\fscx85\\fscy85\\t\(0,140,\\fscx100\\fscy100\)\}یہ اردو ہے/);
  assert.match(pop, /Style: UR,Noto Nastaliq Urdu/);
});

await test("voice changer: preset filter chains (with and without rubberband)", () => {
  assert.deepEqual(VFX.PRESETS, ["normal", "deep", "high", "child", "robot", "echo", "radio"]);
  assert.equal(VFX.voiceFilter("normal"), "");
  assert.match(VFX.voiceFilter("deep"), /asetrate=44100\*0\.8,aresample=44100,atempo=1\.2500/);
  assert.match(VFX.voiceFilter("deep", { rubberband: true }), /rubberband=pitch=0\.8/);
  assert.match(VFX.voiceFilter("high"), /asetrate=44100\*1\.3/);
  assert.match(VFX.voiceFilter("child"), /asetrate=44100\*1\.55.*highpass=f=180/);
  assert.match(VFX.voiceFilter("robot"), /afftfilt=real='hypot\(re,im\)\*sin\(0\)'/);
  assert.match(VFX.voiceFilter("echo"), /aecho=/);
  assert.match(VFX.voiceFilter("radio"), /highpass=f=300,lowpass=f=3400/);
  const va = VFX.voiceFxArgs("in.mp4", "out.mp4", "echo");
  assert.ok(va.includes("copy") && va.includes("-af"), "video: picture copied, audio processed");
  const aa = VFX.voiceFxArgs("in.wav", "out.mp3", "normal");
  assert.ok(aa.includes("libmp3lame") && aa[aa.indexOf("-af") + 1] === "anull");
  const ca = R.clipArgs({ input: "p.png", voice: "v.mp3", seconds: 3, filter: "[0:v]null[v]", out: "o.mp4", fps: 24, voiceFx: VFX.voiceFilter("radio"), voiceVolume: 1.5, logo: { file: "logo.png" } });
  const fc = ca[ca.indexOf("-filter_complex") + 1];
  assert.match(fc, /\[1:a\]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,highpass=f=300.*volume=1\.50,aresample/);
  assert.ok(ca.includes("logo.png") && ca[ca.indexOf("-framerate") + 1] === "24");
});

// ---------- dubbing logic (no Python) ----------
await test("dubbing: segment fitting - speed up, slow down, clamp 0.75..1.6, trim overflow", () => {
  const segs = [{ start: 0, end: 2 }, { start: 2.5, end: 4 }, { start: 5, end: 6 }, { start: 6.2, end: 8 }, { start: 9, end: 10 }];
  const p = D.fitPlan(segs, [3.0, 0.6, 3.0, 1.75, 0.95], 12);
  assert.equal(p[0].tempo, 1.5); near(p[0].out, 2, 0.01); assert.equal(p[0].trimmed, false); assert.equal(p[0].avail, 2.5);
  assert.equal(p[1].tempo, 0.75, "too short -> slowed down, but never below 0.75"); near(p[1].out, 0.8, 0.01);
  assert.equal(p[2].tempo, 1.6, "too long -> capped at 1.6"); assert.equal(p[2].trimmed, true, "still longer than the gap to the next line");
  assert.equal(p[3].tempo, 1, "within 10% -> natural speed"); 
  assert.equal(p[4].tempo, 1, "0.95 s in a 1 s slot stays natural"); assert.equal(p[4].avail, 3, "last line may use the time until the end");
  for (const x of p) assert.ok(x.tempo >= D.TEMPO_MIN && x.tempo <= D.TEMPO_MAX);
  const sa = D.segmentArgs("t.mp3", "s.wav", p[2], "aecho=0.8:0.8:40:0.3");
  assert.match(sa[sa.indexOf("-af") + 1], /^aecho=0\.8:0\.8:40:0\.3,atempo=1\.6,aresample=44100,.*apad,atrim=0:1\.200,afade=t=out/);
  assert.match(D.segmentArgs("t.mp3", "s.wav", p[3])[4], /^aresample=44100/);
  const duck = D.mixArgs({ video: "in.mp4", dub: "dub.wav", out: "o.mp4", mode: "duck" }).join(" ");
  assert.match(duck, /sidechaincompress/); assert.match(duck, /-c:v copy/);
  const rep = D.mixArgs({ video: "in.mp4", dub: "dub.wav", out: "o.mp4", mode: "replace", ass: "dub.ass", fontsdir: "f" }).join(" ");
  assert.ok(!rep.includes("sidechain") && rep.includes("ass=dub.ass:fontsdir=f") && rep.includes("libx264"));
  assert.ok(!D.mixArgs({ video: "a", dub: "b", out: "c", mode: "duck", hasAudio: false }).join(" ").includes("sidechain"), "no original audio -> replace");
});

await test("dubbing: approval gate on the dub script, translation with and without Groq", async () => {
  const id = D.newToolId();
  const d0 = D.saveDub({ id, input: "input.mp4", target: "ur", segments: [{ start: 0, end: 1, text: "Hi" }, { start: 1, end: 2, text: "Bye" }], approved: true });
  assert.equal(d0.approved, true);
  assert.equal(D.editDub(id, { segments: [{ translated: "سلام" }] }).approved, false, "edit removes approval");
  const ap = D.editDub(id, { segments: [{ translated: "سلام" }, {}], approve: true, mode: "replace", captions: true });
  assert.equal(ap.approved, true); assert.equal(ap.segments[0].translated, "سلام"); assert.equal(ap.segments[1].translated, "Bye"); assert.equal(ap.mode, "replace");
  assert.equal(D.normDub({ segments: [] , approved: true }).approved, false);
  assert.throws(() => D.toolsDir("../x"), /Bad tool id/);
  const none = await D.translateSegments([{ i: 0, text: "Hello" }], "ur", {});
  assert.equal(none.segments[0].translated, "Hello"); assert.match(none.note, /No Groq key/);
  let body;
  const fetchImpl = async (_u, o) => { body = JSON.parse(o.body); return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"items":[{"i":0,"t":"ہیلو"},{"i":1,"t":"خدا حافظ"}]}' } }] }) }; };
  const tr = await D.translateSegments([{ i: 0, text: "Hello" }, { i: 1, text: "Goodbye" }], "ur", { groqKey: "gsk_x" }, { fetchImpl });
  assert.equal(tr.via, "groq"); assert.equal(tr.segments[1].translated, "خدا حافظ"); assert.match(body.messages[1].content, /Urdu/);
  const bad = await D.translateSegments([{ i: 0, text: "Hello" }], "en", { groqKey: "gsk_x" }, { fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({ error: { message: "rate" } }) }) });
  assert.equal(bad.segments[0].translated, "Hello"); assert.match(bad.note, /Translation failed/);
});

// ---------- settings and per-project options ----------
await test("settings + projects: new options saved per project; options keep approval, script edits remove it", () => {
  const s = S.saveSettings({ res: "1440", whisperModel: "small", realesrganPath: "C:\\Tools\\esr", rvcEnabled: true, rvcCommand: "C:\\rvc\\go.bat", lipsyncEnabled: true });
  assert.equal(s.res, "1440"); assert.equal(s.whisperModel, "small"); assert.equal(s.rvcEnabled, true); assert.equal(s.lipsyncEnabled, false, "lip-sync stub can never be on");
  assert.equal(S.saveSettings({ res: "999" }).res, "1080");
  const doc = P.saveProject(normDoc({ title: "Opt", approved: true, scenes: [{ text: "a" }, { text: "b" }] }));
  const o = P.setOptions(doc.id, { res: "480", fps: 60, quality: "high", transition: "zoom", colorFilter: "cool", captionPos: "top", wordPop: true, voicePreset: "deep", aspect: "both", motions: { [doc.scenes[1].id]: "panright" } });
  assert.equal(o.approved, true, "render options keep approval");
  assert.deepEqual(o.aspects, ["9:16", "16:9"]); assert.equal(o.scenes[1].motion, "panright");
  const back = P.readProject(doc.id);
  for (const [k, v] of Object.entries({ res: "480", fps: 60, quality: "high", transition: "zoom", colorFilter: "cool", captionPos: "top", wordPop: true, voicePreset: "deep" })) assert.equal(back.options[k], v, k);
  assert.equal(P.editProject(doc.id, { title: "Changed" }).approved, false, "script edit removes approval");
  assert.equal(P.readProject(doc.id).options.res, "480", "options survive a script edit");
  assert.throws(() => P.saveLogo(doc.id, Buffer.from("ffd8ffe000", "hex")), /PNG/);
  S.saveSettings({ res: "1080", rvcEnabled: false, rvcCommand: "" });
});

await test("engines: lip-sync stub, RVC hook (off by default), Real-ESRGAN detection", async () => {
  assert.equal(LIP.LIPSYNC_AVAILABLE, false); await assert.rejects(LIP.lipsync(), /needs a GPU/);
  assert.equal(RVC.rvcReady({}), false); assert.equal(RVC.rvcReady({ rvcEnabled: true, rvcCommand: "/no/such/file" }), false);
  const inv = RVC.rvcInvocation("C:\\My Tools\\rvc.bat", "C:\\in file.wav", "C:\\out.wav", "win32");
  assert.deepEqual(inv.args.slice(0, 3), ["/d", "/s", "/c"]); assert.equal(inv.args[3], '""C:\\My Tools\\rvc.bat" "C:\\in file.wav" "C:\\out.wav""'); assert.equal(inv.opts.windowsVerbatimArguments, true);
  assert.deepEqual(RVC.rvcInvocation("/usr/bin/rvc", "a", "b", "linux").args, ["a", "b"]);
  await assert.rejects(RVC.rvcConvert("a", "b", {}), /RVC hook is off/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "esr-"));
  assert.equal(UP.findRealEsrgan("", dir), null);
  const exe = path.join(dir, process.platform === "win32" ? "realesrgan-ncnn-vulkan.exe" : "realesrgan-ncnn-vulkan"); fs.writeFileSync(exe, "x");
  assert.equal(UP.findRealEsrgan("", dir), exe); assert.equal(UP.findRealEsrgan(dir, ""), exe);
  const r = await UP.aiUpscale("pic.png", dir, { exe: null }); assert.equal(r.file, "pic.png"); assert.match(r.note, /not found/);
});

// ---------- UI text, icons, Windows files ----------
await test("i18n: every key exists in English and Roman Urdu; every UI key is defined; no emojis in the UI", () => {
  const ctx = { window: {} }; new Function("window", fs.readFileSync(path.join(APP, "public/i18n.js"), "utf8"))(ctx.window);
  const { en, ru } = ctx.window.I18N;
  assert.deepEqual(Object.keys(en).sort(), Object.keys(ru).sort());
  for (const k of Object.keys(en)) { assert.ok(String(en[k]).trim(), "en empty: " + k); assert.ok(String(ru[k]).trim(), "ru empty: " + k); }
  const app = fs.readFileSync(path.join(APP, "public/app.js"), "utf8"), html = fs.readFileSync(path.join(APP, "public/index.html"), "utf8");
  const used = new Set([...app.matchAll(/\bt\("([A-Za-z0-9]+)"\)/g)].map((m) => m[1]).concat([...html.matchAll(/data-tp?="([A-Za-z0-9]+)"/g)].map((m) => m[1])));
  const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
  const dyn = { q: O.QUALITY, st: O.IMAGE_STYLES, cam: O.CAMERA, shot: O.SHOTS, tr: O.TRANSITIONS, cf: O.COLOR_FILTERS, sz: O.CAPTION_SIZES, col: O.CAPTION_COLORS, pos: O.CAPTION_POS, vp: [...O.VOICE_PRESETS, "rvc"] };
  for (const [pre, list] of Object.entries(dyn)) for (const v of list) used.add(pre + cap(v));
  const missing = [...used].filter((k) => !(k in en));
  assert.deepEqual(missing, [], "keys used in the UI but not in i18n");
  assert.ok(used.size > 150, "UI keys counted: " + used.size);
  const emoji = /\p{Extended_Pictographic}/u;
  for (const f of ["app.js", "index.html", "i18n.js", "icons.js", "style.css"]) assert.ok(!emoji.test(fs.readFileSync(path.join(APP, "public", f), "utf8")), "emoji found in " + f);
  for (const ic of ["video", "mic", "subtitles", "sliders", "image", "wave", "file"]) assert.ok(new RegExp(`\\b${ic}:`).test(fs.readFileSync(path.join(APP, "public/icons.js"), "utf8")), "icon " + ic);
});

function checkBat(name) {
  const raw = fs.readFileSync(path.join(APP, name));
  const txt = raw.toString("latin1");
  assert.ok(/^@echo off\r\n/.test(txt), name + ": starts with @echo off + CRLF");
  assert.equal((txt.match(/(?<!\r)\n/g) || []).length, 0, name + ": every line must end with CRLF");
  assert.ok(!/[^\x09\x0a\x0d\x20-\x7e]/.test(txt), name + ": ASCII only");
  const lines = txt.split("\r\n");
  const labels = new Set(lines.map((l) => (l.match(/^:([A-Za-z0-9_]+)\s*$/) || [])[1]).filter(Boolean));
  for (const l of lines) {
    if (/^\s*(rem\b|::)/i.test(l)) continue;
    for (const m of l.matchAll(/\b(?:goto|call)\s+:([A-Za-z0-9_]+)/gi)) assert.ok(m[1].toLowerCase() === "eof" || labels.has(m[1]), `${name}: missing label :${m[1]}`);
    for (const m of l.matchAll(/\bgoto\s+([A-Za-z0-9_]+)/gi)) assert.ok(labels.has(m[1]), `${name}: missing label ${m[1]}`);
  }
  let depth = 0;
  for (const l of lines) {
    if (/^\s*(rem\b|::)/i.test(l) || /^\s*echo\b/i.test(l) && depth === 0) continue;
    const bare = l.replace(/"[^"]*"/g, '""').replace(/\^./g, "");
    for (const ch of bare) { if (ch === "(") depth++; if (ch === ")") depth--; assert.ok(depth >= 0, `${name}: unbalanced ) in: ${l}`); }
  }
  assert.equal(depth, 0, name + ": unbalanced parentheses");
  // inside a ( ... ) block an unescaped ) in echo text ends the block early: we avoid echo inside blocks with parens
  return { txt, lines };
}
await test("windows: .bat files are CRLF, ASCII, labels exist, blocks balanced, robust commands", () => {
  const ga = fs.readFileSync(path.join(APP, ".gitattributes"), "utf8"); assert.match(ga, /^\*\.bat text eol=crlf$/m);
  const inst = checkBat("INSTALL.bat"), start = checkBat("START.bat"), stop = checkBat("STOP.bat"), chk = checkBat("CHECK.bat");
  for (const b of [inst, start, chk]) { assert.match(b.txt, /cd \/d "%~dp0"/); }
  assert.match(inst.txt, /\r\npause\r\nexit \/b 0\r\n/, "INSTALL ends with pause");
  const exits = inst.lines.map((l, i) => [l, i]).filter(([l]) => /^exit \/b 1$/.test(l));
  for (const [, i] of exits) assert.equal(inst.lines[i - 1], "pause", "every error exit in INSTALL pauses first");
  assert.match(inst.txt, /python -m pip|%PY% -m pip/); assert.match(inst.txt, /py -3 -c/); assert.ok(!/^\s*(edge-tts|pip)\s/im.test(inst.txt), "no bare edge-tts / pip");
  assert.match(inst.txt, /faster-whisper/); assert.match(inst.txt, /npm install/); assert.ok(!/npm ci/.test(inst.txt));
  assert.match(inst.txt, /notextracted/); assert.match(inst.txt, /--ignore-scripts/); assert.match(inst.txt, /winget install -e --id Gyan\.FFmpeg/);
  assert.match(start.txt, /\/api\/health/); assert.match(start.txt, /msedge\.exe/); assert.match(start.txt, /start "" "%URL%"/, "browser fallback");
  assert.ok(!/timeout \/t/i.test(start.txt), "START avoids timeout (fails when input is redirected)");
  assert.match(stop.txt, /taskkill/);
  for (const item of ["node -v", "npm -v", "doctor.mjs ffmpeg", "import edge_tts", "import faster_whisper", "LISTENING", "[OK]", "[MISSING]"]) assert.ok(chk.txt.includes(item), "CHECK.bat checks " + item);
  assert.match(chk.txt, /\r\npause\r\n/);
  const sl = fs.readFileSync(path.join(APP, "start.js"), "utf8"); assert.match(sl, /server\.log/);
});

await test("dev tools: Cline / Kilo Code rules and DEV-SETUP exist with the project rules", () => {
  for (const f of [".clinerules", ".kilocode/rules/studio.md"]) {
    const t = fs.readFileSync(path.join(APP, f), "utf8");
    for (const w of ["Approval gate", "keys.json", "NO emojis", "ur-PK-UzmaNeural", "Nastaliq", "npm test", "never commit them"]) assert.ok(t.includes(w), `${f} mentions ${w}`);
  }
  const d = fs.readFileSync(path.join(APP, "DEV-SETUP.md"), "utf8");
  for (const w of ["Cline", "Kilo Code", "console.groq.com", "qwen2.5-coder:7b", "Roman Urdu", "approve"]) assert.ok(d.includes(w), "DEV-SETUP mentions " + w);
  assert.equal(JSON.parse(fs.readFileSync(path.join(APP, "package.json"), "utf8")).version, "1.2.0");
});

// ---------- REAL FFmpeg renders ----------
async function renderReal(options, aspect, scenes, title = "Test") {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "fvs r "));  // space in the path on purpose
  const dirs = { img: path.join(work, "img"), out: path.join(work, "out"), work: path.join(work, "work") };
  Object.values(dirs).forEach((d) => fs.mkdirSync(d, { recursive: true }));
  if (options.logo) mkLogo(path.join(dirs.img, options.logo));
  const doc = normDoc({ title, lang: "en", approved: true, options, scenes });
  const r = await renderAspect(doc, aspect, dirs, { imageSource: "placeholder" }, { speak: fakes.speak });
  return { r, file: path.join(dirs.out, r.file), info: ffprobeJson(path.join(dirs.out, r.file)), dirs };
}
await test("REAL render v1.2.0: tilt, rotate + dutch shot, shake, 2.5D depth, close-up static", async () => {
  const { r, info } = await renderReal({ res: "480", fps: 24, quality: "draft", transition: "none", titleCard: false, music: false, thumbnail: false }, "9:16",
    [{ text: "Tilt", motion: "tiltup", seconds: 2 }, { text: "Rotate", motion: "rotate", shot: "dutch", seconds: 2 }, { text: "Shake", motion: "shake", seconds: 2 }, { text: "Depth", motion: "depth", shot: "medium", seconds: 2 }, { text: "Close", motion: "static", shot: "closeup", seconds: 2 }]);
  const v = info.streams.find((x) => x.codec_type === "video");
  assert.equal(v.width, 480); assert.equal(v.height, 854);
  assert.deepEqual(r.scenes.map((x) => x.motion), ["tiltup", "rotate", "shake", "depth", "static"]);
  assert.deepEqual(r.scenes.map((x) => x.shot), ["auto", "dutch", "auto", "medium", "closeup"]);
  const sum = r.scenes.reduce((a, x) => a + x.seconds, 0);
  assert.ok(Math.abs(Number(info.format.duration) - sum) < 0.4, `duration ${info.format.duration} vs scenes ${sum}`);
  assert.match(fs.readFileSync(path.join(APP, "INSTALL.bat"), "latin1"), /start "" "%~dp0START\.bat"/, "INSTALL opens the studio at the end");
});

await test("render (real): 480p 9:16 + slide transition + warm look + logo + robot voice + word pop", async () => {
  const { r, info, dirs } = await renderReal({ res: "480", fps: 24, quality: "draft", transition: "slide", colorFilter: "warm", logo: "logo-t.png", logoCorner: "top-left", voicePreset: "robot", wordPop: true, music: true, titleCard: true },
    "9:16", [{ text: "First scene speaks here", motion: "zoomin" }, { text: "Second scene here", motion: "panleft" }]);
  const v = info.streams.find((s) => s.codec_type === "video"), a = info.streams.find((s) => s.codec_type === "audio");
  assert.equal(v.width, 480); assert.equal(v.height, 854); assert.equal(fps(v), 24); assert.ok(a, "audio");
  near(Number(info.format.duration), r.seconds, 0.25, "duration matches the timeline (title + 2 scenes - 2 x 0.5 s overlap)");
  assert.equal(r.transition, "slide"); assert.ok(r.thumb && fs.existsSync(path.join(dirs.out, r.thumb)));
  const srt = fs.readFileSync(path.join(dirs.out, r.srt), "utf8"); assert.match(srt, /First scene/);
  // the logo is really in the frame: top-left pixel area is yellow-ish
  const px = execFileSync(FF, ["-v", "error", "-ss", "3", "-i", path.join(dirs.out, r.file), "-frames:v", "1", "-vf", "crop=20:10:20:20,scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
  assert.ok(px[0] > 150 && px[1] > 150 && px[2] < 120, "logo colour at top-left: " + [...px]);
});
await test("render (real): 1080p 16:9", async () => {
  const { info } = await renderReal({ res: "1080", fps: 30, quality: "draft", transition: "none", titleCard: false, music: false }, "16:9", [{ text: "Full HD test", motion: "static" }]);
  const v = info.streams.find((s) => s.codec_type === "video");
  assert.equal(v.width, 1920); assert.equal(v.height, 1080); assert.equal(fps(v), 30);
});
await test("render (real): 1:1 with fade transition, cool look, captions at top", async () => {
  const { r, info } = await renderReal({ res: "720", fps: 30, quality: "draft", transition: "fade", colorFilter: "cool", captionPos: "top", titleCard: false, music: false }, "1:1", [{ text: "Square one" }, { text: "Square two" }, { text: "Square three" }]);
  const v = info.streams.find((s) => s.codec_type === "video");
  assert.equal(v.width, 720); assert.equal(v.height, 720);
  const sum = r.scenes.reduce((a, s) => a + s.seconds, 0);
  near(Number(info.format.duration), sum - 2 * 0.5, 0.2, "3 scenes with 2 fades");
});
await test("voice changer (real): every preset on a tone, and a video keeps its picture", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fvs vc "));
  const tone = mkTone(path.join(dir, "tone.mp3"), 2);
  for (const p of VFX.PRESETS) {
    const out = path.join(dir, `out-${p}.mp3`);
    const r = await VFX.applyVoiceFx(tone, out, p);
    const d = await (await import("../lib/ff.js")).probeDuration(out);
    assert.ok(d > 1.7 && d < 3.2, `${p} duration ${d}`); assert.equal(r.preset, p);
  }
  const vid = mkVideo(path.join(dir, "clip.mp4"), 2);
  await VFX.applyVoiceFx(vid, path.join(dir, "clip-deep.mp4"), "deep");
  const info = ffprobeJson(path.join(dir, "clip-deep.mp4"));
  assert.ok(info.streams.find((s) => s.codec_type === "video" && s.width === 640), "picture copied");
  assert.ok(info.streams.find((s) => s.codec_type === "audio"));
  await assert.rejects(VFX.applyVoiceFx(tone, path.join(dir, "x.mp3"), "alien"), /Unknown voice preset/);
});
await test("thumbnail (real): JPG with the frame size, title and logo", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fvs th "));
  const img = path.join(dir, "pic.png"); execFileSync(FF, ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=800x600", "-frames:v", "1", img]);
  const logo = mkLogo(path.join(dir, "logo-x.png"));
  const out = path.join(dir, "thumb.jpg");
  await R.makeThumbnail({ image: img, title: "My thumbnail", w: 1080, h: 1920, work: dir, out, color: "vintage", logo: { file: logo, corner: "bottom-right", opacity: 1 } });
  const info = ffprobeJson(out); assert.equal(info.streams[0].codec_name, "mjpeg"); assert.equal(info.streams[0].width, 1080); assert.equal(info.streams[0].height, 1920);
});
await test("dubbing (real FFmpeg, fake transcript + fake voice): duck mix, captions, .srt", async () => {
  const id = D.newToolId(); const dir = D.toolsDir(id);
  mkVideo(path.join(dir, "input.mp4"), 6);
  const d = await D.startDub({ id, input: "input.mp4", target: "ur" }, {}, { transcribe: fakes.transcribe });
  assert.equal(d.approved, false); assert.equal(d.segments.length, 3); assert.equal(d.sourceLang, "en");
  await assert.rejects(D.renderDub(id, {}, { speak: fakes.speak }), /Approve/);
  D.editDub(id, { segments: [{ translated: "خوبصورت ایسواتینی میں خوش آمدید" }, {}, {}], captions: true, mode: "duck", voicePreset: "deep", approve: true });
  const r = await D.renderDub(id, {}, { speak: fakes.speak });
  const info = ffprobeJson(path.join(dir, r.file));
  assert.ok(info.streams.find((s) => s.codec_type === "video" && s.width === 640) && info.streams.find((s) => s.codec_type === "audio"));
  near(Number(info.format.duration), 6, 0.3, "dub keeps the video length");
  assert.match(fs.readFileSync(path.join(dir, r.srt), "utf8"), /خوش آمدید/);
  assert.equal(r.plan.length, 3); assert.equal(D.readDub(id).output.file, r.file);
});
if (process.env.FVS_REAL_WHISPER === "1") {
  await test("dubbing (real): faster-whisper transcribes a short Edge TTS clip", async () => {
    const { edgeSpeak, edgeReady } = await import("../lib/voice.js");
    if (!(await D.whisperReady())) { console.log("       skipped: faster-whisper not installed"); return; }
    if (!(await edgeReady(true))) { console.log("       skipped: edge-tts not installed"); return; }
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fvs wh "));
    const speech = path.join(dir, "speech.mp3");
    await edgeSpeak("Hello friends, welcome to the mountains of Eswatini.", "en-US-AriaNeural", speech);
    const tr = await D.transcribe(speech, { model: "tiny" });
    console.log(`       whisper said (${tr.language}): ${tr.segments.map((s) => s.text).join(" ")}`);
    assert.equal(tr.language, "en"); assert.ok(tr.segments.length >= 1); assert.match(tr.segments.map((s) => s.text).join(" ").toLowerCase(), /welcome|friends|mountain/);
  });
}

// ---------- local server smoke ----------
await test("server: status, settings, script, approval gate, local-only", async () => {
  const { start } = await import("../server.js");
  const port = Number(process.env.FVS_PORT);
  const srv = await start(port);
  const base = `http://localhost:${port}`;
  try {
    const st = await (await fetch(base + "/api/status")).json();
    assert.equal(st.version, "1.2.0");
    assert.ok(!JSON.stringify(st).includes('"sec"') && !JSON.stringify(st).includes("gsk_"), "secret leaked");
    assert.equal(st.settings.youtubeClientSecret, "****sec");
    const page = await (await fetch(base + "/")).text();
    assert.match(page, /FAHEEM VIDEO STUDIO/);
    const r = await (await fetch(base + "/api/script", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "prompt", input: "Eswatini travel tips", lang: "en", aspects: ["16:9"] }) })).json();
    assert.ok(r.doc && r.doc.scenes.length);
    const rr = await fetch(base + "/api/render/" + r.doc.id, { method: "POST", body: "{}" });
    assert.equal(rr.status, 400, "render must be blocked until approved");
    const ap = await (await fetch(base + "/api/project/" + r.doc.id, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "Edited", scenes: r.doc.scenes, approve: true }) })).json();
    assert.equal(ap.doc.approved, true); assert.equal(ap.doc.title, "Edited");
    const ed = await (await fetch(base + "/api/project/" + r.doc.id, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "Edited again" }) })).json();
    assert.equal(ed.doc.approved, false, "any edit must remove approval");
    const pub = await fetch(base + "/api/publish/youtube", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ project: r.doc.id }) });
    assert.equal(pub.status, 400, "publish without a render must fail");
    const http = await import("http");
    const code = await new Promise((res, rej) => http.get({ host: "127.0.0.1", port, path: "/api/status", headers: { Host: "evil.example" } }, (r) => { r.resume(); res(r.statusCode); }).on("error", rej));
    assert.equal(code, 403, "non-local Host must be refused (DNS rebinding guard)");
  } finally { srv.close(); }
});

await test("server: every v1.1.0 endpoint (options, logo, render, upload, voice changer, dubbing)", async () => {
  const { start } = await import("../server.js");
  const port = Number(process.env.FVS_PORT) + 1;
  const srv = await start(port);
  const base = `http://localhost:${port}`;
  const post = async (p, b) => { const r = await fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }); return { status: r.status, j: await r.json() }; };
  const waitJob = async (id) => { let job; for (let i = 0; i < (Number(process.env.FVS_JOB_WAIT) || 600); i++) { ({ job } = await (await fetch(`${base}/api/job/${id}`)).json()); if (job.status !== "running") return job; await new Promise((r) => setTimeout(r, 250)); } throw new Error("job timeout: " + JSON.stringify(job)); };
  const upload = async (file, name) => { const r = await fetch(`${base}/api/upload?name=${encodeURIComponent(name)}`, { method: "POST", body: fs.readFileSync(file) }); return { status: r.status, j: await r.json() }; };
  try {
    S.saveSettings({ imageSource: "placeholder" });
    const h = await (await fetch(base + "/api/health")).json();
    assert.deepEqual(h, { ok: true, app: "faheem-video-studio", version: "1.2.0" });
    const st = await (await fetch(base + "/api/status")).json();
    assert.deepEqual(st.choices.resolutions, ["480", "720", "1080", "1440", "2160"]);
    assert.ok(st.choices.aspects.includes("21:9") && st.choices.aspects.includes("both"));
    for (const k of ["python", "whisper", "rubberband", "realesrgan", "lipsync", "rvc"]) assert.ok(k in st.tools, "status.tools." + k);
    assert.equal(st.tools.lipsync, false);
    // script with aspect + target length
    const sc = await post("/api/script", { mode: "prompt", input: "Eswatini mountains", lang: "en", aspect: "4:5", options: { targetLength: 15 } });
    assert.equal(sc.status, 200); assert.deepEqual(sc.j.doc.aspects, ["4:5"]); assert.equal(sc.j.doc.options.targetLength, 15);
    const id = sc.j.doc.id;
    // options do not need approval and keep it
    let r = await post(`/api/project/${id}/options`, { res: "480", fps: 24, quality: "draft", transition: "blur", colorFilter: "vintage", voicePreset: "radio", titleCard: false, aspect: "9:16" });
    assert.equal(r.status, 200); assert.equal(r.j.doc.options.res, "480"); assert.deepEqual(r.j.doc.aspects, ["9:16"]);
    assert.equal((await post(`/api/render/${id}`)).status, 400, "render still blocked before approval");
    r = await post(`/api/project/${id}`, { scenes: sc.j.doc.scenes.slice(0, 2), approve: true }); assert.equal(r.j.doc.approved, true);
    r = await post(`/api/project/${id}/options`, { captionColor: "yellow" }); assert.equal(r.j.doc.approved, true, "options keep approval");
    // logo
    const lp = mkLogo(path.join(process.env.FVS_HOME, "logo-up.png"));
    r = await post(`/api/project/${id}/logo`, { data: "data:image/png;base64," + fs.readFileSync(lp).toString("base64") });
    assert.equal(r.status, 200); assert.match(r.j.doc.options.logo, /^logo-.*\.png$/);
    assert.equal((await fetch(`${base}/media/${id}/img/${r.j.doc.options.logo}`)).status, 200);
    assert.equal((await post(`/api/project/${id}/logo`, { data: Buffer.from("ffd8ffe0aaaa", "hex").toString("base64") })).status, 400, "JPG logo refused");
    // render through the server (fake voice)
    const rj = await post(`/api/render/${id}`); assert.equal(rj.status, 200);
    const job = await waitJob(rj.j.job); assert.equal(job.status, "done", job.error);
    const rr = job.result.renders[0]; assert.equal(rr.w, 480); assert.equal(rr.h, 854); assert.equal(rr.fps, 24);
    assert.equal((await fetch(`${base}/media/${id}/out/${rr.file}`)).status, 200);
    const th = await fetch(`${base}/media/${id}/out/${rr.thumb}?download=1`); assert.equal(th.status, 200); assert.match(th.headers.get("content-disposition"), /attachment/);
    r = await post(`/api/project/${id}/logo`, { remove: true }); assert.equal(r.j.doc.options.logo, null);
    // upload + voice changer
    assert.equal((await upload(lp, "evil.exe")).status, 400);
    const tone = mkTone(path.join(process.env.FVS_HOME, "t.mp3"), 1.5);
    const up = await upload(tone, "my voice.mp3"); assert.equal(up.status, 200); assert.equal(up.j.video, false);
    assert.equal((await post("/api/voicefx", { id: up.j.id, preset: "alien" })).status, 400);
    assert.equal((await post("/api/voicefx", { id: up.j.id, preset: "rvc" })).status, 400, "RVC hook off by default");
    const vj = await post("/api/voicefx", { id: up.j.id, preset: "child" }); const vjob = await waitJob(vj.j.job);
    assert.equal(vjob.status, "done", vjob.error); assert.equal(vjob.result.file, "voice-child.mp3");
    const dl = await fetch(base + vjob.result.url + "?download=1"); assert.equal(dl.status, 200); assert.ok((await dl.arrayBuffer()).byteLength > 1000);
    assert.equal((await fetch(`${base}/tools-media/${up.j.id}/dub.json`)).status, 404);
    // dubbing (fake transcript + fake voice via FVS_TEST_FAKES)
    const vidf = mkVideo(path.join(process.env.FVS_HOME, "dubme.mp4"), 6);
    const vu = await upload(vidf, "dub me.mp4"); assert.equal(vu.j.video, true);
    const ds = await post("/api/dub/start", { id: vu.j.id, target: "ur" }); const djob = await waitJob(ds.j.job);
    assert.equal(djob.status, "done", djob.error); const dd = djob.result.doc; assert.equal(dd.segments.length, 3); assert.equal(dd.approved, false);
    assert.equal((await (await fetch(`${base}/api/dub/${dd.id}`)).json()).doc.id, dd.id);
    assert.equal((await post(`/api/dub/${dd.id}/render`)).status, 400, "dub render blocked before approval");
    r = await post(`/api/dub/${dd.id}`, { segments: [{ translated: "سلام" }, {}, {}], mode: "replace", captions: true, approve: true }); assert.equal(r.j.doc.approved, true);
    const dr = await post(`/api/dub/${dd.id}/render`); const drj = await waitJob(dr.j.job);
    assert.equal(drj.status, "done", drj.error);
    assert.equal((await fetch(`${base}/tools-media/${dd.id}/${drj.result.file}`)).status, 200);
    assert.match(await (await fetch(`${base}/tools-media/${dd.id}/${drj.result.srt}`)).text(), /سلام/);
    r = await post(`/api/dub/${dd.id}`, { mode: "duck" }); assert.equal(r.j.doc.approved, false, "dub edit removes approval");
    assert.equal((await post("/api/dub/start", { id: "../../x" })).status, 400);
  } finally { srv.close(); }
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
