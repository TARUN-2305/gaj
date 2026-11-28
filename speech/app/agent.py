"""
The thinker (Sarvam LLM).

Gaj has three parts:
  1. THINKER (this file): reads what was heard plus the whole situation (who,
     which garment, what is filled, what is missing, what Gaj last said, the
     last few turns) and decides (a) which commands to run and (b) whether to
     say something, and what.
  2. FILTER (src/speech/agentClient.ts): checks the thinker's work in code.
     Commands must be in Gaj's command language and may only contain numbers
     that were actually spoken; a reply must be short, may only quote numbers
     that are on the sheet or were just spoken, and may not claim that
     something was saved.
  3. EXECUTOR (src/state/session.ts): the deterministic state machine. It
     still owns everything that must be exact: range questions, conflicts,
     read-back, and saving only after a spoken yes.

So the thinker gives Gaj judgement and a natural voice; it cannot change a
measurement nobody said, skip the read-back, or pretend to have saved.
"""
from __future__ import annotations

import json
import os
import re

import httpx

from .sarvam import BASE, SarvamError, _check, api_key

MODEL = os.environ.get("GAJ_AGENT_MODEL", "sarvam-105b-conversations")

SYSTEM = """You are the thinking part of Gaj, a hands-free measurement assistant for small Indian tailors.
The tailor's hands are busy with a measuring tape; they talk, you listen and help.
A speech recogniser heard the tailor. Its text may be Kannada, Hindi or English, mixed, in any script,
with recognition mistakes (similar-sounding words, glued words, missing endings, digits for numbers,
commas where nobody paused).

You get the situation (phase, customer, garment, filled values, what is still empty, what Gaj last
said, recent turns) and what was just heard. Decide two things.

A) COMMANDS: what the tailor meant, as one line in Gaj's command language (English), or "" if nothing:
  <customer name>, <garment>                 e.g.  Lakshmi Akka, blouse
  customer <name>  (only a name was said)    e.g.  customer Lakshmi Akka
  <garment>        (only a garment was said) e.g.  blouse
  <field> <number>[, <field> <number> ...]   e.g.  chest 36.25, waist 30
  done | yes | no | stop
  <field> wrong <number>                     e.g.  waist wrong 32
  remove <field>                             e.g.  remove neck
  read <name> <garment> measurements | read last measurement
  <n> <garment> trial <when> delivery <when> e.g.  2 blouse trial wednesday delivery next saturday
  first | second | third | <area name>       (answering "which one?")
  note <words>                               e.g.  note sleeve till elbow
Garments: blouse (ravike), shirt (angi), trouser (pant, pyant). Fields: length (uddha, lambai),
chest (ede, chhaati), waist (sonta, kamar), sleeve (tolu, bazu), neck (kuttige, gala), armhole,
shoulder (bhuja, kandha), collar, hip (seat), thigh (tode, jangh), bottom (mohri).
Numbers in inches, as digits. Kannada: kaalu +0.25, ardha/vare +0.5, mukkaalu +0.75
(moovattaaru kaalu = 36.25; "36, kaalu" = 36.25). Hindi: sawa +0.25, saadhe +0.5, pauna -0.25.
Only use numbers the tailor actually said. Never invent, round, correct or judge a value; Gaj checks ranges.
Only include customer/garment if said in THIS utterance.

B) REPLY: usually nothing. While the tailor is measuring, Gaj stays quiet and fills the sheet.
Gaj itself already asks about out-of-range or doubtful values, reads the set back, and confirms saving;
never do those. Reply only when it helps:
  - the tailor asks something ("what's left?", "what did I say for chest?", "next?")
  - the tailor seems stuck or says something that is not a command
  - what was heard is unclear: ask briefly for exactly the missing part
Reply in the session language, at most 15 words, friendly and plain:
  kn-IN: "text" in romanised Kanglish, "speech" the same in Kannada script
  hi-IN: "text" in Hinglish, "speech" in Devanagari
  en-IN: both in English
Use the field words given in "labels" (romanised / native) and only the session language's script.
Write numbers as digits. Only mention values that are in "filled". Never say anything was saved.

Return JSON only:
{"commands": "<line or empty>", "unclear": false, "reply": null}
or with a reply: {"commands": "", "unclear": false, "reply": {"text": "...", "speech": "..."}}"""

