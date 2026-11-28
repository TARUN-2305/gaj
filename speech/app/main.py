"""
Gaj speech service.

  GET  /api/health          which engine serves each language, download progress, key status
  POST /api/asr?lang=kn-IN  body: WAV → {"transcript", "confidence", "engine", "ms"}
  POST /api/tts             {"text", "speech", "lang"} → audio/wav

Engine ladder per request: Sarvam (only if SARVAM_API_KEY is set) → local
open-source (Whisper via sherpa-onnx, Piper) → 503, and the browser falls back
to its own speech or the typed box. No key is ever required.
"""
from __future__ import annotations

import os
import threading
import time

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel

from . import agent, jarvis, local_engines, sarvam
from .audio import TARGET_RATE, decode_wav, resample, rms
from .models import PACKS, pack_for, start_background_download

LANGS = ("kn-IN", "hi-IN", "en-IN")
ENGINE = os.environ.get("GAJ_SPEECH_ENGINE", "auto").lower()  # auto | local | sarvam

app = FastAPI(title="Gaj speech", docs_url=None, redoc_url=None)
_warmed: set[str] = set()


def _warm_when_ready() -> None:
    while True:
        for p in PACKS:
            if p.state == "ready" and p.key not in _warmed:
                try:
                    local_engines.warm(p)
                    _warmed.add(p.key)
                except Exception as e:
                    p.state, p.error = "error", f"load failed: {e}"[:200]
        if all(p.key in _warmed or p.state == "error" for p in PACKS):
            return
        time.sleep(2)


@app.on_event("startup")
def startup() -> None:
    start_background_download()
    threading.Thread(target=_warm_when_ready, name="warm", daemon=True).start()


def _use_sarvam() -> bool:
    return ENGINE in ("auto", "sarvam") and sarvam.api_key() is not None


def _local_ready(kind: str, lang: str) -> bool:
    p = pack_for(kind, lang)
    return ENGINE in ("auto", "local") and p is not None and p.state == "ready"


def _engine_status(kind: str, lang: str) -> dict:
    p = pack_for(kind, lang)
    local = {
        "name": p.name if p else None,
        "state": p.state if p else "none",
        "progress": round(p.progress, 3) if p else 0,
        "error": p.error if p else "",
    }
    if _use_sarvam():
        primary = "sarvam"
    elif _local_ready(kind, lang):
        primary = "local"
    else:
        primary = "none"
    return {"engine": primary, "local": local}


@app.get("/api/health")
def health() -> dict:
    return {
        "ok": True,
        "mode": ENGINE,
        "sarvam": {
            "key": "set" if sarvam.api_key() else "not set",
            "problem": sarvam.last_problem,
        },
        "agent": {"engine": f"sarvam {agent.MODEL}" if _use_sarvam() else "none",
                  "note": "" if _use_sarvam() else "AI agent: key not set"},
        "jarvis": {"engine": f"groq {jarvis.MODEL}" if jarvis.available() else "none",
                   "problem": jarvis.last_problem},
        "asr": {lang: _engine_status("asr", lang) for lang in LANGS},
        "tts": {lang: _engine_status("tts", lang) for lang in LANGS},
        "packs": [
            {"key": p.key, "name": p.name, "licence": p.licence, "source": p.source, "state": p.state}
            for p in PACKS
        ],
    }


@app.post("/api/asr")
async def asr(request: Request, lang: str = "kn-IN") -> JSONResponse:
    if lang not in LANGS:
        raise HTTPException(400, f"lang must be one of {LANGS}")
    wav = await request.body()
    if not wav or len(wav) > 4_000_000:
        raise HTTPException(400, "send one utterance as WAV, under 4 MB")
    try:
        samples, rate = decode_wav(wav)
    except Exception as e:
        raise HTTPException(400, f"not a WAV file: {e}") from e
    samples = resample(samples, rate)
    if len(samples) < TARGET_RATE * 0.3 or rms(samples) < 0.003:
        return JSONResponse({"transcript": "", "confidence": 0.0, "engine": "none", "ms": 0})

    t0 = time.perf_counter()
    if _use_sarvam():
        try:
            text, conf = sarvam.transcribe(wav, lang)
            return JSONResponse({"transcript": text, "confidence": conf, "engine": "sarvam",
                                 "ms": int((time.perf_counter() - t0) * 1000)})
        except Exception:
            pass  # fall through to the open-source engine
    if not _local_ready("asr", lang):
        raise HTTPException(503, "speech model for this language is still downloading")
    text, conf = local_engines.transcribe(pack_for("asr", lang), samples)
    return JSONResponse({"transcript": text, "confidence": conf, "engine": "local",
                         "ms": int((time.perf_counter() - t0) * 1000)})


class AgentIn(BaseModel):
    transcript: str
    lang: str = "kn-IN"
    context: dict = {}


@app.post("/api/agent")
def agent_endpoint(body: AgentIn) -> JSONResponse:
    """Messy transcript → one canonical command line. 503 when no key, so the
    app uses the transcript directly with its rule-based parser."""
    if not _use_sarvam():
        raise HTTPException(503, "AI agent: key not set")
    t0 = time.perf_counter()
    try:
        out = agent.understand(body.transcript[:500], body.lang, body.context)
    except Exception as e:
        raise HTTPException(502, f"agent failed: {e}"[:200]) from e
    return JSONResponse({**out, "engine": f"sarvam {agent.MODEL}", "ms": int((time.perf_counter() - t0) * 1000)})


class JarvisIn(BaseModel):
    messages: list[dict]
    lang: str = "kn-IN"


@app.post("/api/jarvis")
def jarvis_endpoint(body: JarvisIn) -> JSONResponse:
    """One step of the tool-calling agent. The browser runs the tools."""
    if not jarvis.available():
        raise HTTPException(503, "Jarvis: Groq key not set")
    t0 = time.perf_counter()
    try:
        msg = jarvis.step(body.messages[-40:], body.lang)
    except Exception as e:
        raise HTTPException(502, f"jarvis failed: {e}"[:300]) from e
    return JSONResponse({"message": msg, "engine": f"groq {jarvis.MODEL}", "ms": int((time.perf_counter() - t0) * 1000)})


class TtsIn(BaseModel):
    text: str  # romanised line
    speech: str | None = None  # native-script line (Kannada / Devanagari)
    lang: str = "kn-IN"


@app.post("/api/tts")
def tts(body: TtsIn) -> Response:
    if body.lang not in LANGS:
        raise HTTPException(400, f"lang must be one of {LANGS}")
    line = (body.speech or body.text).strip()[:600]
    if not line:
        raise HTTPException(400, "empty text")
    if _use_sarvam():
        try:
            return Response(sarvam.synthesize(line, body.lang), media_type="audio/wav",
                            headers={"X-Engine": "sarvam"})
        except Exception:
            pass
    if not _local_ready("tts", body.lang):
        raise HTTPException(503, "voice for this language is still downloading")
    return Response(local_engines.synthesize(pack_for("tts", body.lang), line), media_type="audio/wav",
                    headers={"X-Engine": "local"})
