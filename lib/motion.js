// Camera motion on a still picture (Ken Burns zoom/pan; CPU, offline, no limit). Reused from Faheem AI Dashboard
// v3.68.0 (lib/video-studio/motion.js), extended in v1.1.0: per-scene camera choice, any fps/size, colour look,
// lanczos upscale + sharpen, logo overlay. v1.2.0: tilt, push-in, pull-back, rotate, handheld shake, shot framing
// (wide / close-up / dutch ...) and "depth": a CPU 2.5D parallax (centre layer and background move at different
// speeds, background softly blurred). Real 3D / orbit moves need a GPU video model and are not done here.
import path from "path";
import { ffPath } from "./ff.js";
import { dims as dimsOf, SHOT_ZOOM, shotOf } from "./options.js";
import { colorFilter, watermarkGraph, scaleFlags, sharpen } from "./filters.js";

export const FPS = 30; // default; render passes the chosen fps
export const AUTO_CYCLE = ["zoomin", "panright", "zoomout", "panleft", "parallax"];
export const MOTIONS = ["zoomin", "zoomout", "panleft", "panright", "tiltup", "tiltdown", "pushin", "pullback", "rotate", "shake", "parallax", "depth", "static"];
const ROT_MAX = 0.05; // radians (about 3 degrees) for "rotate"; the picture is zoomed enough to hide the corners
const DUTCH = 0.07; // radians (about 4 degrees) for the dutch shot

export const dims = (aspect, res = "720") => dimsOf(aspect, res);

export function pickMotion(scene, i) {
  const m = scene?.motion === "still" ? "static" : scene?.motion;
  if (m && m !== "auto" && MOTIONS.includes(m)) return m;
  return AUTO_CYCLE[i % AUTO_CYCLE.length];
}

