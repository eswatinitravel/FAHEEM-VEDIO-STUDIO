# FAHEEM VIDEO STUDIO

Free AI video maker that runs on your own Windows laptop.
Type an idea, paste a script, or drop a photo. Choose **Urdu** or **English**, and **9:16** (TikTok / Shorts), **16:9** (YouTube) or both.
The AI writes the script, you check and approve it, then your computer makes the video: pictures, voice, captions, music.
Then you can download it, or publish it to YouTube / TikTok with your own accounts.

*Roman Urdu:* Yeh free AI video banane wali app hai jo aap ke apne laptop par chalti hai. Idea likhein, script paste karein, ya photo lagayein. Urdu ya English chunein, aur 9:16 (TikTok / Shorts) ya 16:9 (YouTube) ya dono. AI script likhta hai, aap dekh kar approve karte hain, phir aap ka computer video banata hai. Phir download karein, ya apne account se YouTube / TikTok par bhejein.

Version 1.0.0 · MIT License · Made for: Dell Latitude 9430, 32 GB RAM, Windows, no graphics card needed.

---

## 1. Install (one time) / Install (sirf ek dafa)

1. Install **Node.js LTS** (if not already): open *Command Prompt* and run
   `winget install OpenJS.NodeJS.LTS`
2. Install **Python** (for the free voice): `winget install Python.Python.3.12`
3. Download this folder (green **Code** button > Download ZIP) and unzip it, for example to `C:\FaheemVideoStudio`.
4. Double-click **INSTALL.bat**. It installs the app and FFmpeg, installs the voice (`edge-tts`), and puts a **Faheem Video Studio** shortcut on your desktop.
5. Double-click the desktop shortcut (or **START.bat**). The app opens in its own Edge window at `http://localhost:4870`.
   To stop it: **STOP.bat**.

*Roman Urdu:* Pehle Node.js aur Python upar wali commands se lagayein. Folder unzip karein, **INSTALL.bat** par double-click. Phir desktop par **Faheem Video Studio** par double-click; app Edge ki apni window mein khulegi. Band karne ke liye **STOP.bat**.

## 2. Make a video / Video banayein

1. Pick **Idea** (AI writes everything) or **My script** (your words are kept). To use a photo, press the picture button and attach it.
2. Pick **Urdu** or **English**, and **9:16**, **16:9** or **Both**.
3. Press the send button. The script appears: title, description, tags and scenes. Change any text, move or delete scenes.
4. Press **Approve script**, then **Render video**. (Any change after approving needs a new approval.)
5. Watch the preview. Press **Download** (and **Subtitles (.srt)** if you want them for YouTube).

A 30-second 720p video takes about 1-3 minutes on the laptop (CPU only).

*Roman Urdu:* Idea ya apna script likhein, zaban aur format chunein, send dabayein. Script dikhega; jo chahein badlein. **Approve** dabayein, phir **Render**. Video dekh kar **Download** karein.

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
Not available in v1.0.0. The switch is shown but disabled; videos use free local motion (Ken Burns zoom/pan). Planned for v1.1 (see `lib/engines/cogvideox.js`).

---

## 5. Problems / Masle

| Problem | Fix |
|---|---|
| "FFmpeg not found" | Run INSTALL.bat again, or `winget install Gyan.FFmpeg` |
| No voice (silent video) | `python -m pip install -U edge-tts` (Microsoft sometimes changes things) |
| Window does not open | Run START.bat; log is in `%USERPROFILE%\.faheem-video\server.log` |
| Port 4870 busy | Run STOP.bat, then START.bat |
| YouTube "access blocked" | Add your Gmail as a Test user in Google Auth Platform > Audience |

## 6. For developers

```
npm install
npm test          # script->scenes, captions, settings, publish helpers, real 5 s FFmpeg render, server smoke test
npm start         # http://localhost:4870
FVS_REAL_TTS=1 npm test   # also calls the real Edge TTS (needs Python + edge-tts + internet)
```
Data folder can be changed with `FVS_HOME`, port with `FVS_PORT` (OAuth redirect URIs use the port).
GitHub Actions runs `npm test` on Ubuntu for every push and pull request.

Licenses: app code MIT (Faheem Ahmed). Fonts: SIL OFL 1.1. See NOTICE.md.
