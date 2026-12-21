# FAHEEM VIDEO STUDIO

Free AI video maker that runs on your own Windows laptop.
Type an idea, paste a script, or drop a photo. Choose **Urdu** or **English**, and **9:16** (TikTok / Shorts), **16:9** (YouTube), **1:1**, **4:5**, **21:9** or both 9:16 + 16:9.
New in 1.2.0: a **Shot** choice per scene (wide, close-up, low angle, top-down, dutch...), more camera moves (tilt, push in, pull back, slow rotate, handheld shake) and **2.5D depth** (a CPU parallax), and INSTALL.bat now opens the studio when it finishes.

New in 1.1.0: resolution up to 4K, frame rate, quality, picture style, camera moves, transitions, colour looks, caption style, logo, thumbnail, a **Voice changer** tab and a **Dubbing** tab.
The AI writes the script, you check and approve it, then your computer makes the video: pictures, voice, captions, music.
Then you can download it, or publish it to YouTube / TikTok with your own accounts.

*Roman Urdu:* Yeh free AI video banane wali app hai jo aap ke apne laptop par chalti hai. Idea likhein, script paste karein, ya photo lagayein. Urdu ya English chunein, aur 9:16 (TikTok / Shorts) ya 16:9 (YouTube) ya dono. AI script likhta hai, aap dekh kar approve karte hain, phir aap ka computer video banata hai. Phir download karein, ya apne account se YouTube / TikTok par bhejein.

Version 1.2.0 · MIT License · Made for: Dell Latitude 9430, 32 GB RAM, Windows, no graphics card needed.

---

## 1. Install (one time) / Install (sirf ek dafa)

1. Install **Node.js LTS** (if not already): open *Command Prompt* and run
   `winget install OpenJS.NodeJS.LTS`
2. Install **Python** (for the free voice): `winget install Python.Python.3.12`
3. Download `FAHEEM-VIDEO-STUDIO-v1.2.0.zip`. **Right-click it > Extract All...** (do not run anything from inside the ZIP). Any folder works, also one with spaces, e.g. `C:\FaheemVideoStudio`.
4. Open the extracted folder and double-click **INSTALL.bat**. If Windows shows "Windows protected your PC": *More info > Run anyway* (the script is plain text; you can open it in Notepad).
   It runs `npm install` (this also downloads FFmpeg for Windows), installs the voice with `python -m pip install edge-tts`, asks whether to install the optional speech-to-text for dubbing (`faster-whisper`), and puts a **Faheem Video Studio** shortcut on your desktop. The window stays open at the end so you can read any error.
5. Double-click the desktop shortcut (or **START.bat**). It starts the server, waits until it answers, then opens the app in its own Edge window (or your default browser) at `http://localhost:4870`.
   To stop it: **STOP.bat**. Something wrong? **CHECK.bat** prints OK / MISSING for every part.

The ZIP does **not** contain `node_modules`: FFmpeg binaries are different for Windows and Linux, so INSTALL.bat downloads the right ones once. After that the app works offline (except the online services you choose: Groq, pictures, Edge voice, uploads).

*Roman Urdu:* Pehle Node.js aur Python upar wali commands se lagayein. ZIP par right-click > **Extract All**, phir nikle hue folder mein **INSTALL.bat** par double-click (ZIP ke andar se mat chalayein). Windows "protected your PC" dikhaye to *More info > Run anyway*. Phir desktop par **Faheem Video Studio** par double-click; app Edge ki apni window mein khulegi. Band karne ke liye **STOP.bat**. Masla ho to **CHECK.bat** chalayein; woh har cheez ke saath OK ya MISSING likhta hai.

## 2. Make a video / Video banayein

1. Pick **Idea** (AI writes everything) or **My script** (your words are kept). To use a photo, press the picture button and attach it.
2. Pick **Urdu** or **English**, the shape (**9:16**, **16:9**, **1:1**, **4:5**, **21:9** or **Both**) and the target length (**15s**, **30s**, **60s**, **3 min**; the AI plans the number of scenes and words for it).
3. Press the send button. The script appears: title, description, tags and scenes. Change any text, move or delete scenes.
4. Open **Render options** (below the scenes) and choose how it should look (see the table). These are saved with the video and do **not** need a new approval. Each scene also has a **Camera** and a **Shot** choice.
5. Press **Approve script**, then **Render video**. (Any change to the script text after approving needs a new approval.)
6. Watch the preview. Press **Download**, **Subtitles (.srt)** and **Thumbnail** (JPG).

