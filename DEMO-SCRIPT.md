# Gaj demo video: script (≤ 3:00)

One take, screen + voice. You play the tailor and speak Kanglish; Gaj answers out loud.

## Before you record

1. `docker compose up -d` and open **http://localhost:8080** in Chrome. Allow the microphone.
2. **Settings → Reset demo data** (sample customers, two orders, one reminder). Do this before every take.
3. Settings should show: Listening *Sarvam saaras*, Jarvis *groq openai/gpt-oss-120b*, Voice *Sarvam Bulbul*.
4. Recorder (OBS or Xbox Game Bar `Win+Alt+R`): capture the browser **and system audio**, or Gaj's voice is lost.
   Use headphones off but volume moderate, mic 30–50 cm away, quiet room.
5. Speak one short phrase, then **wait for Gaj to finish** before the next. Each turn takes 2–4 s.
6. If a turn goes wrong, carry on: say the line again or correct it ("sonta tappu, 32"). Corrections look good on video.
7. Do one dry run first. Groq allows about 3 agent steps a minute on the big model; after a burst it falls back
   to the smaller one, which is fine but a minute's pause before the real take keeps it on the best model.

What Gaj says will vary a little (it is an agent, not a recording). The **Kelisitu** line shows what it heard,
**Artha** the tools it called: point at them, they are the proof.

---

## 0:00 – 0:20 · The problem (voice-over, Measure tab on screen)

> "A tailor in Bengaluru measures twenty customers a day. Both hands hold the tape. The numbers go into a
> notebook, half in Kannada, half in English, and get lost. Gaj is a measurement book you only talk to."

## 0:20 – 0:30 · One tap

Tap the round mic button. Gaj: *"Hesaru mattu batte heli."*

> (voice-over) "One tap. After this, the tailor only talks."

## 0:30 – 1:25 · Measuring a new customer

| You say | Gaj (roughly) | Point at |
|---|---|---|
| **Meena akka, ravike.** ಮೀನಾ ಅಕ್ಕ, ರವಿಕೆ | "Meena akka ravike. Uddha eshtu?" | name + garment on the sheet |
| **Uddha hadinaidu, ede moovattentu kaalu.** ಉದ್ದ ಹದಿನೈದು, ಎದೆ ಮೂವತ್ತೆಂಟು ಕಾಲು | "Sari. Sonta eshtu?" | 15″, 38¼″ ("kaalu" = ¼) |
| **Sonta moovatteradu, tolu embattu.** ಸೊಂಟ ಮೂವತ್ತೆರಡು, ತೋಳು ಎಂಬತ್ತು | "Tolu 80 inchaa? Matte heli." | range check caught a slip |
| **Ayyo, hattu.** ಅಯ್ಯೋ, ಹತ್ತು | "Tolu 10. Kuttige eshtu?" | natural correction |
| **Tolu monakai tanaka beku.** ತೋಳು ಮೊಣಕೈ ತನಕ ಬೇಕು | "Note maadide." | note on the sheet |
| **Kuttige elu. Aaytu.** ಕುತ್ತಿಗೆ ಏಳು. ಆಯ್ತು | reads every value back, names the empty field, "Sari ideya?" | read-back |
| **Haudu.** ಹೌದು | "Save aaytu." | saved only after a spoken yes |

> (voice-over, during the read-back) "Gaj never saves on its own. It reads the set back and waits for the tailor's yes."

## 1:25 – 1:50 · An order

| You say | Gaj |
|---|---|
| **Moorru ravike, trial budhavaara, delivery mundina shanivaara.** ಮೂರು ರವಿಕೆ, ಟ್ರಯಲ್ ಬುಧವಾರ, ಡೆಲಿವರಿ ಮುಂದಿನ ಶನಿವಾರ | "3 ravike, trial <Wednesday's date>, delivery <next Saturday's date>. Sari ideya?" |
| **Sari.** ಸರಿ | "Order save aaytu." |

## 1:50 – 2:20 · Jarvis: the shop's memory

| You say | Gaj |
|---|---|
| **Ivattu yaar yaaru barthare?** ಇವತ್ತು ಯಾರ್ಯಾರು ಬರ್ತಾರೆ? | "Ivattu Ramesh Bhaiya shirt delivery, Sunita Didi 2 ravike trial." |
| **Shukravaara daara tagobeku anta nenapisu.** ಶುಕ್ರವಾರ ದಾರ ತಗೋಬೇಕು ಅಂತ ನೆನಪಿಸು | "Sari, shukravaara nenapisuttene." |

Tap **Orders**: the reminder and Meena's order are there. Tap back to **Alate**.

> (voice-over) "It's an agent with tools: the sheet, the customer book, orders, the calendar and reminders.
> The book stays in the shop's own browser."

## 2:20 – 2:40 · An old customer

| You say | Gaj |
|---|---|
| **Sunita ravike alate heli.** ಸುನೀತಾ ರವಿಕೆ ಅಳತೆ ಹೇಳಿ | "Ibbaru Sunita: Nehru Nagar, Kolar. Yaavaru?" |
| **Kolar.** ಕೋಲಾರ | reads Sunita Akka's blouse measurements |
| **Nilisi.** ನಿಲ್ಲಿಸಿ | stops |

## 2:40 – 3:00 · How it's built (voice-over over Settings, then the README)

> "Speech: Sarvam for Kannada, with open-source IndicConformer, Whisper and Piper running on the same server
> if the cloud is slow or out of credit. The agent runs on Groq with spare keys; without any key the
> rule-based parser still works. One command, `docker compose up`. Gaj: the tailor talks, the book fills itself."

---

## If something goes wrong on camera

- **Gaj asks "Innondu sala heli"**: say it again, slower.
- **Wrong number on the sheet**: "<field> tappu, <number>" ("sonta tappu, moovatteradu").
- **Gaj offers to continue an old sheet** ("…munduvarisona?"): you forgot *Reset demo data*. Say "beda" and go on, or reset.
- **Long silence after a turn** (Groq rate limit): wait 20 s and say the line again. Settings → Jarvis shows the reason.
- **Mic not hearing at all**: Chrome site settings → Microphone → Allow, then reload.
