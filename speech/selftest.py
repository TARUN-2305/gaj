"""
Round-trip self-test, no microphone needed:
  Piper speaks a phrase → Whisper transcribes it → print both.

  docker compose exec speech python selftest.py
"""
import json
import sys
import time
import urllib.request

BASE = "http://127.0.0.1:8000"
PHRASES = {
    "kn-IN": ["ಎದೆ ಮೂವತ್ತಾರು", "ಸೊಂಟ ಮೂವತ್ತು ಕಾಲು", "ಉದ್ದ ಹದಿನೈದು", "ಲಕ್ಷ್ಮಿ ಅಕ್ಕ ರವಿಕೆ"],
    "hi-IN": ["छाती छत्तीस", "कमर सवा तीस", "लंबाई पंद्रह"],
    "en-IN": ["chest thirty six", "waist thirty and a half"],
}


def call(path, body=None, ctype="application/json"):
    req = urllib.request.Request(BASE + path, data=body, headers={"Content-Type": ctype} if body else {})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read(), dict(r.headers)


def main() -> int:
    for _ in range(600):
        h = json.loads(call("/api/health")[0])
        waiting = [p["key"] for p in h["packs"] if p["state"] not in ("ready", "error")]
        if not waiting:
            break
        print("waiting for models:", waiting, flush=True)
        time.sleep(5)
    print(json.dumps({k: h[k] for k in ("sarvam", "asr", "tts")}, ensure_ascii=False, indent=1))

    failures = 0
    for lang, phrases in PHRASES.items():
        for text in phrases:
            try:
                wav, hdr = call("/api/tts", json.dumps({"text": text, "speech": text, "lang": lang}).encode())
                out = json.loads(call(f"/api/asr?lang={lang}", wav, "audio/wav")[0])
                print(f"{lang}  said: {text:24s} heard: {out['transcript']:30s} "
                      f"conf={out['confidence']:.2f} asr={out['engine']} tts={hdr.get('x-engine')} {out['ms']}ms")
            except Exception as e:
                failures += 1
                print(f"{lang}  {text}: FAILED {e}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
