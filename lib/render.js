// Render: approved scenes -> MP4 (H.264/AAC on the CPU). Each scene = picture + camera motion + colour look + voice
// (optional voice changer) + burned captions + optional logo, in one encode; optional title card; scenes joined with
// a hard cut (stream copy) or an xfade transition (one more encode); background music ducked under the voice
// (sidechain); auto thumbnail JPG. Writes out/<9x16|16x9|1x1|4x5|21x9>.mp4, .srt and -thumb.jpg.
// Adapted from Faheem AI Dashboard v3.68.0 (lib/video-studio/render.js), extended in v1.1.0.
import fs from "fs";
import path from "path";
import { ffmpeg, ffReady, probeSize, FF_HINT } from "./ff.js";
import { buildAss, buildSrt, chunkCaption, timeChunks, fontsDir, URDU, centerTitle } from "./captions.js";
import { pickMotion, imageFilter, filterDir, fitMode } from "./motion.js";
import { sceneImage } from "./images.js";
import { sceneVoice, sceneLength, LEAD } from "./voice.js";
import { spokenText } from "./script.js";
import { ASSETS } from "./paths.js";
import { normOptions, dims, aspectTag as tagOf, videoArgs, audioArgs } from "./options.js";
import { xfadeGraph, xfadeName, clipOffsets, TRANSITION_SEC, watermarkGraph, colorFilter } from "./filters.js";
import { voiceFilter, hasRubberband } from "./voicefx.js";

const r2 = (n) => Math.round(n * 100) / 100;
export const aspectTag = tagOf;
export const musicFile = () => { const f = path.join(ASSETS, "music-loop.mp3"); return fs.existsSync(f) ? f : null; };

export function musicMixArgs(videoIn, music, out, volume = 0.18, aArgs = audioArgs()) {
  return ["-y", "-i", videoIn, "-stream_loop", "-1", "-i", music, "-filter_complex",
    `[0:a]asplit=2[vo][sc];[1:a]aresample=44100,aformat=channel_layouts=stereo,volume=${volume}[m];[m][sc]sidechaincompress=threshold=0.02:ratio=10:attack=15:release=450[duck];[vo][duck]amix=inputs=2:duration=first:normalize=0[a]`,
    "-map", "0:v", "-map", "[a]", "-c:v", "copy", ...aArgs, "-shortest", "-movflags", "+faststart", out];
}

// One scene clip. voiceFx = filter chain from voicefx.js ("" = none); voiceVolume 0..2; logo = { file } or null.
export function clipArgs({ input, voice, seconds, filter, out, fps = 30, vArgs, aArgs, voiceFx = "", voiceVolume = 1, logo = null }) {
  const a = ["-y", "-loop", "1", "-framerate", String(fps), "-t", seconds.toFixed(3), "-i", input];
  if (voice) a.push("-i", voice); else a.push("-f", "lavfi", "-t", seconds.toFixed(3), "-i", "anullsrc=r=44100:cl=stereo");
  if (logo) a.push("-i", logo.file);
  const ms = Math.round(LEAD * 1000);
  const fx = voiceFx ? voiceFx + "," : "";
  const vol = Number(voiceVolume) !== 1 ? `volume=${Number(voiceVolume).toFixed(2)},` : "";
  const af = voice ? `[1:a]${fx}${vol}aresample=44100,aformat=channel_layouts=stereo,adelay=${ms}|${ms},apad,atrim=0:${seconds.toFixed(3)}[a]` : `[1:a]atrim=0:${seconds.toFixed(3)}[a]`;
  a.push("-filter_complex", `${filter};${af}`, "-map", "[v]", "-map", "[a]", ...(vArgs || videoArgs({ w: 1280, h: 720, fps })), ...(aArgs || audioArgs()), "-t", seconds.toFixed(3), out);
  return a;
}

// Join clips: hard cut = concat demuxer (no re-encode); otherwise xfade + acrossfade (re-encode).
export function joinArgs(clips, transition, { vArgs, aArgs, out = "joined.mp4" } = {}) {
  if (!xfadeName(transition) || clips.length < 2) return ["-y", "-f", "concat", "-safe", "0", "-i", "list.txt", "-c", "copy", out];
  const g = xfadeGraph(clips, transition, TRANSITION_SEC);
  const a = ["-y"];
  for (const c of clips) a.push("-i", c.file);
  a.push("-filter_complex", g.graph, "-map", g.v, "-map", g.a, ...vArgs, ...aArgs, out);
  return a;
}

