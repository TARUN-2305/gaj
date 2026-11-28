import { normalizeWord, readQuantity, tokenize, type Token } from './numbers';

/**
 * Spoken dates for orders, Hindi + Kannada + English:
 *   budhwar / ಬುಧವಾರ / wednesday     -> the next Wednesday after today
 *   agle shanivaar / mundina shanivaara / next saturday -> that day in next week (Mon–Sun)
 *   aaj / ivattu / today, kal / naale / tomorrow, parson / naadiddu
 *   "5 December", "December 5", "5 tareekh" / "5 ತಾರೀಖು"
 * Anything else -> null (the caller asks again; nothing is guessed).
 */

const W = (ws: string[]) => new Set(ws.map(normalizeWord));

const WEEKDAYS: Array<Set<string>> = [
  W(['ravivar', 'raviwar', 'itvar', 'itwar', 'sunday', 'रविवार', 'इतवार', 'bhanuvaara', 'bhaanuvaara', 'ravivaara', 'ಭಾನುವಾರ', 'ರವಿವಾರ']),
  W(['somvar', 'somwar', 'monday', 'सोमवार', 'somavaara', 'ಸೋಮವಾರ']),
  W(['mangalvar', 'mangalwar', 'tuesday', 'मंगलवार', 'mangalavaara', 'ಮಂಗಳವಾರ']),
  W(['budhvar', 'budhwar', 'wednesday', 'बुधवार', 'budhavaara', 'ಬುಧವಾರ']),
  W(['guruvar', 'guruwar', 'brihaspativar', 'veervar', 'thursday', 'गुरुवार', 'बृहस्पतिवार', 'guruvaara', 'ಗುರುವಾರ']),
  W(['shukravar', 'shukrawar', 'friday', 'शुक्रवार', 'shukravaara', 'ಶುಕ್ರವಾರ']),
  W(['shanivar', 'shaniwar', 'saturday', 'शनिवार', 'shanivaara', 'ಶನಿವಾರ']),
];
const NEXT = W(['agle', 'agla', 'agli', 'next', 'अगले', 'अगला', 'अगली', 'mundina', 'ಮುಂದಿನ']);
const TODAY = W(['aaj', 'today', 'आज', 'ivattu', 'ಇವತ್ತು', 'indu', 'ಇಂದು']);
const TOMORROW = W(['kal', 'tomorrow', 'कल', 'naale', 'ನಾಳೆ']);
const DAY_AFTER = W(['parson', 'parso', 'परसों', 'naadiddu', 'ನಾಡಿದ್ದು']);
const AFTER = W(['after']);
const DATE_WORD = W(['tarikh', 'tareekh', 'tareek', 'तारीख', 'taareeku', 'tareeku', 'ತಾರೀಖು', 'ತಾರೀಕು', 'date', 'ne', 'ನೇ']);

const MONTHS: Array<Set<string>> = [
  ['january', 'jan', 'जनवरी', 'ಜನವರಿ'],
  ['february', 'feb', 'फ़रवरी', 'फरवरी', 'ಫೆಬ್ರವರಿ'],
  ['march', 'mar', 'मार्च', 'ಮಾರ್ಚ್'],
  ['april', 'apr', 'अप्रैल', 'ಏಪ್ರಿಲ್'],
  ['may', 'मई', 'ಮೇ'],
  ['june', 'jun', 'जून', 'ಜೂನ್'],
  ['july', 'jul', 'जुलाई', 'ಜುಲೈ'],
  ['august', 'aug', 'अगस्त', 'ಆಗಸ್ಟ್'],
  ['september', 'sep', 'sept', 'सितंबर', 'सितम्बर', 'ಸೆಪ್ಟೆಂಬರ್'],
  ['october', 'oct', 'अक्टूबर', 'ಅಕ್ಟೋಬರ್'],
  ['november', 'nov', 'नवंबर', 'नवम्बर', 'ನವೆಂಬರ್'],
  ['december', 'dec', 'दिसंबर', 'दिसम्बर', 'ಡಿಸೆಂಬರ್'],
].map(W);

function midnight(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function parseSpokenDate(input: string | Token[], now: Date | number): number | null {
  const toks = (typeof input === 'string' ? tokenize(input) : input).filter((t) => !t.sep);
  if (!toks.length) return null;
  const today = midnight(new Date(now));
  const has = (s: Set<string>) => toks.some((t) => s.has(t.norm));

  const wd = WEEKDAYS.findIndex((s) => has(s));
  if (wd >= 0) {
    const diff = (wd - today.getDay() + 7) % 7 || 7;
    // "next Saturday" = the Saturday of next week (weeks run Monday to Sunday).
    // Said on a Saturday, the coming Saturday already is next week's.
    const daysLeftThisWeek = (7 - today.getDay()) % 7;
    const bump = has(NEXT) && diff <= daysLeftThisWeek ? 7 : 0;
    return addDays(today, diff + bump).getTime();
  }
  if (has(DAY_AFTER) || (has(TOMORROW) && has(AFTER))) return addDays(today, 2).getTime();
  if (has(TOMORROW)) return addDays(today, 1).getTime();
  if (has(TODAY)) return today.getTime();

  // a day number, with a month or a "date" word
  let day: number | undefined;
  for (let i = 0; i < toks.length && day === undefined; i++) {
    const q = readQuantity(toks, i);
    if (q && Number.isInteger(q.value) && q.value >= 1 && q.value <= 31) day = q.value;
  }
  if (day === undefined) return null;
  const month = MONTHS.findIndex((s) => has(s));
  if (month >= 0) {
    let d = new Date(today.getFullYear(), month, day);
    if (d < today) d = new Date(today.getFullYear() + 1, month, day);
    return d.getMonth() === month ? d.getTime() : null;
  }
  if (has(DATE_WORD)) {
    let d = new Date(today.getFullYear(), today.getMonth(), day);
    if (d < today) d = new Date(today.getFullYear(), today.getMonth() + 1, day);
    return d.getDate() === day ? d.getTime() : null;
  }
  return null; // a bare number is not a date
}
