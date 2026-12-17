// Render: approved scenes -> MP4 (H.264/AAC, CPU "veryfast"). Each scene = picture + Ken Burns motion + voice +
// burned captions in one encode; optional title card; concat (stream copy); background music ducked under the
// voice (sidechain). Writes out/<9x16|16x9>.mp4 and .srt. Adapted from Faheem AI Dashboard v3.68.0
// (lib/video-studio/render.js).
import fs from "fs";
import path from "path";
import { ffmpeg, ffReady, probeSize, FF_HINT, CPU_PRESET, AAC } from "./ff.js";
import { buildAss, buildSrt, chunkCaption, timeChunks, fontsDir, URDU, centerTitle } from "./captions.js";
import { dims, pickMotion, imageFilter, filterDir, fitMode, FPS } from "./motion.js";
import { sceneImage } from "./images.js";
import { sceneVoice, sceneLength, LEAD } from "./voice.js";
import { spokenText } from "./script.js";
import { ASSETS } from "./paths.js";

const r2 = (n) => Math.round(n * 100) / 100;
export const aspectTag = (a) => (a === "16:9" ? "16x9" : "9x16");
export const musicFile = () => { const f = path.join(ASSETS, "music-loop.mp3"); return fs.existsSync(f) ? f : null; };

export function musicMixArgs(videoIn, music, out, volume = 0.18) {
  return ["-y", "-i", videoIn, "-stream_loop", "-1", "-i", music, "-filter_complex",
    `[0:a]asplit=2[vo][sc];[1:a]aresample=44100,aformat=channel_layouts=stereo,volume=${volume}[m];[m][sc]sidechaincompress=threshold=0.02:ratio=10:attack=15:release=450[duck];[vo][duck]amix=inputs=2:duration=first:normalize=0[a]`,
    "-map", "0:v", "-map", "[a]", "-c:v", "copy", ...AAC, "-shortest", "-movflags", "+faststart", out];
}

export function clipArgs({ input, still, voice, seconds, filter, out }) {
  const a = ["-y"];
  if (still) a.push("-loop", "1", "-framerate", String(FPS), "-t", seconds.toFixed(3), "-i", input);
  else a.push("-loop", "1", "-framerate", String(FPS), "-i", input);
  if (voice) a.push("-i", voice); else a.push("-f", "lavfi", "-t", seconds.toFixed(3), "-i", "anullsrc=r=44100:cl=stereo");
  const ms = Math.round(LEAD * 1000);
  const af = voice ? `[1:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${ms}|${ms},apad,atrim=0:${seconds.toFixed(3)}[a]` : `[1:a]atrim=0:${seconds.toFixed(3)}[a]`;
  a.push("-filter_complex", `${filter};${af}`, "-map", "[v]", "-map", "[a]", ...CPU_PRESET, ...AAC, "-t", seconds.toFixed(3), out);
  return a;
}

async function titleCard(work, title, w, h) {
  const secs = 2.5;
  fs.writeFileSync(path.join(work, "title.ass"), centerTitle(buildAss({ w, h, title, duration: secs })));
  await ffmpeg(["-y", "-f", "lavfi", "-t", String(secs), "-i", `gradients=s=${w}x${h}:c0=0x111827:c1=0x1F3A5F:x0=0:y0=0:x1=${w}:y1=${h}:d=${secs}:r=${FPS}`,
    "-f", "lavfi", "-t", String(secs), "-i", "anullsrc=r=44100:cl=stereo",
    "-filter_complex", `[0:v]format=yuv420p,ass=title.ass:fontsdir=${filterDir(work, fontsDir())}[v]`, "-map", "[v]", "-map", "1:a", ...CPU_PRESET, ...AAC, "-t", String(secs), "title.mp4"], { cwd: work });
  return { file: "title.mp4", seconds: secs };
}

