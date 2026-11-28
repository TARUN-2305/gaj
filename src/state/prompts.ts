import { numberWord } from '../domain/numbers';
import { getSchema } from '../domain/schemas';
import type { FieldSpec, GarmentSchema } from '../domain/types';

export type Lang = 'hi-IN' | 'kn-IN' | 'en-IN';

export const LANGS: Array<{ code: Lang; label: string }> = [
  { code: 'kn-IN', label: 'ಕನ್ನಡ · Kanglish' },
  { code: 'hi-IN', label: 'हिन्दी · Hinglish' },
  { code: 'en-IN', label: 'English (India)' },
];

/**
 * Every spoken line exists twice:
 *  - `text`: romanised (Hinglish / Kanglish / English), always shown on screen,
 *    and what we speak if only an English voice is available;
 *  - `speech`: native script (Devanagari / Kannada), spoken by a hi-IN / kn-IN
 *    voice and shown under the text.
 */
export interface Prompt {
  text: string;
  speech: string;
}

const P = (text: string, speech = text): Prompt => ({ text, speech });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Tri = { hi: Prompt; kn: Prompt; en: Prompt };
const pick = (lang: Lang, t: Tri): Prompt =>
  lang === 'hi-IN' ? t.hi : lang === 'kn-IN' ? t.kn : t.en;

// ---------------------------------------------------------------------------
// values, labels, dates
// ---------------------------------------------------------------------------

/** 36.25 -> "36¼" for the screen. */
export function inches(v: number): string {
  const whole = Math.floor(v);
  const frac = Math.round((v - whole) * 100) / 100;
  const sym = frac === 0.25 ? '¼' : frac === 0.5 ? '½' : frac === 0.75 ? '¾' : null;
  if (frac === 0) return String(whole);
  if (sym) return whole === 0 ? sym : `${whole}${sym}`;
  return String(v);
}

function valueText(v: number, lang: Lang): string {
  const whole = Math.floor(v);
  const frac = Math.round((v - whole) * 100) / 100;
  if (![0, 0.25, 0.5, 0.75].includes(frac)) return String(v);
  if (lang === 'hi-IN') {
    const w = (n: number) => numberWord(n, 'hi') ?? String(n);
    if (frac === 0) return w(whole);
    if (frac === 0.25) return `sawa ${w(whole)}`;
    if (frac === 0.5) return whole === 0 ? 'aadha' : whole === 1 ? 'dedh' : whole === 2 ? 'dhai' : `saadhe ${w(whole)}`;
    return `paune ${w(whole + 1)}`;
  }
  if (lang === 'kn-IN') {
    const w = (n: number) => numberWord(n, 'kn') ?? String(n);
    if (frac === 0) return w(whole);
    if (frac === 0.25) return `${w(whole)} kaalu`;
    if (frac === 0.5) return whole === 0 ? 'ardha' : `${w(whole)}-vare`;
    return whole === 0 ? 'mukkaalu' : `${w(whole)} mukkaalu`;
  }
  if (frac === 0) return String(whole);
  const tail = frac === 0.25 ? 'and a quarter' : frac === 0.5 ? 'and a half' : 'and three quarters';
  return `${whole} ${tail}`;
}

function valueSpeech(v: number, lang: Lang): string {
  const whole = Math.floor(v);
  const frac = Math.round((v - whole) * 100) / 100;
  if (lang === 'en-IN' || ![0, 0.25, 0.5, 0.75].includes(frac)) return valueText(v, lang);
  if (lang === 'hi-IN') {
    if (frac === 0) return String(whole);
    if (frac === 0.25) return `सवा ${whole}`;
    if (frac === 0.5) return whole === 1 ? 'डेढ़' : whole === 2 ? 'ढाई' : whole === 0 ? 'आधा' : `साढ़े ${whole}`;
    return `पौने ${whole + 1}`;
  }
  if (frac === 0) return String(whole);
  if (frac === 0.25) return `${whole} ಕಾಲು`;
  if (frac === 0.5) return whole === 0 ? 'ಅರ್ಧ' : `${whole} ವರೆ`;
  return whole === 0 ? 'ಮುಕ್ಕಾಲು' : `${whole} ಮುಕ್ಕಾಲು`;
}

function labelText(f: FieldSpec, lang: Lang): string {
  return lang === 'hi-IN' ? f.romanHi : lang === 'kn-IN' ? f.romanKn : f.labelEn;
}
function labelSpeech(f: FieldSpec, lang: Lang): string {
  return lang === 'hi-IN' ? f.labelHi : lang === 'kn-IN' ? f.labelKn : f.labelEn;
}
export function fieldLabel(f: FieldSpec, lang: Lang): string {
  return labelText(f, lang);
}

