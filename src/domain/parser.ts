import {
  CM_WORDS,
  INCH_WORDS,
  cmToInches,
  normalizeWord,
  readQuantity,
  tokenize,
  type QuantityMatch,
  type Token,
} from './numbers';
import { levenshtein } from './names';
import { GARMENTS, GENERIC_SCHEMA } from './schemas';
import type { FieldSpec, GarmentSchema, Issue, ParseResult } from './types';

export const LOW_CONFIDENCE_THRESHOLD = 0.7;

/** Connective words that carry no information on their own. */
const FILLER = new Set(
  [
    'ka', 'ki', 'ke', 'hai', 'hain', 'is', 'the', 'of', 'um', 'umm', 'uh', 'hmm', 'ah', 'ok', 'okay',
    'aur', 'and', 'toh', 'to', 'naap', 'naa', 'वाला', 'का', 'की', 'के', 'है', 'हैं',
    'और', 'तो', 'नाप',
    // Kannada: and, is, measurement, their
    'mattu', 'ide', 'alate', 'alathe', 'avara', 'ಮತ್ತು', 'ಇದೆ', 'ಅಳತೆ', 'ಅವರ',
  ].map(normalizeWord),
);
const NAME_TRAILING = new Set(
  ['ka', 'ki', 'ke', 'का', 'की', 'के', 'avara', 'ಅವರ'].map(normalizeWord),
);

interface AliasEntry {
  key: string;
  norms: string[];
}

function buildIndex(entries: Array<{ key: string; aliases: string[] }>): AliasEntry[] {
  const out: AliasEntry[] = [];
  for (const e of entries) {
    for (const alias of e.aliases) {
      const norms = tokenize(alias)
        .filter((t) => !t.sep)
        .map((t) => t.norm);
      if (norms.length) out.push({ key: e.key, norms });
    }
  }
  // longest alias first so "arm hole" beats any one-word alias
  return out.sort((a, b) => b.norms.length - a.norms.length);
}

const GARMENT_INDEX = buildIndex(GARMENTS);
const fieldIndexCache = new WeakMap<GarmentSchema, AliasEntry[]>();

function fieldIndex(schema: GarmentSchema): AliasEntry[] {
  let idx = fieldIndexCache.get(schema);
  if (!idx) {
    idx = buildIndex(schema.fields);
    fieldIndexCache.set(schema, idx);
  }
  return idx;
}

