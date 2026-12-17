// Ken Burns motion on a still image (CPU, offline, no limit). Reused from Faheem AI Dashboard v3.68.0
// (lib/video-studio/motion.js).
import path from "path";
import { ffPath } from "./ff.js";

export const FPS = 25;
export const MOTIONS = ["zoomin", "panright", "zoomout", "panleft", "parallax"];

export function dims(aspect = "16:9", res = "720") {
  const short = String(res) === "1080" ? 1080 : 720, long = short === 1080 ? 1920 : 1280;
  return aspect === "9:16" ? { w: short, h: long } : { w: long, h: short };
}

export function pickMotion(scene, i) {
  if (scene?.motion && scene.motion !== "auto" && (MOTIONS.includes(scene.motion) || scene.motion === "still")) return scene.motion;
  return MOTIONS[i % MOTIONS.length];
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

export function imageFilter({ w, h, seconds, motion, fit = "cover", ass, fontsdir, fadeIn = 0.35, fadeOut = 0.35 }) {
  const N = Math.max(2, Math.round(seconds * FPS));
  const W2 = w * 2, H2 = h * 2;
  const pre = fit === "blur"
    ? `[0:v]split=2[bga][fga];[bga]scale=${W2}:${H2}:force_original_aspect_ratio=increase,crop=${W2}:${H2},boxblur=30:3,eq=brightness=-0.05[bg];[fga]scale=${W2}:${H2}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1[base]`
    : `[0:v]scale=${W2}:${H2}:force_original_aspect_ratio=increase,crop=${W2}:${H2},setsar=1[base]`;
  const e = zoompanExpr(motion, N);
  const zp = motion === "still" ? `scale=${w}:${h},fps=${FPS}` : `zoompan=z='${e.z}':x='${e.x}':y='${e.y}':d=${N}:s=${w}x${h}:fps=${FPS}`;
  let chain = `${pre};[base]${zp},trim=duration=${seconds.toFixed(3)},setpts=PTS-STARTPTS,format=yuv420p`;
  if (fadeIn > 0) chain += `,fade=t=in:st=0:d=${fadeIn}`;
  if (fadeOut > 0) chain += `,fade=t=out:st=${Math.max(0, seconds - fadeOut).toFixed(3)}:d=${fadeOut}`;
  if (ass) chain += `,ass=${ass}${fontsdir ? `:fontsdir=${fontsdir}` : ""}`;
  return chain + "[v]";
}

// Relative folder path for filters (avoids the Windows "C:" escaping problem).
export function filterDir(cwd, target) {
  const rel = path.relative(cwd, target);
  if (!rel || path.isAbsolute(rel) || /^[A-Za-z]:/.test(rel)) return ffPath(target);
  return rel.split(path.sep).join("/").replace(/[:']/g, (m) => "\\" + m);
}
