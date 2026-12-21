// Prompt / script / photo -> title + scene list. Groq (user's own key) writes it; without a key a simple
// local splitter/template is used so the app still works. Scene shape and the JSON parsing are adapted from
// Faheem AI Dashboard v3.68.0 (lib/video-studio/scenes.js).
import crypto from "crypto";
import { URDU } from "./captions.js";
import { ASPECTS as ALL_ASPECTS, normOptions, lengthPlan, CAMERA, SHOTS } from "./options.js";

const sid = () => "s" + crypto.randomBytes(4).toString("hex");
const str = (v, n) => String(v ?? "").replace(/\r/g, "").slice(0, n);
export const langOf = (t) => (URDU.test(String(t || "")) ? "ur" : "en");
export const MODES = ["prompt", "script", "photo"];
export const ASPECTS = ALL_ASPECTS;

export function normScene(s = {}, i = 0) {
  return {
    id: /^s[a-f0-9]{8}$/.test(s.id || "") ? s.id : sid(),
    n: i + 1,
    text: str(s.text ?? s.narration ?? s.voiceover ?? "", 1200).trim(),
    visual: str(s.visual ?? s.image_prompt ?? s.prompt ?? "", 1500).trim(),
    seconds: Math.min(Math.max(Number(s.seconds ?? s.duration) || 5, 2), 30),
    motion: s.motion === "still" ? "static" : CAMERA.includes(s.motion) ? s.motion : "auto",
    shot: SHOTS.includes(String(s.shot || "").toLowerCase().replace(/[^a-z]/g, "")) ? String(s.shot).toLowerCase().replace(/[^a-z]/g, "") : "auto",
    image: typeof s.image === "string" && /^[A-Za-z0-9._-]+\.(png|jpe?g|webp)$/i.test(s.image) ? s.image : null,
    imageVia: str(s.imageVia || "", 80),
  };
}

export function normDoc(d = {}) {
  const scenes = (Array.isArray(d.scenes) ? d.scenes : []).slice(0, 40).map(normScene).map((s, i) => ({ ...s, n: i + 1 }));
  const aspects = (Array.isArray(d.aspects) ? d.aspects : ["9:16"]).filter((a) => ASPECTS.includes(a));
  return {
    id: /^p[a-z0-9]{6,20}$/.test(d.id || "") ? d.id : "p" + Date.now().toString(36) + crypto.randomBytes(2).toString("hex"),
    title: str(d.title || "", 100).trim() || "New video",
    description: str(d.description || "", 4000),
    tags: (Array.isArray(d.tags) ? d.tags : String(d.tags || "").split(",")).map((t) => String(t).trim().slice(0, 40)).filter(Boolean).slice(0, 15),
    lang: d.lang === "ur" ? "ur" : "en",
    mode: MODES.includes(d.mode) ? d.mode : "prompt",
    input: str(d.input || "", 6000),
    photo: typeof d.photo === "string" && /^[A-Za-z0-9._-]+\.(png|jpe?g|webp)$/i.test(d.photo) ? d.photo : null,
    aspects: aspects.length ? [...new Set(aspects)] : ["9:16"],
    scenes,
    approved: d.approved === true && scenes.length > 0,
    via: str(d.via || "", 40),
    note: str(d.note || "", 400),
    options: normOptions(d.options || {}),
    renders: Array.isArray(d.renders) ? d.renders : [],
    created: d.created || new Date().toISOString(),
  };
}

export const spokenText = (s) => String(s.text || "").replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();

// ---------- Groq ----------
export const SYSTEM_BASE = `You are a short-video scriptwriter for YouTube Shorts, TikTok and YouTube.
Return ONLY a JSON object, no markdown:
{"title": "catchy title, max 70 chars", "description": "2-3 lines for the video description", "tags": ["5 to 10 short tags"],
 "scenes": [{"text": "what the voice says in this scene (1-2 short sentences)", "visual": "what the picture shows, in English, photographic, no words or letters in the image", "seconds": 3-8, "shot": "one of wide, medium, closeup, extremecloseup, lowangle, highangle, overhead, dutch"}]}
Rules: {SCENES} scenes, total about {SECONDS} seconds (about {WORDS} spoken words in all). Strong hook in scene 1. Vary the shot from scene to scene like a film. Last scene: short call to action (like/follow/subscribe).
The "text" field must be in the requested spoken language. "visual" is always English.`;

export function systemPrompt(targetLength = 30, lang = "en") {
  const p = lengthPlan(targetLength, lang);
  return SYSTEM_BASE.replace("{SCENES}", `${p.minScenes} to ${p.maxScenes}`).replace("{SECONDS}", String(p.seconds)).replace("{WORDS}", String(p.words)).replace("seconds\": 3-8", `seconds\": ${Math.max(3, p.perScene - 2)}-${p.perScene + 3}`);
}
export const SYSTEM = systemPrompt(30);

export function userPrompt({ mode, input, lang }) {
  const L = lang === "ur" ? "Urdu, written in Urdu script (Nastaliq), simple everyday words" : "English, simple and clear";
  const body = String(input || "").slice(0, 5000);
  if (mode === "script") return `Spoken language: ${L}.\nThe user already wrote this script. Keep their words as the voice text (translate only if it is not in the spoken language), split it into scenes and add a visual for each:\n---\n${body}\n---`;
  if (mode === "photo") return `Spoken language: ${L}.\nThe video is built around ONE photo the user uploaded (the same photo is shown in every scene with different camera moves). Topic / notes from the user: ${body || "(none: make a short engaging video about the photo)"}\nVisuals should describe camera framing on that photo (close-up, wide, detail).`;
  return `Spoken language: ${L}.\nVideo idea: ${body}`;
}

