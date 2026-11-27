# Product context

**Gaj** is a hands-free voice naap book for small-shop tailors in India.

## Who uses it

- A tailor at the cutting table or beside a customer, tape in both hands, cloth over the
  shoulder. Phone propped on the table at arm's length, often in daylight or under a tube light.
- Speaks Hinglish, Kanglish (Kannada + English) or Indian English, switching mid-sentence.
- Reads Devanagari, Kannada script or romanised text; may not read English UI copy fluently.
- Second audience: hackathon judges opening it on a laptop with no microphone.

## The one job

After a single tap, the tailor never touches the phone again. The screen is a glanceable
mirror of what the app heard and said, not a form.

## What the screen must do

1. Show what was heard, verbatim, large enough to read at arm's length.
2. Show each measurement filling in, and which one just changed.
3. Show the question being asked, when there is one, unmistakably.
4. Make "Start" the only obvious action on the home screen.

## Tone

Plain and respectful, like a good assistant at the counter. Spoken words use the tailor's own
vocabulary (*lambai, chhaati, sawa*; *uddha, ede, kaalu*). No marketing language, no jokes.

## Constraints

- Body text at least 20px, tap targets at least 56px, works at 360px wide.
- High contrast; readable in sunlight. Light theme by default; dark follows the system.
- Works offline once loaded; fonts are self-hosted. No network calls for data.
- Three scripts on one screen (Latin, Devanagari, Kannada) must look like one family.
