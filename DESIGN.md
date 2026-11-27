# Design system

The idea: a **naap book page**. Ruled lines, ink, and one colour taken from the tailor's
measuring tape. No cards inside cards; structure comes from type, spacing and rules.

## Type

| Role | Family | Why |
|---|---|---|
| Display (names, numbers, headings) | **Baloo 2** + **Baloo Tamma 2** | One design (Ek Type) across Latin, Devanagari and Kannada, warm and very legible numerals |
| Body and UI | **Hind** + **Hind Mysuru** | One design (Indian Type Foundry) across Latin, Devanagari and Kannada |

Self-hosted from `@fontsource`, so the app renders offline. The Kannada family is listed second
in each stack, so the browser picks it per glyph.

Scale, ratio 1.25 from a 20px base (nothing smaller than 20px):

| Token | Size / line height | Use |
|---|---|---|
| `text-base` | 20 / 1.5 | body, labels, controls |
| `text-lg` | 25 / 1.35 | prompt native-script line, list titles |
| `text-xl` | 31 / 1.25 | spoken prompt, section headings |
| `text-2xl` | 39 / 1.15 | customer name, heard text |
| `text-3xl` | 49 / 1.05 | measurement values |
| `text-4xl` | 61 / 1 | wordmark |

Measurements use tabular, lining numerals. Headings use `text-wrap: balance`, paragraphs `pretty`.

## Colour (OKLCH, every colour has one job)

| Token | Light | Dark | Job |
|---|---|---|---|
| `paper` | 98.5% 0.004 250 | 19% 0.02 262 | page |
| `surface` | 95% 0.008 250 | 24% 0.022 262 | inputs, the "heard" panel, keypad |
| `line` | 86% 0.012 250 | 36% 0.02 262 | rules and dividers |
| `ink` | 24% 0.04 262 | 95% 0.008 250 | text |
| `muted` | 46% 0.03 260 | 76% 0.015 255 | secondary text (AA on paper) |
| `tape` | 84% 0.155 88 | 84% 0.155 88 | the one primary action |
| `mark` | 92% 0.1 95 | 42% 0.09 90 | highlighter behind the value that just changed |
| `alert` | 53% 0.19 32 | 74% 0.15 38 | a question is being asked, a field is missing, destructive |
| `ok` | 48% 0.12 155 | 78% 0.13 155 | saved, confirmed |

No gradients, glows or shadows. Colour is never the only signal: every coloured state also
has a word or a symbol.

## Space and shape

- Tailwind's 4px scale only. Groups: 8 to 12 between related lines, 40 between sections.
  Headings sit closer to what follows than to what precedes.
- Radius: 10px controls, 18px for the primary Start button. Rules are 1px `line`.
- Tap targets at least 56px. Focus: 3px `ink` outline, offset 3px.

## Motion

Almost none. The only animation is the listening dot, which reflects real microphone
activity, and it stops under `prefers-reduced-motion`.

## Icons

A small inline SVG set (stroke 2, 24px grid) next to text, never alone, never in tiles.
