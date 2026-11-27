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

**There are no environment variables.** No `.env`, no API keys, no backend, no
database server. Everything stays in the browser's IndexedDB on this device.

For development: `npm ci && npm run dev` (also port 8080).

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

## The four-tier input ladder

| Tier | Input | When |
|---|---|---|
| 1 | Web Speech API, cloud recognition | default where `SpeechRecognition` exists |
| 2 | Web Speech API, **on-device** (`processLocally`) | "Offline mode" button: `available()` → `install()` if downloadable |
| 3 | Typed transcript box | always there, collapsed; opens itself on `not-allowed`, `network`, or no speech API |
| 4 | Demo utterances | buttons on the home screen |

All four feed the same parser and state machine. The tier is shown in the badge and stored on
each record.

## Browser support

| Browser | Recognition | Notes |
|---|---|---|
| Chrome / Edge (desktop, Android) | ✅ full (Tier 1) | needs network for cloud recognition |
| Chrome 139+ with an installed language pack | ✅ on-device (Tier 2) | Chrome's published on-device list includes **hi-IN** and **en-US** but **not kn-IN**; for Kannada, "Offline mode" reports unavailable and Gaj stays on Tier 1 |
| Firefox 160+ | ✅ on-device | |
| Safari | ⚠️ partial | |
| Chromium, Vivaldi | ❌ `network` error | they ship without Google's speech API keys; Gaj drops to Tier 3/4 |
| any browser | ✅ Tier 3 and 4 | typed and demo input always work |

The page must be served from `localhost` or HTTPS for the microphone; Docker serves localhost.

**Voices.** Prompts are spoken with a cascade: a local voice in the chosen language → any voice
in it → en-IN → default. A Hindi or Kannada voice speaks the Devanagari / Kannada-script line;
any other voice speaks the romanised line, because an English voice cannot read ಕನ್ನಡ.
**Desktop browsers usually have no Kannada voice**, so in Kanglish mode Gaj typically speaks
romanised Kanglish with an Indian-English voice (the badge says so). Android with Google's
Kannada voice installed speaks Kannada. If no voice exists at all, Gaj beeps, shows the prompt
in large type and marks "no voice output". Every prompt is always on screen as text.

## Honest limits

- **Hindi and Kannada fraction words are the known accuracy limit.** Cloud recognisers often
  hear *sawa*, *pauna*, *teen-cha*, *kaalu* or *mukkaalu* as other words, or drop them. Gaj
  biases recognition towards every field and fraction word (`phrases`, Chrome only), never
  rounds or guesses, and asks when unsure — but a fraction the recogniser mangles will cost a
  repeat.
- **Kannada recognition** uses the cloud (Tier 1). On-device Kannada was not on Chrome's
  supported list when this was built.
- Kannada vocabulary was assembled from general-language sources and checked against the
  fraction usage documented in Kannada grammars and learning material; shop-floor terms vary
  by region and should be validated with tailors in Karnataka.
- Confidence: below 0.7 nothing is written and no command (not even *haan*) is obeyed. Some
  engines report confidence `0` meaning "no estimate"; Gaj treats that as 0.8 rather than
  rejecting every phrase.
- `getUserMedia` is requested with echo cancellation, noise suppression and auto gain, then
  released immediately; the Web Speech API does its own capture. No audio is kept.
- Transcript segments under 0.5 s are discarded, and no field is written without a number.

## Privacy

No network transmission of any record. No audio retained after transcription. Per-record
delete, full JSON export and full wipe are in the naap book screen. The 4-digit PIN on the
customer list is stored hashed in IndexedDB and is **a prototype privacy gate, not real
security** — anyone with the device and dev tools can read the data. It is skippable (no PIN
by default).

## Tests

```
npx vitest run
```

**240 tests passing**, including:

- **114-case parser fixture table** (`src/domain/parser.test.ts`) — Hinglish, Devanagari,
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
src/speech   recognizer (chained restart loop, Tier 2), speaker (voice cascade), demo scripts
src/state    session state machine, prompts, commands, retrieval, orders, Dexie db, seed, controller
src/ui       Home, Session, Customer list (+PIN), Record detail, tier badge
```

## Design

The UI follows the [Impeccable](https://impeccable.style) design rules; the context lives in
[PRODUCT.md](PRODUCT.md) and the system in [DESIGN.md](DESIGN.md). In short: a ruled naap-book
page instead of cards, one accent taken from the measuring tape, OKLCH colour tokens that pass
WCAG AA in light and dark (light by default, for daylight), and self-hosted Baloo 2 / Baloo Tamma 2
with Hind / Hind Mysuru, so Latin, Devanagari and Kannada read as one family, even offline.
