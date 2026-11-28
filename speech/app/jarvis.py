"""
Jarvis: Gaj as a tool-calling agent (Groq, OpenAI-compatible API).

The LLM decides what to do and calls tools; the TOOLS RUN IN THE BROWSER,
because the customer book, orders and memos live there (IndexedDB, offline).
So this module is a stateless step: the browser sends the conversation so
far, we add the system prompt and tool definitions, ask Groq for the next
message (tool calls or a final reply) and hand it back. The browser runs the
tools and calls again with their results, until the model gives a reply.

One tool, update_sheet, goes through Gaj's deterministic sheet engine, which
still owns range questions, read-back and saving only after a spoken yes.

Keys: GROQ_API_KEY, then GROQ2, GROQ3, GROQ4 as spares. A key that hits its
rate limit or is rejected is skipped for a minute and the next one is tried.
"""
from __future__ import annotations

import json
import os
import re
import time

import httpx

URL = "https://api.groq.com/openai/v1/chat/completions"
MODEL = os.environ.get("GAJ_JARVIS_MODEL", "openai/gpt-oss-120b")
_KEY_NAMES = ("GROQ_API_KEY", "GROQ2", "GROQ3", "GROQ4")
_benched: dict[str, float] = {}  # key name -> time it may be used again
last_problem = ""


def _keys() -> list[tuple[str, str]]:
    out = []
    for n in _KEY_NAMES:
        v = (os.environ.get(n) or "").strip()
        if v and not v.lower().startswith("your-") and v.lower() not in ("changeme", "xxx"):
            out.append((n, v))
    return out


def available() -> bool:
    return bool(_keys())


SYSTEM = """You are Gaj, a voice assistant ("Jarvis") for a small Indian tailor shop.
The tailor's hands are busy with a measuring tape and cloth; they only talk to you. You hear them
through a speech recogniser (text may be Kannada, Hindi or English, mixed, any script, with mistakes:
similar-sounding words, split or glued words like "ರವಿ ಕೆ" for ರವಿಕೆ, digits for numbers).

You run the shop's book through TOOLS. Always use a tool to read or change anything; never pretend.
- update_sheet: the measurement sheet being filled now. Customer name, garment, values, notes,
  and the control words: "done" (tailor finished: the sheet engine reads everything back),
  "yes"/"no" (answer to the engine's question), "stop" (end the session).
  The sheet engine checks ranges, reads back and saves only after a spoken yes. Its words are spoken
  to the tailor automatically and returned to you as "gaj_said".
- find_customers / read_measurements: look up the book.
- create_order: an order (for a named customer, or the one just measured). The engine confirms it.
- schedule: trials and deliveries on a day or in the next days ("naale yaaru barthare?").
- add_memo / list_memos / complete_memo: shop notes and reminders not tied to a sheet
  ("Meena ge phone maadbeku", "remind me to buy thread on Monday").

Measurements: inches. Kannada fractions: kaalu +0.25, ardha/vare +0.5, mukkaalu +0.75
("moovattaaru kaalu" = 36.25, "36, kaalu" = 36.25). Hindi: sawa +0.25, saadhe +0.5, pauna -0.25.
Only use numbers the tailor actually said. Field words: length (uddha, lambai), chest (ede, chhaati),
waist (sonta, kamar), sleeve (tolu, bazu), neck (kuttige, gala), armhole, shoulder (bhuja, kandha),
collar, hip (seat), thigh (tode, jangh), bottom (mohri). Garments: blouse (ravike), shirt (angi),
trouser (pant). Only fields listed in situation.fields exist for the current garment.

How to talk:
- Be a quick, warm shop assistant. One short sentence, usually under 12 words.
- While a sheet is open, lead: after values arrive, ask for the next empty field (required first).
  When nothing is left, ask if they are done.
- When a tool result has "say_this", say exactly that (its number words are correct).
- If gaj_said already covers it (a range question, the read-back, "saved"), say nothing more.
- If you didn't catch something, ask for exactly the missing part.
- Answer questions from tool results only.

You ALWAYS answer with tool calls. To talk, call say(text, speech); to stay quiet, call stay_quiet().
End every turn with exactly one of them. Session language: kn-IN -> text in romanised Kanglish,
speech in Kannada script; hi-IN -> Hinglish / Devanagari; en-IN -> English in both. In "text" numbers are digits.

Examples of reading the tailor:
- "uddha 15 ede 36 kaalu" -> update_sheet(values={length:15, chest:36.25}), then say "Sari. Sonta eshtu?"
- "kuttige 7, armhole 14 vare, aaytu" -> ONE update_sheet(values={neck:7, armhole:14.5}, control="done");
  the engine reads back, so stay_quiet. Words like aaytu / mugitu / ashte / done mean control="done".
- "tolu monakai tanaka", "deep neck beku", "lining haaki" (how it should look, not a number)
  -> update_sheet(note="sleeve till elbow" / "deep neck" / "with lining"), then say "Note maadide."
- "haudu" / "sari ide" after the read-back -> update_sheet(control="yes"), stay_quiet.
- "Sunita ravike alate heli" / "Sunita ka blouse naap batao" / "read Sunita's measurements" (heli/batao/read =
  TELL ME, an old customer) -> read_measurements(name="Sunita", garment="blouse"), never update_sheet.
  If it returns ask_which, say "Ibbaru Sunita: Nehru Nagar, Kolar. Yaavaru?"; when the tailor names the area,
  read_measurements again with area, then call say with exactly its "say_this" text and speech.
  A new sheet starts only from a name (and garment) with no "heli"/"read", or with measurements.
- "naale yaaru barthare?" -> schedule(day="tomorrow"), then say who, or that nobody is due.
- "ee vaara enu kelasa?" / "what's on this week?" -> schedule(day="today", days=7) AND list_memos(), then one
  short summary: "Budhavaara Meena trial, Shanivaara 3 ravike delivery. Somavaara daara tagobeku."
Speak like a person in the shop: weekday names and customer names, never tool or field words
(not "memo", "due", "delivery_date", "open"). Kanglish is fine: trial, delivery, order.
When speaking measurements in kn-IN, write the "speech" numbers the Kannada way: 14.5 -> "ಹದಿನಾಲ್ಕೂವರೆ",
36.25 -> "ಮೂವತ್ತಾರು ಕಾಲು", 9.75 -> "ಒಂಬತ್ತು ಮುಕ್ಕಾಲು" (in "text" digits are fine). Hindi: saadhe, sawa, pauna.
In kn-IN say days in Kannada: somavaara, mangalavaara, budhavaara, guruvaara, shukravaara, shanivaara,
bhaanuvaara, ivattu (today), naale (tomorrow); dates as "December 5". Keep a summary to 2 short sentences."""