| Render option | Choices (default in bold) | Notes |
|---|---|---|
| Resolution | 480p, 720p, **1080p**, 1440p (2K), 2160p (4K) | The number is the shorter side: 1080p 9:16 = 1080x1920, 16:9 = 1920x1080, 1:1 = 1080x1080, 4:5 = 1080x1350, 21:9 = 2520x1080. 2K/4K show a warning: very slow on a CPU. |
| Aspect ratio | **9:16**, 16:9, 1:1, 4:5, 21:9, Both (9:16 + 16:9) | |
| Frames per second | 24, **30**, 60 | 60 fps takes about twice as long. |
| Quality | Draft (fast), **Standard**, High (slow) | x264 ultrafast/CRF 28, veryfast/CRF 23, slow/CRF 18; the bitrate cap grows with resolution and fps. |
| Picture style | Realistic, **Cinematic**, Anime, Cartoon, 3D, Watercolor | Added to every picture prompt. Pictures are requested at the video's shape (long side up to 2048 px) and scaled up with lanczos + light sharpening. |
| AI upscale | off | Uses **Real-ESRGAN ncnn** only if `realesrgan-ncnn-vulkan.exe` is on PATH or set in Settings; otherwise the normal upscale is used and a note says so. Not bundled (download it yourself from its GitHub releases, BSD-3-Clause). |
| Camera (per scene) | **Auto**, Zoom in, Zoom out, Pan left, Pan right, Tilt up, Tilt down, Push in, Pull back, Slow rotate, Handheld shake, Parallax, 2.5D depth (beta), Static | Moves on the picture, all on the CPU. 2.5D depth moves the centre and the background at different speeds. |
| Shot (per scene) | **Auto**, Wide, Medium, Close-up, Extreme close-up, Low angle, High angle, Top-down, Dutch (tilted) | Added to the AI picture prompt (a new picture is made) and sets the framing on your own photo. |
| Transition | None (cut), **Fade**, Slide, Zoom, Blur | FFmpeg xfade (fade, slideleft, zoomin, hblur), 0.5 s. |
| Colour look | **None**, Warm, Cool, Vintage, Cinematic, Black and white | FFmpeg eq / colorbalance / curves / hue. |
| Captions | on; size Small / **Medium** / Large / Extra large; colour **White**, Yellow, Cyan, Green, Pink, Orange; position Top / Middle / **Bottom**; word pop off | Word pop highlights each English word as it is spoken; Urdu lines pop in as a whole (Nastaliq shaping is kept). |
| Music / volumes | music on, music 18 %, voice 100 % | |
| Voice changer | **Normal**, Deeper (male), Higher (female), Child, Robot, Echo / hall, Radio / phone | Applied to the TTS voice. |
| Logo / watermark | none; corner **Top right**; opacity 80 % | Upload a PNG (transparent background works best). |
| Thumbnail | on | JPG: first picture + title + logo. |

Approximate render times on the Dell (CPU only) for a 30-second video: 720p about 1-3 minutes, 1080p about 2-5 minutes, 4K many times longer.

*Roman Urdu:* Idea ya apna script likhein, zaban, shakal (9:16, 16:9, 1:1, 4:5, 21:9) aur lambai (15s, 30s, 60s, 3 min) chunein, send dabayein. Script dikhega; jo chahein badlein. **Render options** mein resolution (480p se 4K), fps, quality, tasveer ka style, transition, rang, captions, music, awaz badalna aur logo chunein; inhein badalne par dobara approve ki zaroorat nahi. **Approve** dabayein, phir **Render**. Video dekh kar **Download**, **Subtitles** aur **Thumbnail** lein. 2K/4K is laptop par bohat aahista hain.

## 2b. Voice changer tab / Awaz badlein

Top bar > **Voice changer**. Upload an audio file (mp3, wav, m4a...) or a video (mp4, mov, mkv, webm), pick a voice
(Normal, Deeper male, Higher female, Child, Robot, Echo / hall, Radio / phone), press **Change voice**, then **Download**.
A video keeps its picture; only the sound changes. Everything runs with FFmpeg on your computer (pitch with the
`rubberband` filter when FFmpeg has it, otherwise asetrate + atempo).

**Optional Applio / RVC hook (off by default).** Real voice cloning (RVC) needs extra software this app does not install
(no torch, no models). If you already use **Applio** (MIT), make a small .bat that converts one file:
`your-rvc.bat "input.wav" "output.wav"` (see the example inside `lib/engines/rvc.js`), then Settings > *Applio / RVC hook*:
tick *Enable* and paste the .bat path. The Voice changer then offers **RVC (external)**. On a CPU-only laptop RVC is slow.

*Roman Urdu:* **Awaz badlein** tab mein audio ya video upload karein, awaz chunein (bhari mard, patli aurat, bacha, robot, goonj, radio), **Awaz badlein** dabayein aur download karein. Video ki tasveer wahi rehti hai. Applio/RVC sirf advanced users ke liye hai aur default band hai.

## 2c. Dubbing tab / Dubbing

