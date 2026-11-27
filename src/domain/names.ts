import { normalizeWord } from './numbers';

/**
 * Customer-name matching: Latin, Devanagari and Kannada script all compare
 * equal after transliteration (Mira = Meera = मीरा = ಮೀರಾ), honorifics are
 * ignored (didi, bhaiya, ji, akka, anna, avaru, madam, sir …), and the rest is
 * scored with a phonetic fold + Levenshtein. Conservative: below the threshold
 * the caller asks instead of guessing.
 */

export const NAME_MATCH_THRESHOLD = 0.8;

type Script = { cons: Record<string, string>; vowels: Record<string, string>; signs: Record<string, string>; virama: string; anusvara: string[]; finalSchwa: boolean };

const DEVANAGARI: Script = {
  cons: {
    'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
    'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
    'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'l', 'व': 'v',
    'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
  },
  vowels: { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ii', 'उ': 'u', 'ऊ': 'uu', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au' },
  signs: { 'ा': 'aa', 'ि': 'i', 'ी': 'ii', 'ु': 'u', 'ू': 'uu', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e' },
  virama: '्',
  anusvara: ['ं', 'ँ'],
  finalSchwa: false, // Hindi drops the final inherent vowel: रमेश = ramesh
};

const KANNADA: Script = {
  cons: {
    'ಕ': 'k', 'ಖ': 'kh', 'ಗ': 'g', 'ಘ': 'gh', 'ಙ': 'n', 'ಚ': 'ch', 'ಛ': 'chh', 'ಜ': 'j', 'ಝ': 'jh', 'ಞ': 'n',
    'ಟ': 't', 'ಠ': 'th', 'ಡ': 'd', 'ಢ': 'dh', 'ಣ': 'n', 'ತ': 't', 'ಥ': 'th', 'ದ': 'd', 'ಧ': 'dh', 'ನ': 'n',
    'ಪ': 'p', 'ಫ': 'ph', 'ಬ': 'b', 'ಭ': 'bh', 'ಮ': 'm', 'ಯ': 'y', 'ರ': 'r', 'ಱ': 'r', 'ಲ': 'l', 'ವ': 'v',
    'ಶ': 'sh', 'ಷ': 'sh', 'ಸ': 's', 'ಹ': 'h', 'ಳ': 'l', 'ೞ': 'l',
  },
  vowels: { 'ಅ': 'a', 'ಆ': 'aa', 'ಇ': 'i', 'ಈ': 'ii', 'ಉ': 'u', 'ಊ': 'uu', 'ಋ': 'ru', 'ಎ': 'e', 'ಏ': 'ee', 'ಐ': 'ai', 'ಒ': 'o', 'ಓ': 'oo', 'ಔ': 'au' },
  signs: { 'ಾ': 'aa', 'ಿ': 'i', 'ೀ': 'ii', 'ು': 'u', 'ೂ': 'uu', 'ೃ': 'ru', 'ೆ': 'e', 'ೇ': 'ee', 'ೈ': 'ai', 'ೊ': 'o', 'ೋ': 'oo', 'ೌ': 'au' },
  virama: '್',
  anusvara: ['ಂ'],
  finalSchwa: true, // Kannada keeps it: ಅಕ್ಕ = akka
};

function scriptOf(w: string): Script | null {
  if (/[ऀ-ॿ]/.test(w)) return DEVANAGARI;
  if (/[ಀ-೿]/.test(w)) return KANNADA;
  return null;
}

/** Rough romanisation, good enough for matching (not for display). */
export function transliterate(word: string): string {
  const sc = scriptOf(word);
  if (!sc) return word;
  let out = '';
  let pendingA = false;
  // NFC only: NFD would split Kannada ೀ into ಿ + ೕ
  for (const ch of word.normalize('NFC')) {
    if (sc.cons[ch]) {
      if (pendingA) out += 'a';
      out += sc.cons[ch];
      pendingA = true;
    } else if (sc.signs[ch] !== undefined) {
      out += sc.signs[ch];
      pendingA = false;
    } else if (ch === sc.virama) {
      pendingA = false;
    } else if (sc.anusvara.includes(ch)) {
      if (pendingA) out += 'a';
      pendingA = false;
      out += 'n';
    } else if (sc.vowels[ch]) {
      if (pendingA) out += 'a';
      pendingA = false;
      out += sc.vowels[ch];
    } else if (/[़಼‌‍]/.test(ch)) {
      // nukta / joiners
    } else {
      if (pendingA) out += 'a';
      pendingA = false;
      out += ch;
    }
  }
  if (pendingA && sc.finalSchwa) out += 'a';
  return out;
}

const HONORIFICS = new Set(
  [
    'didi', 'di', 'bhaiya', 'bhaiyya', 'bhai', 'ji', 'jee', 'madam', 'mam', 'maam', 'sir', 'saar',
    'aunty', 'auntie', 'anti', 'uncle', 'bhabhi', 'behen', 'behenji', 'sahab', 'saheb', 'saab',
    'mr', 'mrs', 'ms', 'shri', 'shrimati', 'smt',
    'akka', 'akkana', 'akkavara', 'anna', 'annana', 'annavara', 'avaru', 'avare', 'avara', 'avra',
    'amma', 'ammanavaru', 'appa', 'ajji', 'thata', 'tata',
  ].map(normalizeWord),
);

function fold(w: string): string {
  return w
    .replace(/([bcdgjkpst])h/g, '$1')
    .replace(/z/g, 'j')
    .replace(/q/g, 'k')
    .replace(/y/g, 'i')
    .replace(/([a-z])\1+/g, '$1');
}

/** Normalised name words with honorifics removed. */
export function nameTokens(name: string): string[] {
  return name
    .split(/[\s,.;:]+/)
    .filter(Boolean)
    .map((w) => normalizeWord(transliterate(w)))
    .filter((w) => !HONORIFICS.has(w))
    .map((w) => (w.length > 7 && w.endsWith('avara') ? w.slice(0, -5) : w)) // Kannada "Sunitaavara"
    .map(fold)
    .filter((w) => w.length > 0);
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const up = prev[j]!;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = up;
    }
  }
  return prev[b.length]!;
}

function wordSim(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  return max === 0 ? 0 : 1 - levenshtein(a, b) / max;
}

/**
 * How well a spoken query matches a stored name (and its area, so "Sunita
 * Kolar" can match). Average, over the query words, of each word's best match.
 */
export function nameSimilarity(query: string | string[], candidate: string | string[]): number {
  const q = Array.isArray(query) ? query : nameTokens(query);
  const c = Array.isArray(candidate) ? candidate : nameTokens(candidate);
  if (!q.length || !c.length) return 0;
  const total = q.reduce((sum, w) => sum + Math.max(...c.map((x) => wordSim(w, x))), 0);
  return total / q.length;
}
