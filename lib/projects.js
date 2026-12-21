// Each video is a folder: %USERPROFILE%\.faheem-video\projects\<id>\ (project.json, img\, out\, work\)
import fs from "fs";
import path from "path";
import { PROJECTS } from "./paths.js";
import { normDoc } from "./script.js";
import { normOptions, aspectsOf, ASPECT_CHOICES } from "./options.js";

const ID = /^p[a-z0-9]{6,20}$/;
export function projDir(id) {
  if (!ID.test(String(id))) throw Object.assign(new Error("Bad project id"), { statusCode: 400 });
  return path.join(PROJECTS(), id);
}
export function sub(id, name) { const d = path.join(projDir(id), name); fs.mkdirSync(d, { recursive: true }); return d; }
export function saveProject(doc) {
  const d = normDoc(doc);
  fs.mkdirSync(projDir(d.id), { recursive: true });
  fs.writeFileSync(path.join(projDir(d.id), "project.json"), JSON.stringify(d, null, 2), "utf8");
  return d;
}
export function readProject(id) {
  const f = path.join(projDir(id), "project.json");
  if (!fs.existsSync(f)) throw Object.assign(new Error("Video project not found"), { statusCode: 404 });
  return normDoc(JSON.parse(fs.readFileSync(f, "utf8")));
}
export function listProjects() {
  try {
    return fs.readdirSync(PROJECTS()).filter((x) => ID.test(x)).map((x) => { try { const p = readProject(x); return { id: p.id, title: p.title, created: p.created, renders: p.renders.length }; } catch { return null; } }).filter(Boolean).sort((a, b) => String(b.created).localeCompare(String(a.created))).slice(0, 50);
  } catch { return []; }
}
// Apply user edits from the editor (title, description, tags, scenes, aspects). Any edit removes approval.
export function editProject(id, patch = {}) {
  const cur = readProject(id);
  const next = { ...cur };
  for (const k of ["title", "description", "tags", "aspects", "lang"]) if (k in patch) next[k] = patch[k];
  if (Array.isArray(patch.scenes)) {
    const byId = new Map(cur.scenes.map((s) => [s.id, s]));
    next.scenes = patch.scenes.map((s) => ({ ...(byId.get(s.id) || {}), ...s, image: s.image === undefined ? byId.get(s.id)?.image : s.image }));
  }
  next.approved = patch.approve === true;
  return saveProject(next);
}
const IMG = /^[A-Za-z0-9._-]+\.(png|jpe?g|webp)$/i;
export function saveUpload(id, name, buf) {
  const ext = (String(name).match(/\.(png|jpe?g|webp)$/i) || [".jpg"])[0].toLowerCase();
  const head = buf.subarray(0, 4).toString("hex");
  if (!/^(89504e47|ffd8ff|52494646)/.test(head)) throw Object.assign(new Error("Only PNG, JPG or WEBP photos."), { statusCode: 400 });
  const fname = `photo-${Date.now().toString(36)}${ext === ".jpeg" ? ".jpg" : ext}`;
  fs.writeFileSync(path.join(sub(id, "img"), fname), buf);
  return fname;
}
export function imgPath(id, name) { if (!IMG.test(name)) throw new Error("Bad image name"); return path.join(projDir(id), "img", name); }

// Render options (resolution, fps, look, captions, music, logo...). These are NOT the script, so changing them
// keeps the approval. aspect: "9:16" | "16:9" | "1:1" | "4:5" | "21:9" | "both".
export function setOptions(id, patch = {}) {
  const cur = readProject(id);
  const { aspect, motions, shots, ...rest } = patch;
  const next = { ...cur, options: normOptions({ ...cur.options, ...(patch.options || rest) }, cur.options) };
  if (patch.aspect && ASPECT_CHOICES.includes(patch.aspect)) next.aspects = aspectsOf(patch.aspect);
  // camera move per scene { sceneId: "zoomin" | ... } is a render choice too
  if (patch.motions && typeof patch.motions === "object") next.scenes = cur.scenes.map((s) => (patch.motions[s.id] ? { ...s, motion: patch.motions[s.id] } : s));
  // v1.2.0: shot angle per scene { sceneId: "closeup" | ... }
  if (shots && typeof shots === "object") next.scenes = next.scenes.map((s) => (shots[s.id] ? { ...s, shot: shots[s.id] } : s));
  return saveProject(next);
}
// Logo / watermark: PNG only (transparency), max 5 MB.
export function saveLogo(id, buf) {
  if (buf.subarray(0, 4).toString("hex") !== "89504e47") throw Object.assign(new Error("Logo must be a PNG file."), { statusCode: 400 });
  if (buf.length > 5 * 1024 * 1024) throw Object.assign(new Error("Logo too large (max 5 MB)."), { statusCode: 400 });
  const fname = `logo-${Date.now().toString(36)}.png`;
  fs.writeFileSync(path.join(sub(id, "img"), fname), buf);
  return setOptions(id, { logo: fname });
}
