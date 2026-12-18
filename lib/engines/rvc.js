// OPTIONAL hook for Applio / RVC voice conversion (Applio is MIT licensed: https://github.com/IAHispano/Applio).
//
// STATUS IN v1.1.0: hook only, DISABLED by default. Nothing is installed by this app (no torch, no models).
// How it works when you switch it on (Settings > Voice changer > RVC):
//   - "rvcCommand" = full path to a program or .bat file YOU made that converts one file:
//         your-rvc.bat  "<input.wav>"  "<output.wav>"
//     Example .bat that calls Applio's command line (check Applio's docs for the exact flags of your version):
//         @echo off
//         cd /d "C:\Applio"
//         call env\python.exe core.py infer --input_path "%~1" --output_path "%~2" ^
//              --pth_path "logs\MyVoice\MyVoice.pth" --index_path "logs\MyVoice\MyVoice.index"
//   - The Voice changer tab then offers an extra preset "RVC (external)".
// RVC on a CPU-only laptop is slow (often several times longer than the audio) but it works for short clips.
import { execFile } from "child_process";
import fs from "fs";
import path from "path";

export const rvcReady = (s = {}) => !!(s.rvcEnabled && s.rvcCommand && fs.existsSync(s.rvcCommand));

// Arguments for execFile. .bat/.cmd files must go through cmd.exe (Node cannot start them directly).
export function rvcInvocation(command, input, output, platform = process.platform) {
  if (platform === "win32" && /\.(bat|cmd)$/i.test(command)) {
    return { file: process.env.ComSpec || "cmd.exe", args: ["/d", "/s", "/c", `""${command}" "${input}" "${output}""`], opts: { windowsVerbatimArguments: true } };
  }
  return { file: command, args: [input, output], opts: {} };
}

export async function rvcConvert(input, output, settings = {}) {
  if (!rvcReady(settings)) throw Object.assign(new Error("RVC hook is off or the program path is wrong (Settings > Voice changer)."), { code: "rvc-off", statusCode: 400 });
  const inv = rvcInvocation(settings.rvcCommand, input, output);
  await new Promise((res, rej) => execFile(inv.file, inv.args, { ...inv.opts, cwd: path.dirname(settings.rvcCommand), timeout: 60 * 60000, windowsHide: true, maxBuffer: 16 << 20 }, (e, _o, err) => (e ? rej(new Error("RVC program failed: " + String(err || e.message).slice(-300))) : res())));
  if (!fs.existsSync(output) || fs.statSync(output).size < 200) throw new Error("RVC program made no output file.");
  return output;
}
