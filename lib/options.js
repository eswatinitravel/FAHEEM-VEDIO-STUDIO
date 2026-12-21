// Render options (saved per project in project.json -> options). Pure functions: easy to test, no FFmpeg calls.
//
// Resolution rule (v1.1.0): the resolution number is the SHORTER side of the frame.
//   1080p 9:16 = 1080 x 1920,  1080p 16:9 = 1920 x 1080,  1080p 1:1 = 1080 x 1080,
//   1080p 4:5 = 1080 x 1350,   1080p 21:9 = 2520 x 1080.  Width and height are always even (H.264 needs it).

export const RESOLUTIONS = ["480", "720", "1080", "1440", "2160"];
export const RES_LABEL = { 480: "480p", 720: "720p", 1080: "1080p (Full HD)", 1440: "1440p (2K)", 2160: "2160p (4K)" };
export const SLOW_RES = ["1440", "2160"]; // show "slow on CPU" warning
export const ASPECTS = ["9:16", "16:9", "1:1", "4:5", "21:9"];
export const ASPECT_CHOICES = [...ASPECTS, "both"]; // "both" = 9:16 + 16:9
export const FPS_LIST = [24, 30, 60];
export const QUALITY = ["draft", "standard", "high"];
export const IMAGE_STYLES = ["realistic", "cinematic", "anime", "cartoon", "3d", "watercolor"];
export const CAMERA = ["auto", "zoomin", "zoomout", "panleft", "panright", "tiltup", "tiltdown", "pushin", "pullback", "rotate", "shake", "parallax", "depth", "static"];
// v1.2.0: shot angle per scene. Goes into the picture prompt (AI pictures) and sets the framing (crop) on the photo.
export const SHOTS = ["auto", "wide", "medium", "closeup", "extremecloseup", "lowangle", "highangle", "overhead", "dutch"];
export const SHOT_PROMPTS = {
  wide: "wide establishing shot, full scene visible",
  medium: "medium shot, waist-up framing",
  closeup: "close-up shot, subject fills the frame",
  extremecloseup: "extreme close-up, macro detail",
  lowangle: "low angle shot looking up at the subject, heroic perspective",
  highangle: "high angle shot looking down at the subject",
  overhead: "top-down overhead shot, bird's-eye view",
  dutch: "dutch angle, tilted camera, dynamic composition",
};
// Framing zoom on the picture for each shot (1 = whole picture). Dutch also tilts the frame a little.
export const SHOT_ZOOM = { auto: 1, wide: 1, medium: 1.12, closeup: 1.3, extremecloseup: 1.6, lowangle: 1.08, highangle: 1.08, overhead: 1, dutch: 1.2 };
export const shotOf = (s) => (SHOTS.includes(s) ? s : "auto");
export const TRANSITIONS = ["none", "fade", "slide", "zoom", "blur"];
export const COLOR_FILTERS = ["none", "warm", "cool", "vintage", "cinematic", "bw"];
export const CAPTION_SIZES = ["small", "medium", "large", "xl"];
export const CAPTION_COLORS = ["white", "yellow", "cyan", "green", "pink", "orange"];
export const CAPTION_POS = ["top", "middle", "bottom"];
export const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"];
export const TARGET_LENGTHS = [15, 30, 60, 180];
export const VOICE_PRESETS = ["normal", "deep", "high", "child", "robot", "echo", "radio"];

export const DEFAULT_OPTIONS = {
  res: "1080",
  fps: 30,
  quality: "standard",
  imageStyle: "cinematic",
  upscale: true, // ffmpeg lanczos + light sharpen (always works)
  aiUpscale: false, // Real-ESRGAN ncnn, only if the program is found
  transition: "fade",
  colorFilter: "none",
  captions: true,
  captionSize: "medium",
  captionColor: "white",
  captionPos: "bottom",
  wordPop: false,
  music: true,
  musicVolume: 0.18,
  voiceVolume: 1.0,
  voicePreset: "normal",
  logo: null, // file name in the project img folder (PNG)
  logoCorner: "top-right",
  logoOpacity: 0.8,
  thumbnail: true,
  titleCard: true,
  targetLength: 30,
};

const pick = (v, list, d) => (list.map(String).includes(String(v)) ? (typeof d === "number" ? Number(v) : String(v)) : d);
const num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const bool = (v, d) => (v === undefined || v === null ? d : v === true || v === "true" || v === 1 || v === "1");

