// Picture upscaling.
//  1. Always: FFmpeg lanczos scaling + light unsharp (inside the render filter, see filters.js).
//  2. Optional: Real-ESRGAN ncnn (realesrgan-ncnn-vulkan, BSD-3-Clause, https://github.com/xinntao/Real-ESRGAN-ncnn-vulkan).
//     NOT bundled. Used only if the program is found on PATH or at Settings > "Real-ESRGAN program path".
//     It uses Vulkan; Intel Iris Xe supports Vulkan, so it can run on the laptop (slowly). Any error -> fallback.
import { execFile } from "child_process";
import fs from "fs";
import path from "path";

const EXE = process.platform === "win32" ? "realesrgan-ncnn-vulkan.exe" : "realesrgan-ncnn-vulkan";

export function findRealEsrgan(settingsPath = "", envPath = process.env.PATH || "") {
  if (settingsPath) {
    const p = fs.existsSync(settingsPath) && fs.statSync(settingsPath).isDirectory() ? path.join(settingsPath, EXE) : settingsPath;
    if (fs.existsSync(p)) return p;
  }
  for (const dir of envPath.split(path.delimiter).filter(Boolean)) {
    const p = path.join(dir.replace(/^"|"$/g, ""), EXE);
    try { if (fs.statSync(p).isFile()) return p; } catch {}
  }
  return null;
}

// Returns { file, note }. On any problem returns the original file and a note (never throws).
export async function aiUpscale(input, outDir, { exe, scale = 2, model = "realesrgan-x4plus" } = {}) {
  if (!exe) return { file: input, note: "AI upscale: realesrgan-ncnn-vulkan not found, used normal upscale." };
  const out = path.join(outDir, path.basename(input).replace(/\.[a-z]+$/i, "") + `-x${scale}.png`);
  if (fs.existsSync(out) && fs.statSync(out).size > 1000) return { file: out, note: "" };
  return new Promise((res) => execFile(exe, ["-i", input, "-o", out, "-n", model, "-s", String(scale), "-f", "png"], { cwd: path.dirname(exe), timeout: 10 * 60000, windowsHide: true }, (e) => {
    if (e || !fs.existsSync(out)) return res({ file: input, note: "AI upscale failed (" + String(e?.message || "no output").slice(0, 80) + "), used normal upscale." });
    res({ file: out, note: "" });
  }));
}
