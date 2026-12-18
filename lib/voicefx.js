// Voice changer with plain FFmpeg filters (CPU, offline, free). If this FFmpeg build has the "rubberband"
// filter (ffmpeg-static does), pitch is shifted with it (better quality, same speed); otherwise
// asetrate + aresample + atempo is used (always available).
// Works on a TTS voice inside a render, or on any uploaded audio/video file (Voice changer tab).
import { execFile } from "child_process";
import path from "path";
import { FF, ffmpeg } from "./ff.js";

export const PRESETS = ["normal", "deep", "high", "child", "robot", "echo", "radio"];
export const SR = 44100;

let rb = null;
export function hasRubberband() {
  if (rb !== null) return Promise.resolve(rb);
  return new Promise((res) => execFile(FF, ["-hide_banner", "-filters"], { timeout: 15000, windowsHide: true, maxBuffer: 8 << 20 }, (e, out) => { rb = !e && /\srubberband\s/.test(String(out)); res(rb); }));
}

// Pitch shift by factor k (0.5..2) keeping the speed.
export function pitchShift(k, rubberband) {
  if (rubberband) return `rubberband=pitch=${k}:transients=smooth`;
  const t = 1 / k; // atempo accepts 0.5..100 per instance
  return `asetrate=${SR}*${k},aresample=${SR},atempo=${t.toFixed(4)}`;
}

// Filter chain (comma list, no labels) for a preset. "" = unchanged.
export function voiceFilter(preset = "normal", { rubberband = false } = {}) {
  const pre = `aresample=${SR},aformat=sample_fmts=fltp:channel_layouts=stereo`;
  switch (preset) {
    case "deep": return `${pre},${pitchShift(0.8, rubberband)},bass=g=3:f=120`;
    case "high": return `${pre},${pitchShift(1.3, rubberband)}`;
    case "child": return `${pre},${pitchShift(1.55, rubberband)},highpass=f=180`;
    case "robot": return `${pre},afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=512:overlap=0.75,aecho=0.8:0.6:12:0.4`;
    case "echo": return `${pre},aecho=0.8:0.85:60|180|320:0.45|0.3|0.15`;
    case "radio": return `${pre},highpass=f=300,lowpass=f=3400,acompressor=threshold=0.1:ratio=6:attack=5:release=60,volume=1.5`;
    default: return "";
  }
}

const VIDEO_EXT = /\.(mp4|mov|mkv|webm|avi|m4v)$/i;
export const isVideo = (f) => VIDEO_EXT.test(String(f));

// FFmpeg arguments to apply a preset to a file. Video: picture copied, audio processed.
export function voiceFxArgs(input, output, preset, { rubberband = false } = {}) {
  const af = voiceFilter(preset, { rubberband }) || "anull";
  if (isVideo(input) && isVideo(output)) return ["-y", "-i", input, "-map", "0:v:0?", "-map", "0:a:0", "-c:v", "copy", "-af", af, "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", output];
  return ["-y", "-i", input, "-vn", "-af", af, "-c:a", "libmp3lame", "-b:a", "160k", output];
}

export async function applyVoiceFx(input, output, preset = "normal") {
  if (!PRESETS.includes(preset)) throw Object.assign(new Error("Unknown voice preset"), { statusCode: 400 });
  const rubberband = await hasRubberband();
  await ffmpeg(voiceFxArgs(input, output, preset, { rubberband }), { cwd: path.dirname(output) });
  return { file: output, preset, rubberband };
}