// Extract the JSON object or array from a model answer (tolerates ``` fences and extra words).
export function parseScriptJson(text) {
  const s = String(text || "");
  let obj = null;
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a >= 0 && b > a) { try { obj = JSON.parse(s.slice(a, b + 1)); } catch {} }
  if (!obj || !Array.isArray(obj.scenes)) {
    const x = s.indexOf("["), y = s.lastIndexOf("]");
    if (x >= 0 && y > x) { try { const arr = JSON.parse(s.slice(x, y + 1)); if (Array.isArray(arr)) obj = { ...(obj || {}), scenes: arr }; } catch {} }
  }
  if (!obj || !Array.isArray(obj.scenes) || !obj.scenes.length) throw new Error("The AI did not return a scene list (JSON).");
  const scenes = obj.scenes.slice(0, 40).map((x, i) => normScene(typeof x === "string" ? { text: x } : x, i)).filter((x) => x.text || x.visual);
  if (!scenes.length) throw new Error("The AI returned empty scenes.");
  return { title: str(obj.title || "", 100), description: str(obj.description || "", 4000), tags: Array.isArray(obj.tags) ? obj.tags.map(String) : [], scenes };
}

export async function groqChat({ key, model, system, user }, fetchImpl = globalThis.fetch) {
  const r = await fetchImpl("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: model || "llama-3.3-70b-versatile", temperature: 0.7, response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
    signal: AbortSignal.timeout(60000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Groq HTTP ${r.status}: ${String(j?.error?.message || "").slice(0, 160)}`);
  return j?.choices?.[0]?.message?.content || "";
}

// ---------- no-key fallback ----------
export function splitScript(text) {
  const raw = String(text || "").replace(/\r/g, "").trim();
  const paras = raw.split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean);
  if (paras.length >= 2) return paras.slice(0, 12); // the user's own paragraphs = scenes
  const parts = raw.split(/(?<=[.!?\u06D4\u061F])\s+/).map((p) => p.trim()).filter(Boolean);
  const out = [];
  for (const p of parts) { if (out.length && (out[out.length - 1] + " " + p).length < 110) out[out.length - 1] += " " + p; else out.push(p); }
  return out.slice(0, 12);
}

export function templateScript({ mode, input, lang, targetLength = 30 }) {
  const ur = lang === "ur";
  const t = String(input || "").trim();
  if (mode === "script" && t) {
    const scenes = splitScript(t).map((p, i) => normScene({ text: p, visual: p.slice(0, 200), seconds: Math.max(3, Math.min(10, Math.round(p.length / 14))) }, i));
    return { title: t.split(/\n/)[0].slice(0, 60), description: t.slice(0, 300), tags: [], scenes };
  }
  const topic = t || (ur ? "میری ویڈیو" : "My video");
  const plan = lengthPlan(targetLength, lang);
  const first = ur ? `کیا آپ جانتے ہیں؟ آج بات کرتے ہیں: ${topic}` : `Did you know? Today: ${topic}.`;
  const lastLine = ur ? "ویڈیو پسند آئی تو لائک اور فالو ضرور کریں!" : "Liked it? Like and follow for more!";
  const middle = ur
    ? [`${topic} کے بارے میں سب سے اہم بات یہ ہے۔`, "اسے غور سے دیکھیں اور یاد رکھیں۔", "یہ چھوٹی سی بات بڑا فرق ڈالتی ہے۔", "اب ایک اور دلچسپ پہلو دیکھیں۔", "بہت سے لوگ یہ بات نہیں جانتے۔"]
    : [`Here is the most important thing about ${topic}.`, "Watch closely and remember this.", "This small detail makes a big difference.", "Now look at another interesting side of it.", "Many people do not know this."];
  const count = Math.max(4, plan.minScenes);
  const raw = [first, ...Array.from({ length: count - 2 }, (_, k) => middle[k % middle.length]), lastLine];
  const secs = Math.max(3, Math.min(12, Math.round(plan.seconds / count)));
  return { title: topic.slice(0, 70), description: topic, tags: [], scenes: raw.map((x, i) => normScene({ text: x, visual: `${topic}, scene ${i + 1}`, seconds: secs }, i)) };
}

// Main entry. Returns a doc (not yet approved). deps.fetchImpl for tests.
export async function writeScript({ mode = "prompt", input = "", lang = "en", aspects = ["9:16"], photo = null, options = {} }, settings = {}, deps = {}) {
  const opts = normOptions(options);
  const m = MODES.includes(mode) ? mode : "prompt";
  if (!String(input || "").trim() && m !== "photo") throw Object.assign(new Error("Write a prompt or paste a script first."), { statusCode: 400 });
  if (m === "photo" && !photo) throw Object.assign(new Error("Attach a photo first."), { statusCode: 400 });
  let out, via = "template", note = "";
  if (settings.groqKey) {
    try {
      const text = await groqChat({ key: settings.groqKey, model: settings.groqModel, system: systemPrompt(opts.targetLength, lang), user: userPrompt({ mode: m, input, lang }) }, deps.fetchImpl);
      out = parseScriptJson(text); via = "groq";
    } catch (e) { note = `Groq failed (${String(e.message).slice(0, 140)}). A simple local script was made instead.`; }
  } else note = "No Groq key yet (Settings). A simple local script was made; add a free Groq key for real AI scripts.";
  if (!out) out = templateScript({ mode: m, input, lang, targetLength: opts.targetLength });
  if (m === "photo") out.scenes = out.scenes.map((s) => ({ ...s, image: photo, imageVia: "Your photo" }));
  return normDoc({ ...out, lang, mode: m, input, photo, aspects, options: opts, via, note, approved: false });
}