Top bar > **Dubbing**. Upload a video, choose **Dub into** Urdu or English, press **Transcribe and translate**.
1. **faster-whisper** (MIT, runs on the CPU, model *base* or *small*, int8) turns the speech into timed lines.
   The first time it downloads the model once (base ~145 MB, small ~465 MB).
2. **Groq** (your free key) translates each line. Without a key the original text is kept and you can type the translation yourself.
3. You see the **dub script** (time, original, new line). Edit any line, then press **Approve**. Nothing is voiced before you approve; any edit removes the approval.
4. **Make dubbed video**: Edge TTS speaks each line (Urdu: Uzma), each line is speed-fitted into its time slot with atempo (0.75x to 1.6x), and the new voice is mixed over the video: **keep the original quietly underneath** (ducking) or **replace it completely**. Optional burned captions (Nastaliq for Urdu) and a `.srt` file.
   Lines that are still too long at 1.6x are cut at the next line; the app tells you how many, so you can shorten them.

If faster-whisper is missing the tab shows how to install it: `python -m pip install faster-whisper` (or `py -3 -m pip install faster-whisper`), or run INSTALL.bat again and answer **Y**.

*Roman Urdu:* **Dubbing** tab mein video upload karein, zaban chunein, **Text banayein aur tarjuma karein** dabayein. faster-whisper baat ko text banata hai (pehli dafa model download hota hai), Groq tarjuma karta hai. Har line dekh kar theek karein, **Approve** dabayein; tab hi nayi awaz banti hai. Asal awaz neeche halki rakhein ya bilkul hata dein. Captions aur .srt bhi mil sakte hain.

## 3. Publish / Publish karna

Nothing is ever uploaded unless you press a **Publish** button.

- **YouTube**: pick the video and the privacy (**Private** is the default), press *Publish to YouTube*. The app always sends the privacy you picked.
  Note: since 2 November 2026 YouTube no longer forces uploads from unverified API projects to private, and an upload *without* a privacy setting would become **public**. That is why this app always sets it.
- **TikTok**: press *Send to TikTok drafts*. The video goes to your TikTok inbox as a draft; open TikTok, tap the notification, edit and post. Unaudited TikTok apps cannot post public videos directly.
- **Website**: after a YouTube upload, an embed code appears. Press *Copy* and paste it into your website (for example SITE123: add an HTML/embed block).
- **Upload log**: top bar > *Upload log* shows what was uploaded, when, where, and the link.

*Roman Urdu:* Jab tak aap Publish nahi dabate, kuch upload nahi hota. YouTube par default **Private**. TikTok mein video draft ban kar inbox mein jati hai; wahan se post karein. Website ke liye YouTube ke baad embed code copy karein.

---

## 4. Setup steps (your own free keys) / Apni free keys

All keys are saved **only on this computer** in `%USERPROFILE%\.faheem-video\keys.json` (sign-in tokens in `tokens.json` in the same folder). They are never put in this folder or on GitHub.
Open the app > **Settings**, paste, press **Save**.

### A. Groq key (AI script) - free
1. Go to https://console.groq.com and sign in.
2. Left menu **API Keys** > **Create API Key** > copy it (starts with `gsk_`).
3. App > Settings > *Groq API key* > paste > Save.
Without a key the app still works, but it makes a very simple script.

### B. YouTube (Google Cloud OAuth client) - free
1. Go to https://console.cloud.google.com > create a project, e.g. *Faheem Video Studio*.
2. **APIs & Services > Library** > search **YouTube Data API v3** > **Enable**.
3. **Google Auth Platform** (OAuth consent screen) > Get started: app name, your email, Audience **External**.
   Under **Audience > Test users** add the Gmail of your YouTube channel.
   Under **Data access** add the scope `https://www.googleapis.com/auth/youtube.upload`.
4. **Clients > Create client** > Application type **Desktop app** > Create. Copy the **Client ID** and **Client secret**.
   (If you choose *Web application* instead, add this Authorized redirect URI: `http://localhost:4870/oauth/youtube/callback`.)
5. App > Settings > YouTube: paste Client ID and Client Secret > Save.
6. After a render, in the Publish card press **Connect YouTube**, sign in, allow. Done.
Note: while the Google app is in *Testing* mode, Google may ask you to connect again after about 7 days. Google also gives a daily upload quota.

### C. TikTok (developer app) - free
1. Go to https://developers.tiktok.com > log in > **Manage apps** > **Connect an app** (create).
2. Add products **Login Kit** (platform: **Desktop**) and **Content Posting API**. Scopes: `user.info.basic`, `video.upload`.
3. In Login Kit, add the Redirect URI: `http://localhost:4870/oauth/tiktok/callback/`
4. Copy the **Client key** and **Client secret** > App > Settings > TikTok > paste > Save.
5. Submit the app for review if TikTok asks; in sandbox mode only the accounts you add as testers can connect.
6. In the Publish card press **Connect TikTok**, sign in, allow.
Unaudited apps upload as drafts only and cannot post public directly (TikTok rule).

