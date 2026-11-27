"""
Open-source model catalogue and a background downloader.

Everything is public on Hugging Face (no login, no token). Files land in
MODELS_DIR (a Docker volume), so they are fetched once. The app works while
they download: the web client falls back to browser speech until a language
reports ready.
"""
from __future__ import annotations

import os
import threading
import time
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path

MODELS_DIR = Path(os.environ.get("MODELS_DIR", "/models"))
HF = "https://huggingface.co/{repo}/resolve/main/{path}"


@dataclass
class Pack:
    key: str
    kind: str  # "asr" | "tts"
    lang: str  # BCP-47, e.g. kn-IN
    name: str  # human name for the UI
    repo: str
    files: list[str]
    licence: str
    source: str
    whisper_lang: str = ""
    engine: str = ""  # asr: "conformer" | "whisper"; tts: "piper"
    state: str = "pending"  # pending | downloading | ready | error
    progress: float = 0.0
    error: str = ""
    lock: threading.Lock = field(default_factory=threading.Lock, repr=False)

    @property
    def dir(self) -> Path:
        return MODELS_DIR / self.key

    def path(self, name: str) -> Path:
        return self.dir / Path(name).name

    def present(self) -> bool:
        return all(self.path(f).exists() for f in self.files)


# Order matters: Kannada first (the default language), then Hindi, then English.
# ~560 MB in total.
_IC = ("hanning_window.json", "mel_filters.json", "model.int8.opt.onnx", "model.int8.opt.onnx.data", "vocab.txt")

PACKS: list[Pack] = [
    Pack(
        key="asr-kn", kind="asr", lang="kn-IN", name="IndicConformer · Kannada (AI4Bharat)",
        repo="nmukthap/vertexvoice-indic", files=[f"kn/{f}" for f in _IC], engine="conformer",
        licence="Apache-2.0 pack of AI4Bharat IndicConformer (MIT)", source="https://huggingface.co/nmukthap/vertexvoice-indic",
    ),
    Pack(
        key="tts-kn", kind="tts", lang="kn-IN", name="Piper · Kannada SYSPIN male",
        repo="micahchoo/piper-kn",
        files=["kn_IN-syspin_male-medium.onnx", "kn_IN-syspin_male-medium.onnx.json"],
        licence="CC-BY-4.0 data; Piper base (see card)", source="https://huggingface.co/micahchoo/piper-kn", engine="piper",
    ),
    Pack(
        key="asr-hi", kind="asr", lang="hi-IN", name="IndicConformer · Hindi (AI4Bharat)",
        repo="nmukthap/vertexvoice-indic", files=[f"hi/{f}" for f in _IC], engine="conformer",
        licence="Apache-2.0 pack of AI4Bharat IndicConformer (MIT)", source="https://huggingface.co/nmukthap/vertexvoice-indic",
    ),
    Pack(
        key="tts-hi", kind="tts", lang="hi-IN", name="Piper · Hindi pratham",
        repo="rhasspy/piper-voices",
        files=["hi/hi_IN/pratham/medium/hi_IN-pratham-medium.onnx", "hi/hi_IN/pratham/medium/hi_IN-pratham-medium.onnx.json"],
        licence="MIT (repo); see model card", source="https://huggingface.co/rhasspy/piper-voices",
    ),
    Pack(
        key="asr-en", kind="asr", lang="en-IN", name="Whisper tiny · English (OpenAI, int8)",
        repo="ippocode/indic-asr-onnx",
        files=[f"models/whisper-tiny/{f}" for f in ("encoder.int8.onnx", "decoder.int8.onnx", "tokens.txt")],
        licence="Apache-2.0", source="https://huggingface.co/openai/whisper-tiny", whisper_lang="en", engine="whisper",
    ),
    Pack(
        key="tts-en", kind="tts", lang="en-IN", name="Piper · English lessac",
        repo="rhasspy/piper-voices",
        files=["en/en_US/lessac/medium/en_US-lessac-medium.onnx", "en/en_US/lessac/medium/en_US-lessac-medium.onnx.json"],
        licence="MIT (repo); see model card", source="https://huggingface.co/rhasspy/piper-voices",
    ),
]


def pack_for(kind: str, lang: str) -> Pack | None:
    return next((p for p in PACKS if p.kind == kind and p.lang == lang), None)


def _download(p: Pack) -> None:
    p.dir.mkdir(parents=True, exist_ok=True)
    p.state = "downloading"
    total_files = len(p.files)
    for i, f in enumerate(p.files):
        target = p.path(f)
        if target.exists():
            p.progress = (i + 1) / total_files
            continue
        url = HF.format(repo=p.repo, path=f)
        tmp = target.with_suffix(target.suffix + ".part")
        req = urllib.request.Request(url, headers={"User-Agent": "gaj-speech/1.0"})
        with urllib.request.urlopen(req, timeout=60) as r, open(tmp, "wb") as out:
            size = int(r.headers.get("Content-Length") or 0)
            done = 0
            while chunk := r.read(1 << 20):
                out.write(chunk)
                done += len(chunk)
                if size:
                    p.progress = (i + done / size) / total_files
        tmp.replace(target)
    p.progress = 1.0
    p.state = "ready"


def download_all() -> None:
    """Runs once in a background thread at startup; retries failed packs."""
    for attempt in range(3):
        for p in PACKS:
            if p.state == "ready":
                continue
            if os.environ.get("GAJ_OFFLINE_ONLY") and not p.present():
                p.state, p.error = "error", "offline and not downloaded"
                continue
            try:
                _download(p)
                p.error = ""
            except Exception as e:  # network, disk
                p.state, p.error = "error", f"{type(e).__name__}: {e}"[:200]
        if all(p.state == "ready" for p in PACKS):
            return
        time.sleep(10 * (attempt + 1))


def start_background_download() -> None:
    for p in PACKS:
        if p.present():
            p.state, p.progress = "ready", 1.0
    threading.Thread(target=download_all, name="model-download", daemon=True).start()