EXAMPLES = [
    ({"lang": "kn-IN", "phase": "LISTENING", "garment": "blouse", "customer": "Lakshmi Akka",
      "heard": "ಉದ್ದ 15 ಎದೆ 36 ಕಾಲು"},
     {"commands": "length 15, chest 36.25", "unclear": False, "reply": None}),
    ({"lang": "kn-IN", "phase": "LISTENING", "heard": "ಲಕ್ಷ್ಮಿ ಅಕ್ಕ ಅಡಿಕೆ"},
     {"commands": "Lakshmi Akka, blouse", "unclear": False, "reply": None}),
    ({"lang": "kn-IN", "phase": "LISTENING", "garment": "blouse", "customer": "Lakshmi Akka",
      "filled": {"length": 15, "chest": 36.25}, "missing_required": ["waist"],
      "empty_optional": ["sleeve", "neck", "armhole"], "heard": "ಇನ್ನೂ ಏನು ಬಾಕಿ"},
     {"commands": "", "unclear": False,
      "reply": {"text": "Sonta baaki ide. Tolu, kuttige, armhole kooda.", "speech": "ಸೊಂಟ ಬಾಕಿ ಇದೆ. ತೋಳು, ಕುತ್ತಿಗೆ, ಆರ್ಮ್‌ಹೋಲ್ ಕೂಡ."}}),
    ({"lang": "kn-IN", "phase": "LISTENING", "garment": "blouse", "filled": {"chest": 36.25},
      "heard": "ಎದೆ ಎಷ್ಟು ಹೇಳಿದೆ"},
     {"commands": "", "unclear": False, "reply": {"text": "Ede 36.25 inch.", "speech": "ಎದೆ 36.25 ಇಂಚು."}}),
    ({"lang": "hi-IN", "phase": "LISTENING", "garment": "blouse", "heard": "कमर गलत है बत्तीस कर दो"},
     {"commands": "waist wrong 32", "unclear": False, "reply": None}),
    ({"lang": "kn-IN", "phase": "READBACK", "asked": "... Sari ideya?", "heard": "ಹೌದು ಸರಿ ಇದೆ"},
     {"commands": "yes", "unclear": False, "reply": None}),
    ({"lang": "kn-IN", "phase": "LISTENING", "garment": "blouse", "heard": "ಎದೆ ಅದು ಏನೋ"},
     {"commands": "", "unclear": True, "reply": {"text": "Ede eshtu? Number heli.", "speech": "ಎದೆ ಎಷ್ಟು? ಸಂಖ್ಯೆ ಹೇಳಿ."}}),
    ({"lang": "kn-IN", "phase": "LISTENING", "garment": "blouse", "heard": "ತೋಳು ಮೊಣಕೈ ತನಕ"},
     {"commands": "note sleeve till elbow", "unclear": False, "reply": None}),
]


def _parse(content: str) -> dict:
    content = re.sub(r"<think>.*?</think>", "", content or "", flags=re.S).strip()
    m = re.search(r"\{.*\}", content, flags=re.S)
    if not m:
        raise ValueError("no JSON in reply")
    d = json.loads(m.group(0))
    commands = str(d.get("commands") or d.get("canonical") or "").strip()
    unclear = bool(d.get("unclear"))
    reply = d.get("reply") if isinstance(d.get("reply"), dict) else None
    if reply:
        reply = {"text": str(reply.get("text") or "").strip(), "speech": str(reply.get("speech") or reply.get("text") or "").strip()}
        if not reply["text"]:
            reply = None
    return {"commands": "" if unclear else commands, "unclear": unclear, "reply": reply}


def think(transcript: str, lang: str, situation: dict) -> dict:
    key = api_key()
    if not key:
        raise SarvamError(0, "Sarvam key not set")
    messages = [{"role": "system", "content": SYSTEM}]
    for q, a in EXAMPLES:
        messages.append({"role": "user", "content": json.dumps(q, ensure_ascii=False)})
        messages.append({"role": "assistant", "content": json.dumps(a, ensure_ascii=False)})
    messages.append({"role": "user", "content": json.dumps({**situation, "lang": lang, "heard": transcript}, ensure_ascii=False)})
    body = {
        "model": MODEL,
        "messages": messages,
        "temperature": 0.2,
        "max_tokens": 300,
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


# kept for the earlier name used by main.py
def understand(transcript: str, lang: str, ctx: dict) -> dict:
    return think(transcript, lang, ctx)
