// TikTok Content Posting API: "upload as draft" (inbox) flow with the user's OWN TikTok developer app
// (Login Kit for Desktop + Content Posting API, scope video.upload). Redirect: http://localhost:4870/oauth/tiktok/callback/
// The video lands in the TikTok app inbox as a draft; the user finishes and posts it inside TikTok.
// Unaudited apps cannot post public content (TikTok rule). Nothing uploads unless the user presses Publish.
import fs from "fs";
import crypto from "crypto";
import { readTokens, saveToken } from "../settings.js";

export const SCOPE = "user.info.basic,video.upload";
export const redirectUri = (port) => `http://localhost:${port}/oauth/tiktok/callback/`;
const pending = new Map();
const VCH = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
export const verifier = () => Array.from(crypto.randomBytes(64), (b) => VCH[b % VCH.length]).join("");
// TikTok desktop PKCE: code_challenge = hex(SHA256(code_verifier))
export const challenge = (v) => crypto.createHash("sha256").update(v).digest("hex");

export function authUrl(settings, port) {
  if (!settings.tiktokClientKey || !settings.tiktokClientSecret) throw Object.assign(new Error("Add your TikTok Client Key and Client Secret in Settings first."), { statusCode: 400 });
  const state = crypto.randomBytes(16).toString("hex");
  const v = verifier();
  pending.set(state, { v, at: Date.now() });
  const q = new URLSearchParams({ client_key: settings.tiktokClientKey, scope: SCOPE, response_type: "code", redirect_uri: redirectUri(port), state, code_challenge: challenge(v), code_challenge_method: "S256" });
  return `https://www.tiktok.com/v2/auth/authorize/?${q}`;
}

async function tokenCall(params, fetchImpl) {
  const r = await fetchImpl("https://open.tiktokapis.com/v2/oauth/token/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-cache" }, body: new URLSearchParams(params) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`TikTok token error ${r.status}: ${j.error_description || j.error || ""}`);
  return saveToken("tiktok", { access_token: j.access_token, refresh_token: j.refresh_token, open_id: j.open_id, expires_at: Date.now() + (j.expires_in || 86400) * 1000 - 60000 });
}

export async function handleCallback({ code, state, error, error_description }, settings, port, fetchImpl = globalThis.fetch) {
  if (error) throw new Error(`TikTok said: ${error} ${error_description || ""}`);
  const p = pending.get(state);
  if (!p || Date.now() - p.at > 15 * 60000) throw new Error("Sign-in link expired or not started here. Press Connect TikTok again.");
  pending.delete(state);
  return tokenCall({ client_key: settings.tiktokClientKey, client_secret: settings.tiktokClientSecret, code, grant_type: "authorization_code", redirect_uri: redirectUri(port), code_verifier: p.v }, fetchImpl);
}

export async function accessToken(settings, fetchImpl = globalThis.fetch) {
  const t = readTokens().tiktok;
  if (!t) throw Object.assign(new Error("TikTok is not connected. Press Connect TikTok."), { statusCode: 400 });
  if (t.expires_at > Date.now()) return t.access_token;
  if (!t.refresh_token) throw new Error("TikTok sign-in expired. Connect again.");
  return (await tokenCall({ client_key: settings.tiktokClientKey, client_secret: settings.tiktokClientSecret, grant_type: "refresh_token", refresh_token: t.refresh_token }, fetchImpl)).access_token;
}

const CHUNK = 10 * 1024 * 1024;
export function chunkPlan(size) {
  if (size <= 64 * 1024 * 1024) return { chunk_size: size, total_chunk_count: 1 };
  return { chunk_size: CHUNK, total_chunk_count: Math.floor(size / CHUNK) };
}

export async function uploadDraft(file, settings, { fetchImpl = globalThis.fetch, progress = () => {} } = {}) {
  const token = await accessToken(settings, fetchImpl);
  const size = fs.statSync(file).size;
  const plan = chunkPlan(size);
  const init = await fetchImpl("https://open.tiktokapis.com/v2/post/publish/inbox/video/init/", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=UTF-8" }, body: JSON.stringify({ source_info: { source: "FILE_UPLOAD", video_size: size, ...plan } }) });
  const j = await init.json().catch(() => ({}));
  if (!init.ok || j?.error?.code && j.error.code !== "ok") throw new Error(`TikTok init failed ${init.status}: ${j?.error?.code || ""} ${j?.error?.message || ""}`);
  const { upload_url, publish_id } = j.data || {};
  if (!upload_url) throw new Error("TikTok gave no upload address.");
  const buf = fs.readFileSync(file);
  for (let i = 0; i < plan.total_chunk_count; i++) {
    const start = i * plan.chunk_size;
    const end = i === plan.total_chunk_count - 1 ? size - 1 : start + plan.chunk_size - 1;
    const r = await fetchImpl(upload_url, { method: "PUT", headers: { "Content-Type": "video/mp4", "Content-Length": String(end - start + 1), "Content-Range": `bytes ${start}-${end}/${size}` }, body: buf.subarray(start, end + 1) });
    if (!r.ok) throw new Error(`TikTok upload failed ${r.status}`);
    progress({ step: "uploading", pct: Math.round(((i + 1) / plan.total_chunk_count) * 100) });
  }
  return { publish_id, note: "Sent to your TikTok inbox as a draft. Open TikTok, tap the notification, edit and post." };
}
