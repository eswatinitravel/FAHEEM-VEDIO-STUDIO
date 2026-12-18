// Small helper for CHECK.bat / INSTALL.bat:  node lib/doctor.mjs ffmpeg|ffprobe
// Prints the full path of the bundled program and exits 0, or prints nothing and exits 1.
import { createRequire } from "module";
import fs from "fs";
const require = createRequire(import.meta.url);
const what = process.argv[2] || "ffmpeg";
let p = null;
try {
  const m = require(what === "ffprobe" ? "ffprobe-static" : "ffmpeg-static");
  p = what === "ffprobe" ? m.path : m;
} catch {}
if (p && fs.existsSync(p)) { console.log(p); process.exit(0); }
process.exit(1);
