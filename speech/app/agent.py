"""
Understanding agent (Sarvam LLM).

Turns whatever the tailor said, as heard by the recogniser (messy Kannada,
Hindi, English, mixed, misheard), into ONE line of Gaj's canonical command
language. The app's deterministic state machine then runs that line exactly
as before: range checks, one question at a time, read-back before save.

The agent never decides anything on its own. The app also checks that every
number in the canonical line was actually spoken in the original transcript.
"""
from __future__ import annotations

import json
import os
import re

import httpx

from .sarvam import BASE, SarvamError, _check, api_key

MODEL = os.environ.get("GAJ_AGENT_MODEL", "sarvam-105b-conversations")

SYSTEM = """You are the listening brain of Gaj, a hands-free measurement book for Indian tailors.
A speech recogniser heard the tailor. The text may be Kannada, Hindi or English, mixed, in any script,
and may contain recognition mistakes (similar-sounding words, glued words, missing endings).

Rewrite what the tailor MEANT as one line in Gaj's command language, in English, using only these forms:

  <customer name>, <garment>                 e.g.  Lakshmi Akka, blouse
  <field> <number>[, <field> <number> ...]   e.g.  chest 36.25, waist 30
  done            (finished measuring; Kannada aaytu/mugitu/saaku, Hindi ho gaya/bas)
  yes             (haan, haudu, sari, theek hai)
  no              (nahi, illa, beda)
  <field> wrong <number>                     e.g.  waist wrong 32
  remove <field>                             e.g.  remove neck
  read <name> <garment> measurements         e.g.  read Sunita blouse measurements
  read last measurement
  <n> <garment> trial <when> delivery <when> e.g.  2 blouse trial wednesday delivery next saturday
  first / second / third / <area name>       (answering "which one?")
  stop
  note <words>    (a description that is not a measurement, e.g. "note sleeve till elbow")

Garments: blouse (Kannada ravike, Hindi blouse), shirt (angi), trouser (pant, pyant).
Fields: length (uddha, lambai), chest (ede, chhaati, seena), waist (sonta, kamar), sleeve (tolu, bazu, kai uddha),
neck (kuttige, gala), armhole (kankula), shoulder (bhuja, kandha), collar, hip (seat), thigh (tode, jangh), bottom (mohri).
Numbers are inches; write digits with decimals. Kannada: kaalu +0.25, ardha/vare +0.5, mukkaalu +0.75
(moovattaaru kaalu = 36.25). Hindi: sawa X = X+0.25, saadhe X = X+0.5, pauna X = X-0.25, X-cha = X+0.25.
Kannada numbers: hattu 10, ippattu 20, moovattu 30, nalavattu 40; moovattaaru 36, moovatteradu 32.

Rules:
- Only include numbers that the tailor actually said. Never invent, round or "fix" a number.
- If you cannot tell what was meant, or a number is unclear, set "unclear": true and "canonical": "".
- Keep the customer's name as heard (in Latin letters). Only include the customer and garment if they were said in THIS utterance.
- Use the context: if Gaj just asked a question, the reply is usually an answer to it.
- The recogniser often writes numbers as digits ("ಎದೆ 36") and adds commas where nobody paused.
  A fraction word right after a number belongs to it: "36 ಕಾಲು" or "36, kaalu" = 36.25.
- Values may look unusual (a blouse length of 15 is normal). Never judge whether a value is
  plausible; Gaj checks ranges itself. Only mark "unclear" when you cannot tell what was said.

Reply with JSON only: {"canonical": "<one line>", "unclear": false}"""

EXAMPLES = [
    ("context: listening, garment blouse\nheard (kn-IN): ಎದೆ ಮೂವತ್ತಾರು ಕಾಲು ಸೊಂಟ ಮೂವತ್ತು",
     {"canonical": "chest 36.25, waist 30", "unclear": False}),
    ("context: listening, garment blouse\nheard (kn-IN): ಉದ್ದ 15 ಎದೆ 36 ಕಾಲು",
     {"canonical": "length 15, chest 36.25", "unclear": False}),
    ("context: listening, garment blouse\nheard (kn-IN): ತೋಳು 12 ಕುತ್ತಿಗೆ 7 ವರೆ",
     {"canonical": "sleeve 12, neck 7.5", "unclear": False}),
    ("context: listening, no customer yet\nheard (kn-IN): ಲಕ್ಷ್ಮಿ ಅಕ್ಕ ಅಡಿಕೆ",
     {"canonical": "Lakshmi Akka, blouse", "unclear": False}),
    ("context: read back, waiting for yes/no\nheard (kn-IN): ಹೌದು ಸರಿ ಇದೆ",
     {"canonical": "yes", "unclear": False}),
    ("context: listening, garment blouse\nheard (hi-IN): कमर गलत है बत्तीस कर दो",
     {"canonical": "waist wrong 32", "unclear": False}),
    ("context: listening, garment blouse\nheard (kn-IN): ಎದೆ ಅದು ಏನೋ",
     {"canonical": "", "unclear": True}),
]


def _context_line(ctx: dict) -> str:
    parts = [f"phase {ctx.get('phase', 'LISTENING')}"]
    if ctx.get("garment"):
        parts.append(f"garment {ctx['garment']}")
    if ctx.get("customer"):
        parts.append(f"customer {ctx['customer']}")
    if ctx.get("asked"):
        parts.append(f"Gaj just asked: {ctx['asked']}")
    if ctx.get("filled"):
        parts.append("filled: " + ", ".join(ctx["filled"]))
    return "context: " + "; ".join(parts)


def _parse(content: str) -> dict:
    content = re.sub(r"<think>.*?</think>", "", content or "", flags=re.S).strip()
    m = re.search(r"\{.*\}", content, flags=re.S)
    if not m:
        raise ValueError("no JSON in reply")
    d = json.loads(m.group(0))
    canonical = str(d.get("canonical") or "").strip()
    unclear = bool(d.get("unclear")) or not canonical
    return {"canonical": "" if unclear else canonical, "unclear": unclear}


def understand(transcript: str, lang: str, ctx: dict) -> dict:
    key = api_key()
    if not key:
        raise SarvamError(0, "Sarvam key not set")
    messages = [{"role": "system", "content": SYSTEM}]
    for q, a in EXAMPLES:
        messages.append({"role": "user", "content": q})
        messages.append({"role": "assistant", "content": json.dumps(a, ensure_ascii=False)})
    messages.append({"role": "user", "content": f"{_context_line(ctx)}\nheard ({lang}): {transcript}"})
    body = {
        "model": MODEL,
        "messages": messages,
        "temperature": 0.1,
        "max_tokens": 200,
        "response_format": {"type": "json_object"},
    }
    if MODEL == "sarvam-105b":
        body["reasoning_effort"] = None
    r = httpx.post(
        f"{BASE}/v1/chat/completions",
        headers={"api-subscription-key": key, "Content-Type": "application/json"},
        json=body,
        timeout=10,
    )
    _check(r)
    return _parse(r.json()["choices"][0]["message"].get("content") or "")
