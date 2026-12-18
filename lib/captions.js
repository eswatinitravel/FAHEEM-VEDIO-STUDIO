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

// Caption look (v1.1.0 render options).
export const CAP_SIZE = { small: 0.8, medium: 1, large: 1.25, xl: 1.5 };
// ASS colours are &HAABBGGRR
export const CAP_COLOR = { white: "&H00FFFFFF", yellow: "&H0000FFFF", cyan: "&H00FFFF00", green: "&H005AE03F", pink: "&H00C76EFF", orange: "&H0000A5FF" };
export const CAP_ALIGN = { bottom: 2, middle: 5, top: 8 };

// Word-pop: the whole line stays on screen and the word being spoken is highlighted (colour) and pops
// (small scale animation). English only: Urdu keeps whole-line Nastaliq shaping and gets a line pop instead.
// Returns Dialogue text bodies with their own times: [{ start, end, body }]
export const HIGHLIGHT = "&H0000FFFF"; // yellow (used when the caption colour is white)
export function popEvents(line, color) {
  const pop = "\\fscx118\\fscy118\\t(0,120,\\fscx100\\fscy100)";
  if (URDU.test(line.text)) return [{ start: line.start, end: line.end, body: `{\\fscx85\\fscy85\\t(0,140,\\fscx100\\fscy100)}${assText(line.text)}` }];
  const words = String(line.text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const total = words.reduce((a, w) => a + w.length + 1, 0);
  const hl = !color || color === CAP_COLOR.white ? HIGHLIGHT : color;
  let t = line.start;
  return words.map((w, k) => {
    const d = ((line.end - line.start) * (w.length + 1)) / total;
    const body = words.map((x, j) => (j === k ? `{\\c${hl}&${pop}}${assText(x)}{\\r}` : assText(x))).join(" ");
    const ev = { start: t, end: k === words.length - 1 ? line.end : t + d, body }; t += d; return ev;
  });
}

// Ek scene ki ASS file. lines = timeChunks ka natija. title (intro/outro card ke liye bara text), watermark (kone mein).
// still = ek tasveer (placeholder card): text shuru se aakhir tak, fade nahi.
// cap = { size, color, pos, wordPop } (v1.1.0 caption style; defaults = v1.0 look)
export function buildAss({ w, h, lines = [], title = "", subtitle = "", watermark = "", duration = 5, still = false, cap = {} }) {
  const base = Math.round(h * (w > h ? 0.058 : 0.04)) * (w / h > 1.9 ? 0.85 : 1);
  const fs1 = Math.max(10, Math.round(base * (CAP_SIZE[cap.size] || 1)));
  const tf = Math.round(base);
  const chosen = CAP_COLOR[cap.color] || CAP_COLOR.white;
  const col = cap.wordPop ? CAP_COLOR.white : chosen; // word-pop: white line, chosen colour = highlight
  const sec = "&H00FFFFFF";
  const al = CAP_ALIGN[cap.pos] || 2;
  const mv = Math.round(h * 0.06), mh = Math.round(w * 0.06);
  const styles = [
    `Style: UR,${FONT_UR},${Math.round(fs1 * 2.05)},${col},&H00FFFFFF,&H00402000,&H96000000,0,0,0,0,100,100,0,0,1,${Math.max(2, Math.round(fs1 / 14))},2,${al},${mh},${mh},${mv},1`,
    `Style: EN,${FONT_EN},${fs1},${col},${sec},&H00402000,&H96000000,1,0,0,0,100,100,0,0,1,${Math.max(2, Math.round(fs1 / 14))},2,${al},${mh},${mh},${mv},1`,
    `Style: TITLE,${FONT_EN},${Math.round(tf * 1.7)},&H00FFFFFF,&H00FFFFFF,&H00803000,&H96000000,1,0,0,0,100,100,0,0,1,${Math.max(3, Math.round(tf / 9))},3,8,${mh},${mh},${Math.round(h * 0.08)},1`,
    `Style: TITLEUR,${FONT_UR},${Math.round(tf * 2.6)},&H00FFFFFF,&H00FFFFFF,&H00803000,&H96000000,1,0,0,0,100,100,0,0,1,${Math.max(3, Math.round(tf / 9))},3,8,${mh},${mh},${Math.round(h * 0.05)},1`,
    `Style: SUB,${FONT_EN},${Math.round(tf * 0.9)},&H0000E5FF,&H00FFFFFF,&H00402000,&H96000000,1,0,0,0,100,100,0,0,1,2,2,2,${mh},${mh},${Math.round(h * 0.08)},1`,
    `Style: WM,${FONT_EN},${Math.round(tf * 0.55)},&H50FFFFFF,&H00FFFFFF,&H64000000,&H00000000,1,0,0,0,100,100,0,0,1,1,0,9,${Math.round(w * 0.025)},${Math.round(w * 0.025)},${Math.round(h * 0.03)},1`,
  ];
  const ev = [];
  const style = (t) => (URDU.test(t) ? "UR" : "EN");
  for (const l of lines) {
    if (cap.wordPop) for (const e of popEvents(l, chosen)) ev.push(`Dialogue: 0,${assTime(e.start)},${assTime(e.end)},${style(l.text)},,0,0,0,,${e.body}`);
    else ev.push(`Dialogue: 0,${assTime(l.start)},${assTime(l.end)},${style(l.text)},,0,0,0,,${assText(l.text)}`);
  }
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
