import { describe, expect, it } from 'vitest';
import { NUMBER_WORD_COLLISIONS, parseQuantity } from './numbers';
import { parseUtterance } from './parser';
import { getSchema } from './schemas';
import type { GarmentKey, Issue } from './types';

/**
 * The fixture table. Each case is a transcript as the recogniser might deliver
 * it, the confidence it arrived with, the garment being measured (if known),
 * and exactly what the parser must produce.
 *
 * Strict by default: omitted `values`/`notes`/`issues` mean "must be empty";
 * omitted `garment`/`customerName` mean "must be undefined".
 * `issues` lists everything except `unknown_term`, which is checked against
 * `notes` automatically (one per note).
 */
interface Case {
  name: string;
  transcript: string;
  confidence: number;
  garment?: GarmentKey;
  existing?: Record<string, number>;
  expected: {
    values?: Record<string, number>;
    notes?: string[];
    issues?: Issue[];
    garment?: string;
    customerName?: string;
    rawContains?: Record<string, string>;
  };
}

export const CASES: Case[] = [
  // ---- clean Hinglish -------------------------------------------------------
  {
    name: 'brief example, no garment yet',
    transcript: 'lambai pandrah, chhaati chhattis, kamar trees, bazu teen-cha, gala saat',
    confidence: 0.92,
    expected: { values: { length: 15, chest: 36, waist: 30, sleeve: 3.25, neck: 7 } },
  },
  {
    name: 'brief example, blouse',
    transcript: 'lambai pandrah, chhaati chhattis, kamar trees, bazu teen-cha, gala saat',
    confidence: 0.92,
    garment: 'blouse',
    expected: { values: { length: 15, chest: 36, waist: 30, sleeve: 3.25, neck: 7 } },
  },
  {
    name: 'brief example, shirt: length 15 and sleeve 3¼ are implausible for a shirt',
    transcript: 'lambai pandrah, chhaati chhattis, kamar trees, bazu teen-cha',
    confidence: 0.92,
    garment: 'shirt',
    expected: {
      values: { chest: 36, waist: 30 },
      issues: [
        { kind: 'out_of_range', field: 'length', value: 15 },
        { kind: 'out_of_range', field: 'sleeve', value: 3.25 },
      ],
    },
  },
  {
    name: 'full blouse set, in range, with -cha fractions',
    transcript: 'lambai chaubees, chhaati chhattis, kamar trees, bazu barah-cha, gala saat-cha',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { length: 24, chest: 36, waist: 30, sleeve: 12.25, neck: 7.25 } },
  },
  {
    name: 'no punctuation at all (how ASR actually delivers it)',
    transcript: 'lambai pachchees chhaati battees kamar atthaees bazu gyarah gala aath',
    confidence: 0.88,
    garment: 'blouse',
    expected: { values: { length: 25, chest: 32, waist: 28, sleeve: 11, neck: 8 } },
  },
  {
    name: 'customer and garment opener',
    transcript: 'Sunita didi, blouse',
    confidence: 0.95,
    expected: { garment: 'blouse', customerName: 'Sunita Didi' },
  },
  {
    name: 'opener with "ka" and fields in the same breath',
    transcript: 'Meera ka blouse, lambai chhabbees, chhaati chautis aur aadha',
    confidence: 0.9,
    expected: { garment: 'blouse', customerName: 'Meera', values: { length: 26, chest: 34.5 } },
  },
  {
    name: 'shirt opener and set',
    transcript: 'Ramesh bhaiya shirt, lambai untees, chhaati chaalees, kandha satrah, bazu chaubees, collar pandrah',
    confidence: 0.9,
    expected: {
      garment: 'shirt',
      customerName: 'Ramesh Bhaiya',
      values: { length: 29, chest: 40, shoulder: 17, sleeve: 24, collar: 15 },
    },
  },
  {
    name: 'trouser set with Hindi field names',
    transcript: 'pant, lambai chalis, kamar battees, hip chaalees, jangh chaubees, mohri pandrah',
    confidence: 0.9,
    expected: {
      garment: 'trouser',
      values: { length: 40, waist: 32, hip: 40, thigh: 24, bottom: 15 },
    },
  },
  {
    name: 'shirt "gala" means collar',
    transcript: 'gala solah, kandha atharah',
    confidence: 0.9,
    garment: 'shirt',
    expected: { values: { collar: 16, shoulder: 18 } },
  },
  {
    name: 'field before garment is known uses the generic schema',
    transcript: 'lambai chaubees',
    confidence: 0.9,
    expected: { values: { length: 24 } },
  },

  // ---- pure Hindi, Devanagari ----------------------------------------------
  {
    name: 'Devanagari words',
    transcript: 'लंबाई पच्चीस, छाती छत्तीस, कमर तीस',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { length: 25, chest: 36, waist: 30 } },
  },
  {
    name: 'Devanagari opener with Devanagari digits',
    transcript: 'सुनीता दीदी ब्लाउज लंबाई ३८ छाती ३६',
    confidence: 0.9,
    expected: { garment: 'blouse', customerName: 'सुनीता दीदी', values: { length: 38, chest: 36 } },
  },
  {
    name: 'Devanagari digits only',
    transcript: 'कमर ३२, बाजू १२, गला ८',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 32, sleeve: 12, neck: 8 } },
  },
  {
    name: 'साढ़े in Devanagari',
    transcript: 'छाती साढ़े चौंतीस',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 34.5 } },
  },
  {
    name: 'सवा in Devanagari',
    transcript: 'कमर सवा अट्ठाईस',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 28.25 } },
  },
  {
    name: 'पौने in Devanagari',
    transcript: 'लंबाई पौने छब्बीस',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { length: 25.75 } },
  },
  {
    name: 'मोहरी साढ़े पंद्रह, trouser',
    transcript: 'मोहरी साढ़े पंद्रह',
    confidence: 0.9,
    garment: 'trouser',
    expected: { values: { bottom: 15.5 } },
  },
  {
    name: 'Devanagari with danda separators',
    transcript: 'कमर बत्तीस। छाती अड़तीस।',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 32, chest: 38 } },
  },

  // ---- pure English ---------------------------------------------------------
  {
    name: 'brief English example',
    transcript: 'length fifteen, chest thirty six and a quarter',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { length: 15, chest: 36.25 } },
  },
  {
    name: 'blouse length below the widened 12" floor is still flagged',
    transcript: 'length ten, chest thirty six',
    confidence: 0.9,
    garment: 'blouse',
    expected: {
      values: { chest: 36 },
      issues: [{ kind: 'out_of_range', field: 'length', value: 10 }],
    },
  },
  {
    name: 'English set in range',
    transcript: 'length twenty six, chest thirty six and a quarter, waist thirty',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { length: 26, chest: 36.25, waist: 30 } },
  },
  {
    name: 'and a half',
    transcript: 'chest thirty four and a half',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 34.5 } },
  },
  {
    name: 'and three quarters',
    transcript: 'waist twenty eight and three quarters',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 28.75 } },
  },
  {
    name: 'English shirt set',
    transcript: 'shoulder seventeen and a half, sleeve twenty four, collar fifteen and a half',
    confidence: 0.9,
    garment: 'shirt',
    expected: { values: { shoulder: 17.5, sleeve: 24, collar: 15.5 } },
  },
  {
    name: 'English trouser set',
    transcript: 'length forty one, waist thirty four, hip forty two, thigh twenty five, bottom sixteen',
    confidence: 0.9,
    garment: 'trouser',
    expected: { values: { length: 41, waist: 34, hip: 42, thigh: 25, bottom: 16 } },
  },
  {
    name: 'decimal digits',
    transcript: 'chest 36.5, waist 30.25',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36.5, waist: 30.25 } },
  },
  {
    name: 'spoken decimal point',
    transcript: 'chest thirty six point five',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36.5 } },
  },
  {
    name: 'trailing "inch" is consumed',
    transcript: 'chest 36 inch, waist 30 inches',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36, waist: 30 } },
  },

  // ---- every §5 fraction form, at least twice -------------------------------
  {
    name: 'sawa #1',
    transcript: 'chhaati sawa chhattis',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36.25 } },
  },
  {
    name: 'sawa #2',
    transcript: 'kamar sawa tees',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 30.25 } },
  },
  {
    name: 'pauna #1',
    transcript: 'kamar pauna battees',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 31.75 } },
  },
  {
    name: 'paune #2',
    transcript: 'lambai paune pachchees',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { length: 24.75 } },
  },
  {
    name: 'saadhe #1',
    transcript: 'chhaati saadhe chhattis',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36.5 } },
  },
  {
    name: 'saadhe #2',
    transcript: 'bazu saadhe gyarah',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { sleeve: 11.5 } },
  },
  {
    name: 'X-cha #1 (hyphen)',
    transcript: 'kamar atthaees-cha',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 28.25 } },
  },
  {
    name: 'X cha #2 (space)',
    transcript: 'chhaati chautis cha',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 34.25 } },
  },
  {
    name: 'X-cha #3 (glued by ASR)',
    transcript: 'gala aathcha',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { neck: 8.25 } },
  },
  {
    name: 'dedh parses but is not a plausible neck',
    transcript: 'gala dedh',
    confidence: 0.9,
    garment: 'blouse',
    expected: { issues: [{ kind: 'out_of_range', field: 'neck', value: 1.5 }] },
  },
  {
    name: 'dhai parses but is not a plausible sleeve',
    transcript: 'bazu dhai',
    confidence: 0.9,
    garment: 'blouse',
    expected: { issues: [{ kind: 'out_of_range', field: 'sleeve', value: 2.5 }] },
  },
  {
    name: 'aadha alone parses but is not a plausible waist',
    transcript: 'kamar aadha',
    confidence: 0.9,
    garment: 'blouse',
    expected: { issues: [{ kind: 'out_of_range', field: 'waist', value: 0.5 }] },
  },
  {
    name: 'aur aadha #1',
    transcript: 'kamar battees aur aadha',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 32.5 } },
  },
  {
    name: 'aur aadha #2 (Devanagari)',
    transcript: 'छाती चौंतीस और आधा',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 34.5 } },
  },
  {
    name: 'aur pauna #1',
    transcript: 'chhaati chhattis aur pauna',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36.75 } },
  },
  {
    name: 'aur pauna #2',
    transcript: 'lambai pachchees aur pauna',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { length: 25.75 } },
  },
  {
    name: 'armhole with saadhe',
    transcript: 'armhole saadhe chaudah',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { armhole: 14.5 } },
  },
  {
    name: 'two-word alias "arm hole"',
    transcript: 'arm hole pandrah',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { armhole: 15 } },
  },

  // ---- mixed script ---------------------------------------------------------
  {
    name: 'Latin and Devanagari alternating',
    transcript: 'lambai 26, छाती chhattis, kamar तीस',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { length: 26, chest: 36, waist: 30 } },
  },
  {
    name: 'Devanagari number with English fraction',
    transcript: 'chest छत्तीस and a half, कमर thirty',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36.5, waist: 30 } },
  },
  {
    name: 'Devanagari garment, mixed fields',
    transcript: 'ब्लाउज, chhaati ३४, gala सात',
    confidence: 0.9,
    expected: { garment: 'blouse', values: { chest: 34, neck: 7 } },
  },
  {
    name: 'mixed opener and fields',
    transcript: 'Priya ji blouse कमर 28 बाजू saadhe das',
    confidence: 0.9,
    expected: {
      garment: 'blouse',
      customerName: 'Priya Ji',
      values: { waist: 28, sleeve: 10.5 },
    },
  },

  // ---- out of range: flagged, never written ---------------------------------
  {
    name: 'brief: chhaati chhiyaasi',
    transcript: 'chhaati chhiyaasi',
    confidence: 0.9,
    garment: 'blouse',
    expected: { issues: [{ kind: 'out_of_range', field: 'chest', value: 86 }] },
  },
  {
    name: 'out of range next to a good value',
    transcript: 'chhaati chhiyaasi, kamar tees',
    confidence: 0.9,
    garment: 'blouse',
    expected: {
      values: { waist: 30 },
      issues: [{ kind: 'out_of_range', field: 'chest', value: 86 }],
    },
  },
  {
    name: 'too small for a trouser waist',
    transcript: 'kamar paanch',
    confidence: 0.9,
    garment: 'trouser',
    expected: { issues: [{ kind: 'out_of_range', field: 'waist', value: 5 }] },
  },
  {
    name: 'self-correction in the same breath clears the range issue',
    transcript: 'chhaati chhiyaasi, chhaati chhattis',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36 } },
  },

  // ---- centimetres ----------------------------------------------------------
  {
    name: 'brief: chhaati nabbe centimetre',
    transcript: 'chhaati nabbe centimetre',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 35.43 }, rawContains: { chest: '90 cm' } },
  },
  {
    name: 'cm in digits',
    transcript: 'kamar 76 cm',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 29.92 }, rawContains: { waist: '76 cm' } },
  },
  {
    name: 'centimetre in Devanagari',
    transcript: 'छाती नब्बे सेंटीमीटर',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 35.43 }, rawContains: { chest: '90 cm' } },
  },

  // ---- unknown terms go to notes, never to a field --------------------------
  {
    name: 'brief: aastin kohni tak',
    transcript: 'aastin kohni tak',
    confidence: 0.9,
    garment: 'blouse',
    expected: { notes: ['aastin kohni tak'] },
  },
  {
    name: 'descriptive phrases with a field word but no number',
    transcript: 'gala gehra, peeche dori',
    confidence: 0.9,
    garment: 'blouse',
    expected: { notes: ['gala gehra', 'peeche dori'] },
  },
  {
    name: 'note alongside a measurement',
    transcript: 'chhaati chhattis, aastin kohni tak',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36 }, notes: ['aastin kohni tak'] },
  },
  {
    name: 'request note',
    transcript: 'kamar tees, lining chahiye',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 30 }, notes: ['lining chahiye'] },
  },
  {
    name: 'a bare number is not a measurement',
    transcript: 'chhattis',
    confidence: 0.9,
    garment: 'blouse',
    expected: { notes: ['chhattis'] },
  },

  // ---- conflicts ------------------------------------------------------------
  {
    name: 'brief: waist given twice',
    transcript: 'kamar trees, kamar battees',
    confidence: 0.9,
    garment: 'blouse',
    expected: { issues: [{ kind: 'conflict', field: 'waist', values: [30, 32] }] },
  },
  {
    name: 'conflict does not disturb other fields',
    transcript: 'kamar tees chhaati chhattis kamar battees',
    confidence: 0.9,
    garment: 'blouse',
    expected: {
      values: { chest: 36 },
      issues: [{ kind: 'conflict', field: 'waist', values: [30, 32] }],
    },
  },
  {
    name: 'same value twice is not a conflict',
    transcript: 'kamar tees, kamar tees',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 30 } },
  },
  {
    name: 'conflict with a value from earlier in the session',
    transcript: 'kamar battees',
    confidence: 0.9,
    garment: 'blouse',
    existing: { waist: 30 },
    expected: { issues: [{ kind: 'conflict', field: 'waist', values: [30, 32] }] },
  },
  {
    name: 'repeating an earlier session value is fine',
    transcript: 'kamar tees',
    confidence: 0.9,
    garment: 'blouse',
    existing: { waist: 30 },
    expected: { values: { waist: 30 } },
  },

  // ---- low confidence -------------------------------------------------------
  {
    name: 'brief example at confidence 0.4',
    transcript: 'lambai pandrah, chhaati chhattis, kamar trees, bazu teen-cha, gala saat',
    confidence: 0.4,
    garment: 'blouse',
    expected: {
      issues: [
        {
          kind: 'low_confidence',
          text: 'lambai pandrah, chhaati chhattis, kamar trees, bazu teen-cha, gala saat',
        },
      ],
    },
  },
  {
    name: 'just under the threshold',
    transcript: 'chhaati chhattis',
    confidence: 0.69,
    garment: 'blouse',
    expected: { issues: [{ kind: 'low_confidence', text: 'chhaati chhattis' }] },
  },
  {
    name: 'exactly at the threshold is accepted',
    transcript: 'chhaati chhattis',
    confidence: 0.7,
    garment: 'blouse',
    expected: { values: { chest: 36 } },
  },

  // ---- empty and single-word ------------------------------------------------
  { name: 'empty', transcript: '', confidence: 0.9, garment: 'blouse', expected: {} },
  { name: 'whitespace only', transcript: '   ', confidence: 0.9, garment: 'blouse', expected: {} },
  {
    name: 'empty at low confidence is still just empty',
    transcript: '',
    confidence: 0.1,
    expected: {},
  },
  {
    name: 'field word alone → unheard',
    transcript: 'chhaati',
    confidence: 0.9,
    garment: 'blouse',
    expected: { issues: [{ kind: 'unheard', field: 'chest' }] },
  },
  {
    name: 'garment word alone',
    transcript: 'blouse',
    confidence: 0.9,
    expected: { garment: 'blouse' },
  },
  {
    name: 'field with its number lost before the next field',
    transcript: 'kamar, chhaati chhattis',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36 }, issues: [{ kind: 'unheard', field: 'waist' }] },
  },
  {
    name: 'unheard then repeated with a number',
    transcript: 'kamar, kamar tees',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 30 } },
  },

  // ---- spelling drift -------------------------------------------------------
  {
    name: 'chati',
    transcript: 'chati chhattis',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36 } },
  },
  {
    name: 'chhati',
    transcript: 'chhati battis',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 32 } },
  },
  {
    name: 'seena',
    transcript: 'seena chautis',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 34 } },
  },
  {
    name: 'sina',
    transcript: 'sina chalis',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 40 } },
  },
  {
    name: 'chaati with chattis',
    transcript: 'chaati chattis',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36 } },
  },
  {
    name: 'kammar tis',
    transcript: 'kammar tis',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 30 } },
  },
  {
    name: 'baazu / baju',
    transcript: 'baazu barah, baju barah',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { sleeve: 12 } },
  },
  {
    name: 'Indian-English "west" for waist',
    transcript: 'west thirty',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 30 } },
  },

  // ---- Kannada and Kanglish -------------------------------------------------
  {
    name: 'kn: customer and garment opener (ravike = blouse)',
    transcript: 'Sunita akka, ravike',
    confidence: 0.93,
    expected: { garment: 'blouse', customerName: 'Sunita Akka' },
  },
  {
    name: 'kn: full blouse set, romanised Kannada',
    transcript: 'uddha hadinaidu, ede moovattaaru, sonta moovattu, tolu hanneradu, kuttige elu',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { length: 15, chest: 36, waist: 30, sleeve: 12, neck: 7 } },
  },
  {
    name: 'kn: Kannada script',
    transcript: 'ಉದ್ದ ಹದಿನೈದು, ಎದೆ ಮೂವತ್ತಾರು, ಸೊಂಟ ಮೂವತ್ತು',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { length: 15, chest: 36, waist: 30 } },
  },
  {
    name: 'kn: Kannada script opener with Kannada digits',
    transcript: 'ಸುನೀತಾ ಅಕ್ಕ ರವಿಕೆ ಎದೆ ೩೬, ಸೊಂಟ ೩೦',
    confidence: 0.9,
    expected: { garment: 'blouse', customerName: 'ಸುನೀತಾ ಅಕ್ಕ', values: { chest: 36, waist: 30 } },
  },
  {
    name: 'kn: English field words as kn-IN ASR writes them (ಚೆಸ್ಟ್, ವೇಸ್ಟ್)',
    transcript: 'ಚೆಸ್ಟ್ 36, ವೇಸ್ಟ್ 30',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36, waist: 30 } },
  },
  {
    name: 'kn: Kanglish mix of English fields and Kannada numbers',
    transcript: 'chest moovattaaru, waist 30 kaalu, length hadinaidu',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36, waist: 30.25, length: 15 } },
  },
  {
    name: 'kn: kaalu #1 (+¼)',
    transcript: 'ede moovattaaru kaalu',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36.25 } },
  },
  {
    name: 'kn: kaalu #2, Kannada script',
    transcript: 'ಸೊಂಟ ಮೂವತ್ತು ಕಾಲು',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 30.25 } },
  },
  {
    name: 'kn: mukkaalu #1 (+¾)',
    transcript: 'ede moovattaaru mukkaalu',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36.75 } },
  },
  {
    name: 'kn: mukkaalu #2, Kannada script',
    transcript: 'ಸೊಂಟ ಇಪ್ಪತ್ತೆಂಟು ಮುಕ್ಕಾಲು',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 28.75 } },
  },
  {
    name: 'kn: -oovare glued (+½)',
    transcript: 'ede moovattaaroovare',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36.5 } },
  },
  {
    name: 'kn: -ೂವರೆ glued, Kannada script',
    transcript: 'ಎದೆ ಮೂವತ್ತಾರೂವರೆ',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36.5 } },
  },
  {
    name: 'kn: digits then vare',
    transcript: 'ede 34 vare',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 34.5 } },
  },
  {
    name: 'kn: mattu ardha (and a half)',
    transcript: 'sonta moovattu mattu ardha',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 30.5 } },
  },
  {
    name: 'kn: ardha after digits',
    transcript: 'ಎದೆ 36 ಅರ್ಧ',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36.5 } },
  },
  {
    name: 'kn: tens and unit spoken apart',
    transcript: 'ede moovattu aaru, ಸೊಂಟ ಮೂವತ್ತು ಎರಡು',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36, waist: 32 } },
  },
  {
    name: 'kn: contracted compound ಇಪ್ಪತ್ನಾಲ್ಕು',
    transcript: 'ಸೊಂಟ ಇಪ್ಪತ್ನಾಲ್ಕು',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 24 } },
  },
  {
    name: 'kn: shirt opener with anna, angi = shirt',
    transcript: 'Ramesh anna, angi, uddha ippattombattu, ede nalavattu, bhuja hadinelu',
    confidence: 0.9,
    expected: {
      garment: 'shirt',
      customerName: 'Ramesh Anna',
      values: { length: 29, chest: 40, shoulder: 17 },
    },
  },
  {
    name: 'kn: "kaalu uddha" is leg length, not a quarter',
    transcript: 'pyant, sonta 32 kaalu uddha nalavattu',
    confidence: 0.9,
    expected: { garment: 'trouser', values: { waist: 32, length: 40 } },
  },
  {
    name: 'kn: "kai uddha" is sleeve length',
    transcript: 'kai uddha ippattu',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { sleeve: 20 } },
  },
  {
    name: 'kn: out of range is flagged, not written',
    transcript: 'ede embattaaru',
    confidence: 0.9,
    garment: 'blouse',
    expected: { issues: [{ kind: 'out_of_range', field: 'chest', value: 86 }] },
  },
  {
    name: 'kn: centimetres in Kannada script',
    transcript: 'ಎದೆ 90 ಸೆಂಟಿಮೀಟರ್',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 35.43 }, rawContains: { chest: '90 cm' } },
  },
  {
    name: 'kn: descriptive phrase goes to notes (sleeve till the elbow)',
    transcript: 'tolu monakai tanaka',
    confidence: 0.9,
    garment: 'blouse',
    expected: { notes: ['tolu monakai tanaka'] },
  },
  {
    name: 'kn: conflict',
    transcript: 'sonta moovattu, sonta moovatteradu',
    confidence: 0.9,
    garment: 'blouse',
    expected: { issues: [{ kind: 'conflict', field: 'waist', values: [30, 32] }] },
  },
  {
    name: 'kn: spelling drift yede, tholu',
    transcript: 'yede moovattaaru, tholu hanneradu',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36, sleeve: 12 } },
  },
  {
    name: 'kn: inchu is consumed',
    transcript: 'ede 36 inchu',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36 } },
  },
  {
    name: 'kn: low confidence',
    transcript: 'ede moovattaaru',
    confidence: 0.5,
    garment: 'blouse',
    expected: { issues: [{ kind: 'low_confidence', text: 'ede moovattaaru' }] },
  },
  {
    name: 'kn: field word alone → unheard',
    transcript: 'ಎದೆ',
    confidence: 0.9,
    garment: 'blouse',
    expected: { issues: [{ kind: 'unheard', field: 'chest' }] },
  },

  // ---- real recogniser output (IndicConformer on the self-test clips) --------
  {
    name: 'asr: doubled vowel sign and dropped final ು (ಎದೆೇ ಮೂವತ್ತಾರ)',
    transcript: 'ಎದೆೇ ಮೂವತ್ತಾರ',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36 } },
  },
  {
    name: 'asr: long vowel for short and a final ೋ (ಎದೇ ಮೂವತ್ತಾರೋ ಮುಕ್ಕಾಲು)',
    transcript: 'ಎದೇ ಮೂವತ್ತಾರೋ ಮುಕ್ಕಾಲು',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36.75 } },
  },
  {
    name: 'asr: one-letter slip in a field name (ಸುಂಟ for ಸೊಂಟ)',
    transcript: 'ಸುಂಟ ಮೂವತ್ತು ಕಾಲು',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { waist: 30.25 } },
  },
  {
    name: 'asr: garment glued to the name (ಅಕ್ಕರವಿಕೆ)',
    transcript: 'ಲಕ್ಷ್ಮೀ ಅಕ್ಕರವಿಕೆ',
    confidence: 0.9,
    expected: { garment: 'blouse', customerName: 'ಲಕ್ಷ್ಮೀ ಅಕ್ಕ' },
  },
  {
    name: 'asr: number glued to the field (ಎದೆಮೂವತ್ತಾರು)',
    transcript: 'ಎದೆಮೂವತ್ತಾರು',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36 } },
  },
  {
    name: 'asr: Hindi one-letter slip (दंबाई for लंबाई)',
    transcript: 'दंबाई पंद्रह',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { length: 15 } },
  },
  {
    name: 'asr: Hindi long/short vowel swap (छाती छत्तिस)',
    transcript: 'छाती छत्तिस',
    confidence: 0.9,
    garment: 'blouse',
    expected: { values: { chest: 36 } },
  },
  {
    name: 'asr: a slipped word is never read as a number',
    transcript: 'ಎದೆ ಮೂವತ್ತರಾ',
    confidence: 0.9,
    garment: 'blouse',
    expected: { notes: ['ಎದೆ ಮೂವತ್ತರಾ'] },
  },
];

