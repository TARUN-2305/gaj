"""
Live check of the Sarvam path (needs SARVAM_API_KEY):
  docker compose exec speech python agenttest.py

1. health, 2. Sarvam voice -> Sarvam recogniser round trip,
3. the agent on messy transcripts (what IndicConformer actually produced).
"""
import json
import time
import urllib.request

BASE = "http://127.0.0.1:8000"


def call(path, body=None, ctype="application/json"):
    req = urllib.request.Request(BASE + path, data=body, headers={"Content-Type": ctype} if body else {})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, r.read(), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read(), {}


h = json.loads(call("/api/health")[1])
print("sarvam:", h["sarvam"], "| agent:", h["agent"])

print("\n-- round trip: Sarvam voice -> Sarvam recogniser")
for lang, text in [("kn-IN", "ಎದೆ ಮೂವತ್ತಾರು ಕಾಲು, ಸೊಂಟ ಮೂವತ್ತು"), ("kn-IN", "ಲಕ್ಷ್ಮಿ ಅಕ್ಕ, ರವಿಕೆ"), ("hi-IN", "कमर सवा तीस, छाती छत्तीस")]:
    st, wav, hdr = call("/api/tts", json.dumps({"text": text, "speech": text, "lang": lang}).encode())
    if st != 200:
        print(lang, "TTS failed", st, wav[:200])
        continue
    t0 = time.time()
    st, out, _ = call(f"/api/asr?lang={lang}", wav, "audio/wav")
    d = json.loads(out) if st == 200 else {"error": out[:200]}
    print(f"{lang} said {text} | tts={hdr.get('x-engine')} | heard {d.get('transcript')} conf={d.get('confidence')} asr={d.get('engine')} {int((time.time()-t0)*1000)}ms")

print("\n-- agent on messy recogniser output")
CASES = [
    ("kn-IN", "ಲಕ್ಷ್ಮಿ ಅಕ್ಕ ಅಡಿಕೆ", {"phase": "LISTENING"}),
    ("kn-IN", "ಒದಧ ಹದಿನೈದು ಎದೆ ಮೂವತ್ತಾರ ಕಾಲು", {"phase": "LISTENING", "garment": "blouse", "customer": "Lakshmi Akka"}),
    ("kn-IN", "ಸೊಂಟ ತಪ್ಪಾಯ್ತು ಮೂವತ್ತೆರಡು ಮಾಡಿ", {"phase": "READBACK", "garment": "blouse"}),
    ("kn-IN", "ಹೌದು ಸರಿ ಇದೆ", {"phase": "READBACK", "asked": "Sari ideya?"}),
    ("kn-IN", "ಸುನೀತಾ ಅಕ್ಕನ ರವಿಕೆ ಅಳತೆ ಹೇಳಿ", {"phase": "LISTENING"}),
    ("hi-IN", "कमर गलत है बत्तीस कर दो", {"phase": "LISTENING", "garment": "blouse"}),
    ("kn-IN", "ಎದೆ ಅದು ಏನೋ", {"phase": "LISTENING", "garment": "blouse"}),
]
for lang, text, ctx in CASES:
    t0 = time.time()
    st, out, _ = call("/api/agent", json.dumps({"transcript": text, "lang": lang, "context": ctx}).encode())
    print(f"{text:40s} -> {out.decode()[:160]}  {int((time.time()-t0)*1000)}ms")
