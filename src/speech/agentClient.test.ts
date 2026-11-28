import { describe, expect, it } from 'vitest';
import { parseUtterance } from '../domain/parser';
import { SCHEMAS } from '../domain/schemas';
import { checkReply, numbersSpoken, unspokenNumbers } from './agentClient';

describe('agent guard: no number the tailor did not say', () => {
  it.each([
    ['ಎದೆ ಮೂವತ್ತಾರು ಕಾಲು ಸೊಂಟ ಮೂವತ್ತು', 'chest 36.25, waist 30'],
    ['ಎದೆೇ ಮೂವತ್ತಾರ', 'chest 36'],
    ['कमर गलत है बत्तीस कर दो', 'waist wrong 32'],
    ['पौना छत्तीस छाती', 'chest 35.75'],
    ['chest 36 inch', 'chest 36'],
    ['ಎದೆ ತೊಂಬತ್ತು ಸೆಂಟಿಮೀಟರ್', 'chest 35.43'],
    ['eradu ravike trial budhavaara delivery mundina shanivaara', '2 blouse trial wednesday delivery next saturday'],
    ['ಹೌದು ಸರಿ', 'yes'],
  ])('accepts: %s → %s', (raw, canonical) => {
    expect(unspokenNumbers(canonical, raw)).toEqual([]);
  });

  it.each([
    ['ಎದೆ ಮೂರು', 'chest 36', [36]], // recogniser heard 3; the agent may not "fix" it to 36
    ['ಎದೆ ಮೂವತ್ತಾರು ಕಾಲು', 'chest 36', [36]], // dropping the fraction is changing the number
    ['ಸೊಂಟ', 'waist 30', [30]],
    ['chest thirty six', 'chest 36, waist 30', [30]],
  ])('rejects: %s → %s', (raw, canonical, bad) => {
    expect(unspokenNumbers(canonical, raw)).toEqual(bad);
  });

  it('reads whole quantities left to right, fractions included', () => {
    const s = numbersSpoken('sawa chhattis, moovattaaru mukkaalu, thirty and a half');
    for (const n of [36.25, 36.75, 30.5]) expect(s.has(n)).toBe(true);
    for (const n of [36, 30, 0.75, 0.5]) expect(s.has(n)).toBe(false);
  });

  it('a fraction the tailor said cannot be dropped', () => {
    expect(unspokenNumbers('chest 36', 'chhaati sawa chhattis')).toEqual([36]);
  });

  it('canonical lines are understood by the existing parser', () => {
    expect(parseUtterance('Lakshmi Akka, blouse', undefined, 0.9)).toMatchObject({ garment: 'blouse', customerName: 'Lakshmi Akka' });
    expect(parseUtterance('chest 36.25, waist 30', SCHEMAS.blouse, 0.9).values).toEqual({ chest: 36.25, waist: 30 });
    expect(parseUtterance('neck 15, sleeve 12', SCHEMAS.shirt, 0.9).values).toEqual({ collar: 15, sleeve: 12 });
  });
});

describe('reply filter: what the thinker may say', () => {
  const base = { filled: { length: 15, chest: 36.25 }, transcript: 'ಇನ್ನೂ ಏನು ಬಾಕಿ', phase: 'LISTENING' };
  const r = (text: string, speech = text) => ({ text, speech });

  it('allows a short answer that quotes values on the sheet', () => {
    expect(checkReply(r('Ede 36.25 inch.', 'ಎದೆ 36.25 ಇಂಚು.'), base).ok).toBe(true);
    expect(checkReply(r('Sonta baaki ide. Tolu, kuttige kooda.'), base).ok).toBe(true);
  });
  it('blocks a number that is not on the sheet and was not spoken', () => {
    expect(checkReply(r('Sonta 30 aagbeku.'), base)).toEqual({ ok: false, reason: 'number 30 is not on the sheet' });
  });
  it('allows a number that was just spoken', () => {
    expect(checkReply(r('Sonta 30?'), { ...base, transcript: 'ಸೊಂಟ ಮೂವತ್ತು' }).ok).toBe(true);
  });
  it('blocks claims only the state machine can make', () => {
    expect(checkReply(r('Saved!'), base).ok).toBe(false);
    expect(checkReply(r('Save aaytu.', 'ಸೇವ್ ಆಯ್ತು.'), base).ok).toBe(false);
    expect(checkReply(r('सेव हो गया'), base).ok).toBe(false);
  });
  it('blocks long speeches and empty replies', () => {
    expect(checkReply(r('a'.repeat(200)), base).ok).toBe(false);
    expect(checkReply(null, base).ok).toBe(false);
  });
});

describe('reply filter: language', () => {
  const base = { filled: {}, transcript: '', phase: 'LISTENING' };
  it('rejects Kannada script in a Hindi reply, and Devanagari in a Kannada one', () => {
    expect(checkReply({ text: 'Waist baaki hai.', speech: 'ವೇಸ್ಟ್ ಬಾಕಿ hai.' }, { ...base, lang: 'hi-IN' })).toEqual({ ok: false, reason: 'wrong script' });
    expect(checkReply({ text: 'Sonta baaki ide.', speech: 'सोंटा बाकी' }, { ...base, lang: 'kn-IN' }).ok).toBe(false);
    expect(checkReply({ text: 'Kamar baaki hai.', speech: 'कमर बाकी है।' }, { ...base, lang: 'hi-IN' }).ok).toBe(true);
  });
});
