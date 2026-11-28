import { normalizeWord, tokenize, type Token } from '../domain/numbers';

/** Command vocabulary, Hindi + Kannada + English, matched on normalised tokens. */

const W = (ws: string[]) => new Set(ws.map(normalizeWord));
type Phrase = string[];
const phrases = (ps: string[]): Phrase[] =>
  ps
    .map((p) =>
      tokenize(p)
        .filter((t) => !t.sep)
        .map((t) => t.norm),
    )
    .sort((a, b) => b.length - a.length);

export const YES = W([
  'haan', 'han', 'ha', 'haa', 'haanji', 'yes', 'yeah', 'yep', 'ok', 'okay', 'theek', 'thik',
  'sahi', 'bilkul', 'correct', 'right', 'हाँ', 'हां', 'ठीक', 'सही', 'बिल्कुल', 'ओके',
  'haudu', 'howdu', 'houdu', 'ಹೌದು', 'sari', 'ಸರಿ', 'hoon', 'hu', 'ಹೂಂ', 'ಹೂ', 'ಓಕೆ',
]);
const YES_FILLER = W(['hai', 'ji', 'he', 'जी', 'है', 'ide', 'ಇದೆ', 'ri', 'ರೀ', 'sir', 'madam']);

export const NO = W([
  'nahi', 'nahin', 'nai', 'na', 'no', 'nope', 'नहीं', 'ना', 'नही',
  'illa', 'ಇಲ್ಲ', 'beda', 'ಬೇಡ', 'alla', 'ಅಲ್ಲ',
]);

const STOP = phrases([
  'band karo', 'band kar do', 'band', 'stop', 'बंद करो', 'बंद',
  'nilisi', 'nillisi', 'nillisu', 'ನಿಲ್ಲಿಸಿ', 'ನಿಲ್ಲಿಸು',
]);

export const DONE = phrases([
  'ho gaya', 'ho gya', 'hogaya', 'ho gai', 'ho gayi', 'poora', 'pura', 'done', 'finished', 'bas',
  'हो गया', 'पूरा', 'बस',
  'aaytu', 'aaitu', 'aayitu', 'ಆಯ್ತು', 'ಆಯಿತು', 'mugitu', 'mugiyitu', 'mugithu', 'ಮುಗಿತು',
  'ಮುಗಿಯಿತು', 'saaku', 'ಸಾಕು',
]);

export const WRONG = W([
  'galat', 'galt', 'wrong', 'गलत', 'tappu', 'ತಪ್ಪು', 'tappagide', 'ತಪ್ಪಾಗಿದೆ',
]);

export const CLEAR = phrases([
  'hata do', 'hatao', 'hata', 'hata dijiye', 'mita do', 'remove', 'delete',
  'हटा दो', 'हटाओ', 'हटा',
  'tegedu haaku', 'tegi', 'tegeyiri', 'tege', 'ತೆಗೆದು ಹಾಕು', 'ತೆಗಿ', 'ತೆಗೆಯಿರಿ', 'ತೆಗೆ', 'beda', 'ಬೇಡ',
]);

export const RETRIEVE = W([
  'sunao', 'sunaiye', 'sunaao', 'sunaayiye', 'batao', 'bataiye', 'read', 'सुनाओ', 'सुनाइए',
  'बताओ', 'बताइए', 'heli', 'helu', 'ಹೇಳಿ', 'ಹೇಳು', 'odi', 'ಓದಿ', 'torisi', 'ತೋರಿಸಿ', 'kelisi', 'ಕೇಳಿಸಿ',
]);
export const LAST = W([
  'pichhla', 'pichla', 'pichhle', 'last', 'previous', 'पिछला', 'पिछले',
  'kone', 'koneya', 'ಕೊನೆ', 'ಕೊನೆಯ', 'hindina', 'ಹಿಂದಿನ',
]);
/** Words in a retrieval request that are not part of the name. */
export const RETRIEVE_FILLER = W([
  'naap', 'नाप', 'alate', 'ಅಳತೆ', 'measurement', 'measurements', 'ka', 'ki', 'ke', 'का', 'की', 'के',
  'avara', 'ಅವರ', 'of', 'the', 'me', 'please', 'zara', 'ज़रा', 'out', 'for', 'wali', 'wala', 'vaali',
  'वाली', 'वाला', 'ji', 'जी',
]);

export const TRIAL = W(['trial', 'trail', 'ट्रायल', 'ಟ್ರಯಲ್', 'ಟ್ರಯಲ']);
export const DELIVERY = W([
  'delivery', 'dilivery', 'delivary', 'डिलीवरी', 'डिलिवरी', 'ಡೆಲಿವರಿ', 'ಡಿಲಿವರಿ',
]);

export const ORDINALS: Array<Set<string>> = [
  W(['pehli', 'pehla', 'pehle', 'first', 'ek', 'एक', 'पहली', 'पहला', 'modalu', 'modalaneya', 'ondu', 'ಮೊದಲು', 'ಮೊದಲನೆಯ', 'ಒಂದು', '1']),
  W(['doosri', 'dusri', 'doosra', 'dusra', 'second', 'do', 'दो', 'दूसरी', 'दूसरा', 'eradu', 'eradaneya', 'ಎರಡು', 'ಎರಡನೆಯ', '2']),
  W(['teesri', 'tisri', 'third', 'teen', 'तीन', 'तीसरी', 'mooru', 'mooraneya', 'ಮೂರು', 'ಮೂರನೆಯ', '3']),
];

/** Non-separator tokens. */
export function words(text: string): Token[] {
  return tokenize(text).filter((t) => !t.sep);
}

export function has(toks: Token[], set: Set<string>): boolean {
  return toks.some((t) => set.has(t.norm));
}

/** First occurrence of any phrase: [start, length]. */
export function findPhrase(toks: Token[], list: Phrase[]): [number, number] | null {
  for (let i = 0; i < toks.length; i++) {
    for (const p of list) {
      if (p.every((w, k) => toks[i + k]?.norm === w)) return [i, p.length];
    }
  }
  return null;
}

/** The utterance is only words from `set` (plus polite filler), at least one of them. */
function only(toks: Token[], set: Set<string>): boolean {
  return (
    toks.length > 0 &&
    toks.some((t) => set.has(t.norm)) &&
    toks.every((t) => set.has(t.norm) || YES_FILLER.has(t.norm))
  );
}

export const isYes = (toks: Token[]) => only(toks, YES);
export const isNo = (toks: Token[]) => only(toks, NO);

export function isStop(toks: Token[]): boolean {
  const hit = findPhrase(toks, STOP);
  return !!hit && hit[0] === 0 && hit[1] === toks.length;
}

/** The phrase ends with a "done" word ("… armhole hadinaalku, aaytu"). */
export function endsWithDone(text: string): boolean {
  const toks = words(text);
  for (let i = toks.length - 1; i >= Math.max(0, toks.length - 2); i--) {
    const hit = findPhrase(toks.slice(i), DONE);
    if (hit && hit[0] === 0 && i + hit[1] === toks.length) return true;
  }
  return false;
}
