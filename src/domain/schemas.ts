import type { FieldSpec, GarmentKey, GarmentSchema } from './types';

// Alias lists per field: Hindi in Latin letters with common spelling drift,
// Devanagari, and English. normalizeWord() folds further drift (chh/ch,
// doubled vowels/consonants), so these lists stay readable.

const A = {
  length: ['lambai', 'lambaai', 'lambhai', 'lumbai', 'lambayi', 'लंबाई', 'लम्बाई', 'length', 'lenth'],
  chest: ['chhaati', 'chaati', 'chati', 'chhati', 'seena', 'sina', 'छाती', 'सीना', 'chest'],
  waist: ['kamar', 'kamr', 'kammar', 'kamer', 'कमर', 'waist', 'west'],
  sleeve: ['bazu', 'baazu', 'baju', 'baaju', 'बाजू', 'बाज़ू', 'sleeve', 'sleeves', 'sleev'],
  neck: ['gala', 'galaa', 'gale', 'गला', 'neck'],
  collar: ['gala', 'galaa', 'gale', 'गला', 'collar', 'kollar', 'colar', 'कॉलर', 'कालर', 'neck'],
  armhole: ['armhole', 'arm hole', 'armholl', 'मुड्ढा', 'mudha', 'muddha', 'आर्महोल'],
  shoulder: ['kandha', 'kaandha', 'kanda', 'kandhaa', 'कंधा', 'कन्धा', 'shoulder', 'sholder'],
  hip: ['hip', 'hips', 'seat', 'kulha', 'koolha', 'कूल्हा', 'हिप', 'सीट'],
  thigh: ['thigh', 'thai', 'jangh', 'jaangh', 'jangha', 'जांघ', 'जाँघ'],
  bottom: ['bottom', 'bottam', 'mohri', 'mori', 'mohari', 'paincha', 'मोहरी', 'पायंचा'],
};

function f(
  key: keyof typeof A,
  labelEn: string,
  labelHi: string,
  min: number,
  max: number,
  required: boolean,
): FieldSpec {
  return { key, labelEn, labelHi, aliases: A[key], min, max, required };
}

export const SCHEMAS: Record<GarmentKey, GarmentSchema> = {
  blouse: {
    key: 'blouse',
    labelEn: 'Blouse',
    labelHi: 'ब्लाउज',
    aliases: ['blouse', 'blouz', 'blauz', 'blause', 'bluz', 'ब्लाउज', 'ब्लाउज़'],
    fields: [
      // length 12–48 and sleeve 3–26 widened from the brief's 24–48 / 4–26:
      // a typical blouse is 14–16" long and a short sleeve can be ~3¼".
      f('length', 'Length', 'लंबाई', 12, 48, true),
      f('chest', 'Chest', 'छाती', 26, 50, true),
      f('waist', 'Waist', 'कमर', 22, 50, true),
      f('sleeve', 'Sleeve', 'बाजू', 3, 26, false),
      f('neck', 'Neck', 'गला', 5, 20, false),
      f('armhole', 'Armhole', 'आर्महोल', 10, 24, false),
    ],
  },
  shirt: {
    key: 'shirt',
    labelEn: 'Shirt',
    labelHi: 'शर्ट',
    aliases: ['shirt', 'shirts', 'shart', 'sirt', 'kameej', 'शर्ट', 'कमीज'],
    fields: [
      f('length', 'Length', 'लंबाई', 22, 50, true),
      f('chest', 'Chest', 'छाती', 28, 56, true),
      f('shoulder', 'Shoulder', 'कंधा', 12, 24, true),
      f('sleeve', 'Sleeve', 'बाजू', 6, 30, false),
      f('collar', 'Collar', 'कॉलर', 12, 22, false),
      f('waist', 'Waist', 'कमर', 26, 56, false),
    ],
  },
  trouser: {
    key: 'trouser',
    labelEn: 'Trouser',
    labelHi: 'पैंट',
    aliases: ['trouser', 'trousers', 'pant', 'pants', 'patloon', 'patlun', 'पैंट', 'पतलून', 'ट्राउजर', 'ट्राउज़र'],
    fields: [
      f('length', 'Length', 'लंबाई', 30, 50, true),
      f('waist', 'Waist', 'कमर', 24, 54, true),
      f('hip', 'Hip', 'हिप', 28, 60, true),
      f('thigh', 'Thigh', 'जांघ', 14, 36, false),
      f('bottom', 'Bottom', 'मोहरी', 10, 24, false),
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
    aliases: [],
    fields: [...byKey.values()],
  };
})();
