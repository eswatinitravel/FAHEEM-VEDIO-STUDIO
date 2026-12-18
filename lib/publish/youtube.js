// YouTube upload with the YouTube Data API v3 (videos.insert, resumable upload) and OAuth 2.0 (user's OWN Google
// Cloud OAuth client; "Desktop app" type recommended). Redirect: http://localhost:4870/oauth/youtube/callback
// privacyStatus is ALWAYS sent explicitly (default "private"). Nothing uploads unless the user presses Publish.
// Note: Google says that since 2026-11-02 videos uploaded by unverified API projects may be public; earlier they
// were locked to private. We still default to private until the user picks.
import fs from "fs";
import crypto from "crypto";
import { readTokens, saveToken } from "../settings.js";

export const SCOPE = "https://www.googleapis.com/auth/youtube.upload";
export const PRIVACY = ["private", "unlisted", "public"];
export const redirectUri = (port) => `http://localhost:${port}/oauth/youtube/callback`;

const pending = new Map(); // state -> { verifier, at }
const b64url = (b) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function authUrl(settings, port) {
  if (!settings.youtubeClientId || !settings.youtubeClientSecret) throw Object.assign(new Error("Add your Google OAuth Client ID and Client Secret in Settings first."), { statusCode: 400 });
  const state = b64url(crypto.randomBytes(18));
  const verifier = b64url(crypto.randomBytes(48));
  pending.set(state, { verifier, at: Date.now() });
  const q = new URLSearchParams({ client_id: settings.youtubeClientId, redirect_uri: redirectUri(port), response_type: "code", scope: SCOPE, access_type: "offline", prompt: "consent", include_granted_scopes: "true", state, code_challenge: b64url(crypto.createHash("sha256").update(verifier).digest()), code_challenge_method: "S256" });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

export async function handleCallback({ code, state, error }, settings, port, fetchImpl = globalThis.fetch) {
  if (error) throw new Error("Google said: " + error);
  const p = pending.get(state);
  if (!p || Date.now() - p.at > 15 * 60000) throw new Error("Sign-in link expired or not started here. Press Connect YouTube again.");
  pending.delete(state);
  const r = await fetchImpl("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, client_id: settings.youtubeClientId, client_secret: settings.youtubeClientSecret, redirect_uri: redirectUri(port), grant_type: "authorization_code", code_verifier: p.verifier }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`Google token error ${r.status}: ${j.error_description || j.error || ""}`);
  return saveToken("youtube", { access_token: j.access_token, refresh_token: j.refresh_token || readTokens().youtube?.refresh_token || "", expires_at: Date.now() + (j.expires_in || 3600) * 1000 - 60000 });
}

export async function accessToken(settings, fetchImpl = globalThis.fetch) {
  const t = readTokens().youtube;
  if (!t) throw Object.assign(new Error("YouTube is not connected. Press Connect YouTube."), { statusCode: 400 });
  if (t.access_token && t.expires_at > Date.now()) return t.access_token;
  if (!t.refresh_token) throw Object.assign(new Error("YouTube sign-in expired. Press Connect YouTube again."), { statusCode: 400 });
  const r = await fetchImpl("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: settings.youtubeClientId, client_secret: settings.youtubeClientSecret, refresh_token: t.refresh_token, grant_type: "refresh_token" }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`YouTube refresh failed ${r.status}: ${j.error_description || j.error || ""}. Connect again.`);
  saveToken("youtube", { ...t, access_token: j.access_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000 - 60000 });
  return j.access_token;
}

// The videos.insert resource. privacyStatus always explicit; anything unknown -> "private".
export function insertBody({ title, description = "", tags = [], privacyStatus, madeForKids = false, categoryId = "22" }) {
  const privacy = PRIVACY.includes(privacyStatus) ? privacyStatus : "private";
  return {
    snippet: { title: String(title || "Video").replace(/[<>]/g, "").slice(0, 100), description: String(description || "").replace(/[<>]/g, "").slice(0, 4900), tags: (tags || []).map(String).slice(0, 15), categoryId: String(categoryId) },
    status: { privacyStatus: privacy, selfDeclaredMadeForKids: !!madeForKids, embeddable: true },
  };
}

export async function uploadVideo(file, meta, settings, { fetchImpl = globalThis.fetch, progress = () => {} } = {}) {
  const token = await accessToken(settings, fetchImpl);
  const size = fs.statSync(file).size;
  const body = insertBody(meta);
  const init = await fetchImpl("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Length": String(size), "X-Upload-Content-Type": "video/mp4" }, body: JSON.stringify(body),
  });
  if (!init.ok) { const t = await init.text(); throw new Error(`YouTube start failed ${init.status}: ${t.slice(0, 300)}`); }
  const loc = init.headers.get("location");
  if (!loc) throw new Error("YouTube gave no upload address.");
  progress({ step: "uploading", pct: 10 });
  const put = await fetchImpl(loc, { method: "PUT", headers: { "Content-Type": "video/mp4", "Content-Length": String(size) }, body: fs.readFileSync(file) });
  const j = await put.json().catch(() => ({}));
  if (!put.ok || !j.id) throw new Error(`YouTube upload failed ${put.status}: ${JSON.stringify(j).slice(0, 300)}`);
  progress({ step: "done", pct: 100 });
  return { id: j.id, url: `https://www.youtube.com/watch?v=${j.id}`, privacy: j.status?.privacyStatus || body.status.privacyStatus };
}

// Website embed snippet (shorts are tall).
export function embedSnippet(videoId, { vertical = false, title = "YouTube video" } = {}) {
  const id = String(videoId || "").replace(/[^A-Za-z0-9_-]/g, "");
  const [w, h] = vertical ? [315, 560] : [560, 315];
  return `<iframe width="${w}" height="${h}" src="https://www.youtube.com/embed/${id}" title="${String(title).replace(/"/g, "&quot;")}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
}
