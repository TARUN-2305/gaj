"""
Optional cloud engine: Sarvam AI (https://docs.sarvam.ai).
Used only when SARVAM_API_KEY is set. Any failure falls back to the local
open-source engine, so a bad key, no credit or no network never breaks a session.
"""
from __future__ import annotations

import base64
import os
import re

import httpx

BASE = "https://api.sarvam.ai"
STT_MODEL = "saaras:v4"
TTS_MODEL = "bulbul:v4-flash"
TTS_SPEAKER = {
    "kn-IN": "chaitra_kn_conversation",
    "hi-IN": "simran_hi_assistant",
    "en-IN": "shubh_enhi_ads",
}
_PLACEHOLDERS = ("", "your-sarvam-api-key", "changeme", "xxx")


def api_key() -> str | None:
    k = (os.environ.get("SARVAM_API_KEY") or "").strip()
    return None if k.lower() in _PLACEHOLDERS or k.lower().startswith("your-") else k


class SarvamError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


# Last outcome, shown in /api/health so a wrong key or empty wallet is visible.
last_problem: str = ""


def _check(r: httpx.Response) -> None:
    global last_problem
    if r.status_code == 200:
        last_problem = ""
        return
    try:
        msg = r.json().get("error", {}).get("message", r.text)
    except Exception:
        msg = r.text
    last_problem = {
        403: "Sarvam key rejected",
        402: "Sarvam credits used up",
        429: "Sarvam rate limit",
    }.get(r.status_code, f"Sarvam error {r.status_code}")
    raise SarvamError(r.status_code, f"{last_problem}: {msg}"[:300])


def transcribe(wav: bytes, lang: str) -> tuple[str, float]:
    key = api_key()
    assert key
    r = httpx.post(
        f"{BASE}/speech-to-text",
        headers={"api-subscription-key": key},
        files={"file": ("utterance.wav", wav, "audio/wav")},
        data={"model": STT_MODEL, "mode": "transcribe", "language_code": lang},
        timeout=8,
    )
    _check(r)
    d = r.json()
    prob = d.get("language_probability")
    # Sarvam punctuates ("ಎದೆ 36, ಕಾಲು.") where the tailor did not pause; a comma
    # between a number and its fraction word would split "36¼" in two.
    text = re.sub(r"[,.;:!?।|]+", " ", d.get("transcript") or "")
    return " ".join(text.split()), float(prob) if isinstance(prob, (int, float)) else 0.9


def synthesize(text: str, lang: str) -> bytes:
    key = api_key()
    assert key
    r = httpx.post(
        f"{BASE}/text-to-speech",
        headers={"api-subscription-key": key, "Content-Type": "application/json"},
        json={
            "text": text[:2500],
            "language_code": lang,
            "model": TTS_MODEL,
            "speaker": TTS_SPEAKER.get(lang, TTS_SPEAKER["en-IN"]),
            "pace": 0.95,
            "speech_sample_rate": 22050,
            "output_audio_codec": "wav",
        },
        timeout=8,
    )
    _check(r)
    return base64.b64decode(r.json()["audios"][0])
