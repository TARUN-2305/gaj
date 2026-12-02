# Gaj · गज · ಗಜ — a hands-free voice naap book for tailors

Small-shop tailors keep measurements in a paper *naap* book. Measuring takes both
hands — tape on the customer, cloth on the shoulder — and the numbers are already
being said out loud. Gaj listens to them.

**After one tap, the tailor never touches the phone again.** Capture, clarification,
read-back, correction, save, retrieval and orders are all spoken, in **Kanglish**
(Kannada + English, the default), **Hinglish** or **English**. The choice is remembered
on the device.

## Run it

```
docker compose up
```

Open **http://localhost:8080**. That's all.

- **No keys and no `.env` are required.** Two services start: the app (port 8080) and a
  speech service it reaches internally at `/api`.
- **First start downloads ~560 MB** of public open-source speech models (no login, no token)
  into a Docker volume. The app is usable at once: it shows "Kannada listening model
  downloading 42%" and uses browser speech until the models are ready (a minute or two on a
  normal connection). Later starts are instant.
- **Optional:** copy `.env.example` to `.env` and add a Sarvam AI key for cloud-quality
  Kannada and Hindi speech. Without it, everything runs on open-source models on your machine.

Development: `npm ci && npm run dev` for the app (port 8080). Run the speech service with
`docker build -t gaj-speech speech && docker run -p 8765:8000 -v gaj-models:/models gaj-speech`
(Vite proxies `/api` to it). Speech self-test: `docker compose exec speech python selftest.py`.

## How Gaj listens and speaks

```
 browser                               speech service (Docker, CPU)
 ───────                               ──────────────────────────────────────────────
 mic → echo/noise cancel → VAD  ──WAV──▶ /api/asr   Sarvam saaras:v4   (only if key set)
   (cuts one phrase per pause)           └─ else ─▶ IndicConformer Kannada / Hindi (AI4Bharat)
                                                    Whisper tiny English (OpenAI)
 parser + state machine (local)
 audio ◀───────────────────────WAV──── /api/tts   Sarvam bulbul:v4-flash (only if key set)
                                           └─ else ─▶ Piper voices: Kannada, Hindi, English
```

Each step falls back to the next on any failure (bad key, no credit, no network, model still
downloading, service down): **Sarvam → open source on this server → browser speech → typed
box**. The status line always says which engine is listening and which voice is speaking.