function garmentText(g: GarmentSchema | undefined, lang: Lang): string {
  if (!g) return '';
  return lang === 'hi-IN' ? g.romanHi : lang === 'kn-IN' ? g.romanKn : g.labelEn.toLowerCase();
}
function garmentSpeech(g: GarmentSchema | undefined, lang: Lang): string {
  if (!g) return '';
  return lang === 'hi-IN' ? g.labelHi : lang === 'kn-IN' ? g.labelKn : g.labelEn.toLowerCase();
}
export function garmentLabel(key: string | undefined, lang: Lang): string {
  return garmentText(getSchema(key), lang);
}

const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTHS_HI = [
  'जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून',
  'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर',
];
const MONTHS_KN = [
  'ಜನವರಿ', 'ಫೆಬ್ರವರಿ', 'ಮಾರ್ಚ್', 'ಏಪ್ರಿಲ್', 'ಮೇ', 'ಜೂನ್',
  'ಜುಲೈ', 'ಆಗಸ್ಟ್', 'ಸೆಪ್ಟೆಂಬರ್', 'ಅಕ್ಟೋಬರ್', 'ನವೆಂಬರ್', 'ಡಿಸೆಂಬರ್',
];
export function dateText(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS_EN[d.getMonth()]}`;
}
function dateSpeech(ms: number, lang: Lang): string {
  const d = new Date(ms);
  if (lang === 'hi-IN') return `${d.getDate()} ${MONTHS_HI[d.getMonth()]}`;
  if (lang === 'kn-IN') return `${d.getDate()} ${MONTHS_KN[d.getMonth()]}`;
  return dateText(ms);
}

function fieldList(
  schema: GarmentSchema,
  values: Record<string, number>,
  lang: Lang,
): { text: string; speech: string } {
  const present = schema.fields.filter((f) => values[f.key] !== undefined);
  return {
    text: present.map((f) => `${labelText(f, lang)} ${valueText(values[f.key]!, lang)}`).join(', '),
    speech: present.map((f) => `${labelSpeech(f, lang)} ${valueSpeech(values[f.key]!, lang)}`).join(', '),
  };
}

// ---------------------------------------------------------------------------
// the lines
// ---------------------------------------------------------------------------

export const prompts = {
  start: (lang: Lang) =>
    pick(lang, {
      hi: P('Naam aur kapda boliye.', 'नाम और कपड़ा बोलिए।'),
      kn: P('Hesaru mattu batte heli.', 'ಹೆಸರು ಮತ್ತು ಬಟ್ಟೆ ಹೇಳಿ.'),
      en: P('Say the name and the garment.'),
    }),

  opener: (lang: Lang, name: string | undefined, garment: string | undefined) => {
    const g = getSchema(garment);
    const t = [name, garmentText(g, lang)].filter(Boolean).join(', ');
    const s = [name, garmentSpeech(g, lang)].filter(Boolean).join(', ');
    return pick(lang, {
      hi: P(`${t}. Boliye.`, `${s}। बोलिए।`),
      kn: P(`${t}. Heli.`, `${s}. ಹೇಳಿ.`),
      en: P(`${t}. Go ahead.`),
    });
  },

  unheard: (lang: Lang, f: FieldSpec) =>
    pick(lang, {
      hi: P(`${labelText(f, lang)} sunai nahi diya, phir boliye.`, `${f.labelHi} सुनाई नहीं दिया, फिर बोलिए।`),
      kn: P(`${labelText(f, lang)} kelisalilla, matte heli.`, `${f.labelKn} ಕೇಳಿಸಲಿಲ್ಲ, ಮತ್ತೆ ಹೇಳಿ.`),
      en: P(`Didn't catch the ${f.labelEn.toLowerCase()}, please say it again.`),
    }),

  outOfRange: (lang: Lang, f: FieldSpec, v: number) =>
    pick(lang, {
      hi: P(
        `${labelText(f, lang)} ${valueText(v, lang)} inch? Phir boliye.`,
        `${f.labelHi} ${valueSpeech(v, lang)} इंच? फिर बोलिए।`,
      ),
      kn: P(
        `${labelText(f, lang)} ${valueText(v, lang)} inch-a? Matte heli.`,
        `${f.labelKn} ${valueSpeech(v, lang)} ಇಂಚಾ? ಮತ್ತೆ ಹೇಳಿ.`,
      ),
      en: P(`${f.labelEn} ${valueText(v, lang)} inches? Please say it again.`),
    }),

  lowConfidence: (lang: Lang) =>
    pick(lang, {
      hi: P('Thoda phir boliye.', 'थोड़ा फिर बोलिए।'),
      kn: P('Innondu sala heli.', 'ಇನ್ನೊಂದು ಸಲ ಹೇಳಿ.'),
      en: P('Please say that again.'),
    }),

  conflict: (lang: Lang, f: FieldSpec, values: number[]) => {
    const t = values.map((v) => valueText(v, lang));
    const s = values.map((v) => valueSpeech(v, lang));
    return pick(lang, {
      hi: P(`${labelText(f, lang)} do baar aaya — ${t.join(' ya ')}?`, `${f.labelHi} दो बार आया — ${s.join(' या ')}?`),
      kn: P(
        `${labelText(f, lang)} eradu sala bantu — ${t.join(' athava ')}?`,
        `${f.labelKn} ಎರಡು ಸಲ ಬಂತು — ${s.join(' ಅಥವಾ ')}?`,
      ),
      en: P(`${f.labelEn} came twice — ${t.join(' or ')}?`),
    });
  },

  missing: (lang: Lang, fields: FieldSpec[]) => {
    const t = fields.map((f) => labelText(f, lang)).join(', ');
    const s = fields.map((f) => labelSpeech(f, lang)).join(', ');
    return pick(lang, {
      hi: P(`${t} baaki hai.`, `${s} बाकी है।`),
      kn: P(`${t} innu baaki ide.`, `${s} ಇನ್ನೂ ಬಾಕಿ ಇದೆ.`),
      en: P(`${t} still missing.`),
    });
  },

  askGarment: (lang: Lang) =>
    pick(lang, {
      hi: P('Kaunsa kapda — blouse, shirt ya pant?', 'कौन सा कपड़ा — ब्लाउज, शर्ट या पैंट?'),
      kn: P('Yaava batte — ravike, shirt athava pant?', 'ಯಾವ ಬಟ್ಟೆ — ರವಿಕೆ, ಶರ್ಟ್ ಅಥವಾ ಪ್ಯಾಂಟ್?'),
      en: P('Which garment — blouse, shirt or trouser?'),
    }),

  askName: (lang: Lang) =>
    pick(lang, {
      hi: P('Naam boliye.', 'नाम बोलिए।'),
      kn: P('Hesaru heli.', 'ಹೆಸರು ಹೇಳಿ.'),
      en: P("Say the customer's name."),
    }),

  /** The set read back; optional fields not taken are named, so nothing is silently skipped. */
  readback: (lang: Lang, garment: string, values: Record<string, number>, empty: FieldSpec[] = []) => {
    const l = fieldList(getSchema(garment)!, values, lang);
    const eT = empty.map((f) => labelText(f, lang)).join(', ');
    const eS = empty.map((f) => labelSpeech(f, lang)).join(', ');
    return pick(lang, {
      hi: P(`${l.text}.${eT ? ` ${eT} khaali.` : ''} Theek hai?`, `${l.speech}।${eS ? ` ${eS} खाली।` : ''} ठीक है?`),
      kn: P(`${l.text}.${eT ? ` ${eT} kaali.` : ''} Sari ideya?`, `${l.speech}.${eS ? ` ${eS} ಖಾಲಿ.` : ''} ಸರಿ ಇದೆಯಾ?`),
      en: P(`${l.text}.${eT ? ` No ${eT.toLowerCase()}.` : ''} Is that right?`),
    });
  },

  /** Garment heard but no name yet. */
  askNameFor: (lang: Lang, garment: string) => {
    const g = getSchema(garment);
    return pick(lang, {
      hi: P(`${cap(garmentText(g, lang))}. Kiska hai? Naam boliye.`, `${garmentSpeech(g, lang)}। किसका है? नाम बोलिए।`),
      kn: P(`${cap(garmentText(g, lang))}. Yaaradu? Hesaru heli.`, `${garmentSpeech(g, lang)}. ಯಾರದು? ಹೆಸರು ಹೇಳಿ.`),
      en: P(`${cap(garmentText(g, lang))}. Whose is it?`),
    });
  },

  /** Name heard but no garment yet. */
  askGarmentFor: (lang: Lang, name: string) =>
    pick(lang, {
      hi: P(`${name}. Kaunsa kapda — blouse, shirt ya pant?`, `${name}। कौन सा कपड़ा — ब्लाउज, शर्ट या पैंट?`),
      kn: P(`${name}. Yaava batte — ravike, shirt athava pant?`, `${name}. ಯಾವ ಬಟ್ಟೆ — ರವಿಕೆ, ಶರ್ಟ್ ಅಥವಾ ಪ್ಯಾಂಟ್?`),
      en: P(`${name}. Which garment — blouse, shirt or trouser?`),
    }),

  patched: (lang: Lang, f: FieldSpec, v: number) =>
    pick(lang, {
      hi: P(`${labelText(f, lang)} ${valueText(v, lang)}. Theek hai?`, `${f.labelHi} ${valueSpeech(v, lang)}। ठीक है?`),
      kn: P(`${labelText(f, lang)} ${valueText(v, lang)}. Sari ideya?`, `${f.labelKn} ${valueSpeech(v, lang)}. ಸರಿ ಇದೆಯಾ?`),
      en: P(`${f.labelEn} ${valueText(v, lang)}. Is that right?`),
    }),

  cleared: (lang: Lang, f: FieldSpec) =>
    pick(lang, {
      hi: P(`${labelText(f, lang)} hata diya.`, `${f.labelHi} हटा दिया।`),
      kn: P(`${labelText(f, lang)} tegede.`, `${f.labelKn} ತೆಗೆದೆ.`),
      en: P(`${f.labelEn} removed.`),
    }),

  whatToChange: (lang: Lang) =>
    pick(lang, {
      hi: P('Boliye, kya badalna hai?', 'बोलिए, क्या बदलना है?'),
      kn: P('Heli, enu badalaayisabeku?', 'ಹೇಳಿ, ಏನು ಬದಲಾಯಿಸಬೇಕು?'),
      en: P('Tell me what to change.'),
    }),

  saved: (lang: Lang) =>
    pick(lang, {
      hi: P('Save ho gaya.', 'सेव हो गया।'),
      kn: P('Save aaytu.', 'ಸೇವ್ ಆಯ್ತು.'),
      en: P('Saved.'),
    }),

  stopped: (lang: Lang) =>
    pick(lang, {
      hi: P('Band kiya.', 'बंद किया।'),
      kn: P('Nillisalaagide.', 'ನಿಲ್ಲಿಸಲಾಗಿದೆ.'),
      en: P('Stopped.'),
    }),

  finishFirst: (lang: Lang, name: string) =>
    pick(lang, {
      hi: P(`Pehle ${name} ka naap poora karein.`, `पहले ${name} का नाप पूरा करें।`),
      kn: P(`Modalu ${name} avara alate mugisi.`, `ಮೊದಲು ${name} ಅವರ ಅಳತೆ ಮುಗಿಸಿ.`),
      en: P(`Finish ${name}'s measurements first.`),
    }),

  resume: (lang: Lang, name: string) =>
    pick(lang, {
      hi: P(`${name} ka naap adhoora hai — jaari rakhein?`, `${name} का नाप अधूरा है — जारी रखें?`),
      kn: P(`${name} avara alate ardha aagide — munduvarisona?`, `${name} ಅವರ ಅಳತೆ ಅರ್ಧ ಆಗಿದೆ — ಮುಂದುವರಿಸೋಣವಾ?`),
      en: P(`${name}'s measurements are unfinished — continue?`),
    }),

  // ---- retrieval -----------------------------------------------------------
  recordSet: (lang: Lang, name: string, garment: string, values: Record<string, number>) => {
    const g = getSchema(garment)!;
    const l = fieldList(g, values, lang);
    return pick(lang, {
      hi: P(`${name} ka ${garmentText(g, lang)}: ${l.text}.`, `${name} का ${garmentSpeech(g, lang)}: ${l.speech}।`),
      kn: P(`${name} avara ${garmentText(g, lang)}: ${l.text}.`, `${name} ಅವರ ${garmentSpeech(g, lang)}: ${l.speech}.`),
      en: P(`${name}'s ${garmentText(g, lang)}: ${l.text}.`),
    });
  },

  notFound: (lang: Lang, who: string) =>
    pick(lang, {
      hi: P(`${who} ka naap nahi mila.`, `${who} का नाप नहीं मिला।`),
      kn: P(`${who} avara alate sikkilla.`, `${who} ಅವರ ಅಳತೆ ಸಿಕ್ಕಿಲ್ಲ.`),
      en: P(`No measurements found for ${who}.`),
    }),

  noRecords: (lang: Lang) =>
    pick(lang, {
      hi: P('Koi naap save nahi hai.', 'कोई नाप सेव नहीं है।'),
      kn: P('Yaava alate save aagilla.', 'ಯಾವ ಅಳತೆ ಸೇವ್ ಆಗಿಲ್ಲ.'),
      en: P('No saved measurements yet.'),
    }),

  askWho: (lang: Lang) =>
    pick(lang, {
      hi: P('Kiska naap?', 'किसका नाप?'),
      kn: P('Yaara alate?', 'ಯಾರ ಅಳತೆ?'),
      en: P('Whose measurements?'),
    }),

  choose: (lang: Lang, who: string, labels: string[]) => {
    const n = labels.length;
    if (lang === 'hi-IN') {
      const count = cap(numberWord(n, 'hi') ?? String(n));
      return P(
        `${count} ${who} hain — ${labels.map((l) => `ek ${l}`).join(', ')}. Kaunsi?`,
        `${n} ${who} हैं — ${labels.map((l) => `एक ${l}`).join(', ')}। कौन सी?`,
      );
    }
    if (lang === 'kn-IN') {
      const count = n === 2 ? 'Ibbaru' : `${numberWord(n, 'kn') ?? n} jana`;
      const countKn = n === 2 ? 'ಇಬ್ಬರು' : `${n} ಜನ`;
      return P(
        `${count} ${who} iddaare — ${labels.map((l) => `obbaru ${l}`).join(', ')}. Yaaru?`,
        `${countKn} ${who} ಇದ್ದಾರೆ — ${labels.map((l) => `ಒಬ್ಬರು ${l}`).join(', ')}. ಯಾರು?`,
      );
    }
    return P(`There are ${n} called ${who} — ${labels.map((l) => `one in ${l}`).join(', ')}. Which one?`);
  },

  // ---- orders --------------------------------------------------------------
  orderConfirm: (lang: Lang, qty: number, garment: string, trial?: number, delivery?: number) => {
    const g = getSchema(garment);
    const qt = lang === 'en-IN' ? String(qty) : cap(numberWord(qty, lang === 'hi-IN' ? 'hi' : 'kn') ?? String(qty));
    const partsT = [`${qt} ${garmentText(g, lang)}`];
    const partsS = [`${qty} ${garmentSpeech(g, lang)}`];
    const trialWord = lang === 'hi-IN' ? 'ट्रायल' : lang === 'kn-IN' ? 'ಟ್ರಯಲ್' : 'trial';
    const delWord = lang === 'hi-IN' ? 'डिलीवरी' : lang === 'kn-IN' ? 'ಡೆಲಿವರಿ' : 'delivery';
    if (trial !== undefined) {
      partsT.push(`trial ${dateText(trial)}`);
      partsS.push(`${trialWord} ${dateSpeech(trial, lang)}`);
    }
    if (delivery !== undefined) {
      partsT.push(`delivery ${dateText(delivery)}`);
      partsS.push(`${delWord} ${dateSpeech(delivery, lang)}`);
    }
    return pick(lang, {
      hi: P(`${partsT.join(', ')}. Theek hai?`, `${partsS.join(', ')}। ठीक है?`),
      kn: P(`${partsT.join(', ')}. Sari ideya?`, `${partsS.join(', ')}. ಸರಿ ಇದೆಯಾ?`),
      en: P(`${partsT.join(', ')}. Is that right?`),
    });
  },

  orderSaved: (lang: Lang) =>
    pick(lang, {
      hi: P('Order save ho gaya.', 'ऑर्डर सेव हो गया।'),
      kn: P('Order save aaytu.', 'ಆರ್ಡರ್ ಸೇವ್ ಆಯ್ತು.'),
      en: P('Order saved.'),
    }),

  orderCancelled: (lang: Lang) =>
    pick(lang, {
      hi: P('Order radd.', 'ऑर्डर रद्द।'),
      kn: P('Order raddu.', 'ಆರ್ಡರ್ ರದ್ದು.'),
      en: P('Order cancelled.'),
    }),

  needRecord: (lang: Lang) =>
    pick(lang, {
      hi: P('Pehle naap boliye ya sunaiye.', 'पहले नाप बोलिए या सुनाइए।'),
      kn: P('Modalu alate heli athava kelisi.', 'ಮೊದಲು ಅಳತೆ ಹೇಳಿ ಅಥವಾ ಕೇಳಿಸಿ.'),
      en: P('Record or read out a measurement first.'),
    }),

  dateUnclear: (lang: Lang, which: 'trial' | 'delivery') =>
    pick(lang, {
      hi: P(`${cap(which)} ki tareekh phir boliye.`, `${which === 'trial' ? 'ट्रायल' : 'डिलीवरी'} की तारीख फिर बोलिए।`),
      kn: P(`${cap(which)} dinaanka matte heli.`, `${which === 'trial' ? 'ಟ್ರಯಲ್' : 'ಡೆಲಿವರಿ'} ದಿನಾಂಕ ಮತ್ತೆ ಹೇಳಿ.`),
      en: P(`Please say the ${which} date again.`),
    }),
};
