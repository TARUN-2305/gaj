"""Open-source engines: sherpa-onnx Whisper (speech-to-text) and Piper (text-to-speech)."""
from __future__ import annotations

import io
import os
import re
import threading
import wave

import numpy as np

from .audio import TARGET_RATE, encode_wav
from .models import Pack

THREADS = max(1, min(4, (os.cpu_count() or 2)))

_asr: dict[str, object] = {}
_tts: dict[str, object] = {}
_locks: dict[str, threading.Lock] = {}


def _lock(key: str) -> threading.Lock:
    return _locks.setdefault(key, threading.Lock())


# ---- speech to text ----------------------------------------------------------

def _recognizer(p: Pack):
    rec = _asr.get(p.key)
    if rec is None:
        import sherpa_onnx

        rec = sherpa_onnx.OfflineRecognizer.from_whisper(
            encoder=str(p.path("encoder.int8.onnx")),
            decoder=str(p.path("decoder.int8.onnx")),
            tokens=str(p.path("tokens.txt")),
            language=p.whisper_lang,
            task="transcribe",
            num_threads=THREADS,
        )
        _asr[p.key] = rec
    return rec


_REPEAT = re.compile(r"(\b\S+\b)(?:\s+\1){3,}")


def transcribe(p: Pack, samples: np.ndarray) -> tuple[str, float]:
    """Returns (text, confidence)."""
    if p.engine == "conformer":
        with _lock(p.key):
            model = _asr.get(p.key)
            if model is None:
                from .conformer import Conformer

                model = Conformer.load(p.dir, THREADS)
                _asr[p.key] = model
            return model.transcribe(samples)  # type: ignore[attr-defined]
    return _whisper(p, samples)


def _whisper(p: Pack, samples: np.ndarray) -> tuple[str, float]:
    """Whisper gives no score, so confidence is a conservative heuristic:
    empty or looping output is treated as unsure."""
    # The fine-tuned Indic Whisper packs stop after the first word unless the
    # phrase is framed by silence (measured: "छाती छ" → "छाती छत्तीस").
    padded = np.concatenate([
        np.zeros(int(TARGET_RATE * 0.4), np.float32),
        samples.astype(np.float32),
        np.zeros(int(TARGET_RATE * 1.0), np.float32),
    ])
    with _lock(p.key):
        rec = _recognizer(p)
        stream = rec.create_stream()
        stream.accept_waveform(TARGET_RATE, padded)
        rec.decode_stream(stream)
        text = (stream.result.text or "").strip()
    if not text:
        return "", 0.0
    if _REPEAT.search(text) or len(text) > 300:
        return text, 0.4  # classic Whisper loop on noise
    return text, 0.85


# ---- text to speech ----------------------------------------------------------

def _voice(p: Pack):
    v = _tts.get(p.key)
    if v is None:
        from piper import PiperVoice

        onnx = next(f for f in p.files if f.endswith(".onnx"))
        v = PiperVoice.load(str(p.path(onnx)))
        _tts[p.key] = v
    return v


def synthesize(p: Pack, text: str) -> bytes:
    with _lock(p.key):
        voice = _voice(p)
        rate = int(voice.config.sample_rate)
        if hasattr(voice, "synthesize_wav"):  # piper-tts >= 1.3
            buf = io.BytesIO()
            with wave.open(buf, "wb") as w:
                voice.synthesize_wav(text, w)
            return buf.getvalue()
        pcm = b"".join(chunk.audio_int16_bytes for chunk in voice.synthesize(text))
        return encode_wav(pcm, rate)


def warm(p: Pack) -> None:
    """Load into memory so the first real request is fast."""
    if p.kind == "asr":
        transcribe(p, np.zeros(TARGET_RATE // 2, dtype=np.float32))
    else:
        synthesize(p, "ok")
