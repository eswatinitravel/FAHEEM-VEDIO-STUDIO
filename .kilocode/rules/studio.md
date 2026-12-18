# FAHEEM VIDEO STUDIO - rules for AI coding agents (Kilo Code). Same rules: .clinerules

## What this project is
- Local, free AI video maker for Windows (Node >= 18, ESM, no build step). Server: server.js on 127.0.0.1:4870.
- UI: plain HTML/CSS/JS in public/ (index.html, app.js, i18n.js, icons.js, style.css). Logic: lib/. Tests: test/run.js.
- Target laptop: Dell Latitude 9430, 32 GB RAM, Intel Iris Xe, NO dedicated GPU. Everything must run on the CPU.

## Hard rules (never break)
1. Approval gate: a video script must be APPROVED before render. Any script edit removes approval.
   The dubbing script works the same way. Never add a path that renders without approval.
2. Nothing uploads to YouTube/TikTok unless the user presses a Publish button. YouTube privacy is always sent (default private).
3. Keys/tokens live ONLY in %USERPROFILE%\.faheem-video\keys.json and tokens.json. Never write keys into the project
   folder, never log them, never print them, never commit them. The browser only sees masked values.
4. Customer UI has NO emojis. Use the inline SVG icons in public/icons.js (Lucide, ISC).
5. Every new UI label gets an i18n key in BOTH "en" and "ru" (Roman Urdu) in public/i18n.js. English is the default.
6. Urdu voice: Microsoft Edge TTS voice ur-PK-UzmaNeural (Uzma) via the edge-tts Python package (python -m edge_tts).
7. Urdu captions use the Noto Nastaliq Urdu font (assets/fonts, OFL). English captions use Andika.
8. Only free, open-source-friendly tools. No paid APIs by default. No non-commercial licensed code (e.g. Wav2Lip).
   Do not bundle large binaries (FFmpeg comes from ffmpeg-static at install time).
9. Windows first: quote every path (folders can contain spaces), .bat files keep CRLF line endings, use
   "python -m ..." (with "py -3" fallback) instead of bare commands on PATH.

## Workflow
- Read README.md and the files you change first. Keep changes small and focused.
- Run `npm test` before every commit; all tests must pass. Add a test for every new feature or bug fix.
- Never commit node_modules, keys.json, tokens.json, *.log or ZIP files.
- Show the diff and wait for the owner's approval before applying big changes.
