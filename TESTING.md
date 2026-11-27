# Gaj: spoken test script

Run this with a real microphone. Each step: say the line, then check what Gaj says back and what the
screen shows. Tick it or note what the **Heard** panel actually showed.

## Setup

1. `docker compose up --build` in this folder. First start downloads ~560 MB of speech models.
2. Open **http://localhost:8080** in any modern browser (Chrome, Edge, Firefox, Safari). Not the
   Claude browser pane: it blocks the microphone.
3. Use a fresh profile or clear the site's data, so the seed customers load and the language is
   Kanglish.
4. Wait until the home screen stops showing "…downloading…%". After tapping start, the status
   line should read **Tier 2 · IndicConformer · Kannada (AI4Bharat) · open source, this server ·
   listening** and **Voice: Piper · Kannada SYSPIN male**. With a Sarvam key in `.env` it says
   Sarvam instead.
5. Check the speech service on its own: `docker compose exec speech python selftest.py` (Gaj's
   voice speaks phrases and the recogniser transcribes them).

How to speak: one phrase at a time, at normal pace, then pause. Gaj sends each phrase after
about ¾ second of quiet, and doesn't listen while it is talking. Today's date matters only for
the order dates in Test 2.

The Kannada recogniser writes Kannada script (ಎದೆ ಮೂವತ್ತಾರು). That is fine: the parser reads
it, and the screen shows exactly what was heard. If a phrase comes back garbled, Gaj asks again
rather than guessing.

---

## Test 1: Kanglish measurement, start to save (no taps after the first)

Tap **Alate shuru** once and allow the microphone.
Gaj says: *"Hesaru mattu batte heli."*

| # | Say | Gaj says | Screen |
|---|---|---|---|
| 1 | Lakshmi akka, ravike | *Lakshmi Akka, ravike. Heli.* | Name and *ravike* at the top of the sheet |
| 2 | uddha hadinaidu, ede embattaaru | *Ede embattaaru inch-a? Matte heli.* | Uddha 15. Ede stays empty and turns red with ? |
| 3 | ede moovattaaru kaalu | nothing | Ede **36¼**, highlighted. The question disappears |
| 4 | sonta moovattu, tolu hanneradu | nothing | Sonta 30, Tolu 12 |
| 5 | kuttige elu, tolu monakai tanaka | nothing | Kuttige 7. Note: *tolu monakai tanaka* |
| 6 | aaytu | *Uddha hadinaidu, Ede moovattaaru kaalu, Sonta moovattu, Tolu hanneradu, Kuttige elu. Sari ideya?* | Phase: read back |
| 7 | sonta tappu, moovatteradu | *Sonta moovatteradu. Sari ideya?* | Sonta **32** |
| 8 | haudu | *Save aaytu.* | Phase: saved |

- [ ] Passed without touching the screen after the first tap

## Test 2: Order (carry straight on)

| # | Say | Gaj says |
|---|---|---|
| 1 | eradu ravike, trial budhavaara, delivery mundina shanivaara | *Eradu ravike, trial [coming Wednesday], delivery [Saturday after next]. Sari ideya?* |
| 2 | sari | *Order save aaytu.* |

On Friday 27 November that is trial **2 December**, delivery **5 December**.

- [ ] Dates right
- [ ] Order appears under Lakshmi Akka in the naap book

## Test 3: Read a record back by voice

| # | Say | Gaj says |
|---|---|---|
| 1 | Sunita akka ravike alate heli | *Ibbaru Sunita iddaare — obbaru Kolar, obbaru Nehru Nagar. Yaaru?* |
| 2 | Kolar | *Sunita Akka avara ravike: Uddha hadinaalku-vare, Ede moovattnaalku, …* |
| 3 | kone alate heli | Lakshmi Akka's ravike (the most recent record) |
| 4 | Ramesh anna alate heli | *Ramesh Bhaiya avara shirt: …* (honorifics don't matter) |
| 5 | Suresh alate heli | *Suresh avara alate sikkilla.* (asks rather than guesses) |

- [ ] Two Sunitas give one question, not a guess

## Test 4: Mistakes and noise

Start a new customer first: say **Geeta akka, ravike**.

| # | Say or do | Expect |
|---|---|---|
| 1 | ede | *Ede kelisalilla, matte heli.* |
| 2 | cough, or say "um" | nothing changes and the question stays |
| 3 | ede moovattentu | Ede 38, question clears |
| 4 | kuttige elu | Kuttige 7 |
| 5 | kuttige tegedu haaku | *Kuttige tegede.* Kuttige empty again |
| 6 | aaytu | *Uddha, Sonta innu baaki ide.* (no read-back while required fields are missing) |

- [ ] Nothing was written from noise or from a number Gaj wasn't sure of

## Test 5: Recovering an unfinished record

Carry on from Test 4 (Geeta Akka is unfinished).

1. Reload the page, or close the tab and reopen it.
2. Tap **Alate shuru**. Gaj says: *"Geeta Akka avara alate ardha aagide — munduvarisona?"*
3. Say **haudu**. Gaj says *"Geeta Akka, ravike. Heli."* and Ede 38 is still there.
4. Say **nilisi**. Gaj says *"Nillisalaagide."* and stops listening.

- [ ] Nothing lost across the reload

## Test 6: Hinglish (switch language on the home screen first)

| # | Say | Gaj says |
|---|---|---|
| 1 | Meera didi, blouse | *Meera Didi, blouse. Boliye.* |
| 2 | lambai pandrah, chhaati chhiyaasi | *Chhaati chhiyaasi inch? Phir boliye.* |
| 3 | chhaati chhattis | nothing (Chhaati 36) |
| 4 | kamar trees, bazu teen-cha | nothing (Kamar 30, Bazu 3¼) |
| 5 | gala saat | nothing |
| 6 | ho gaya | *Lambai pandrah, Chhaati chhattis, Kamar tees, Bazu sawa teen, Gala saat. Theek hai?* |
| 7 | kamar galat, battees | *Kamar battees. Theek hai?* |
| 8 | haan | *Save ho gaya.* |
| 9 | Sunita didi ka blouse naap sunao | *Do Sunita hain — ek Kolar, ek Nehru Nagar. Kaunsi?* |
| 10 | band karo | *Band kiya.* |

## Test 7: When the microphone or network fails

| Do | Expect |
|---|---|
| Block the mic for localhost (padlock → Site settings → Microphone: Block), reload, tap Start | Red line: *Microphone is blocked. Type, or use a demo.* The **Type instead** box opens. Typing `ede 36` fills Ede |
| Mid-session, DevTools → Network → Offline, then speak twice | *Speech service unreachable. Type, or use a demo.* Fields already captured are still there |
| Home → **Offline mode** with Kanglish selected | *On-device speech not available for kn-IN here (…). Using cloud speech.* (Chrome doesn't list Kannada for on-device) |
| Same with Hinglish selected, Chrome 139+ | either *On-device speech ready* (may download a language pack first) or a clear "not available" message |

## Report back

For anything that failed, note the step number, what you said, and exactly what the **Heard**
panel showed. Most failures will be the recogniser hearing a word differently (especially
*kaalu*, *mukkaalu*, *sawa*, *pauna*, *teen-cha*). Those are fixable by adding the spelling it
produced to the word lists.
