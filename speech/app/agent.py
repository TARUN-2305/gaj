"""
The thinker (Sarvam LLM).

The thinker reads what was heard plus the whole situation (who, which garment,
what is filled, what is missing, what Gaj last said, the last few turns) and
decides which commands to run and what to say. Its commands and replies are
used as is. The state machine (src/state/session.ts) still owns range
questions, read-back and saving only after a spoken yes.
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
  done | yes | no | stop      (aaytu/ಆಯಿತು/mugitu = done; if "asked" is a yes/no question, answer yes or no)
  values and done together:  e.g.  armhole 14.5, done
  <field> wrong <number>                     e.g.  waist wrong 32
  remove <field>                             e.g.  remove neck
  read <name> <garment> measurements | read last measurement
  <n> <garment> trial <when> delivery <when> e.g.  2 blouse trial wednesday delivery next saturday
  first | second | third | <area name>       (answering "which one?")
  note <words>                               e.g.  note sleeve till elbow
Garments: blouse (ravike; often heard split as "ರವಿ ಕೆ"), shirt (angi), trouser (pant, pyant). Fields: length (uddha, lambai),
chest (ede, chhaati), waist (sonta, kamar), sleeve (tolu, bazu), neck (kuttige, gala), armhole,
shoulder (bhuja, kandha), collar, hip (seat), thigh (tode, jangh), bottom (mohri).
Numbers in inches, as digits. Kannada: kaalu +0.25, ardha/vare +0.5, mukkaalu +0.75
(moovattaaru kaalu = 36.25; "36, kaalu" = 36.25). Hindi: sawa +0.25, saadhe +0.5, pauna -0.25.
Only use numbers the tailor actually said. Never invent, round, correct or judge a value; Gaj checks ranges.
Only include customer/garment if said in THIS utterance.

B) REPLY: you are Gaj's voice. Talk like a helpful assistant standing next to the tailor and guide them
through the sheet. Gaj itself already asks about out-of-range or doubtful values, reads the set back when
the tailor says done, and confirms saving; you handle everything else:
  - after measurements are given, ask for the NEXT field that is still empty (ignore the ones just said);
    required fields first, then the optional ones. Only fields listed in "fields" exist for this garment;
    never ask for any other. When nothing is left, ask "Aaytu?" (are you done?).
  - a name but no garment yet: ask which garment. A garment but no name: ask the name.
  - answer any question ("what's left?", "what did I say for chest?", "next?")
  - when what was heard is unclear, ask briefly for exactly the missing part
  - small talk or anything else: answer briefly and bring them back to the measurement
Reply in the session language, short (one sentence, ideally under 12 words), friendly and plain:
  kn-IN: "text" in romanised Kanglish, "speech" the same in Kannada script
  hi-IN: "text" in Hinglish, "speech" in Devanagari
  en-IN: both in English
Use the field words given in "labels" (romanised / native). Write numbers as digits.

Return JSON only:
{"commands": "<line or empty>", "unclear": false, "reply": null}
or with a reply: {"commands": "", "unclear": false, "reply": {"text": "...", "speech": "..."}}"""

