import { describe, expect, it } from 'vitest';
import { parseUtterance } from '../domain/parser';
import { SCHEMAS } from '../domain/schemas';
import { numbersSpoken, unspokenNumbers } from './agentClient';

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
