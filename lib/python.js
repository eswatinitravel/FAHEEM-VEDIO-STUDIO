// Find a working Python 3 on this computer. Windows order: python -> py -3 (launcher) -> python3.
// The Microsoft Store "python" alias (which only opens the Store) fails the test and is skipped.
import { execFile } from "child_process";

const CANDIDATES = process.platform === "win32"
  ? [["python", []], ["py", ["-3"]], ["python3", []]]
  : [["python3", []], ["python", []]];

let cached = null, at = 0;
const run = (cmd, args, timeout = 15000) => new Promise((res) => execFile(cmd, args, { timeout, windowsHide: true, env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" } }, (e, out) => res(e ? null : String(out))));

// -> { cmd, pre } or null. pre = extra args before the script (e.g. ["-3"] for the py launcher)
export async function findPython(fresh = false) {
  if (!fresh && cached !== null && Date.now() - at < 300000) return cached || null;
  if (process.env.FVS_PYTHON) { cached = { cmd: process.env.FVS_PYTHON, pre: [] }; at = Date.now(); return cached; }
  for (const [cmd, pre] of CANDIDATES) {
    const out = await run(cmd, [...pre, "-c", "import sys; print(sys.version_info[0])"]);
    if (out && out.trim() === "3") { cached = { cmd, pre }; at = Date.now(); return cached; }
  }
  cached = false; at = Date.now();
  return null;
}

export async function hasModule(name) {
  if (!/^[A-Za-z_][A-Za-z0-9_.]*$/.test(name)) return false;
  const py = await findPython();
  if (!py) return false;
  return (await run(py.cmd, [...py.pre, "-c", `import ${name}`], 30000)) !== null;
}

export const pyLabel = (py) => (py ? [py.cmd, ...py.pre].join(" ") : "");