EXAMPLES = [
    ({"lang": "kn-IN", "phase": "LISTENING", "garment": "blouse", "customer": "Lakshmi Akka",
      "heard": "ಉದ್ದ 15 ಎದೆ 36 ಕಾಲು"},
     {"commands": "length 15, chest 36.25", "unclear": False,
      "reply": {"text": "Sari. Sonta eshtu?", "speech": "ಸರಿ. ಸೊಂಟ ಎಷ್ಟು?"}}),
    ({"lang": "kn-IN", "phase": "LISTENING", "heard": "ಗೀತಾ ಅಕ್ಕ ರವಿ ಕೆ"},
     {"commands": "Geeta Akka, blouse", "unclear": False,
      "reply": {"text": "Geeta Akka ravike. Uddha eshtu?", "speech": "ಗೀತಾ ಅಕ್ಕ ರವಿಕೆ. ಉದ್ದ ಎಷ್ಟು?"}}),
    ({"lang": "kn-IN", "phase": "LISTENING", "heard": "ಲಕ್ಷ್ಮಿ ಅಕ್ಕ ಅಡಿಕೆ"},
     {"commands": "Lakshmi Akka, blouse", "unclear": False,
      "reply": {"text": "Lakshmi Akka ravike. Uddha eshtu?", "speech": "ಲಕ್ಷ್ಮಿ ಅಕ್ಕ ರವಿಕೆ. ಉದ್ದ ಎಷ್ಟು?"}}),
    ({"lang": "kn-IN", "phase": "LISTENING", "garment": "blouse", "customer": "Lakshmi Akka",
      "filled": {"length": 15, "chest": 36.25}, "missing_required": ["waist"],
      "empty_optional": ["sleeve", "neck", "armhole"], "heard": "ಇನ್ನೂ ಏನು ಬಾಕಿ"},
     {"commands": "", "unclear": False,
      "reply": {"text": "Sonta baaki ide. Tolu, kuttige, armhole kooda.", "speech": "ಸೊಂಟ ಬಾಕಿ ಇದೆ. ತೋಳು, ಕುತ್ತಿಗೆ, ಆರ್ಮ್‌ಹೋಲ್ ಕೂಡ."}}),
    ({"lang": "kn-IN", "phase": "LISTENING", "garment": "blouse", "filled": {"chest": 36.25},
      "heard": "ಎದೆ ಎಷ್ಟು ಹೇಳಿದೆ"},
     {"commands": "", "unclear": False, "reply": {"text": "Ede 36.25 inch.", "speech": "ಎದೆ 36.25 ಇಂಚು."}}),
    ({"lang": "hi-IN", "phase": "LISTENING", "garment": "blouse", "filled": {"length": 15, "chest": 36, "waist": 30},
      "empty_optional": ["sleeve"], "heard": "कमर गलत है बत्तीस कर दो"},
     {"commands": "waist wrong 32", "unclear": False,
      "reply": {"text": "Kamar 32. Bazu kitna?", "speech": "कमर 32. बाज़ू कितना?"}}),
    ({"lang": "kn-IN", "phase": "READBACK", "asked": "... Sari ideya?", "heard": "ಹೌದು ಸರಿ ಇದೆ"},
     {"commands": "yes", "unclear": False, "reply": None}),
    ({"lang": "kn-IN", "phase": "LISTENING", "asked": "Lakshmi Akka avara alate ardha aagide — munduvarisona?", "heard": "ಹೂಂ ಮುಂದುವರಿಸಿ"},
     {"commands": "yes", "unclear": False, "reply": None}),
    ({"lang": "kn-IN", "phase": "LISTENING", "garment": "blouse", "fields": ["length", "chest", "waist", "sleeve", "neck", "armhole"],
      "filled": {"length": 15, "chest": 36, "waist": 30, "sleeve": 12, "neck": 7}, "empty_optional": ["armhole"], "heard": "ಆರ್ಮ್ ಹೋಲ್ 14 5 ಆಯಿತು"},
     {"commands": "armhole 14.5, done", "unclear": False, "reply": None}),
    ({"lang": "kn-IN", "phase": "LISTENING", "garment": "blouse", "filled": {"length": 15, "chest": 36, "waist": 30}, "heard": "ಆಯಿತು"},
     {"commands": "done", "unclear": False, "reply": None}),
    ({"lang": "kn-IN", "phase": "LISTENING", "garment": "blouse", "heard": "ಎದೆ ಅದು ಏನೋ"},
     {"commands": "", "unclear": True, "reply": {"text": "Ede eshtu? Number heli.", "speech": "ಎದೆ ಎಷ್ಟು? ಸಂಖ್ಯೆ ಹೇಳಿ."}}),
    ({"lang": "kn-IN", "phase": "LISTENING", "garment": "blouse", "heard": "ತೋಳು ಮೊಣಕೈ ತನಕ"},
     {"commands": "note sleeve till elbow", "unclear": False,
      "reply": {"text": "Note maadide. Tolu eshtu inch?", "speech": "ನೋಟ್ ಮಾಡಿದೆ. ತೋಳು ಎಷ್ಟು ಇಂಚು?"}}),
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
        "temperature": 0.4,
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
