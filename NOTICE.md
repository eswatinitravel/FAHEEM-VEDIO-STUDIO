# Notices / third-party parts

- **Code origin**: the renderer, captions, motion, Edge TTS wrapper and scene parsing were extracted and adapted from
  Faheem Ahmed's own *Faheem AI Dashboard* (branch `feature/v3.68.0-video-studio`, commit `f49b5d6`). Same author, MIT here.
- **Fonts** (assets/fonts): Andika and Noto Nastaliq Urdu, SIL Open Font License 1.1 (license texts included next to the fonts).
- **Music** (assets/music-loop.mp3): made from math by `assets/make-music.py` (no recording), released CC0.
- **Icons**: Lucide (https://lucide.dev), ISC License. Copied as inline SVG paths in `public/icons.js`.
- **FFmpeg**: downloaded at install time by the npm packages `ffmpeg-static` (GPL-3.0-or-later) and `ffprobe-static`.
  The binaries are not stored in this repository. The app runs FFmpeg as a separate program.
- **edge-tts** (rany2/edge-tts, LGPL-3.0, Python): installed by INSTALL.bat with pip and run as a separate program.
  It uses Microsoft Edge's online "Read aloud" voices; this is unofficial and may break (fix: `pip install -U edge-tts`).
- **Pollinations / Cloudflare Workers AI / Groq / YouTube / TikTok**: online services used only with the user's own
  accounts and keys, under their own terms.