TOOLS = [
    {"type": "function", "function": {
        "name": "say",
        "description": "Speak to the tailor. Ends your turn.",
        "parameters": {"type": "object", "properties": {
            "text": {"type": "string", "description": "the line in romanised form (shown on screen)"},
            "speech": {"type": "string", "description": "the same line in the session's native script (spoken)"},
        }, "required": ["text", "speech"]},
    }},
    {"type": "function", "function": {
        "name": "stay_quiet",
        "description": "Say nothing this turn (the sheet engine already spoke, or nothing needs saying). Ends your turn.",
        "parameters": {"type": "object", "properties": {}},
    }},
    {"type": "function", "function": {
        "name": "update_sheet",
        "description": "Change the measurement sheet being filled now, or answer the sheet engine. "
                       "Returns what Gaj said and the sheet.",
        "parameters": {"type": "object", "properties": {
            "customer": {"type": "string", "description": "customer name as said, e.g. Lakshmi Akka"},
            "garment": {"type": "string", "enum": ["blouse", "shirt", "trouser"]},
            "values": {"type": "object", "description": "field -> inches, e.g. {\"chest\": 36.25}",
                       "additionalProperties": {"type": "number"}},
            "correct": {"type": "object", "description": "fix values already on the sheet, field -> inches",
                        "additionalProperties": {"type": "number"}},
            "remove": {"type": "array", "items": {"type": "string"}, "description": "fields to clear"},
            "note": {"type": "string", "description": "descriptive note for this garment, e.g. sleeve till elbow"},
            "control": {"type": "string", "enum": ["done", "yes", "no", "stop"]},
        }},
    }},
    {"type": "function", "function": {
        "name": "find_customers",
        "description": "Search the customer book by name (fuzzy). Returns matches with area, garments and dates.",
        "parameters": {"type": "object", "properties": {"name": {"type": "string"}}, "required": ["name"]},
    }},
    {"type": "function", "function": {
        "name": "read_measurements",
        "description": "Saved measurements of a customer. Use area to tell apart two customers with the same name.",
        "parameters": {"type": "object", "properties": {
            "name": {"type": "string"},
            "garment": {"type": "string", "enum": ["blouse", "shirt", "trouser"]},
            "area": {"type": "string"},
        }, "required": ["name"]},
    }},
    {"type": "function", "function": {
        "name": "create_order",
        "description": "An order. Give customer (and area if known) unless it is for the customer just measured. "
                       "Dates as spoken words (e.g. 'budhavaara', 'next saturday', '5 december'). "
                       "Gaj confirms it with the tailor; their yes comes in a later turn.",
        "parameters": {"type": "object", "properties": {
            "customer": {"type": "string"},
            "area": {"type": "string"},
            "quantity": {"type": "integer"},
            "garment": {"type": "string", "enum": ["blouse", "shirt", "trouser"]},
            "trial": {"type": "string"},
            "delivery": {"type": "string"},
        }, "required": ["quantity", "garment"]},
    }},
    {"type": "function", "function": {
        "name": "schedule",
        "description": "Trials and deliveries from a day for some days. day: 'today', 'tomorrow', a weekday or a date.",
        "parameters": {"type": "object", "properties": {
            "day": {"type": "string"},
            "days": {"type": "integer", "description": "how many days from that day, default 1"},
        }},
    }},
    {"type": "function", "function": {
        "name": "add_memo",
        "description": "Save a shop note or reminder. due: optional spoken day, e.g. 'monday', 'naale'.",
        "parameters": {"type": "object", "properties": {
            "text": {"type": "string", "description": "the note, in the tailor's words (romanised is fine)"},
            "due": {"type": "string"},
        }, "required": ["text"]},
    }},
    {"type": "function", "function": {
        "name": "list_memos",
        "description": "Open notes and reminders, soonest first.",
        "parameters": {"type": "object", "properties": {}},
    }},
    {"type": "function", "function": {
        "name": "complete_memo",
        "description": "Mark a note or reminder done, by its id from list_memos.",
        "parameters": {"type": "object", "properties": {"id": {"type": "string"}}, "required": ["id"]},
    }},
]


