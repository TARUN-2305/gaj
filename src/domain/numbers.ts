/**
 * Deterministic spoken-number parsing for Hindi, Hinglish and English.
 *
 * No AI, no guessing: if a token sequence is not unambiguously a quantity,
 * the reader returns null and the caller treats the words as notes.
 */

// ---------------------------------------------------------------------------
// Tokenising and normalisation
// ---------------------------------------------------------------------------

export interface Token {
  /** exactly as heard (after digit/punctuation clean-up) */
  orig: string;
  /** normalised lookup key */
  norm: string;
  /** true for a phrase boundary (comma, danda, full stop …) */
  sep?: boolean;
}

const DEVANAGARI_DIGITS = '०१२३४५६७८९';
const DEVANAGARI_RE = /[ऀ-ॿ]/;

function devanagariDigitsToLatin(s: string): string {
  return s.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
}

/**
 * Normalise one word into a lookup key.
 *
 * Devanagari: strip nukta, treat chandrabindu as anusvara (ASR is inconsistent
 * about both). Latin: fold the spelling drift typical of romanised Hindi —
 * `chh`→`ch`, `w`→`v`, long vowels doubled or not, consonants doubled or not.
 */
export function normalizeWord(word: string): string {
  let w = word.normalize('NFC').toLowerCase();
  if (DEVANAGARI_RE.test(w)) {
    return w
      .normalize('NFD')
      .replace(/़/g, '') // nukta
      .replace(/ँ/g, 'ं') // chandrabindu -> anusvara
      .normalize('NFC');
  }
  w = w.normalize('NFD').replace(/[̀-ͯ]/g, ''); // strip Latin diacritics
  if (/^\d+(\.\d+)?$/.test(w)) return w;
  return w
    .replace(/chh/g, 'ch')
    .replace(/w/g, 'v')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/([a-z])\1+/g, '$1');
}

