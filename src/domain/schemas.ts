import type { FieldSpec, GarmentKey, GarmentSchema } from './types';

// Alias lists per field: Hindi and Kannada in Latin letters with common
// spelling drift, Devanagari, Kannada script, English, and English words as a
// kn-IN recogniser writes them in Kannada script (ಚೆಸ್ಟ್ = "chest") — that last
// group is what Kanglish actually looks like coming out of ASR.
// normalizeWord() folds further drift (chh/ch, doubled vowels/consonants).

const A = {
  length: [
    'lambai', 'lambaai', 'lambhai', 'lumbai', 'lambayi', 'लंबाई', 'लम्बाई', 'length', 'lenth',
    'uddha', 'udda', 'uddah', 'ಉದ್ದ', 'ಲೆಂತ್', 'ಲೆಂಗ್ತ್',
  ],
  chest: [
    'chhaati', 'chaati', 'chati', 'chhati', 'seena', 'sina', 'छाती', 'सीना', 'chest',
    'ede', 'yede', 'ಎದೆ', 'ede suttu', 'ಎದೆ ಸುತ್ತು', 'ಚೆಸ್ಟ್', 'bust', 'ಬಸ್ಟ್',
  ],
  waist: [
    'kamar', 'kamr', 'kammar', 'kamer', 'कमर', 'waist', 'west',
    'sonta', 'sontta', 'ಸೊಂಟ', 'sonta suttu', 'ಸೊಂಟ ಸುತ್ತು', 'ವೇಸ್ಟ್', 'ವೆಸ್ಟ್',
  ],
  sleeve: [
    'bazu', 'baazu', 'baju', 'baaju', 'बाजू', 'बाज़ू', 'sleeve', 'sleeves', 'sleev',
    'tolu', 'tholu', 'ತೋಳು', 'tolu uddha', 'ತೋಳು ಉದ್ದ', 'kai uddha', 'ಕೈ ಉದ್ದ', 'ಸ್ಲೀವ್',
  ],
  neck: [
    'gala', 'galaa', 'gale', 'गला', 'neck',
    'kuttige', 'kutthige', 'ಕುತ್ತಿಗೆ', 'koralu', 'ಕೊರಳು', 'ನೆಕ್',
  ],
  collar: [
    'gala', 'galaa', 'gale', 'गला', 'collar', 'kollar', 'colar', 'कॉलर', 'कालर', 'neck',
    'kuttige', 'ಕುತ್ತಿಗೆ', 'ಕಾಲರ್', 'ಕಾಲರ', 'ನೆಕ್',
  ],
  armhole: [
    'armhole', 'arm hole', 'armholl', 'मुड्ढा', 'mudha', 'muddha', 'आर्महोल',
    'kankula', 'kankulu', 'ಕಂಕುಳ', 'ಕಂಕುಳು', 'ಆರ್ಮ್‌ಹೋಲ್', 'ಆರ್ಮ್ ಹೋಲ್',
  ],
  shoulder: [
    'kandha', 'kaandha', 'kanda', 'kandhaa', 'कंधा', 'कन्धा', 'shoulder', 'sholder',
    'bhuja', 'buja', 'ಭುಜ', 'hegalu', 'ಹೆಗಲು', 'ಶೋಲ್ಡರ್', 'ಷೋಲ್ಡರ್',
  ],
  hip: ['hip', 'hips', 'seat', 'kulha', 'koolha', 'कूल्हा', 'हिप', 'सीट', 'ಹಿಪ್', 'ಸೀಟ್', 'seetu'],
  thigh: ['thigh', 'thai', 'jangh', 'jaangh', 'jangha', 'जांघ', 'जाँघ', 'tode', 'thode', 'ತೊಡೆ', 'ತೈ'],
  bottom: ['bottom', 'bottam', 'mohri', 'mori', 'mohari', 'paincha', 'मोहरी', 'पायंचा', 'ಬಾಟಮ್', 'ಬಾಟಂ'],
};

interface Labels {
  en: string;
  hi: string;
  kn: string;
  romanHi: string;
  romanKn: string;
}

const L: Record<keyof typeof A, Labels> = {
  length: { en: 'Length', hi: 'लंबाई', kn: 'ಉದ್ದ', romanHi: 'Lambai', romanKn: 'Uddha' },
  chest: { en: 'Chest', hi: 'छाती', kn: 'ಎದೆ', romanHi: 'Chhaati', romanKn: 'Ede' },
  waist: { en: 'Waist', hi: 'कमर', kn: 'ಸೊಂಟ', romanHi: 'Kamar', romanKn: 'Sonta' },
  sleeve: { en: 'Sleeve', hi: 'बाजू', kn: 'ತೋಳು', romanHi: 'Bazu', romanKn: 'Tolu' },
  neck: { en: 'Neck', hi: 'गला', kn: 'ಕುತ್ತಿಗೆ', romanHi: 'Gala', romanKn: 'Kuttige' },
  collar: { en: 'Collar', hi: 'कॉलर', kn: 'ಕಾಲರ್', romanHi: 'Collar', romanKn: 'Collar' },
  armhole: { en: 'Armhole', hi: 'आर्महोल', kn: 'ಆರ್ಮ್‌ಹೋಲ್', romanHi: 'Armhole', romanKn: 'Armhole' },
  shoulder: { en: 'Shoulder', hi: 'कंधा', kn: 'ಭುಜ', romanHi: 'Kandha', romanKn: 'Bhuja' },
  hip: { en: 'Hip', hi: 'हिप', kn: 'ಹಿಪ್', romanHi: 'Hip', romanKn: 'Hip' },
  thigh: { en: 'Thigh', hi: 'जांघ', kn: 'ತೊಡೆ', romanHi: 'Thigh', romanKn: 'Tode' },
  bottom: { en: 'Bottom', hi: 'मोहरी', kn: 'ಬಾಟಮ್', romanHi: 'Mohri', romanKn: 'Bottom' },
};

