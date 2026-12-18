// Camera motion on a still picture (Ken Burns zoom/pan; CPU, offline, no limit). Reused from Faheem AI Dashboard
// v3.68.0 (lib/video-studio/motion.js), extended in v1.1.0: per-scene camera choice, any fps/size, colour look,
// lanczos upscale + sharpen, logo overlay.
import path from "path";
import { ffPath } from "./ff.js";
import { dims as dimsOf } from "./options.js";
import { colorFilter, watermarkGraph, scaleFlags, sharpen } from "./filters.js";

export const FPS = 30; // default; render passes the chosen fps
export const AUTO_CYCLE = ["zoomin", "panright", "zoomout", "panleft", "parallax"];
export const MOTIONS = ["zoomin", "zoomout", "panleft", "panright", "parallax", "static"];

export const dims = (aspect, res = "720") => dimsOf(aspect, res);

export function pickMotion(scene, i) {
  const m = scene?.motion === "still" ? "static" : scene?.motion;
  if (m && m !== "auto" && MOTIONS.includes(m)) return m;
  return AUTO_CYCLE[i % AUTO_CYCLE.length];
}

export function zoompanExpr(kind, N) {
  const c = { x: "iw/2-(iw/zoom/2)", y: "ih/2-(ih/zoom/2)" };
  switch (kind) {
    case "zoomin": return { z: `min(1+0.14*on/${N},1.14)`, ...c };
    case "zoomout": return { z: `max(1.14-0.14*on/${N},1)`, ...c };
    case "panright": return { z: "1.12", x: `(iw-iw/zoom)*on/${N}`, y: c.y };
    case "panleft": return { z: "1.12", x: `(iw-iw/zoom)*(1-on/${N})`, y: c.y };
    case "parallax": return { z: `1.06+0.08*on/${N}`, x: `(iw-iw/zoom)*(0.35+0.3*on/${N})`, y: `(ih-ih/zoom)*(1-on/${N})` };
    default: return { z: "1", ...c };
  }
}

// "cover" fills the frame; "blur" shows the whole picture on a blurred copy (used when shapes differ a lot).
export function fitMode(imgW, imgH, w, h) {
  if (!imgW || !imgH) return "cover";
  const r = imgW / imgH, t = w / h;
  return Math.max(r / t, t / r) > 1.3 ? "blur" : "cover";
}

// Work canvas for zoompan: 2x the frame for smooth motion up to 1080p; 1.5x above (keeps 2K/4K memory sane).
export function workScale(w, h) { return Math.max(w, h) > 1920 ? 1.5 : 2; }

// Filter graph for one scene. Input 0 = picture; optional logo at input logoIdx. Output label [v].
export function imageFilter({ w, h, seconds, motion, fit = "cover", ass, fontsdir, fadeIn = 0.35, fadeOut = 0.35, fps = FPS, color = "none", upscale = true, logo = null }) {
  const N = Math.max(2, Math.round(seconds * fps));
  const k = motion === "static" ? 1 : workScale(w, h);
  const W2 = Math.round((w * k) / 2) * 2, H2 = Math.round((h * k) / 2) * 2;
  const sf = scaleFlags(upscale);
  const pre = fit === "blur"
    ? `[0:v]split=2[bga][fga];[bga]scale=${W2}:${H2}:force_original_aspect_ratio=increase,crop=${W2}:${H2},boxblur=30:3,eq=brightness=-0.05[bg];[fga]scale=${W2}:${H2}:force_original_aspect_ratio=decrease${sf}[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1${sharpen(upscale)}[base]`
    : `[0:v]scale=${W2}:${H2}:force_original_aspect_ratio=increase${sf},crop=${W2}:${H2},setsar=1${sharpen(upscale)}[base]`;
  const e = zoompanExpr(motion, N);
  const zp = motion === "static" ? `fps=${fps}` : `zoompan=z='${e.z}':x='${e.x}':y='${e.y}':d=${N}:s=${w}x${h}:fps=${fps}`;
  let chain = `${pre};[base]${zp},trim=duration=${seconds.toFixed(3)},setpts=PTS-STARTPTS,format=yuv420p`;
  const cf = colorFilter(color);
  if (cf) chain += `,${cf}`;
  if (fadeIn > 0) chain += `,fade=t=in:st=0:d=${fadeIn}`;
  if (fadeOut > 0) chain += `,fade=t=out:st=${Math.max(0, seconds - fadeOut).toFixed(3)}:d=${fadeOut}`;
  if (ass) chain += `,ass=${ass}${fontsdir ? `:fontsdir=${fontsdir}` : ""}`;
  if (logo) return chain + "[vw];" + watermarkGraph({ inLabel: "[vw]", logoIdx: logo.idx, w, h, corner: logo.corner, opacity: logo.opacity, outLabel: "[v]" });
  return chain + "[v]";
}

// Relative folder path for filters (avoids the Windows "C:" escaping problem).
export function filterDir(cwd, target) {
  const rel = path.relative(cwd, target);
  if (!rel || path.isAbsolute(rel) || /^[A-Za-z]:/.test(rel)) return ffPath(target);
  return rel.split(path.sep).join("/").replace(/[:']/g, (m) => "\\" + m);
}
