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

## Added in 1.1.0
- **faster-whisper** (SYSTRAN/faster-whisper, MIT, Python) and its dependencies (CTranslate2, MIT; tokenizers, Apache-2.0;
  onnxruntime, MIT; huggingface_hub, Apache-2.0): OPTIONAL, installed by INSTALL.bat with pip if the user agrees, run as a
  separate program by `lib/py/transcribe.py`. Whisper model weights (OpenAI Whisper, MIT) are downloaded on first use
  from Hugging Face (Systran/faster-whisper-* conversions).
- **Real-ESRGAN ncnn Vulkan** (xinntao/Real-ESRGAN-ncnn-vulkan, BSD-3-Clause): OPTIONAL, NOT bundled. Used only if the user
  installs it and it is found on PATH or at the Settings path.
- **Applio** (IAHispano/Applio, MIT) / RVC: OPTIONAL external hook only, disabled by default. Nothing is installed or
  bundled; the user points Settings to their own program.
- **MuseTalk** (TMElyralab/MuseTalk, code MIT): mentioned in the README as a recommendation for GPU computers. Not used,
  not bundled. **Wav2Lip** is deliberately not used (non-commercial license).
- **FFmpeg filters** used (xfade, zoompan, colorbalance, curves, eq, unsharp, rubberband, afftfilt, aecho, sidechaincompress,
  libass): part of the FFmpeg build from ffmpeg-static (GPL-3.0-or-later), run as a separate program.
- **Cline** and **Kilo Code** (Apache-2.0) VS Code extensions, **Ollama** (MIT) and the **Qwen2.5-Coder** model
  (Apache-2.0): mentioned in DEV-SETUP.md as optional developer tools; not part of the app.
- New icons (video, mic, subtitles, sliders, image, audio-waveform, file) are Lucide (ISC), inline SVG in `public/icons.js`.
