// Scene picture. Order: the user's own photo -> chosen free source -> local card (always works, offline).
// Free sources (same as Faheem AI Dashboard v3.68.0 lib/video-studio/images.js):
//   pollinations: image.pollinations.ai (no key sometimes works; an optional key helps)
//   cloudflare:   Workers AI FLUX-1-schnell (free daily neurons; needs API token + account id)
//   placeholder:  colour gradient card with the scene text (ffmpeg, offline)
import fs from "fs";
import path from "path";
import { ffmpeg } from "./ff.js";
import { buildAss, fontsDir, centerTitle } from "./captions.js";
import { filterDir } from "./motion.js";
import { spokenText } from "./script.js";
import { dims, imageGenSize, stylePrompt, aspectTag } from "./options.js";
import { findRealEsrgan, aiUpscale } from "./upscale.js";

export const SOURCES = ["pollinations", "cloudflare", "placeholder"];
export const STYLE = "high quality, cinematic lighting, sharp focus, no text, no letters, no watermark";
export const promptFor = (scene, style) => stylePrompt(scene.visual || spokenText(scene), style, scene.shot);
const imgExt = (b) => (b[0] === 0x89 ? "png" : b[0] === 0xff ? "jpg" : b[0] === 0x52 ? "webp" : null);
export const seedOf = (s) => parseInt(String(s.id || "s0").slice(1, 8), 16) % 2147483647 || 7;

export function pollUrl(prompt, seed, w, h) {
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(String(prompt).slice(0, 800))}?width=${w}&height=${h}&nologo=true&seed=${seed}&model=flux`;
}

const PALETTE = [["0x1E3A5F", "0x3E7CB1"], ["0x3B1F4A", "0x8E4C9E"], ["0x1F4A3B", "0x3FA37A"], ["0x4A2E1F", "0xC9733B"], ["0x22223B", "0x4A4E69"]];

export async function placeholderImage(workDir, scene, i, aspect, size) {
  const { w, h } = size || imageGenSize(...Object.values(dims(aspect, "1080")), 1920);
  fs.mkdirSync(workDir, { recursive: true });
  const assName = `ph-${scene.id}.ass`;
  const text = spokenText(scene).slice(0, 90) || scene.visual.slice(0, 90);
  fs.writeFileSync(path.join(workDir, assName), centerTitle(buildAss({ w, h, lines: [], title: text, duration: 5, still: true })));
  const out = `ph-${scene.id}.png`;
  const [c0, c1] = PALETTE[i % PALETTE.length];
  await ffmpeg(["-y", "-f", "lavfi", "-i", `gradients=s=${w}x${h}:c0=${c0}:c1=${c1}:x0=0:y0=0:x1=${w}:y1=${h}:d=1`, "-frames:v", "1", "-vf", `ass=${assName}:fontsdir=${filterDir(workDir, fontsDir())}`, out], { cwd: workDir });
  return path.join(workDir, out);
}

// Returns { file, via, note }. imgDir = project img folder (results are cached there by scene id + aspect +
// size + style). settings = app settings merged with the project's render options (res, imageStyle, aiUpscale).
export async function sceneImage(args, settings = {}, deps = {}) {
  const r = await sceneImageRaw(args, settings, deps);
  if (settings.aiUpscale && r.via !== "Local card") {
    const exe = deps.realesrgan !== undefined ? deps.realesrgan : findRealEsrgan(settings.realesrganPath || "");
    const up = await aiUpscale(r.file, args.workDir, { exe });
    return { ...r, file: up.file, note: [r.note, up.note].filter(Boolean).join("; ") };
  }
  return r;
}

async function sceneImageRaw({ scene, i, aspect, imgDir, workDir }, settings = {}, deps = {}) {
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  if (scene.image && fs.existsSync(path.join(imgDir, scene.image))) return { file: path.join(imgDir, scene.image), via: scene.imageVia || "Your photo", note: "" };
  const frame = dims(aspect, settings.res || "1080");
  const { w, h } = imageGenSize(frame.w, frame.h);
  const style = settings.imageStyle || "cinematic";
  const shot = scene.shot && scene.shot !== "auto" ? `-${scene.shot}` : ""; // v1.2.0: new angle = new picture
  const tag = `${aspectTag(aspect)}-${w}x${h}-${style}${shot}`;
  for (const e of ["png", "jpg", "webp"]) { const f = path.join(imgDir, `scene-${scene.id}-${tag}.${e}`); if (fs.existsSync(f)) return { file: f, via: "cached", note: "" }; }
  const want = SOURCES.includes(settings.imageSource) ? settings.imageSource : "pollinations";
  const order = want === "placeholder" ? ["placeholder"] : [want, "placeholder"];
  const prompt = promptFor(scene, style);
  const notes = [];
  for (const src of order) {
    try {
      if (src === "pollinations") {
        const r = await fetchImpl(pollUrl(prompt, seedOf(scene), w, h), { headers: settings.pollinationsKey ? { Authorization: `Bearer ${settings.pollinationsKey}` } : {}, signal: AbortSignal.timeout(90000) });
        if (!r.ok) { notes.push(`Pollinations HTTP ${r.status}`); continue; }
        const b = Buffer.from(await r.arrayBuffer());
        const ext = imgExt(b);
        if (!ext || b.length < 2000) { notes.push("Pollinations sent no picture"); continue; }
        const f = path.join(imgDir, `scene-${scene.id}-${tag}.${ext}`); fs.writeFileSync(f, b);
        return { file: f, via: "Pollinations", note: notes.join("; ") };
      }
      if (src === "cloudflare") {
        if (!settings.cloudflareToken || !settings.cloudflareAccount) { notes.push("Cloudflare not set"); continue; }
        const r = await fetchImpl(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(settings.cloudflareAccount)}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
          method: "POST", headers: { Authorization: `Bearer ${settings.cloudflareToken}`, "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: prompt.slice(0, 2000), steps: 4, seed: seedOf(scene) }), signal: AbortSignal.timeout(90000),
        });
        const j = await r.json().catch(() => ({}));
        const b64 = j?.result?.image;
        if (!r.ok || !b64) { notes.push(`Cloudflare HTTP ${r.status}`); continue; }
        const b = Buffer.from(b64, "base64");
        const f = path.join(imgDir, `scene-${scene.id}-${tag}.${imgExt(b) || "jpg"}`); fs.writeFileSync(f, b);
        return { file: f, via: "Cloudflare FLUX", note: notes.join("; ") };
      }
      const f = await placeholderImage(workDir, scene, i, aspect, imageGenSize(frame.w, frame.h, 1920));
      return { file: f, via: "Local card", note: notes.join("; ") };
    } catch (e) { notes.push(`${src}: ${String(e.message || e).slice(0, 100)}`); }
  }
  throw new Error("No picture could be made: " + notes.join("; "));
}
