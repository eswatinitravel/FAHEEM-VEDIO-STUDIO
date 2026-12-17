// Captions burned into the video with libass (ASS file). Urdu uses Noto Nastaliq Urdu, English uses Andika.
// Both fonts are OFL-licensed and live in assets/fonts. A .srt file is also written for YouTube.
// Reused from Faheem AI Dashboard v3.68.0 (lib/video-studio/captions.js).
import fs from "fs";
import path from "path";
import { FONTS } from "./paths.js";

export const URDU = /[\u0600-\u06FF]/;
export const FONT_UR = "Noto Nastaliq Urdu";
export const FONT_EN = "Andika";
export const fontsDir = () => FONTS;
export const fontsReady = () => fs.existsSync(path.join(FONTS, "NotoNastaliqUrdu.ttf")) && fs.existsSync(path.join(FONTS, "Andika-Regular.ttf"));

// Lambe text ke tukre: har tukra ~max harf (lafz nahi tootte). Nazm ki line (\n) apna tukra.
export function chunkCaption(text, max = 42) {
  const out = [];
  for (const line of String(text || "").split(/\n+/).map((l) => l.trim()).filter(Boolean)) {
    const words = line.split(/\s+/);
    let cur = "";
    for (const w of words) {
      if ((cur + " " + w).trim().length > max && cur) { out.push(cur); cur = w; } else cur = (cur + " " + w).trim();
    }
    if (cur) {
      // chhota aakhri tukra (jaise akela "انار") pichle ke saath, agar zyada lamba na ho
      const prev = out.length ? out[out.length - 1] : null;
      if (prev && cur.length < 10 && (prev + " " + cur).length <= max * 1.35) out[out.length - 1] = prev + " " + cur; else out.push(cur);
    }
  }
  return out;
}

// Tukron ka waqt: start..end ke beech harfon ke hisaab se. [{ text, start, end }]
export function timeChunks(chunks, start, end) {
  const total = chunks.reduce((a, c) => a + c.length, 0) || 1;
  const span = Math.max(0.5, end - start);
  let t = start;
  return chunks.map((c) => { const d = (span * c.length) / total; const x = { text: c, start: t, end: t + d }; t += d; return x; });
}

const pad2 = (n) => String(n).padStart(2, "0");
export function assTime(s) {
  const cs = Math.max(0, Math.round(s * 100));
  return `${Math.floor(cs / 360000)}:${pad2(Math.floor(cs / 6000) % 60)}:${pad2(Math.floor(cs / 100) % 60)}.${pad2(cs % 100)}`;
}
export function srtTime(s) {
  const ms = Math.max(0, Math.round(s * 1000));
  return `${pad2(Math.floor(ms / 3600000))}:${pad2(Math.floor(ms / 60000) % 60)}:${pad2(Math.floor(ms / 1000) % 60)},${String(ms % 1000).padStart(3, "0")}`;
}
const assText = (t) => String(t).replace(/[{}]/g, "").replace(/\\/g, "＼").replace(/\n/g, "\\N");

// Ek scene ki ASS file. lines = timeChunks ka natija. title (intro/outro card ke liye bara text), watermark (kone mein).
// still = ek tasveer (placeholder card): text shuru se aakhir tak, fade nahi.
export function buildAss({ w, h, lines = [], title = "", subtitle = "", watermark = "", duration = 5, still = false }) {
  const fs1 = Math.round(h * (w > h ? 0.058 : 0.04));
  const mv = Math.round(h * 0.06), mh = Math.round(w * 0.06);
  const styles = [
    `Style: UR,${FONT_UR},${Math.round(fs1 * 2.05)},&H00FFFFFF,&H00FFFFFF,&H00402000,&H96000000,0,0,0,0,100,100,0,0,1,${Math.max(2, Math.round(fs1 / 14))},2,2,${mh},${mh},${mv},1`,
    `Style: EN,${FONT_EN},${fs1},&H00FFFFFF,&H00FFFFFF,&H00402000,&H96000000,1,0,0,0,100,100,0,0,1,${Math.max(2, Math.round(fs1 / 14))},2,2,${mh},${mh},${mv},1`,
    `Style: TITLE,${FONT_EN},${Math.round(fs1 * 1.7)},&H00FFFFFF,&H00FFFFFF,&H00803000,&H96000000,1,0,0,0,100,100,0,0,1,${Math.max(3, Math.round(fs1 / 9))},3,8,${mh},${mh},${Math.round(h * 0.08)},1`,
    `Style: TITLEUR,${FONT_UR},${Math.round(fs1 * 2.6)},&H00FFFFFF,&H00FFFFFF,&H00803000,&H96000000,1,0,0,0,100,100,0,0,1,${Math.max(3, Math.round(fs1 / 9))},3,8,${mh},${mh},${Math.round(h * 0.05)},1`,
    `Style: SUB,${FONT_EN},${Math.round(fs1 * 0.9)},&H0000E5FF,&H00FFFFFF,&H00402000,&H96000000,1,0,0,0,100,100,0,0,1,2,2,2,${mh},${mh},${Math.round(h * 0.08)},1`,
    `Style: WM,${FONT_EN},${Math.round(fs1 * 0.55)},&H50FFFFFF,&H00FFFFFF,&H64000000,&H00000000,1,0,0,0,100,100,0,0,1,1,0,9,${Math.round(w * 0.025)},${Math.round(w * 0.025)},${Math.round(h * 0.03)},1`,
  ];
  const ev = [];
  const style = (t) => (URDU.test(t) ? "UR" : "EN");
  for (const l of lines) ev.push(`Dialogue: 0,${assTime(l.start)},${assTime(l.end)},${style(l.text)},,0,0,0,,${assText(l.text)}`);
  if (title) ev.push(`Dialogue: 1,${assTime(still ? 0 : 0.2)},${assTime(still ? duration : duration - 0.2)},${URDU.test(title) ? "TITLEUR" : "TITLE"},,0,0,0,,${still ? "" : "{\\fad(300,300)}"}${assText(title)}`);
  if (subtitle) ev.push(`Dialogue: 1,${assTime(still ? 0 : 0.5)},${assTime(still ? duration : duration - 0.2)},SUB,,0,0,0,,${still ? "" : "{\\fad(300,300)}"}${assText(subtitle)}`);
  if (watermark) ev.push(`Dialogue: 2,${assTime(0)},${assTime(duration)},WM,,0,0,0,,${assText(watermark)}`);
  return `[Script Info]\nScriptType: v4.00+\nPlayResX: ${w}\nPlayResY: ${h}\nWrapStyle: 0\nScaledBorderAndShadow: yes\nYCbCr Matrix: TV.709\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n${styles.join("\n")}\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${ev.join("\n")}\n`;
}

// Poori video ki .srt: cues = [{ text, start, end }] (poori video ke waqt par)
export function buildSrt(cues) {
  return cues.filter((c) => c.text && c.end > c.start).map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${String(c.text).trim()}\n`).join("\n");
}

// Title cards / local picture cards: move the big title to the middle of the frame.
export const centerTitle = (ass) => ass.replace(/(Style: TITLE(?:UR)?,(?:[^,]*,){17})8,/g, "$15,");
