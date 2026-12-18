# Speech -> text with faster-whisper (MIT, https://github.com/SYSTRAN/faster-whisper), CPU int8.
# Used by the Dubbing tab. Optional: installed by INSTALL.bat with  python -m pip install faster-whisper
# The audio is decoded by the app's own FFmpeg (passed with --ffmpeg), so PyAV is not needed for decoding.
# Output: one JSON object on stdout: {"language": "en", "duration": 12.3, "segments": [{"start":0,"end":2.1,"text":"..."}]}
# First use downloads the model once (base ~145 MB, small ~465 MB) into the Hugging Face cache folder.
import argparse, json, subprocess, sys

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--ffmpeg", default="ffmpeg")
    ap.add_argument("--model", default="base")
    ap.add_argument("--language", default="")
    a = ap.parse_args()
    try:
        import numpy as np
        from faster_whisper import WhisperModel
    except Exception as e:  # noqa
        print(json.dumps({"error": "faster-whisper is not installed: python -m pip install faster-whisper (" + str(e)[:120] + ")"}))
        return 3
    p = subprocess.run([a.ffmpeg, "-v", "error", "-i", a.input, "-vn", "-f", "s16le", "-ac", "1", "-ar", "16000", "-"], capture_output=True)
    if p.returncode != 0 or not p.stdout:
        print(json.dumps({"error": "Could not read the audio: " + p.stderr.decode("utf-8", "replace")[-200:]}))
        return 4
    audio = np.frombuffer(p.stdout, np.int16).astype(np.float32) / 32768.0
    model = WhisperModel(a.model, device="cpu", compute_type="int8")
    kw = {"beam_size": 5}
    if a.language:
        kw["language"] = a.language
    try:
        segs, info = model.transcribe(audio, vad_filter=True, **kw)
        segs = list(segs)
    except Exception:
        segs, info = model.transcribe(audio, **kw)
        segs = list(segs)
    out = {"language": info.language, "duration": round(len(audio) / 16000.0, 3),
           "segments": [{"start": round(s.start, 3), "end": round(s.end, 3), "text": s.text.strip()} for s in segs if s.text.strip()]}
    sys.stdout.write(json.dumps(out, ensure_ascii=True))
    return 0

if __name__ == "__main__":
    sys.exit(main())