async function titleCard(work, title, w, h, o, vArgs, aArgs, logo) {
  const secs = 2.5;
  fs.writeFileSync(path.join(work, "title.ass"), centerTitle(buildAss({ w, h, title, duration: secs })));
  const inputs = ["-f", "lavfi", "-t", String(secs), "-i", `gradients=s=${w}x${h}:c0=0x111827:c1=0x1F3A5F:x0=0:y0=0:x1=${w}:y1=${h}:d=${secs}:r=${o.fps}`, "-f", "lavfi", "-t", String(secs), "-i", "anullsrc=r=44100:cl=stereo"];
  let graph = `[0:v]format=yuv420p,ass=title.ass:fontsdir=${filterDir(work, fontsDir())}`;
  if (logo) { inputs.push("-i", logo.file); graph += "[vw];" + watermarkGraph({ inLabel: "[vw]", logoIdx: 2, w, h, corner: logo.corner, opacity: logo.opacity, outLabel: "[v]" }); }
  else graph += "[v]";
  await ffmpeg(["-y", ...inputs, "-filter_complex", graph, "-map", "[v]", "-map", "1:a", ...vArgs, ...aArgs, "-t", String(secs), "title.mp4"], { cwd: work });
  return { file: "title.mp4", seconds: secs };
}

// Thumbnail JPG: the first scene's picture framed like the video (same crop, colour look and logo), a dark band
// and the title in big letters at the top. No captions on it.
export function thumbArgs({ image, w, h, assName, fontsdir, color = "none", logo = null, out }) {
  const cf = colorFilter(color);
  let g = `[0:v]scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h},setsar=1${cf ? "," + cf : ""},drawbox=x=0:y=0:w=iw:h=ih*0.34:color=black@0.45:t=fill,ass=${assName}:fontsdir=${fontsdir}`;
  const a = ["-y", "-i", image];
  if (logo) { a.push("-i", logo.file); g += "[vw];" + watermarkGraph({ inLabel: "[vw]", logoIdx: 1, w, h, corner: logo.corner, opacity: logo.opacity, outLabel: "[v]" }); }
  else g += "[v]";
  a.push("-filter_complex", g, "-map", "[v]", "-frames:v", "1", "-q:v", "3", out);
  return a;
}
export async function makeThumbnail({ image, title, w, h, work, out, color, logo }) {
  fs.writeFileSync(path.join(work, "thumb.ass"), buildAss({ w, h, title: String(title || "").slice(0, 60), duration: 1, still: true }));
  await ffmpeg(thumbArgs({ image: path.resolve(image), w, h, assName: "thumb.ass", fontsdir: filterDir(work, fontsDir()), color, logo, out: path.resolve(out) }), { cwd: work });
  return out;
}