// doc = approved project; dirs = { img, out, work }; returns { file, srt, seconds, bytes, notes }
export async function renderAspect(doc, aspect, dirs, settings = {}, deps = {}) {
  const progress = deps.progress || (() => {});
  if (!(await ffReady())) throw Object.assign(new Error(FF_HINT), { code: "ffmpeg-missing" });
  if (!doc.scenes.length) throw new Error("No scenes to render.");
  const { w, h } = dims(aspect, settings.res || "720");
  const work = path.join(dirs.work, `r-${aspectTag(aspect)}-${Date.now().toString(36)}`);
  fs.mkdirSync(work, { recursive: true });
  const fd = filterDir(work, fontsDir());
  const notes = [], clips = [], cues = [];
  let t = 0;
  if (settings.titleCard !== false && doc.title) { progress({ step: "title", pct: 2 }); clips.push(await titleCard(work, doc.title.slice(0, 60), w, h)); t += clips[0].seconds; }
  const n = doc.scenes.length;
  for (let i = 0; i < n; i++) {
    const sc = doc.scenes[i];
    progress({ step: "image", scene: i + 1, n, pct: Math.round((i / n) * 90) + 3 });
    const img = await sceneImage({ scene: sc, i, aspect, imgDir: dirs.img, workDir: work }, settings, deps);
    if (img.note) notes.push(`Scene ${i + 1} picture: ${img.note} -> ${img.via}`);
    progress({ step: "voice", scene: i + 1, n, pct: Math.round(((i + 0.3) / n) * 90) + 3 });
    const v = await sceneVoice(sc, doc, settings, deps);
    if (v.note) notes.push(v.note);
    const L = sceneLength(sc, v.seconds);
    const cap = spokenText(sc);
    const lines = cap ? timeChunks(chunkCaption(cap, w > h ? 44 : 24), v.seconds > 0 ? LEAD : 0.2, v.seconds > 0 ? LEAD + v.seconds : L - 0.3) : [];
    for (const l of lines) cues.push({ text: l.text, start: t + l.start, end: t + l.end });
    const ass = `s${i + 1}.ass`;
    fs.writeFileSync(path.join(work, ass), buildAss({ w, h, lines, duration: L }));
    progress({ step: "encode", scene: i + 1, n, pct: Math.round(((i + 0.6) / n) * 90) + 3 });
    const motion = pickMotion(sc, i);
    const size = await probeSize(img.file);
    const out = `s${i + 1}.mp4`;
    await ffmpeg(clipArgs({ input: img.file, still: true, voice: v.file, seconds: L, filter: imageFilter({ w, h, seconds: L, motion, fit: size ? fitMode(size.w, size.h, w, h) : "cover", ass, fontsdir: fd }), out }), { cwd: work });
    clips.push({ file: out, seconds: L, scene: i + 1, picture: img.via, voice: v.voice });
    t += L;
  }
  progress({ step: "join", pct: 94 });
  fs.writeFileSync(path.join(work, "list.txt"), clips.map((c) => `file '${c.file}'`).join("\n") + "\n");
  await ffmpeg(["-y", "-f", "concat", "-safe", "0", "-i", "list.txt", "-c", "copy", "joined.mp4"], { cwd: work });
  const music = settings.music !== false ? musicFile() : null;
  if (music) { progress({ step: "music", pct: 97 }); await ffmpeg(musicMixArgs("joined.mp4", music, "final.mp4", settings.musicVolume ?? 0.18), { cwd: work }); }
  else await ffmpeg(["-y", "-i", "joined.mp4", "-c", "copy", "-movflags", "+faststart", "final.mp4"], { cwd: work });
  const tag = aspectTag(aspect);
  const file = path.join(dirs.out, `${tag}.mp4`);
  fs.copyFileSync(path.join(work, "final.mp4"), file);
  let srt = null;
  if (cues.length) { srt = path.join(dirs.out, `${tag}.srt`); fs.writeFileSync(srt, buildSrt(cues), "utf8"); }
  if (!deps.keepWork) { try { fs.rmSync(work, { recursive: true, force: true }); } catch {} }
  progress({ step: "done", pct: 100 });
  return { aspect, file: path.basename(file), srt: srt ? path.basename(srt) : null, seconds: r2(t), bytes: fs.statSync(file).size, at: new Date().toISOString(), urdu: URDU.test(cues.map((c) => c.text).join(" ")), scenes: clips.filter((c) => c.scene).map((c) => ({ n: c.scene, seconds: r2(c.seconds), picture: c.picture, voice: c.voice || "none" })), notes };
}
