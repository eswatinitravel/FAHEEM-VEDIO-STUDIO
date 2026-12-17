// node test/run.js  - small test suite (no network needed). Uses a temp data folder.
// Set FVS_REAL_TTS=1 to also call the real Edge TTS (needs Python + edge-tts + internet).
import assert from "assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";

process.env.FVS_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "fvs-test-"));
process.env.FVS_PORT = String(48000 + Math.floor(Math.random() * 1000));

const { parseScriptJson, writeScript, normDoc, splitScript } = await import("../lib/script.js");
const { chunkCaption, timeChunks, buildAss, buildSrt, fontsReady } = await import("../lib/captions.js");
const S = await import("../lib/settings.js");
const yt = await import("../lib/publish/youtube.js");
const tt = await import("../lib/publish/tiktok.js");
const { renderAspect } = await import("../lib/render.js");
const { FF, FFPROBE, ffReady } = await import("../lib/ff.js");
const { cogvideoxClip, COGVIDEOX_AVAILABLE } = await import("../lib/engines/cogvideox.js");
const { addLog, readLog } = await import("../lib/uploadlog.js");

let pass = 0, fail = 0;
async function test(name, fn) {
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
  assert.equal(raw.cogvideoEnabled, false, "AI clip engine must stay off in v1");
  assert.equal(raw.musicVolume, 1);
  S.saveSettings({ groqKey: "", imageSource: "pollinations" });
  assert.equal(S.readSettings().groqKey, "gsk_ABCDEF123456");
  assert.equal(S.publicSettings().groqKey, "****3456");
  S.saveSettings({}, ["groqKey"]);
  assert.equal(S.readSettings().groqKey, "");
});
await test("settings: keys file is outside the app folder (never committed)", () => {
  const app = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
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
  const doc = normDoc({ title: "Test", lang: "ur", approved: true, scenes: [{ text: "السلام علیکم، یہ ایک ٹیسٹ ویڈیو ہے", visual: "test card", seconds: 5 }] });
  const r = await renderAspect(doc, "9:16", dirs, { imageSource: "placeholder", music: true, musicVolume: 0.2, titleCard: false, res: "720", voiceUr: "ur-PK-UzmaNeural" }, { speak, keepWork: false });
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

// ---------- local server smoke ----------
await test("server: status, settings, script, approval gate, local-only", async () => {
  const { start } = await import("../server.js");
  const port = Number(process.env.FVS_PORT);
  const srv = await start(port);
  const base = `http://localhost:${port}`;
  try {
    const st = await (await fetch(base + "/api/status")).json();
    assert.equal(st.version, "1.0.0");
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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
