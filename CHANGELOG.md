# Changelog

## 1.2.0 - 2026-12-21

### Added
- **Shot per scene**: Auto, Wide, Medium, Close-up, Extreme close-up, Low angle, High angle, Top-down, Dutch (tilted).
  The shot goes into the AI picture prompt (a changed shot makes a new picture; old cached pictures stay for Auto) and
  sets the framing on the user's own photo (close-up crops in; dutch tilts the frame about 4 degrees).
  The Groq script writer now suggests a shot for each scene.
- **More camera moves**: Tilt up, Tilt down, Push in (eased), Pull back (eased), Slow rotate, Handheld shake.
- **2.5D depth (beta)**: CPU parallax. The centre of the picture and the softly blurred background move at different
  speeds and zooms. The oval mask is drawn once per scene, so it is cheap.
- Rotation never shows black corners (the frame is enlarged just enough after rotating).
- INSTALL.bat opens the studio (START.bat) when the install finishes.

### Not done (needs a GPU)
- True 3D / 360 orbit camera, real AI motion clips (CogVideoX) and lip-sync stay off on this laptop.

## 1.1.0 - 2026-12-18

### Added
- **Render options panel** (saved per video; changing them keeps the script approval):
  - Resolution 480p / 720p / **1080p** (default) / 1440p (2K) / 2160p (4K), with a "slow on CPU" warning for 2K/4K.
    Rule: the resolution is the shorter side (1080p 9:16 = 1080x1920, 21:9 = 2520x1080); sizes are always even.
  - Aspect ratio 9:16, 16:9, 1:1, 4:5, 21:9 and "Both" (9:16 + 16:9).
  - Frame rate 24 / **30** / 60. Quality Draft / **Standard** / High (CRF 28 / 23 / 18) with a bitrate cap that scales with
    resolution and fps.
  - Picture style (Realistic, Cinematic, Anime, Cartoon, 3D, Watercolor) added to picture prompts; pictures are
    requested at the video's shape and size (long side up to 2048 px); lanczos upscale + light sharpen.
  - Optional AI upscale with Real-ESRGAN ncnn, used only if the program is found (PATH or Settings), else a note.
  - Camera per scene: Auto, Zoom in, Zoom out, Pan left, Pan right, Static (+ Parallax).
  - Transitions: None, Fade, Slide, Zoom, Blur (FFmpeg xfade).
  - Colour looks: None, Warm, Cool, Vintage, Cinematic, Black and white.
  - Caption style: size, colour, position (top / middle / bottom), animated word pop (English words; Urdu line pop,
    Nastaliq kept).
  - Background music on/off + volume, voice volume, voice changer preset on the TTS voice.
  - Logo / watermark (PNG upload, corner, opacity) on every scene and the title card.
  - Automatic thumbnail JPG (first picture + title + logo), downloadable.
  - Target length 15s / 30s / 60s / 3 min passed to the script writer (scene and word count).
- **Voice changer** tab: upload audio or video, choose Normal / Deeper (male) / Higher (female) / Child / Robot /
  Echo-hall / Radio-phone, download the result (video picture is copied unchanged). Optional Applio/RVC external hook,
  off by default (nothing installed).
- **Dubbing** tab: faster-whisper transcription (CPU, int8, base/small) through `lib/py/transcribe.py` -> Groq
  translation (or original text without a key) -> editable dub script with the same **approval gate** -> Edge TTS per line
  speed-fitted with atempo (0.75-1.6x) into its slot -> duck or replace the original sound -> optional burned captions
  and `.srt`.
- Lip-sync switch (experimental, needs GPU): disabled honest stub; README recommends MuseTalk on a GPU machine.
- **CHECK.bat** diagnostics (OK / MISSING for Node.js, npm, app files, FFmpeg, Python, edge-tts, faster-whisper, port).
- Developer setup: `.clinerules`, `.kilocode/rules/studio.md`, `DEV-SETUP.md` (English + Roman Urdu).
- `/api/health`, `/api/project/:id/options`, `/api/project/:id/logo`, `/api/upload`, `/api/voicefx`, `/api/dub/*`,
  `/tools-media/*` endpoints.
- Tests: 15 -> 38, including real FFmpeg renders (480p 9:16 with transition + look + logo + voice changer + word pop,
  1080p 16:9, 1:1 with fades), voice changer on every preset, thumbnail, dubbing pipeline, and server tests of every new
  endpoint. Optional real Edge TTS and real faster-whisper tests (`FVS_REAL_TTS=1`, `FVS_REAL_WHISPER=1`).

### Fixed (Windows install)
- INSTALL.bat detects being started from inside the ZIP (or with files missing) and explains "Extract All" instead of
  failing in `npm install`.
- Python is found as `python` **or** `py -3` (the Microsoft Store "python" alias is skipped); the app itself does the
  same (`lib/python.js`), so the voice works when only the `py` launcher exists. pip is always run as
  `python -m pip` with a `--user` retry.
- Node.js version (18+) and npm are checked with clear messages; every error path ends with `pause`.
- npm install is retried once, then run with `--ignore-scripts` if the FFmpeg download inside it is blocked (this made
  the whole install fail before; reproduced here behind a proxy: HTTP 407 from the ffmpeg-static download). The FFmpeg
  binary is then verified, re-downloaded (`npm rebuild ffmpeg-static`), taken from PATH, or installed with
  `winget install Gyan.FFmpeg` after asking.
- The "downloaded from the internet" mark is removed from the app files (Unblock-File) so START.bat is not blocked.
- Desktop shortcut paths are passed through an environment variable (folders with spaces or apostrophes work).
- START.bat: waits for `/api/health` (curl, PowerShell fallback) before opening the window; Edge app window with a
  default-browser fallback; no `timeout` command (it fails when input is redirected); shows the last log lines if the
  server does not start.
- The server writes its own log to `%USERPROFILE%\.faheem-video\server.log` (rotated at 2 MB), including startup errors
  and "port already in use".
- STOP.bat matches the exact port (4870, not 48701).
- `.gitattributes` keeps `*.bat` as CRLF; the ZIP is checked to contain CRLF .bat files.
- The ZIP ships without `node_modules` on purpose (FFmpeg binaries are platform specific); INSTALL.bat installs them.

## 1.0.0 - 2026-12-17
- First standalone release: idea / script / photo -> Urdu or English video (9:16, 16:9), Groq script, approval gate,
  Edge TTS, Nastaliq captions, music, YouTube / TikTok publishing, upload log.