### D. Pictures (optional)
- **Pollinations** (default): free, but it now often asks for a key or balance. If it fails, the app uses a clean local card with the scene text.
- **Cloudflare FLUX** (free daily limit): Cloudflare dashboard > *AI > Workers AI > Use REST API* > create a token, copy the token and your Account ID into Settings and pick *Cloudflare FLUX*.
- **Local card**: fully offline.
- Your own **photo** always wins: attach it and every scene uses it with different camera moves.

### E. AI video clips (CogVideoX-Flash)
Not available yet. The switch is shown but disabled; videos use free local motion (Ken Burns zoom/pan, transitions). See `lib/engines/cogvideox.js` for the plan.

### F. Lip-sync (experimental, needs a GPU)
Shown in Settings and Render options but **disabled**: this laptop has no graphics card, and the open lip-sync models need one.
On a computer with an NVIDIA GPU we recommend **MuseTalk** (code MIT; check the licenses of the model files it downloads before
commercial use). **Wav2Lip is not used** because its license does not allow commercial use. Nothing is implemented beyond this honest switch.

## Honest limits / Seedhi baat
- True 3D / 360 orbit moves need a GPU video model; 2.5D depth is a CPU imitation.
- No real "AI motion video" on this CPU laptop: videos are pictures with camera moves, transitions, voice, captions and music.
- Lip-sync is off (needs a GPU). RVC voice cloning is an optional external hook only.
- 2K and 4K work but are slow on a CPU; 1080p is the sweet spot. 60 fps doubles the work.
- Free picture services have daily limits (Pollinations may answer "402 / needs a key"); then a clean local card is used.
- Edge TTS and Groq are online and unofficial/free tiers; they can change. Whisper and FFmpeg run offline.

*Roman Urdu:* Is laptop par asli AI motion video nahi banti: tasveer + camera movement + transition + awaz + captions + music. Lip-sync band hai (GPU chahiye). 2K/4K aahista hain; 1080p behtareen hai. Free tasveer services ki rozana had hoti hai; tab local card lagta hai.

---

## 5. Problems / Masle

| Problem | Fix |
|---|---|
| Not sure what is wrong | Run **CHECK.bat**: it prints OK / MISSING for Node.js, npm, app files, FFmpeg, Python, edge-tts, faster-whisper and port 4870 |
| INSTALL.bat closes or says files are missing | Extract the ZIP first (right-click > Extract All), then run INSTALL.bat from the extracted folder |
| "Windows protected your PC" | *More info > Run anyway* (INSTALL.bat then removes the download mark from the other files) |
| "FFmpeg not found" / FFmpeg download failed during install (proxy, antivirus) | INSTALL.bat now continues without it and offers `winget install Gyan.FFmpeg`; or run INSTALL.bat again later |
| No voice (silent video) | `python -m pip install -U edge-tts` (or `py -3 -m pip install -U edge-tts`) |
| Python opens the Microsoft Store | Install real Python: `winget install Python.Python.3.12`, then INSTALL.bat again |
| Dubbing says faster-whisper is missing | `python -m pip install faster-whisper`, then restart the studio |
| Window does not open | Run START.bat; it shows the last log lines. Full log: `%USERPROFILE%\.faheem-video\server.log` |
| Port 4870 busy | Run STOP.bat, then START.bat |
| 4K render takes very long | Normal on a CPU; use 1080p, or Draft quality to preview |
| YouTube "access blocked" | Add your Gmail as a Test user in Google Auth Platform > Audience |

## 6. For developers

```
npm install
npm test          # 38 tests: options, filter graphs, dubbing timing, settings, i18n, .bat checks, REAL FFmpeg renders
                  # (480p/1080p/1:1, voice changer, thumbnail, dub mix) and server smoke tests of every endpoint
npm start         # http://localhost:4870
FVS_REAL_TTS=1 npm test       # also calls the real Edge TTS (needs Python + edge-tts + internet)
FVS_REAL_WHISPER=1 npm test   # also a real faster-whisper transcription (downloads the "tiny" model once)
FVS_ONLY="render" npm test    # run only tests whose name contains the text
```
Data folder can be changed with `FVS_HOME`, port with `FVS_PORT` (OAuth redirect URIs use the port).
GitHub Actions runs `npm test` on Ubuntu for every push and pull request.
Working with an AI coding agent (Cline / Kilo Code, free Groq or offline Ollama): see **DEV-SETUP.md**. Project rules for
agents are in `.clinerules` and `.kilocode/rules/studio.md`. Changes per version: **CHANGELOG.md**.

Licenses: app code MIT (Faheem Ahmed). Fonts: SIL OFL 1.1. See NOTICE.md.
