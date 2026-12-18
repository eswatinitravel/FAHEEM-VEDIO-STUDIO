// FFmpeg filter-graph builders for v1.1.0 options (pure string builders, tested in test/run.js).
// Colour looks, scene transitions (xfade), logo/watermark overlay, CPU upscale (lanczos + light sharpen).

// ---------- colour looks (eq / colorbalance / curves / hue, all built into FFmpeg) ----------
export const COLOR_GRAPHS = {
  none: "",
  warm: "colorbalance=rs=0.08:gs=0.02:bs=-0.08:rm=0.05:bm=-0.05,eq=saturation=1.08",
  cool: "colorbalance=rs=-0.07:bs=0.09:rm=-0.04:bm=0.06,eq=saturation=1.02",
  vintage: "curves=preset=vintage,eq=saturation=0.85:contrast=0.95",
  cinematic: "eq=contrast=1.12:saturation=0.9:brightness=-0.02,colorbalance=rs=-0.04:bs=0.06:rh=0.06:bh=-0.04",
  bw: "hue=s=0,eq=contrast=1.1",
};
export const colorFilter = (name) => COLOR_GRAPHS[name] ?? "";

// ---------- transitions ----------
// Our names -> FFmpeg xfade names. "none" = hard cut (plain concat, no re-encode).
export const XFADE = { fade: "fade", slide: "slideleft", zoom: "zoomin", blur: "hblur" };
export const TRANSITION_SEC = 0.5;
export const xfadeName = (t) => XFADE[t] || null;

// clips = [{ seconds }]; returns the start time of each clip in the final video after overlaps.
export function clipOffsets(clips, transition, d = TRANSITION_SEC) {
  const ov = xfadeName(transition) ? d : 0;
  const starts = []; let t = 0;
  clips.forEach((c, i) => { starts.push(Math.max(0, t)); t += c.seconds - (i < clips.length - 1 ? ov : 0); });
  return { starts, total: Math.round(t * 1000) / 1000 };
}

// Graph joining N inputs (0..N-1, each with video+audio) with xfade. Audio: every clip except the last is cut
// d seconds early and the pieces are concatenated (exact length; scenes end with ~0.6 s of quiet tail, so no
// speech is lost). Returns { graph, v, a } (output labels). Each clip must be longer than d.
export function xfadeGraph(clips, transition, d = TRANSITION_SEC) {
  const name = xfadeName(transition);
  if (!name) throw new Error("xfadeGraph needs a transition other than none");
  if (clips.length < 2) return { graph: "[0:v]null[vout];[0:a]anull[aout]", v: "[vout]", a: "[aout]" };
  const parts = [];
  let vPrev = "[0:v]", acc = clips[0].seconds;
  for (let i = 1; i < clips.length; i++) {
    const vo = i === clips.length - 1 ? "[vout]" : `[vx${i}]`;
    const offset = Math.max(0, acc - d);
    parts.push(`${vPrev}[${i}:v]xfade=transition=${name}:duration=${d}:offset=${offset.toFixed(3)}${vo}`);
    vPrev = vo; acc = offset + clips[i].seconds;
  }
  const al = clips.map((c, i) => {
    if (i === clips.length - 1) { parts.push(`[${i}:a]asetpts=PTS-STARTPTS[ac${i}]`); return `[ac${i}]`; }
    parts.push(`[${i}:a]atrim=0:${Math.max(0.05, c.seconds - d).toFixed(3)},asetpts=PTS-STARTPTS[ac${i}]`); return `[ac${i}]`;
  });
  parts.push(`${al.join("")}concat=n=${clips.length}:v=0:a=1[aout]`);
  return { graph: parts.join(";"), v: "[vout]", a: "[aout]" };
}

// ---------- logo / watermark ----------
// Overlay a PNG (input index logoIdx) on label inLabel. Logo width = 14% of the frame width.
export function watermarkGraph({ inLabel = "[vw]", logoIdx = 2, w, h, corner = "top-right", opacity = 0.8, outLabel = "[v]" }) {
  const lw = Math.max(16, Math.round((w * 0.14) / 2) * 2);
  const m = Math.round(Math.min(w, h) * 0.03);
  const pos = {
    "top-left": `${m}:${m}`,
    "top-right": `W-w-${m}:${m}`,
    "bottom-left": `${m}:H-h-${m}`,
    "bottom-right": `W-w-${m}:H-h-${m}`,
  }[corner] || `W-w-${m}:${m}`;
  const a = Math.min(1, Math.max(0.05, Number(opacity) || 0.8)).toFixed(2);
  return `[${logoIdx}:v]scale=${lw}:-2,format=rgba,colorchannelmixer=aa=${a}[lg];${inLabel}[lg]overlay=${pos}:format=auto${outLabel}`;
}

// ---------- CPU upscale ----------
// Used inside the scene scale step: high quality resampling plus a light unsharp mask.
export const scaleFlags = (upscale) => (upscale ? ":flags=lanczos" : "");
export const sharpen = (upscale) => (upscale ? ",unsharp=5:5:0.5:5:5:0.0" : "");