| Job | Default engine (open source, runs locally) | Licence | Optional cloud |
|---|---|---|---|
| Kannada speech-to-text | [IndicConformer](https://github.com/AI4Bharat/IndicConformerASR) per-language int8 ONNX ([pack](https://huggingface.co/nmukthap/vertexvoice-indic)) on onnxruntime | MIT model, Apache-2.0 pack | Sarvam `saaras:v4` |
| Hindi speech-to-text | IndicConformer Hindi (same pack) | MIT / Apache-2.0 | Sarvam `saaras:v4` |
| English speech-to-text | [Whisper tiny](https://huggingface.co/openai/whisper-tiny) int8 via [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) ([pack](https://huggingface.co/ippocode/indic-asr-onnx)) | Apache-2.0 | Sarvam `saaras:v4` |
| Kannada voice | [Piper](https://github.com/OHF-Voice/piper1-gpl) `kn_IN-syspin_male-medium` ([voice](https://huggingface.co/micahchoo/piper-kn)) | Piper GPL-3.0; voice CC-BY-4.0 data, research-base caveat on its card | Sarvam `bulbul:v4-flash` (`chaitra_kn_conversation`) |
| Hindi voice | Piper `hi_IN-pratham-medium` ([voices](https://huggingface.co/rhasspy/piper-voices)) | MIT repo, see model card | Sarvam `bulbul:v4-flash` |
| English voice | Piper `en_US-lessac-medium` | MIT repo, see model card | Sarvam `bulbul:v4-flash` |

IndicConformer was chosen over Whisper for Kannada and Hindi after a side-by-side test on the
same clips. Whisper tiny (Kannada) heard ಎದೆ ಮೂವತ್ತಾರು (chest 36) as "ಯದೆ ಮೂರು" (3);
IndicConformer returned ಎದೆ ಮೂವತ್ತಾರ, which the parser reads as 36. It also gives a real
per-token confidence, so "say that again" is driven by the model, not a guess. The official 600M
multilingual IndicConformer needs a Hugging Face login, so `docker compose up` could not fetch
it; the per-language packs are public.

## Try it without a microphone (demo mode)

On the home screen, pick a language and press any **Demo** script, then **Play next**.
Each line is pushed through exactly the same pipeline as the microphone (Tier 4), with
realistic confidence values. Hinglish, Kanglish (romanised and Kannada script) and
English scripts each run a full capture → clarify → read back → correct → save
cycle, an order, and voice retrieval. Seed data (two customers called Sunita, a shirt,
a trouser, two orders) is loaded on first run, so retrieval works straight away.

You can also type a transcript into the **Type instead** box (Tier 3).

## What to say

| | Hinglish | Kanglish | English |
|---|---|---|---|
| Start | *Sunita didi, blouse* | *Sunita akka, ravike* | *Asha, blouse* |
| Fields | *lambai pandrah, chhaati sawa chhattis, kamar trees, bazu teen-cha* | *uddha hadinaidu, ede moovattaaru kaalu, sonta moovattu* / *ಎದೆ ೩೬, ಸೊಂಟ ಮೂವತ್ತೂವರೆ* | *length fifteen, chest thirty six and a quarter* |
| Finish | *ho gaya* / *poora* | *aaytu* / *mugitu* / *saaku* | *done* |
| Confirm | *haan* / *theek hai* | *haudu* / *sari* | *yes* |
| Correct | *kamar galat, battees* | *sonta tappu, moovatteradu* | *waist wrong, thirty one* |
| Remove | *gala hata do* | *kuttige tegedu haaku* | *remove neck* |
| Read back | *Sunita didi ka blouse naap sunao* · *pichhla naap* | *Sunita akka ravike alate heli* · *kone alate* | *read Ramesh shirt measurements* |
| Order | *do blouse, trial budhwar, delivery agle shanivaar* | *eradu ravike, trial budhavaara, delivery mundina shanivaara* | *one blouse, trial tomorrow, delivery next saturday* |
| Stop | *band karo* | *nilisi* | *stop* |

Languages can be mixed in one sentence ("chest moovattaaru, kamar thirty").
Fields map **silently** while you measure; Gaj speaks only to ask one question at a time
(a number out of range, a field it didn't catch, a value said twice, low confidence) and to
read the set back.

### Fractions — the core of it

Parsing is deterministic code (`src/domain/numbers.ts`), never an AI call, and never guesses:
anything ambiguous becomes a question or a note.

| Hindi | value | Kannada | value |
|---|---|---|---|
| *sawa X* / सवा | X + ¼ | *X kaalu* / ಕಾಲು | X + ¼ |
| *saadhe X* / साढ़े | X + ½ | *X-vare*, *X-oovare* / ಊವರೆ, *X ardha* / ಅರ್ಧ | X + ½ |
| *pauna X* / पौना | X − ¼ | *X mukkaalu* / ಮುಕ್ಕಾಲು | X + ¾ |
| *X-cha* | X + ¼ | *ondoovare* / ಒಂದೂವರೆ | 1½ |
| *dedh* / *dhai* | 1½ / 2½ | *eraduvare* / ಎರಡೂವರೆ | 2½ |
| *X aur aadha* / *X aur pauna* | X + ½ / X + ¾ | *X mattu ardha* | X + ½ |

Kannada fractions are **suffixes added to the number** (ಮೂವತ್ತಾರು ಮುಕ್ಕಾಲು = 36¾), unlike Hindi
*pauna 36* = 35¾. *Kaalu* also means "leg", so *kaalu uddha* (leg length) is never read as a
quarter. Kannada numbers 21–99 are generated with their sandhi forms (ಇಪ್ಪತ್ತೈದು, ಇಪ್ಪತ್ನಾಲ್ಕು,
*ippattaidu*) and also understood when said apart (*moovattu aaru*). Field words are accepted in
Kannada (ಎದೆ *ede*, ಸೊಂಟ *sonta*, ಉದ್ದ *uddha*, ತೋಳು *tolu*, ಕುತ್ತಿಗೆ *kuttige*, ಭುಜ *bhuja*, ತೊಡೆ *tode*;
ರವಿಕೆ *ravike*, ಅಂಗಿ *angi*), Hindi, English, and as a kn-IN recogniser writes English words in
Kannada script (ಚೆಸ್ಟ್, ವೇಸ್ಟ್, ಸ್ಲೀವ್).

## Jarvis: the tool-calling agent (optional, Groq)

With `GROQ_API_KEY` set (spare keys `GROQ2`..`GROQ4` are tried when one hits its rate limit),
Gaj runs as an agent on `openai/gpt-oss-120b` (falls back to `gpt-oss-20b`). It hears the
tailor, decides what to do and **calls tools**; the tools run in the browser, where the book lives:

| Tool | What it does |
|---|---|
| `update_sheet` | name, garment, values, corrections, notes, done / yes / no / stop, through the sheet engine |
| `find_customers`, `read_measurements` | the customer book (fuzzy names, area to tell two Sunitas apart) |
| `create_order` | an order for a named customer or the one just measured; the engine confirms it |
| `schedule` | trials, deliveries and reminders for a day or a week ("naale yaaru barthare?") |
| `add_memo`, `list_memos`, `complete_memo` | shop notes and reminders ("somavaara daara tagobeku") |
| `say`, `stay_quiet` | speaking is a tool too, so a reply can never leak its own format |

What stays exact, in code: the sheet engine checks ranges, reads the set back and saves only after
the tailor's spoken yes. The agent may answer only a question the tailor has already heard, once per
turn, so it can never confirm its own read-back or order. Loop: `src/agent/jarvis.ts`, tools:
`src/agent/tools.ts`, server step: `speech/app/jarvis.py`.

Without a Groq key, Gaj uses Sarvam's thinker below; without either, the rule-based parser.

## The thinker (optional, Sarvam)

With `SARVAM_API_KEY` set and no Groq key, every phrase goes through `sarvam-105b-conversations`,
which turns what the recogniser heard (misheard, glued or mixed-language) into one line of Gaj's
command language and may add a short spoken reply:

| Heard | Thinker's line |
|---|---|
| ಲಕ್ಷ್ಮಿ ಅಕ್ಕ ರವಿ ಕೆ (ravike split) | `Lakshmi Akka, blouse` |
| ಉದ್ದ 15 ಎದೆ 36, ಕಾಲು | `length 15, chest 36.25` |
| ಸೊಂಟ ತಪ್ಪಾಯ್ತು ಮೂವತ್ತೆರಡು ಮಾಡಿ | `waist wrong 32` |
| कमर गलत है बत्तीस कर दो | `waist wrong 32` |
| ಎರಡು ರವಿಕೆ ಟ್ರಯಲ್ ಬುಧವಾರ ಡೆಲಿವರಿ ಮುಂದಿನ ಶನಿವಾರ | `2 blouse trial wednesday delivery next saturday` |

Its line runs through the same state machine (range checks, read-back, "haudu" before saving).

## Testing by voice

`tools/tailor-bot.js` replaces the microphone with a virtual one: paste it into the browser console,
tap the mic, then `await me.turn('ಲಕ್ಷ್ಮಿ ಅಕ್ಕ')` speaks the line into Gaj, waits for its answer and
transcribes what Gaj said back. A person or an AI can play the tailor turn by turn.

## The four-tier input ladder

| Tier | Input | When |
|---|---|---|
| 1 | Cloud recognition: Sarvam (with a key), or the browser's Web Speech API | key set, or the speech service is unavailable |
| 2 | **Open-source recognition on this server** (IndicConformer, Whisper), or the browser's on-device mode | default once models are downloaded |
| 3 | Typed transcript box | always there, collapsed; opens itself when the mic is blocked or no engine is available |
| 4 | Demo utterances | buttons on the home screen |

All four feed the same parser and state machine. The tier is shown in the badge and stored on
each record.

## Browser support

With the speech service running, listening and speaking work the same in **every modern
browser** (Chrome, Edge, Firefox, Safari, Brave, Vivaldi): the browser only captures audio and
plays it back. The page must be served from `localhost` or HTTPS for the microphone; Docker
serves localhost.

Without the speech service (or while the models download), Gaj falls back to the browser:

| Browser | Fallback recognition | Fallback voice |
|---|---|---|
| Chrome, Edge | Web Speech API (Google / Microsoft cloud) | Kannada or Hindi only if the OS has such a voice; otherwise an Indian-English voice reads the romanised line |
| Firefox 160+ | on-device Web Speech | as above |
| Chromium, Vivaldi | none (`network` error: no Google keys) | as above |
| any | typed box and demo always work | text on screen and a beep |

## Honest limits

- **Recognition accuracy is the known limit, especially Kannada and fraction words.** In the
  self-test (synthetic Piper voice into IndicConformer), numbers and *kaalu* / *mukkaalu* come
  back right most of the time, but some words are misheard (ರವಿಕೆ as "ಅಡಿಕೆ"). The parser
  absorbs common recogniser drift deterministically (long/short vowel signs, a dropped final ು,
  glued words, one-letter slips in field names) and **never** loosens number matching: a
  misheard number becomes a question or a note, not a value. Real voices have not been
  benchmarked yet, and the synthetic test voice is itself a weak point. Sarvam is markedly
  better where a key is available.
- CPU only: a phrase takes roughly 0.2 to 1 s to transcribe on a laptop; the first request after
  start loads the model.
- Browser-speech fallback: Chrome lists hi-IN but not kn-IN for on-device recognition.
- Kannada vocabulary was assembled from general-language sources and checked against the
  fraction usage documented in Kannada grammars and learning material; shop-floor terms vary
  by region and should be validated with tailors in Karnataka.
- Confidence: below 0.7 nothing is written and no command (not even *haan*) is obeyed. Some
  engines report confidence `0` meaning "no estimate"; Gaj treats that as 0.8 rather than
  rejecting every phrase.
- The microphone is opened with echo cancellation, noise suppression and auto gain, and is
  paused while Gaj speaks so it never transcribes itself. Each phrase is sent to the speech
  service, transcribed, and dropped; no audio is stored.
- Phrases under 0.5 s are discarded, and no field is written without a number.

## Privacy

Records never leave the device (IndexedDB in the browser). Audio goes only to the speech
service you run yourself, unless you add a Sarvam key; then phrases are sent to Sarvam for
transcription and speech, and the status line says so. No audio is retained. Per-record
delete, full JSON export and full wipe are in the naap book screen. The 4-digit PIN on the
customer list is stored hashed in IndexedDB and is **a prototype privacy gate, not real
security** — anyone with the device and dev tools can read the data. It is skippable (no PIN
by default).

## Tests

```
npx vitest run
```

**297 tests passing**, including:

- **122-case parser fixture table** (`src/domain/parser.test.ts`) — Hinglish, Devanagari,
  English, mixed script, every fraction form at least twice, out-of-range, centimetres,
  unknown terms, conflicts, low confidence, empty input, spelling drift, and **28 Kanglish /
  Kannada-script cases**
- 67 number checks (Hindi, Kannada, English, glued and split forms, things that must *not*
  parse) and a no-collision check across all number vocabularies
- state-machine tests driving the demo scripts end to end with no taps after the first, in all
  three languages
- name matching (Mira = Meera = मीरा = ಮೀರಾ; honorifics), spoken dates, retrieval with
  disambiguation, and spoken orders

## Choices made where the brief was silent or contradictory

- **Blouse ranges widened** to length 12–48 and sleeve 3–26 (brief: 24–48 and 4–26), because the
  brief's own example (*lambai pandrah*, *bazu teen-cha*) is a normal blouse.
- **Four seed customers** rather than three, so that two customers named Sunita (Nehru Nagar and
  Kolar) can demonstrate the spoken choice. Records carry an optional `area` for this.
- A field word followed directly by nothing ("kamar,") is `unheard`; followed by other words
  ("gala gehra") it is a note.
- Centimetres are converted to inches at 2 decimals and the conversion is written into
  `rawPhrases`.

## Layout

```
src/domain   schemas, numbers (Hindi/Kannada/English), parser, names, dates, types
src/speech   capture + VAD, speech-service client, browser recognizer/speaker fallbacks, demo scripts
speech/      Python speech service: FastAPI, IndicConformer, Whisper (sherpa-onnx), Piper, Sarvam
src/state    session state machine, prompts, commands, retrieval, orders, Dexie db, seed, controller
src/ui       Home, Session, Customer list (+PIN), Record detail, tier badge
```

## Interface

A standard mobile layout with four tabs: **Measure** (start, live sheet, what was heard and
understood), **Customers** (search, record detail, read aloud, delete), **Orders** (today,
upcoming, past) and **Settings** (language, which speech/AI engines are active, Sarvam key
status, PIN, export, erase). 16px text, light by default, dark follows the system. Fonts are
self-hosted Hind / Hind Mysuru so Latin, Devanagari and Kannada render offline.

## 🎥 Demo

Watch **Gaj** in action—a voice-first measurement (*naap*) book built for Indian tailors that lets you record measurements hands-free in Kannada and English, catch out-of-range errors, and manage shop orders by voice.

[![Watch the Demo on YouTube](https://shields.io)](https://youtu.be/UZJ8BCwTN88)

### What's Covered in the Walkthrough:
* **[00:00](https://youtu.be)** – Meet Gaj: Solving hands-busy measurement tracking
* **[00:16](https://youtu.be)** – Taking blouse measurements by voice (Kannada & English)
* **[00:44](https://youtu.be)** – Voice readback, corrections, and saving records
* **[01:10](https://youtu.be)** – Automatic validation catching out-of-range entries (e.g., an 80-inch sleeve)
* **[01:23](https://youtu.be)** – Opening saved records and scheduling trials & deliveries
* **[01:48](https://youtu.be)** – Checking daily schedules and setting voice shop reminders
* **[02:08](https://youtu.be)** – Searching for returning customers by voice