/** Split a transcript into word tokens and phrase-boundary tokens. */
export function tokenize(text: string): Token[] {
  let s = devanagariDigitsToLatin(text.normalize('NFC'));
  s = s
    .replace(/(\d)\s*½/g, '$1.5')
    .replace(/(\d)\s*¼/g, '$1.25')
    .replace(/(\d)\s*¾/g, '$1.75')
    // a full stop that is not a decimal point is a boundary
    .replace(/\.(?!\d)|(?<!\d)\./g, ' , ')
    .replace(/[,;!?|।॥\n]+/g, ' , ')
    // hyphens and dashes join words but are not boundaries ("teen-cha")
    .replace(/[-–—_/]+/g, ' ')
    // split digits from letters: "36cm" -> "36 cm"
    .replace(/(\d)([^\d\s.,])/g, '$1 $2')
    .replace(/([^\d\s.,])(\d)/g, '$1 $2')
    .replace(/["'“”‘’()[\]{}:=]/g, ' ');

  const tokens: Token[] = [];
  for (const part of s.split(/\s+/)) {
    if (!part) continue;
    if (part === ',') {
      if (tokens.length && !tokens[tokens.length - 1]!.sep) {
        tokens.push({ orig: ',', norm: ',', sep: true });
      }
      continue;
    }
    tokens.push({ orig: part, norm: normalizeWord(part) });
  }
  while (tokens.length && tokens[tokens.length - 1]!.sep) tokens.pop();
  return tokens;
}

function keySet(words: string[]): Set<string> {
  return new Set(words.map(normalizeWord));
}

// ---------------------------------------------------------------------------
// Number word tables
// ---------------------------------------------------------------------------

/**
 * Hindi 1–100 in common Latin spellings and Devanagari. Spelling drift is
 * partly handled by normalizeWord; the remaining variants are listed.
 */
const HINDI_NUMBERS: Array<[number, string[]]> = [
  [1, ['ek', 'एक']],
  [2, ['do', 'दो']],
  [3, ['teen', 'tin', 'तीन']],
  [4, ['chaar', 'char', 'चार']],
  [5, ['paanch', 'panch', 'पांच', 'पाँच']],
  [6, ['chhah', 'chhe', 'chhai', 'chhey', 'chheh', 'छह', 'छः', 'छे']],
  [7, ['saat', 'sat', 'सात']],
  [8, ['aath', 'ath', 'आठ']],
  [9, ['nau', 'nav', 'नौ']],
  [10, ['das', 'dus', 'दस']],
  [11, ['gyarah', 'gyara', 'gyaarah', 'giyarah', 'ग्यारह']],
  [12, ['barah', 'baarah', 'bara', 'बारह']],
  [13, ['terah', 'tera', 'तेरह']],
  [14, ['chaudah', 'chauda', 'chodah', 'choudah', 'चौदह']],
  [15, ['pandrah', 'pandra', 'pundrah', 'pandhra', 'पंद्रह', 'पन्द्रह']],
  [16, ['solah', 'sola', 'सोलह']],
  [17, ['satrah', 'satra', 'sattrah', 'सत्रह']],
  [18, ['atharah', 'athara', 'attharah', 'athaarah', 'अठारह']],
  [19, ['unnis', 'unees', 'unnees', 'unis', 'उन्नीस']],
  [20, ['bees', 'bis', 'बीस']],
  [21, ['ikkees', 'ikkis', 'इक्कीस']],
  [22, ['baais', 'bais', 'baees', 'बाईस']],
  [23, ['teis', 'teyis', 'teees', 'तेईस']],
  [24, ['chaubees', 'chaubis', 'chobis', 'chaubbis', 'चौबीस']],
  [25, ['pachchees', 'pachchis', 'pachis', 'pachees', 'पच्चीस']],
  [26, ['chhabbees', 'chhabbis', 'chabbis', 'छब्बीस']],
  [27, ['sattaees', 'sattais', 'sataees', 'सत्ताईस']],
  [28, ['atthaees', 'atthais', 'athais', 'अट्ठाईस', 'अठाईस']],
  [29, ['unattees', 'untees', 'unatis', 'untis', 'उनतीस']],
  [30, ['tees', 'tis', 'trees', 'तीस']], // "trees": common ASR spelling of tees
  [31, ['ikattees', 'iktees', 'ikatis', 'iktis', 'इकतीस', 'इकत्तीस']],
  [32, ['battees', 'battis', 'batis', 'बत्तीस']],
  [33, ['taintees', 'taintis', 'tetis', 'tentis', 'तैंतीस']],
  [34, ['chauntees', 'chauntis', 'chautis', 'chontis', 'चौंतीस']],
  [35, ['paintees', 'paintis', 'pentis', 'पैंतीस']],
  [36, ['chhattees', 'chhattis', 'chattis', 'छत्तीस']],
  [37, ['saintees', 'saintis', 'sentis', 'सैंतीस']],
  [38, ['adtees', 'adtis', 'artis', 'artees', 'arhtis', 'अड़तीस']],
  [39, ['untaalees', 'untalis', 'untalees', 'उनतालीस']],
  [40, ['chaalees', 'chalis', 'chaalis', 'चालीस']],
  [41, ['iktaalees', 'iktalis', 'इकतालीस']],
  [42, ['bayaalees', 'bayalis', 'byalis', 'बयालीस']],
  [43, ['taintaalees', 'taintalis', 'tentalis', 'तैंतालीस']],
  [44, ['chavaalees', 'chavalis', 'chauvalis', 'chawalis', 'चवालीस', 'चौवालीस']],
  [45, ['paintaalees', 'paintalis', 'pentalis', 'पैंतालीस']],
  [46, ['chhiyaalees', 'chhiyalis', 'chiyalis', 'छियालीस']],
  [47, ['saintaalees', 'saintalis', 'sentalis', 'सैंतालीस']],
  [48, ['adtaalees', 'adtalis', 'artalis', 'अड़तालीस']],
  [49, ['unchaas', 'unchas', 'उनचास']],
  [50, ['pachaas', 'pachas', 'पचास']],
  [51, ['ikyaavan', 'ikyavan', 'इक्यावन']],
  [52, ['baavan', 'bavan', 'बावन']],
  [53, ['tirpan', 'tirepan', 'तिरपन']],
  [54, ['chauvan', 'chauwan', 'चौवन']],
  [55, ['pachpan', 'पचपन']],
  [56, ['chhappan', 'chappan', 'छप्पन']],
  [57, ['sattaavan', 'sattavan', 'सत्तावन']],
  [58, ['atthaavan', 'athavan', 'अट्ठावन']],
  [59, ['unsath', 'unsaath', 'उनसठ']],
  [60, ['saath', 'sath', 'साठ']],
  [61, ['iksath', 'iksaath', 'इकसठ']],
  [62, ['baasath', 'basath', 'बासठ']],
  [63, ['tirsath', 'tirsaath', 'तिरसठ']],
  [64, ['chausath', 'chaunsath', 'चौंसठ']],
  [65, ['painsath', 'pensath', 'पैंसठ']],
  [66, ['chhiyaasath', 'chhiyasath', 'छियासठ']],
  [67, ['sadsath', 'sarsath', 'सड़सठ']],
  [68, ['adsath', 'arsath', 'अड़सठ']],
  [69, ['unhattar', 'उनहत्तर']],
  [70, ['sattar', 'सत्तर']],
  [71, ['ikhattar', 'इकहत्तर']],
  [72, ['bahattar', 'बहत्तर']],
  [73, ['tihattar', 'तिहत्तर']],
  [74, ['chauhattar', 'चौहत्तर']],
  [75, ['pachhattar', 'pachattar', 'पचहत्तर']],
  [76, ['chhihattar', 'chihattar', 'छिहत्तर']],
  [77, ['sathattar', 'satattar', 'सतहत्तर']],
  [78, ['athattar', 'athhattar', 'अठहत्तर']],
  [79, ['unaasi', 'unasi', 'उन्यासी', 'उनासी']],
  [80, ['assi', 'asi', 'अस्सी']],
  [81, ['ikyaasi', 'ikyasi', 'इक्यासी']],
  [82, ['bayaasi', 'bayasi', 'बयासी']],
  [83, ['tiraasi', 'tirasi', 'तिरासी']],
  [84, ['chauraasi', 'chaurasi', 'चौरासी']],
  [85, ['pachaasi', 'pachasi', 'पचासी']],
  [86, ['chhiyaasi', 'chhiyasi', 'chiyasi', 'छियासी']],
  [87, ['sattaasi', 'sattasi', 'सत्तासी']],
  [88, ['atthaasi', 'athasi', 'अट्ठासी']],
  [89, ['navaasi', 'nawasi', 'navasi', 'नवासी']],
  [90, ['nabbe', 'nabbey', 'nabe', 'नब्बे']],
  [91, ['ikyaanave', 'ikyanve', 'इक्यानवे']],
  [92, ['baanave', 'banve', 'बानवे']],
  [93, ['tiraanave', 'tiranve', 'तिरानवे']],
  [94, ['chauraanave', 'chauranve', 'चौरानवे']],
  [95, ['pachaanave', 'pachanve', 'पचानवे']],
  [96, ['chhiyaanave', 'chhiyanve', 'छियानवे']],
  [97, ['sattaanave', 'sattanve', 'सत्तानवे']],
  [98, ['atthaanave', 'atthanve', 'अट्ठानवे']],
  [99, ['ninyaanave', 'ninyanve', 'निन्यानवे']],
  [100, ['sau', 'सौ']],
];

const ENGLISH_UNITS: Array<[number, string[]]> = [
  [0, ['zero']],
  [1, ['one']],
  [2, ['two']],
  [3, ['three']],
  [4, ['four']],
  [5, ['five']],
  [6, ['six']],
  [7, ['seven']],
  [8, ['eight']],
  [9, ['nine']],
];
const ENGLISH_TEENS: Array<[number, string[]]> = [
  [10, ['ten']],
  [11, ['eleven']],
  [12, ['twelve']],
  [13, ['thirteen']],
  [14, ['fourteen']],
  [15, ['fifteen']],
  [16, ['sixteen']],
  [17, ['seventeen']],
  [18, ['eighteen']],
  [19, ['nineteen']],
];
const ENGLISH_TENS: Array<[number, string[]]> = [
  [20, ['twenty']],
  [30, ['thirty']],
  [40, ['forty', 'fourty']],
  [50, ['fifty']],
  [60, ['sixty']],
  [70, ['seventy']],
  [80, ['eighty']],
  [90, ['ninety']],
];

function buildMap(...tables: Array<Array<[number, string[]]>>): {
  map: Map<string, number>;
  collisions: string[];
} {
  const map = new Map<string, number>();
  const collisions: string[] = [];
  for (const table of tables) {
    for (const [value, words] of table) {
      for (const w of words) {
        const k = normalizeWord(w);
        const prev = map.get(k);
        if (prev !== undefined && prev !== value) {
          collisions.push(`${w} (${k}): ${prev} vs ${value}`);
          continue;
        }
        map.set(k, value);
      }
    }
  }
  return { map, collisions };
}

const SIMPLE = buildMap(HINDI_NUMBERS, ENGLISH_UNITS, ENGLISH_TEENS);
const TENS = buildMap(ENGLISH_TENS);
const UNITS = buildMap(ENGLISH_UNITS);

/** Spellings that normalise to the same key with different values. Must stay empty. */
export const NUMBER_WORD_COLLISIONS: readonly string[] = [
  ...SIMPLE.collisions,
  ...TENS.collisions,
  ...[...TENS.map.keys()].filter((k) => SIMPLE.map.has(k)),
];

// Tailoring fractions (§5)
const SAWA = keySet(['sawa', 'sava', 'savva', 'सवा']); // X + 0.25
const PAUNA = keySet(['pauna', 'paune', 'pona', 'pone', 'पौना', 'पौने']); // X − 0.25
const SAADHE = keySet(['saadhe', 'sadhe', 'saade', 'saare', 'साढ़े', 'साढे']); // X + 0.5
const CHA = keySet(['cha', 'चा']); // X-cha = X + 0.25
const STANDALONE: Map<string, number> = new Map([
  ...['dedh', 'derh', 'ded', 'डेढ़', 'डेढ'].map((w) => [normalizeWord(w), 1.5] as const),
  ...['dhai', 'dhaai', 'adhai', 'ढाई'].map((w) => [normalizeWord(w), 2.5] as const),
  ...['aadha', 'adha', 'आधा'].map((w) => [normalizeWord(w), 0.5] as const),
  ...['half'].map((w) => [normalizeWord(w), 0.5] as const),
]);
const AUR = keySet(['aur', 'or', 'और']);
const AADHA = keySet(['aadha', 'adha', 'आधा']);
const AND = keySet(['and', 'n']);
const A = keySet(['a']);
const HALF = keySet(['half']);
const QUARTER = keySet(['quarter', 'quarters']);
const THREE = keySet(['three', '3']);
const POINT = keySet(['point', 'dashamlav', 'दशमलव']);
const HUNDRED = keySet(['hundred']);

export const INCH_WORDS = keySet(['inch', 'inches', 'ich', 'inchh', 'इंच', 'इन्च']);
export const CM_WORDS = keySet([
  'cm',
  'cms',
  'centimetre',
  'centimetres',
  'centimeter',
  'centimeters',
  'senti',
  'sentimeter',
  'santimeter',
  'सेंटीमीटर',
  'सेंटिमीटर',
  'सेमी',
]);

/** Every fraction/quantity word, for speech-recognition phrase biasing. */
export const FRACTION_WORDS: readonly string[] = [
  'sawa',
  'सवा',
  'pauna',
  'paune',
  'पौना',
  'पौने',
  'saadhe',
  'साढ़े',
  'cha',
  'dedh',
  'डेढ़',
  'dhai',
  'ढाई',
  'aadha',
  'आधा',
  'aur aadha',
  'aur pauna',
];

export const CM_PER_INCH = 2.54;

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export interface QuantityMatch {
  value: number;
  /** the words consumed, as heard */
  raw: string;
  /** number of tokens consumed (including a trailing unit word) */
  consumed: number;
  /** unit word heard directly after the number, if any */
  unit?: 'in' | 'cm';
}

function isDigits(t: Token | undefined): boolean {
  return !!t && !t.sep && /^\d+(\.\d+)?$/.test(t.norm);
}

/** A whole number (or decimal digits) starting at i, without fractions. */
function readBase(tokens: Token[], i: number): { value: number; next: number } | null {
  const t = tokens[i];
  if (!t || t.sep) return null;

  let value: number | undefined;
  let next = i + 1;

  if (isDigits(t)) {
    value = Number(t.norm);
  } else if (TENS.map.has(t.norm)) {
    value = TENS.map.get(t.norm)!;
    const u = tokens[next];
    if (u && !u.sep && UNITS.map.has(u.norm) && UNITS.map.get(u.norm)! > 0) {
      value += UNITS.map.get(u.norm)!;
      next++;
    }
  } else if (SIMPLE.map.has(t.norm)) {
    value = SIMPLE.map.get(t.norm)!;
  } else {
    return null;
  }

  // "ek sau", "one hundred"
  const h = tokens[next];
  if (h && !h.sep && value > 0 && value < 10 && (HUNDRED.has(h.norm) || h.norm === normalizeWord('sau'))) {
    value *= 100;
    next++;
  }

  // "thirty six point five", "36 point 2 5"
  const p = tokens[next];
  if (p && !p.sep && POINT.has(p.norm) && Number.isInteger(value)) {
    let digits = '';
    let k = next + 1;
    for (; k < tokens.length; k++) {
      const d = tokens[k]!;
      if (d.sep) break;
      if (/^\d$/.test(d.norm)) digits += d.norm;
      else if (UNITS.map.has(d.norm)) digits += String(UNITS.map.get(d.norm));
      else break;
    }
    if (digits) {
      value = Number(`${value}.${digits}`);
      next = k;
    }
  }

  return { value, next };
}

/** Optional trailing fraction: "-cha", "aur aadha", "and a half", … */
function readSuffix(tokens: Token[], i: number): { add: number; next: number } | null {
  const w = (k: number): string | undefined => {
    const t = tokens[k];
    return t && !t.sep ? t.norm : undefined;
  };
  const a = w(i);
  if (a === undefined) return null;

  if (CHA.has(a)) return { add: 0.25, next: i + 1 };

  if (AUR.has(a)) {
    const b = w(i + 1);
    if (b !== undefined && AADHA.has(b)) return { add: 0.5, next: i + 2 };
    if (b !== undefined && PAUNA.has(b)) return { add: 0.75, next: i + 2 };
    return null;
  }

  if (AND.has(a)) {
    let k = i + 1;
    if (w(k) !== undefined && A.has(w(k)!)) k++;
    const b = w(k);
    if (b !== undefined && HALF.has(b)) return { add: 0.5, next: k + 1 };
    if (b !== undefined && QUARTER.has(b)) return { add: 0.25, next: k + 1 };
    if (b !== undefined && THREE.has(b) && w(k + 1) !== undefined && QUARTER.has(w(k + 1)!)) {
      return { add: 0.75, next: k + 2 };
    }
    return null;
  }
  return null;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/**
 * Read one spoken quantity starting at token i. Returns null if the words at i
 * are not unambiguously a number. Never rounds, never guesses.
 */
export function readQuantity(tokens: Token[], i: number): QuantityMatch | null {
  const t = tokens[i];
  if (!t || t.sep) return null;

  let value: number;
  let next: number;

  if (SAWA.has(t.norm) || PAUNA.has(t.norm) || SAADHE.has(t.norm)) {
    // prefix fractions need an explicit base: "sawa" alone is not a number here
    const base = readBase(tokens, i + 1);
    if (!base) return null;
    const delta = SAWA.has(t.norm) ? 0.25 : PAUNA.has(t.norm) ? -0.25 : 0.5;
    value = base.value + delta;
    next = base.next;
  } else if (STANDALONE.has(t.norm)) {
    value = STANDALONE.get(t.norm)!;
    next = i + 1;
  } else {
    // glued "teencha" -> teen + cha
    if (!isDigits(t) && t.norm.endsWith('cha') && t.norm.length > 3) {
      const stem = t.norm.slice(0, -3);
      const v = SIMPLE.map.get(stem);
      if (v !== undefined) {
        value = v + 0.25;
        next = i + 1;
        return finish(tokens, i, next, value);
      }
    }
    const base = readBase(tokens, i);
    if (!base) return null;
    value = base.value;
    next = base.next;
    const suffix = readSuffix(tokens, next);
    if (suffix) {
      value += suffix.add;
      next = suffix.next;
    }
  }

  return finish(tokens, i, next, value);
}

function finish(tokens: Token[], start: number, next: number, value: number): QuantityMatch {
  let unit: 'in' | 'cm' | undefined;
  const u = tokens[next];
  if (u && !u.sep) {
    if (INCH_WORDS.has(u.norm)) {
      unit = 'in';
      next++;
    } else if (CM_WORDS.has(u.norm)) {
      unit = 'cm';
      next++;
    }
  }
  const raw = tokens
    .slice(start, next)
    .map((x) => x.orig)
    .join(' ');
  const m: QuantityMatch = { value: round4(value), raw, consumed: next - start };
  if (unit) m.unit = unit;
  return m;
}

/** Centimetres to inches, kept to 2 decimals (the conversion is always recorded by the caller). */
export function cmToInches(cm: number): number {
  return Math.round((cm / CM_PER_INCH) * 100) / 100;
}

/**
 * Parse a text that is exactly one spoken quantity (optionally followed by
 * "inch" or "cm"). Centimetres are converted to inches. Anything else → null.
 */
export function parseQuantity(
  text: string,
): { value: number; raw: string; cm?: number } | null {
  const tokens = tokenize(text).filter((t) => !t.sep);
  if (!tokens.length) return null;
  const m = readQuantity(tokens, 0);
  if (!m || m.consumed !== tokens.length) return null;
  if (m.unit === 'cm') return { value: cmToInches(m.value), raw: m.raw, cm: m.value };
  return { value: m.value, raw: m.raw };
}