function f(
  key: keyof typeof A,
  min: number,
  max: number,
  required: boolean,
  extraAliases: string[] = [],
): FieldSpec {
  const l = L[key];
  return {
    key,
    labelEn: l.en,
    labelHi: l.hi,
    labelKn: l.kn,
    romanHi: l.romanHi,
    romanKn: l.romanKn,
    aliases: [...A[key], ...extraAliases],
    min,
    max,
    required,
  };
}

export const SCHEMAS: Record<GarmentKey, GarmentSchema> = {
  blouse: {
    key: 'blouse',
    labelEn: 'Blouse',
    labelHi: 'ब्लाउज',
    labelKn: 'ರವಿಕೆ',
    romanHi: 'blouse',
    romanKn: 'ravike',
    aliases: [
      'blouse', 'blouz', 'blauz', 'blause', 'bluz', 'ब्लाउज', 'ब्लाउज़',
      'ravike', 'ravake', 'ravikay', 'ರವಿಕೆ', 'ಬ್ಲೌಸ್', 'ಬ್ಲೌಜ್', 'ಬ್ಲೌಸು',
    ],
    fields: [
      // length 12–48 and sleeve 3–26 widened from the brief's 24–48 / 4–26:
      // a typical blouse is 14–16" long and a short sleeve can be ~3¼".
      f('length', 12, 48, true),
      f('chest', 26, 50, true),
      f('waist', 22, 50, true),
      f('sleeve', 3, 26, false),
      f('neck', 5, 20, false),
      f('armhole', 10, 24, false),
    ],
  },
  shirt: {
    key: 'shirt',
    labelEn: 'Shirt',
    labelHi: 'शर्ट',
    labelKn: 'ಶರ್ಟ್',
    romanHi: 'shirt',
    romanKn: 'shirt',
    aliases: [
      'shirt', 'shirts', 'shart', 'sirt', 'kameej', 'शर्ट', 'कमीज',
      'angi', 'ಅಂಗಿ', 'shartu', 'ಶರ್ಟ್', 'ಶರ್ಟು',
    ],
    fields: [
      f('length', 22, 50, true),
      f('chest', 28, 56, true),
      f('shoulder', 12, 24, true),
      f('sleeve', 6, 30, false),
      f('collar', 12, 22, false),
      f('waist', 26, 56, false),
    ],
  },
  trouser: {
    key: 'trouser',
    labelEn: 'Trouser',
    labelHi: 'पैंट',
    labelKn: 'ಪ್ಯಾಂಟ್',
    romanHi: 'pant',
    romanKn: 'pant',
    aliases: [
      'trouser', 'trousers', 'pant', 'pants', 'patloon', 'patlun', 'पैंट', 'पतलून', 'ट्राउजर', 'ट्राउज़र',
      'pyant', 'pyaant', 'pyaantu', 'ಪ್ಯಾಂಟ್', 'ಪ್ಯಾಂಟು',
    ],
    fields: [
      // "kaalu uddha" (leg length) is the trouser length in Kannada
      f('length', 30, 50, true, ['kaalu uddha', 'ಕಾಲು ಉದ್ದ']),
      f('waist', 24, 54, true),
      f('hip', 28, 60, true),
      f('thigh', 14, 36, false),
      f('bottom', 10, 24, false),
    ],
  },
};

export const GARMENTS: GarmentSchema[] = [SCHEMAS.blouse, SCHEMAS.shirt, SCHEMAS.trouser];

export function getSchema(key: string | undefined): GarmentSchema | undefined {
  return key && key in SCHEMAS ? SCHEMAS[key as GarmentKey] : undefined;
}

/**
 * Used only when no garment is known yet: every field from every garment,
 * first definition of a spoken alias wins, range widened to cover all garments.
 * Lets "lambai pandrah" be captured before the garment is named.
 */
export const GENERIC_SCHEMA: GarmentSchema = (() => {
  const byKey = new Map<string, FieldSpec>();
  const claimed = new Set<string>();
  for (const g of GARMENTS) {
    for (const field of g.fields) {
      const free = field.aliases.filter((a) => !claimed.has(a));
      const prev = byKey.get(field.key);
      if (prev) {
        prev.min = Math.min(prev.min, field.min);
        prev.max = Math.max(prev.max, field.max);
        prev.aliases.push(...free);
      } else {
        byKey.set(field.key, { ...field, aliases: [...free], required: false });
      }
      free.forEach((a) => claimed.add(a));
    }
  }
  return {
    key: 'blouse',
    labelEn: 'Unknown',
    labelHi: 'अज्ञात',
    labelKn: 'ಅಜ್ಞಾತ',
    romanHi: 'kapda',
    romanKn: 'batte',
    aliases: [],
    fields: [...byKey.values()],
  };
})();
