"""
AI4Bharat IndicConformer (per-language CTC packs, int8 ONNX) on onnxruntime.

Packs: https://huggingface.co/nmukthap/vertexvoice-indic (Apache-2.0), derived
from AI4Bharat IndicConformer (MIT). Trained on IndicVoices, i.e. natural,
conversational Indian speech, which is what a tailor's shop sounds like.

Featurizer = NeMo's AudioToMelSpectrogramPreprocessor: pre-emphasis 0.97,
25 ms Hann window / 10 ms hop, n_fft 512, 80 log-mel bands (the pack ships the
exact filterbank and window), per-feature normalisation. Decoding = greedy CTC.
Confidence = geometric mean of the emitted tokens' posteriors, which is a real
model score (unlike Whisper's), so the low-confidence rule works.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np

N_FFT = 512
HOP = 160
PREEMPH = 0.97


@dataclass
class Conformer:
    session: object
    window: np.ndarray  # [n_fft] (Hann window centred in n_fft)
    mel: np.ndarray  # [80, n_fft/2+1]
    vocab: list[str]
    blank: int

    @classmethod
    def load(cls, folder: Path, threads: int) -> "Conformer":
        import onnxruntime as ort

        opts = ort.SessionOptions()
        opts.intra_op_num_threads = threads
        sess = ort.InferenceSession(str(folder / "model.int8.opt.onnx"), opts, providers=["CPUExecutionProvider"])
        win = np.asarray(json.loads((folder / "hanning_window.json").read_text()), dtype=np.float32)
        full = np.zeros(N_FFT, np.float32)
        off = (N_FFT - len(win)) // 2
        full[off : off + len(win)] = win
        mel = np.asarray(json.loads((folder / "mel_filters.json").read_text()), dtype=np.float32)
        if mel.shape[0] != 80:
            mel = mel.T
        vocab = []
        for line in (folder / "vocab.txt").read_text(encoding="utf-8").splitlines():
            # lines look like "▁ಮ 1": token, space, index
            vocab.append(line.rsplit(" ", 1)[0] if " " in line.strip() else line)
        return cls(sess, full, mel, vocab, len(vocab) - 1)

    def features(self, x: np.ndarray) -> np.ndarray:
        x = np.append(x[0], x[1:] - PREEMPH * x[:-1]).astype(np.float32)
        x = np.pad(x, (N_FFT // 2, N_FFT // 2))
        n = 1 + (len(x) - N_FFT) // HOP
        frames = np.lib.stride_tricks.as_strided(x, (n, N_FFT), (x.strides[0] * HOP, x.strides[0])) * self.window
        power = np.abs(np.fft.rfft(frames, n=N_FFT)) ** 2
        feats = np.log(power @ self.mel.T + 2.0**-24).T  # [80, frames]
        mu = feats.mean(axis=1, keepdims=True)
        sd = feats.std(axis=1, ddof=1, keepdims=True) + 1e-5
        return ((feats - mu) / sd).astype(np.float32)

    def transcribe(self, x16k: np.ndarray) -> tuple[str, float]:
        x = np.concatenate([np.zeros(3200, np.float32), x16k.astype(np.float32), np.zeros(4800, np.float32)])
        feats = self.features(x)[None]
        inputs = self.session.get_inputs()
        logp = self.session.run(
            None, {inputs[0].name: feats, inputs[1].name: np.array([feats.shape[2]], np.int64)}
        )[0][0]
        ids = logp.argmax(-1)
        pieces: list[str] = []
        probs: list[float] = []
        prev = -1
        for t, i in enumerate(ids):
            if i != prev and i != self.blank:
                pieces.append(self.vocab[i])
                probs.append(float(np.exp(logp[t, i])))
            prev = i
        text = "".join(pieces).replace("▁", " ").replace("<unk>", "").strip()
        text = " ".join(text.split())
        if not probs or not text:
            return "", 0.0
        conf = float(np.exp(np.mean(np.log(np.maximum(probs, 1e-6)))))
        return text, round(conf, 3)