function sortIssues(issues: Issue[]): Issue[] {
  return [...issues].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

describe('parseUtterance fixture table', () => {
  it('has at least 60 cases', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(60);
  });

  it.each(CASES.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const r = parseUtterance(c.transcript, getSchema(c.garment), c.confidence, c.existing);
    const e = c.expected;

    expect(r.values).toEqual(e.values ?? {});
    expect(r.notes).toEqual(e.notes ?? []);
    expect(r.garment).toBe(e.garment);
    expect(r.customerName).toBe(e.customerName);

    const unknown = r.issues.filter((i) => i.kind === 'unknown_term');
    const rest = r.issues.filter((i) => i.kind !== 'unknown_term');
    expect(unknown).toEqual(r.notes.map((text) => ({ kind: 'unknown_term', text })));
    expect(sortIssues(rest)).toEqual(sortIssues(e.issues ?? []));

    // a value is never written without the words it came from
    expect(Object.keys(r.rawPhrases).sort()).toEqual(Object.keys(r.values).sort());
    for (const [k, s] of Object.entries(e.rawContains ?? {})) {
      expect(r.rawPhrases[k]).toContain(s);
    }
  });
});

describe('parseQuantity', () => {
  const ok: Array<[string, number]> = [
    ['36', 36],
    ['36.5', 36.5],
    ['३६', 36],
    ['thirty six', 36],
    ['fifteen', 15],
    ['pandrah', 15],
    ['chhattis', 36],
    ['trees', 30],
    ['ek', 1],
    ['sau', 100],
    ['ek sau', 100],
    ['sawa chhattis', 36.25],
    ['सवा तीस', 30.25],
    ['pauna chhattis', 35.75],
    ['पौना छत्तीस', 35.75],
    ['saadhe chautis', 34.5],
    ['साढ़े चौंतीस', 34.5],
    ['teen-cha', 3.25],
    ['teen cha', 3.25],
    ['dedh', 1.5],
    ['डेढ़', 1.5],
    ['dhai', 2.5],
    ['ढाई', 2.5],
    ['aadha', 0.5],
    ['आधा', 0.5],
    ['battees aur aadha', 32.5],
    ['battees aur pauna', 32.75],
    ['thirty six and a half', 36.5],
    ['thirty six and a quarter', 36.25],
    ['thirty six and three quarters', 36.75],
    ['36 inch', 36],
    ['36½', 36.5],
    // Kannada
    ['ondu', 1],
    ['nooru', 100],
    ['೩೬', 36],
    ['ippattaidu', 25],
    ['ಇಪ್ಪತ್ತೈದು', 25],
    ['ippattu aidu', 25],
    ['ಮೂವತ್ತು ಆರು', 36],
    ['ippattmooru', 23],
    ['ಇಪ್ಪತ್ತಮೂರು', 23],
    ['ಇಪ್ಪತ್ನಾಲ್ಕು', 24],
    ['ondoovare', 1.5],
    ['ಒಂದೂವರೆ', 1.5],
    ['eraduvare', 2.5],
    ['ಎರಡೂವರೆ', 2.5],
    ['aiduvare', 5.5],
    ['moovattaaru kaalu', 36.25],
    ['ಮೂವತ್ತಾರು ಕಾಲು', 36.25],
    ['36 mukkaalu', 36.75],
    ['ardha', 0.5],
    ['ಅರ್ಧ', 0.5],
    ['mukkaalu', 0.75],
    ['30 mattu ardha', 30.5],
    ['36 inchu', 36],
  ];
  it.each(ok)('%s → %d', (text, value) => {
    expect(parseQuantity(text)?.value).toBe(value);
  });

  it('converts centimetres and reports the original', () => {
    expect(parseQuantity('nabbe centimetre')).toEqual({
      value: 35.43,
      raw: 'nabbe centimetre',
      cm: 90,
    });
  });

  const nope = [
    '',
    'chhaati',
    'sawa',
    'pauna',
    'saadhe',
    'kohni tak',
    'thirty six banana',
    'and a half',
    'kaalu', // "leg" on its own, not a quarter
    'ede',
  ];
  it.each(nope)('"%s" → null (no guessing)', (text) => {
    expect(parseQuantity(text)).toBeNull();
  });

  it('no two number-word spellings collide after normalisation', () => {
    expect(NUMBER_WORD_COLLISIONS).toEqual([]);
  });
});

describe('split words are rejoined', () => {
  it('"ರವಿ ಕೆ" is ravike', () => {
    expect(parseUtterance('ಲಕ್ಷ್ಮಿ ಅಕ್ಕ ರವಿ ಕೆ', undefined, 0.9).garment).toBe('blouse');
  });
});
