// Test-only fakes, used ONLY when the environment variable FVS_TEST_FAKES=1 is set (npm test sets it for the
// server smoke test). No Python, no internet: a tone instead of Edge TTS, a fixed transcript instead of Whisper.
import { execFileSync } from "child_process";
import { FF } from "../lib/ff.js";

export async function speak(text, _voice, out) {
  const secs = Math.max(0.6, Math.min(6, String(text).length / 14)).toFixed(2);
  execFileSync(FF, ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", `sine=frequency=420:duration=${secs}`, "-c:a", "libmp3lame", "-b:a", "64k", out]);
  return out;
}
export async function transcribe() {
  return { language: "en", duration: 6, segments: [
    { start: 0.4, end: 2.0, text: "Welcome to beautiful Eswatini." },
    { start: 2.4, end: 4.0, text: "The mountains are green." },
    { start: 4.3, end: 5.6, text: "Thanks for watching." },
  ] };
}
export default { speak, transcribe };