export function normOptions(o = {}, base = DEFAULT_OPTIONS) {
  const b = { ...DEFAULT_OPTIONS, ...base };
  return {
    res: pick(o.res ?? b.res, RESOLUTIONS, b.res),
    fps: pick(o.fps ?? b.fps, FPS_LIST, b.fps),
    quality: pick(o.quality ?? b.quality, QUALITY, b.quality),
    imageStyle: pick(o.imageStyle ?? b.imageStyle, IMAGE_STYLES, b.imageStyle),
    upscale: bool(o.upscale, b.upscale),
    aiUpscale: bool(o.aiUpscale, b.aiUpscale),
    transition: pick(o.transition ?? b.transition, TRANSITIONS, b.transition),
    colorFilter: pick(o.colorFilter ?? b.colorFilter, COLOR_FILTERS, b.colorFilter),
    captions: bool(o.captions, b.captions),
    captionSize: pick(o.captionSize ?? b.captionSize, CAPTION_SIZES, b.captionSize),
    captionColor: pick(o.captionColor ?? b.captionColor, CAPTION_COLORS, b.captionColor),
    captionPos: pick(o.captionPos ?? b.captionPos, CAPTION_POS, b.captionPos),
    wordPop: bool(o.wordPop, b.wordPop),
    music: bool(o.music, b.music),
    musicVolume: num(o.musicVolume ?? b.musicVolume, 0, 1, 0.18),
    voiceVolume: num(o.voiceVolume ?? b.voiceVolume, 0, 2, 1),
    voicePreset: pick(o.voicePreset ?? b.voicePreset, VOICE_PRESETS, b.voicePreset),
    logo: typeof (o.logo !== undefined ? o.logo : b.logo) === "string" && /^logo-[A-Za-z0-9._-]+\.png$/i.test(o.logo !== undefined ? o.logo : b.logo) ? (o.logo !== undefined ? o.logo : b.logo) : null,
    logoCorner: pick(o.logoCorner ?? b.logoCorner, CORNERS, b.logoCorner),
    logoOpacity: num(o.logoOpacity ?? b.logoOpacity, 0.05, 1, 0.8),
    thumbnail: bool(o.thumbnail, b.thumbnail),
    titleCard: bool(o.titleCard, b.titleCard),
    targetLength: pick(o.targetLength ?? b.targetLength, TARGET_LENGTHS, b.targetLength),
  };
}

const even = (n) => Math.max(2, Math.round(n / 2) * 2);
// Frame size in pixels. Resolution = the shorter side.
export function dims(aspect = "16:9", res = "1080") {
  const short = RESOLUTIONS.includes(String(res)) ? Number(res) : 720;
  const [a, b] = (ASPECTS.includes(aspect) ? aspect : "16:9").split(":").map(Number);
  if (a === b) return { w: even(short), h: even(short) };
  const long = (short * Math.max(a, b)) / Math.min(a, b);
  return a > b ? { w: even(long), h: even(short) } : { w: even(short), h: even(long) };
}

export const aspectTag = (a) => String(a).replace(":", "x");
export const aspectsOf = (choice) => (choice === "both" ? ["9:16", "16:9"] : ASPECTS.includes(choice) ? [choice] : ["9:16"]);

// x264 settings. CRF + a capped bitrate that scales with pixels per second.
export const QUALITY_PRESETS = {
  draft: { preset: "ultrafast", crf: 28, bpp: 0.06, audio: "96k" },
  standard: { preset: "veryfast", crf: 23, bpp: 0.09, audio: "128k" },
  high: { preset: "slow", crf: 18, bpp: 0.14, audio: "192k" },
};
export function bitrateKbps(w, h, fps, quality = "standard") {
  const q = QUALITY_PRESETS[quality] || QUALITY_PRESETS.standard;
  return Math.max(400, Math.round((w * h * fps * q.bpp) / 1000 / 100) * 100);
}
export function videoArgs({ w, h, fps = 30, quality = "standard" }) {
  const q = QUALITY_PRESETS[quality] || QUALITY_PRESETS.standard;
  const max = bitrateKbps(w, h, fps, quality);
  return ["-c:v", "libx264", "-preset", q.preset, "-crf", String(q.crf), "-maxrate", `${max}k`, "-bufsize", `${max * 2}k`, "-pix_fmt", "yuv420p", "-r", String(fps), "-g", String(fps * 2)];
}
export function audioArgs(quality = "standard") {
  return ["-c:a", "aac", "-b:a", (QUALITY_PRESETS[quality] || QUALITY_PRESETS.standard).audio, "-ar", "44100", "-ac", "2"];
}

// Picture generation size: follows the frame shape, long side capped (free APIs refuse huge sizes;
// the renderer upscales the rest). Multiples of 64.
export function imageGenSize(w, h, maxLong = 2048) {
  const k = Math.min(1, maxLong / Math.max(w, h));
  const r64 = (n) => Math.max(256, Math.round((n * k) / 64) * 64);
  return { w: r64(w), h: r64(h) };
}

export const STYLE_PROMPTS = {
  realistic: "photorealistic, natural light, real photo, highly detailed",
  cinematic: "cinematic film still, dramatic lighting, shallow depth of field, color graded",
  anime: "anime style illustration, clean line art, vibrant colors",
  cartoon: "cartoon style, bold outlines, flat bright colors, friendly",
  "3d": "3D animated render, soft studio lighting, smooth materials",
  watercolor: "watercolor painting, soft brush strokes, paper texture",
};
export const BASE_STYLE = "high quality, sharp focus, no text, no letters, no watermark";
export const stylePrompt = (visual, style, shot = "auto") => `${String(visual || "").trim()}. ${SHOT_PROMPTS[shot] ? SHOT_PROMPTS[shot] + ", " : ""}${STYLE_PROMPTS[style] || STYLE_PROMPTS.cinematic}, ${BASE_STYLE}`;

// Target length -> what the script writer should aim for.
export function lengthPlan(seconds = 30, lang = "en") {
  const s = TARGET_LENGTHS.includes(Number(seconds)) ? Number(seconds) : 30;
  const wps = lang === "ur" ? 2.2 : 2.5; // spoken words per second
  const scenes = s <= 15 ? [3, 4] : s <= 30 ? [4, 6] : s <= 60 ? [6, 10] : [14, 22];
  return { seconds: s, words: Math.round(s * wps * 0.9), minScenes: scenes[0], maxScenes: scenes[1], perScene: Math.round(s / ((scenes[0] + scenes[1]) / 2)) };
}