// doc = approved project; dirs = { img, out, work }; settings = app settings + project options merged.
// Returns { file, srt, thumb, seconds, bytes, w, h, fps, notes, ... }
export async function renderAspect(doc, aspect, dirs, settings = {}, deps = {}) {
  const progress = deps.progress || (() => {});
  if (!(await ffReady())) throw Object.assign(new Error(FF_HINT), { code: "ffmpeg-missing" });
  if (!doc.scenes.length) throw new Error("No scenes to render.");
  const o = normOptions({ ...settings, ...(doc.options || {}) });
  const { w, h } = dims(aspect, o.res);
  const vArgs = videoArgs({ w, h, fps: o.fps, quality: o.quality }), aArgs = audioArgs(o.quality);
  const work = path.join(dirs.work, `r-${aspectTag(aspect)}-${Date.now().toString(36)}`);
  fs.mkdirSync(work, { recursive: true });
  const fd = filterDir(work, fontsDir());
  const notes = [], clips = [];
  const cut = !xfadeName(o.transition);
  const voiceFx = o.voicePreset !== "normal" ? voiceFilter(o.voicePreset, { rubberband: await hasRubberband() }) : "";
  let logo = null;
  if (o.logo) {
    const lf = path.join(dirs.img, o.logo);
    if (fs.existsSync(lf)) logo = { file: lf, idx: 2, corner: o.logoCorner, opacity: o.logoOpacity };
    else notes.push("Logo file not found; rendered without logo.");
  }
  if (o.titleCard && doc.title) { progress({ step: "title", pct: 2 }); clips.push(await titleCard(work, doc.title.slice(0, 60), w, h, o, vArgs, aArgs, logo)); }
  const n = doc.scenes.length;
  const sceneCaps = [];
  let thumbImage = null;
  for (let i = 0; i < n; i++) {
    const sc = doc.scenes[i];
    progress({ step: "image", scene: i + 1, n, pct: Math.round((i / n) * 88) + 3 });
    const img = await sceneImage({ scene: sc, i, aspect, imgDir: dirs.img, workDir: work }, { ...settings, ...o }, deps);
    if (img.note) notes.push(`Scene ${i + 1} picture: ${img.note} -> ${img.via}`);
    if (!thumbImage) thumbImage = img.file;
    progress({ step: "voice", scene: i + 1, n, pct: Math.round(((i + 0.3) / n) * 88) + 3 });
    const v = await sceneVoice(sc, doc, settings, deps);
    if (v.note) notes.push(v.note);
    const L = sceneLength(sc, v.seconds);
    const cap = spokenText(sc);
    const lines = cap ? timeChunks(chunkCaption(cap, w > h ? 44 : 24), v.seconds > 0 ? LEAD : 0.2, v.seconds > 0 ? LEAD + v.seconds : L - 0.3) : [];
    sceneCaps.push(lines);
    const ass = `s${i + 1}.ass`;
    fs.writeFileSync(path.join(work, ass), buildAss({ w, h, lines: o.captions ? lines : [], duration: L, cap: { size: o.captionSize, color: o.captionColor, pos: o.captionPos, wordPop: o.wordPop } }));
    progress({ step: "encode", scene: i + 1, n, pct: Math.round(((i + 0.6) / n) * 88) + 3 });
    const motion = pickMotion(sc, i);
    const size = await probeSize(img.file);
    const first = clips.length === 0, last = i === n - 1;
    const filter = imageFilter({ w, h, seconds: L, motion, shot: sc.shot, fit: size ? fitMode(size.w, size.h, w, h) : "cover", ass, fontsdir: fd, fps: o.fps, color: o.colorFilter, upscale: o.upscale, logo, fadeIn: first ? 0.35 : 0, fadeOut: last && cut ? 0.35 : 0 });
    const out = `s${i + 1}.mp4`;
    await ffmpeg(clipArgs({ input: img.file, voice: v.file, seconds: L, filter, out, fps: o.fps, vArgs, aArgs, voiceFx, voiceVolume: o.voiceVolume, logo }), { cwd: work });
    clips.push({ file: out, seconds: L, scene: i + 1, picture: img.via, voice: v.voice, motion, shot: sc.shot || "auto" });
  }
  // caption cues on the final timeline (transitions overlap clips by TRANSITION_SEC)
  const { starts, total } = clipOffsets(clips, o.transition);
  const cues = [];
  clips.forEach((c, k) => { if (c.scene) for (const l of sceneCaps[c.scene - 1]) cues.push({ text: l.text, start: starts[k] + l.start, end: starts[k] + l.end }); });
  progress({ step: cut ? "join" : "transitions", pct: 92 });
  fs.writeFileSync(path.join(work, "list.txt"), clips.map((c) => `file '${c.file}'`).join("\n") + "\n");
  await ffmpeg(joinArgs(clips, o.transition, { vArgs, aArgs }), { cwd: work });
  const music = o.music ? musicFile() : null;
  if (music) { progress({ step: "music", pct: 96 }); await ffmpeg(musicMixArgs("joined.mp4", music, "final.mp4", o.musicVolume, aArgs), { cwd: work }); }
  else await ffmpeg(["-y", "-i", "joined.mp4", "-c", "copy", "-movflags", "+faststart", "final.mp4"], { cwd: work });
  const tag = aspectTag(aspect);
  const file = path.join(dirs.out, `${tag}.mp4`);
  fs.copyFileSync(path.join(work, "final.mp4"), file);
  let srt = null;
  if (cues.length) { srt = path.join(dirs.out, `${tag}.srt`); fs.writeFileSync(srt, buildSrt(cues), "utf8"); }
  let thumb = null;
  if (o.thumbnail) {
    progress({ step: "thumbnail", pct: 98 });
    try { thumb = await makeThumbnail({ image: thumbImage, title: doc.title, w, h, work, color: o.colorFilter, logo, out: path.join(dirs.out, `${tag}-thumb.jpg`) }); }
    catch (e) { notes.push("Thumbnail failed: " + String(e.message).slice(0, 120)); }
  }
  if (!deps.keepWork) { try { fs.rmSync(work, { recursive: true, force: true }); } catch {} }
  progress({ step: "done", pct: 100 });
  return {
    aspect, file: path.basename(file), srt: srt ? path.basename(srt) : null, thumb: thumb ? path.basename(thumb) : null,
    seconds: r2(total), bytes: fs.statSync(file).size, w, h, fps: o.fps, res: o.res, quality: o.quality, transition: o.transition,
    at: new Date().toISOString(), urdu: URDU.test(cues.map((c) => c.text).join(" ")),
    scenes: clips.filter((c) => c.scene).map((c) => ({ n: c.scene, seconds: r2(c.seconds), picture: c.picture, voice: c.voice || "none", motion: c.motion, shot: c.shot })), notes,
  };
}
