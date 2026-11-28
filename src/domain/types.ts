export type Unit = 'in';

export type GarmentKey = 'blouse' | 'shirt' | 'trouser';

export interface FieldSpec {
  /** canonical, e.g. 'chest' */
  key: string;
  labelEn: string;
  labelHi: string;
  /** Kannada script, e.g. 'ಎದೆ' */
  labelKn: string;
  /** romanised labels for on-screen prompts: 'Chhaati', 'Ede' */
  romanHi: string;
  romanKn: string;
  /** spoken forms, lowercased, Latin + Devanagari + Kannada */
  aliases: string[];
  /** plausible range in inches (inclusive) */
  min: number;
  max: number;
  required: boolean;
}

export interface GarmentSchema {
  key: GarmentKey;
  labelEn: string;
  labelHi: string;
  labelKn: string;
  romanHi: string;
  romanKn: string;
  aliases: string[];
  fields: FieldSpec[];
}

export type Tier = 1 | 2 | 3 | 4;

export interface MeasurementRecord {
  id: string;
  customerName: string;
  customerPhone?: string;
  /** locality, used to tell two customers with the same name apart */
  area?: string;
  garment: string;
  /** canonical key -> inches */
  values: Record<string, number>;
  /** unparsed descriptive phrases */
  notes: string[];
  /** key -> exact words heard */
  rawPhrases: Record<string, string>;
  createdAt: number;
  /** which input tier produced it */
  tier: Tier;
}

export interface Order {
  id: string;
  recordId: string;
  customerName: string;
  garment: string;
  quantity: number;
  trialDate?: number;
  deliveryDate?: number;
  createdAt: number;
}

/** A shop note or reminder, not tied to a sheet. */
export interface Memo {
  id: string;
  text: string;
  /** midnight of the day it is due, if any */
  due?: number;
  done: boolean;
  createdAt: number;
}

export type Issue =
  | { kind: 'unheard'; field: string }
  | { kind: 'unknown_term'; text: string }
  | { kind: 'out_of_range'; field: string; value: number }
  | { kind: 'conflict'; field: string; values: number[] }
  | { kind: 'low_confidence'; text: string };

export interface ParseResult {
  garment?: string;
  customerName?: string;
  values: Record<string, number>;
  notes: string[];
  rawPhrases: Record<string, string>;
  issues: Issue[];
}