export function zoompanExpr(kind, N, shot = "auto") {
  const e = baseExpr(kind, N);
  const s = SHOT_ZOOM[shotOf(shot)] || 1;
  return s === 1 ? e : { ...e, z: `${s}*(${e.z})` };
}
function baseExpr(kind, N) {
  const c = { x: "iw/2-(iw/zoom/2)", y: "ih/2-(ih/zoom/2)" };
  const ease = `(1-cos(PI*on/${N}))/2`; // smooth start and stop
  switch (kind) {
    case "tiltup": return { z: "1.15", x: c.x, y: `(ih-ih/zoom)*(1-on/${N})` };
    case "tiltdown": return { z: "1.15", x: c.x, y: `(ih-ih/zoom)*on/${N}` };
    case "pushin": return { z: `1+0.38*${ease}`, x: c.x, y: `ih/2-(ih/zoom/2)-(ih/zoom)*0.04*${ease}` };
    case "pullback": return { z: `1.38-0.38*${ease}`, ...c };
    case "rotate": return { z: "1.04", ...c };
    case "shake": return { z: "1.08", x: `iw/2-(iw/zoom/2)+iw*0.007*sin(on*0.83)+iw*0.004*sin(on*2.1)`, y: `ih/2-(ih/zoom/2)+ih*0.006*sin(on*0.71+1)+ih*0.003*sin(on*1.9)` };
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
export function imageFilter({ w, h, seconds, motion, shot = "auto", fit = "cover", ass, fontsdir, fadeIn = 0.35, fadeOut = 0.35, fps = FPS, color = "none", upscale = true, logo = null }) {
  const N = Math.max(2, Math.round(seconds * fps));
  const framed = motion !== "static" || (SHOT_ZOOM[shotOf(shot)] || 1) !== 1 || shotOf(shot) === "dutch";
  const k = framed ? workScale(w, h) : 1;
  const W2 = Math.round((w * k) / 2) * 2, H2 = Math.round((h * k) / 2) * 2;
  const sf = scaleFlags(upscale);
  const pre = fit === "blur"
    ? `[0:v]split=2[bga][fga];[bga]scale=${W2}:${H2}:force_original_aspect_ratio=increase,crop=${W2}:${H2},boxblur=30:3,eq=brightness=-0.05[bg];[fga]scale=${W2}:${H2}:force_original_aspect_ratio=decrease${sf}[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1${sharpen(upscale)}[base]`
    : `[0:v]scale=${W2}:${H2}:force_original_aspect_ratio=increase${sf},crop=${W2}:${H2},setsar=1${sharpen(upscale)}[base]`;
  let chain = `${pre};${motionGraph({ motion, shot, N, w, h, fps, seconds })},trim=duration=${seconds.toFixed(3)},setpts=PTS-STARTPTS,format=yuv420p`;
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

// Motion part of the scene graph: starts at [base] (the work canvas), ends open (the caller appends ",trim=...").
export function motionGraph({ motion, shot = "auto", N, w, h, fps, seconds }) {
  const sh = shotOf(shot);
  const sz = SHOT_ZOOM[sh] || 1;
  const tilt = sh === "dutch" ? DUTCH : 0;
  const S = Math.max(0.1, seconds || N / fps).toFixed(3);
  const rot = (a, max) => rotateCover(a, max, w, h);
  if (motion === "static") {
    if (sz === 1 && !tilt) return `[base]fps=${fps}`;
    return `[base]zoompan=z='${sz}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${N}:s=${w}x${h}:fps=${fps}${tilt ? rot(tilt, tilt) : ""}`;
  }
  if (motion === "depth") return depthGraph({ N, w, h, fps, sz, tilt });
  const e = zoompanExpr(motion, N, sh);
  let g = `[base]zoompan=z='${e.z}':x='${e.x}':y='${e.y}':d=${N}:s=${w}x${h}:fps=${fps}`;
  if (motion === "rotate") g += rot(`${tilt ? tilt + "+" : ""}${-ROT_MAX}+${2 * ROT_MAX}*t/${S}`, tilt + ROT_MAX);
  else if (tilt) g += rot(tilt, tilt);
  return g;
}

// 2.5D parallax on the CPU: two copies of the picture. The background drifts slowly one way and is softly
// blurred; the centre (a soft oval where the subject usually is) is zoomed more and drifts the other way.
// The oval mask is drawn once (one frame) and looped, so it costs almost nothing.
export function depthGraph({ N, w, h, fps, sz = 1, tilt = 0 }) {
  const z = (a, b) => (sz === 1 ? `${a}+${b}*on/${N}` : `${sz}*(${a}+${b}*on/${N})`);
  const bg = `zoompan=z='${z(1.04, 0.04)}':x='(iw-iw/zoom)*(0.55-0.10*on/${N})':y='(ih-ih/zoom)/2':d=${N}:s=${w}x${h}:fps=${fps},boxblur=3:1`;
  const fg = `zoompan=z='${z(1.14, 0.12)}':x='(iw-iw/zoom)*(0.40+0.20*on/${N})':y='(ih-ih/zoom)*(0.52-0.04*on/${N})':d=${N}:s=${w}x${h}:fps=${fps}`;
  const mask = `color=c=black:s=${w}x${h}:r=${fps}:d=${(1 / fps).toFixed(4)},format=gray,geq=lum='255*clip((1-hypot((X-W/2)/(W*0.46),(Y-H*0.54)/(H*0.42)))*3.2,0,1)',loop=loop=${N}:size=1,setpts=N/${fps}/TB`;
  let g = `[base]split=2[dbg][dfg];[dbg]${bg}[dbgm];[dfg]${fg},format=yuva420p[dfgm];${mask}[dmask];[dfgm][dmask]alphamerge[dfga];[dbgm][dfga]overlay=0:0:format=auto:shortest=1`;
  if (tilt) g += rotateCover(tilt, tilt, w, h);
  return g;
}

// Rotate the frame, then enlarge and centre-crop just enough that no black corner is ever visible.
// For angle a the frame must grow by cos(a) + (long/short) * sin(a).
export function rotateCover(a, maxAngle, w, h) {
  const m = Math.abs(maxAngle);
  const f = Math.cos(m) + (Math.max(w, h) / Math.min(w, h)) * Math.sin(m) + 0.01;
  const W = Math.round((w * f) / 2) * 2, H = Math.round((h * f) / 2) * 2;
  return `,rotate=a='${a}':ow=iw:oh=ih:fillcolor=black,scale=${W}:${H},crop=${w}:${h}`;
}