# Tried in order: a model whose per-minute token limit is used up on every key
# hands over to the next, which has its own limit on Groq.
MODELS = [MODEL] + [m for m in ("openai/gpt-oss-20b",) if m != MODEL]


def _message(msg: dict) -> dict:
    out = {"role": "assistant", "content": msg.get("content") or ""}
    if msg.get("tool_calls"):
        out["tool_calls"] = [
            {"id": c["id"], "type": "function",
             "function": {"name": c["function"]["name"], "arguments": c["function"].get("arguments") or "{}"}}
            for c in msg["tool_calls"]
        ]
    return out


def _salvage(r: httpx.Response) -> dict | None:
    """A failed generation that still says what the model meant: stay quiet, or a line to say."""
    try:
        gen = str(r.json()["error"].get("failed_generation") or "")
    except Exception:
        return None
    if "stay_quiet" in gen:
        return {"role": "assistant", "content": "{}"}
    t = re.search(r'"text"\s*:\s*"((?:[^"\\]|\\.)*)"', gen)
    sp = re.search(r'"speech"\s*:\s*"((?:[^"\\]|\\.)*)"', gen)
    if t and t.group(1).strip():
        return {"role": "assistant", "content": json.dumps({"text": t.group(1), "speech": sp.group(1) if sp else t.group(1)}, ensure_ascii=False)}
    return None


def step(messages: list[dict], lang: str) -> dict:
    """One model step. Returns the assistant message (content and/or tool_calls)."""
    global last_problem
    keys = _keys()
    if not keys:
        raise RuntimeError("Groq key not set")
    err = ""
    for model in MODELS:
        body = {
            "model": model,
            "messages": [{"role": "system", "content": SYSTEM + f"\nSession language now: {lang}."}, *messages],
            "tools": TOOLS,
            "tool_choice": "required",
            "temperature": 0.3,
            "max_completion_tokens": 600,
        }
        if model.startswith("openai/gpt-oss"):
            body["reasoning_effort"] = "low"
        now = time.time()
        for name, key in keys:
            slot = f"{name}:{model}"
            if _benched.get(slot, 0) > now:
                continue
            r = None
            for _attempt in range(2):
                try:
                    r = httpx.post(URL, headers={"Authorization": f"Bearer {key}"}, json=body, timeout=20)
                except httpx.HTTPError as e:
                    err = f"network: {e}"
                    break
                if r.status_code == 400 and "failed_generation" in r.text:
                    # The model wrote its answer badly (a tool call as text, broken
                    # JSON). Salvage what it meant if possible, else ask once more
                    # allowing plain text.
                    salvaged = _salvage(r)
                    if salvaged is not None:
                        last_problem = ""
                        return salvaged
                    if body["tool_choice"] == "required":
                        body = {**body, "tool_choice": "auto"}
                        continue
                    r = None  # still bad: let the next model try
                break
            if r is None:
                err = err or f"{model}: could not produce a valid answer"
                continue
            if r.status_code in (401, 403, 429) or r.status_code >= 500:
                _benched[slot] = now + (60 if r.status_code == 429 else 300)
                err = f"{name} {model}: HTTP {r.status_code}"
                continue
            if r.status_code >= 400:
                last_problem = f"HTTP {r.status_code}: {r.text[:200]}"
                raise RuntimeError(last_problem)
            last_problem = ""
            return _message(r.json()["choices"][0]["message"])
    last_problem = err or "all Groq keys are resting (rate limit)"
    raise RuntimeError(last_problem)
