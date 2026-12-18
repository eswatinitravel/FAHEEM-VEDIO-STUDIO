# Developer setup / Developer setup (Roman Urdu)

How to change FAHEEM VIDEO STUDIO yourself with a free AI coding agent inside VS Code, on the Dell laptop (no GPU).

*Roman Urdu:* VS Code mein free AI coding agent ke zariye FAHEEM VIDEO STUDIO mein khud tabdeeliyan kaise karein (Dell laptop, GPU ke baghair).

## 1. Install the tools / Tools install karein

1. **VS Code**: `winget install Microsoft.VisualStudioCode`
2. **Git**: `winget install Git.Git`
3. **Node.js LTS** (if not already): `winget install OpenJS.NodeJS.LTS`
4. Open the studio folder in VS Code: *File > Open Folder* (the folder that has `package.json`).
5. In the terminal (*Terminal > New Terminal*): `npm install` then `npm test` (all tests should say `ok`).

*Roman Urdu:* VS Code, Git aur Node.js upar wali commands se lagayein. Folder VS Code mein kholein, terminal mein `npm install` aur `npm test` chalayein.

## 2. Add an AI agent extension (choose one) / AI agent extension (koi ek)

- **Cline** (open source, Apache-2.0): Extensions (Ctrl+Shift+X) > search *Cline* > Install.
- **Kilo Code** (open source, Apache-2.0): Extensions > search *Kilo Code* > Install.

Both read the project rules automatically: `.clinerules` (Cline) and `.kilocode/rules/studio.md` (Kilo Code).
The rules tell the agent: keep the approval gate, keys only in `%USERPROFILE%\.faheem-video\keys.json`, no emojis in the
customer UI, Urdu voice Uzma (Edge TTS), Nastaliq captions, run `npm test` before commit, never commit keys.

*Roman Urdu:* Cline ya Kilo Code mein se ek lagayein. Dono project ke rules khud parhte hain.

## 3. Choose a free model / Free model chunein

### Option A - Groq (free, online, fast) - recommended
1. Go to https://console.groq.com > sign in > **API Keys** > **Create API Key** (starts with `gsk_`).
2. In Cline / Kilo Code settings: API provider **Groq**, paste the key, model e.g. `llama-3.3-70b-versatile`
   (or any coding model Groq lists for free).
3. The key stays in VS Code's settings. Never paste it into a project file and never commit it.

### Option B - Ollama (offline, on this CPU laptop)
1. `winget install Ollama.Ollama`
2. In a terminal: `ollama pull qwen2.5-coder:7b` (about 4.7 GB; 32 GB RAM is enough).
3. In Cline / Kilo Code: API provider **Ollama**, base URL `http://localhost:11434`, model `qwen2.5-coder:7b`.
4. On a CPU-only laptop it is slow (expect several seconds per line of answer). Good for small, focused changes.
   For big changes use Groq.

*Roman Urdu:* Groq free aur tez hai (internet chahiye). Ollama bilkul offline chalta hai magar is laptop par aahista hai;
chhoti tabdeeliyon ke liye theek hai.

## 4. How to ask the agent for a change / Agent se tabdeeli kaise mangein

Write one clear task at a time, for example:
- "Add a new caption colour 'red' to the render options. Add i18n keys in en and ru. Add a test. Run npm test."
- "The Urdu caption is too small at 480p. Make it a bit bigger only for 480p. Run npm test."
- "Explain what lib/dub.js fitPlan does. Do not change anything."

Tips:
- Say which file or feature. Ask for a test with every change.
- Ask it to run `npm test` and show the result.
- **Always read and approve each diff** before the agent applies it. Reject anything that touches keys, removes the
  approval gate, adds emojis to the UI, or adds paid services.
- Commit only after tests pass: `git add -A` then `git commit -m "what changed"`.

*Roman Urdu:* Ek waqt mein ek saaf kaam likhein. Har tabdeeli ke saath test mangein aur `npm test` chalwayein.
**Har diff khud parh kar approve karein.** Jo cheez keys ko chhuye, approval gate hataye, UI mein emoji daale ya paid
service jode, use reject karein. Test pass hon tab commit karein.

## 5. Useful commands / Kaam ki commands

```
npm test                  # all tests (real FFmpeg renders included; about 1-2 minutes on the laptop)
npm start                 # http://localhost:4870
FVS_REAL_TTS=1 npm test   # also the real Edge TTS (internet)
```
On Windows PowerShell set a variable like this: `$env:FVS_REAL_TTS=1; npm test`.