function matchAt(
  tokens: Token[],
  i: number,
  index: AliasEntry[],
): { key: string; len: number } | null {
  for (const e of index) {
    let ok = true;
    for (let k = 0; k < e.norms.length; k++) {
      const t = tokens[i + k];
      if (!t || t.sep || t.norm !== e.norms[k]) {
        ok = false;
        break;
      }
    }
    if (ok) return { key: e.key, len: e.norms.length };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Tolerance for real speech-recogniser output in Indic scripts. Deterministic:
// only field and garment words are ever matched loosely, never numbers.
// ---------------------------------------------------------------------------

const INDIC_RE = /[ऀ-ॿಀ-೿]/;
const ALL_ALIASES = [
  ...GARMENTS.flatMap((g) => g.aliases),
  ...GARMENTS.flatMap((g) => g.fields.flatMap((f) => f.aliases)),
];
const ALIAS_NORMS = new Set(ALL_ALIASES.map(normalizeWord));
/** single-word Indic aliases, longest first, for splitting glued words */
const GLUE_WORDS = [...new Set(ALL_ALIASES.filter((a) => INDIC_RE.test(a) && !/\s/.test(a) && [...a].length >= 3))].sort(
  (a, b) => b.length - a.length,
);

const isKnownWord = (t: Token) => ALIAS_NORMS.has(t.norm) || FILLER.has(t.norm) || readQuantity([t], 0) !== null;

/**
 * Recognisers sometimes glue words: "ಅಕ್ಕರವಿಕೆ" (akka + ravike),
 * "ಎದೆಮೂವತ್ತಾರು" (ede + 36). Split a known garment/field word off the end, or
 * off the front when what remains is a number.
 */
export function splitGlued(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!;
    // ...and sometimes split them: "ರವಿ ಕೆ" for ರವಿಕೆ. Rejoin when the pair is
    // a known word and the second half means nothing on its own.
    const n = tokens[i + 1];
    if (n && !t.sep && !n.sep && INDIC_RE.test(t.orig) && INDIC_RE.test(n.orig) && !isKnownWord(n)) {
      const joined = tokenize(t.orig + n.orig).filter((x) => !x.sep);
      if (joined.length === 1 && isKnownWord(joined[0]!)) {
        out.push(joined[0]!);
        i++;
        continue;
      }
    }
    if (t.sep || !INDIC_RE.test(t.orig) || isKnownWord(t)) {
      out.push(t);
      continue;
    }
    let split: Token[] | null = null;
    for (const a of GLUE_WORDS) {
      if (t.orig.length - a.length < 2) continue;
      if (t.orig.endsWith(a)) {
        split = tokenize(`${t.orig.slice(0, -a.length)} ${a}`);
        break;
      }
      if (t.orig.startsWith(a)) {
        const rest = tokenize(t.orig.slice(a.length)).filter((x) => !x.sep);
        const q = rest.length ? readQuantity(rest, 0) : null;
        if (q && q.consumed === rest.length) {
          split = tokenize(`${a} ${t.orig.slice(a.length)}`);
          break;
        }
      }
    }
    out.push(...(split ?? [t]));
  }
  return out;
}

/**
 * One-letter slips in Indic-script field names (ಸುಂಟ for ಸೊಂಟ, दंबाई for
 * लंबाई). Words of 4+ letters only, never numbers, and only when exactly one
 * field is that close.
 */
function fuzzyAt(tokens: Token[], i: number, index: AliasEntry[]): { key: string; len: number } | null {
  const t = tokens[i];
  if (!t || t.sep || !INDIC_RE.test(t.orig) || isKnownWord(t)) return null;
  const len = [...t.norm].length;
  if (len < 4) return null;
  let hit: string | null = null;
  for (const e of index) {
    const a = e.norms.length === 1 ? e.norms[0]! : null;
    if (!a || !INDIC_RE.test(a) || [...a].length < 4 || Math.abs([...a].length - len) > 1) continue;
    if (levenshtein(t.norm, a) === 1) {
      if (hit && hit !== e.key) return null; // two fields equally close: don't guess
      hit = e.key;
    }
  }
  return hit ? { key: hit, len: 1 } : null;
}

const isFiller = (t: Token) => FILLER.has(t.norm) || INCH_WORDS.has(t.norm) || CM_WORDS.has(t.norm);
/** A word that carries no content on its own ("um", "ka", "inch"). */
export const isFillerWord = isFiller;
const isDigitToken = (t: Token) => /^\d/.test(t.norm);
const titleCase = (w: string) =>
  /^[a-z]/i.test(w) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w;

const empty = (): ParseResult => ({ values: {}, notes: [], rawPhrases: {}, issues: [] });

/**
 * Turn one recognised utterance into field values, notes and issues.
 *
 * @param schema   garment being measured; when undefined, a garment named in
 *                 the utterance is used, else a generic all-garment schema.
 * @param existing values already captured this session, for conflict detection.
 */
export function parseUtterance(
  transcript: string,
  schema: GarmentSchema | undefined,
  confidence: number,
  existing: Record<string, number> = {},
): ParseResult {
  const result = empty();
  const text = transcript.trim();
  if (!text) return result;

  // Rule 2: below threshold, write nothing — ask again.
  if (confidence < LOW_CONFIDENCE_THRESHOLD) {
    result.issues.push({ kind: 'low_confidence', text });
    return result;
  }

  const tokens = splitGlued(tokenize(text));
  const n = tokens.length;
  const skip = new Set<number>();

  // --- garment and customer name ("Sunita didi, blouse") -------------------
  let garmentAt = -1;
  for (let i = 0; i < n; i++) {
    const g = matchAt(tokens, i, GARMENT_INDEX) ?? fuzzyAt(tokens, i, GARMENT_INDEX);
    if (g) {
      result.garment = g.key;
      garmentAt = i;
      break;
    }
  }

  const active =
    schema ?? GARMENTS.find((g) => g.key === result.garment) ?? GENERIC_SCHEMA;
  const fIndex = fieldIndex(active);
  const specOf = (key: string): FieldSpec | undefined =>
    active.fields.find((f) => f.key === key);

  if (garmentAt > 0) {
    const before = [...Array(garmentAt).keys()].filter((i) => !tokens[i]!.sep);
    const hasField = before.some((i) => matchAt(tokens, i, fIndex));
    const hasDigits = before.some((i) => isDigitToken(tokens[i]!));
    if (!hasField && !hasDigits) {
      const words = before.map((i) => tokens[i]!);
      while (words.length && NAME_TRAILING.has(words[words.length - 1]!.norm)) words.pop();
      if (words.some((t) => !isFiller(t))) {
        result.customerName = words.map((t) => titleCase(t.orig)).join(' ');
        before.forEach((i) => skip.add(i));
      }
    }
  }

  // --- field scan -----------------------------------------------------------
  const utteranceInCm = tokens.some((t) => CM_WORDS.has(t.norm));
  const unheard = new Set<string>();
  const outOfRange = new Map<string, number>();
  const conflicts = new Map<string, number[]>();
  let noteRun: Token[] = [];

  const flushNote = () => {
    const words = noteRun.filter((t) => !isFiller(t)).map((t) => t.orig);
    noteRun = [];
    if (!words.length) return;
    const note = words.join(' ');
    result.notes.push(note);
    result.issues.push({ kind: 'unknown_term', text: note });
  };

  const record = (key: string, q: QuantityMatch, phrase: Token[]) => {
    const heard = phrase.map((t) => t.orig).join(' ');
    let value = q.value;
    let raw = heard;
    if (q.unit === 'cm' || (utteranceInCm && q.unit !== 'in')) {
      value = cmToInches(q.value);
      raw = `${heard} (${q.value} cm → ${value} in)`;
    }

    const spec = specOf(key);
    if (spec && (value < spec.min || value > spec.max)) {
      outOfRange.set(key, value); // Rule 3: flag, never write
      return;
    }
    outOfRange.delete(key);
    unheard.delete(key);

    const prior = result.values[key] ?? conflicts.get(key)?.[0];
    if (prior !== undefined && prior !== value) {
      const list = conflicts.get(key) ?? [prior];
      if (!list.includes(value)) list.push(value);
      conflicts.set(key, list);
      delete result.values[key];
      delete result.rawPhrases[key];
      return;
    }
    if (conflicts.has(key)) return;

    const before = existing[key];
    if (before !== undefined && before !== value) {
      conflicts.set(key, [before, value]); // Rule 4, across the session
      return;
    }
    result.values[key] = value;
    result.rawPhrases[key] = raw;
  };

  let i = 0;
  while (i < n) {
    const t = tokens[i]!;
    if (skip.has(i)) {
      i++;
      continue;
    }
    if (t.sep) {
      flushNote();
      i++;
      continue;
    }

    const g = matchAt(tokens, i, GARMENT_INDEX) ?? fuzzyAt(tokens, i, GARMENT_INDEX);
    if (g) {
      flushNote();
      i += g.len;
      continue;
    }

    const f = matchAt(tokens, i, fIndex) ?? fuzzyAt(tokens, i, fIndex);
    if (f) {
      flushNote();
      let j = i + f.len;
      while (j < n && !tokens[j]!.sep && FILLER.has(tokens[j]!.norm)) j++;
      const q = readQuantity(tokens, j);
      if (q) {
        record(f.key, q, tokens.slice(i, j + q.consumed));
        i = j + q.consumed;
        continue;
      }
      const next = tokens[j];
      if (!next || next.sep || matchAt(tokens, j, fIndex) || matchAt(tokens, j, GARMENT_INDEX)) {
        // the field was named but its number was lost
        if (result.values[f.key] === undefined) unheard.add(f.key);
      } else {
        // Rule 1: named with words but no number → descriptive note
        noteRun.push(...tokens.slice(i, j));
      }
      i = j;
      continue;
    }

    // a number with no field before it is not a measurement
    const q = readQuantity(tokens, i);
    if (q) {
      noteRun.push(...tokens.slice(i, i + q.consumed));
      i += q.consumed;
      continue;
    }

    noteRun.push(t);
    i++;
  }
  flushNote();

  const issues: Issue[] = [];
  for (const field of unheard) issues.push({ kind: 'unheard', field });
  for (const [field, value] of outOfRange) issues.push({ kind: 'out_of_range', field, value });
  for (const [field, values] of conflicts) issues.push({ kind: 'conflict', field, values });
  result.issues.push(...issues);
  return result;
}
