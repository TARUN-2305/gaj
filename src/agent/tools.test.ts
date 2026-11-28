import { describe, expect, it } from 'vitest';
import type { MeasurementRecord, Memo, Order } from '../domain/types';
import { parseReply } from './jarvis';
import { runTool, sheetLines, sheetView, type ToolEnv } from './tools';

const NOW = new Date(2026, 10, 28, 11).getTime(); // Saturday 28 Nov 2026
const D = (d: number) => new Date(2026, 10, d).getTime();

const rec = (customerName: string, area: string | undefined, garment: string, values: Record<string, number>, createdAt = NOW - 86_400_000): MeasurementRecord => ({
  id: `${customerName}-${area}-${garment}-${createdAt}`,
  customerName,
  area,
  garment,
  values,
  notes: [],
  rawPhrases: {},
  createdAt,
  tier: 1,
});

function env(over: Partial<ToolEnv> = {}) {
  const ran: string[] = [];
  const memos: Memo[] = [];
  const e: ToolEnv = {
    useRecord: (r) => ran.push(`use ${r.customerName}`),
    exec: async (l) => {
      ran.push(l);
      return l === 'done' ? ['Uddha 15. Sari ideya?'] : [];
    },
    sheet: () => sheetView('LISTENING', { customerName: 'Lakshmi Akka', garment: 'blouse', values: { length: 15 }, notes: [] }),
    records: () => [
      rec('Sunita Akka', 'Kolar', 'blouse', { chest: 34 }),
      rec('Sunita Didi', 'Nehru Nagar', 'blouse', { chest: 36 }),
      rec('Ramesh Bhaiya', 'Jayanagar', 'shirt', { chest: 40 }),
      rec('Ramesh Bhaiya', 'Jayanagar', 'shirt', { chest: 41 }, NOW - 1000),
    ],
    orders: () => [
      { id: 'o1', recordId: 'r', customerName: 'Ramesh Bhaiya', garment: 'shirt', quantity: 1, trialDate: D(29), deliveryDate: D(5 + 30), createdAt: 0 } as Order,
      { id: 'o2', recordId: 'r', customerName: 'Sunita Didi', garment: 'blouse', quantity: 2, deliveryDate: D(29), createdAt: 0 } as Order,
    ],
    memos: () => memos,
    saveMemo: async (m) => {
      const i = memos.findIndex((x) => x.id === m.id);
      if (i >= 0) memos[i] = m;
      else memos.push(m);
    },
    now: () => NOW,
    newId: () => `m${memos.length + 1}`,
    ...over,
  };
  return { e, ran, memos };
}

describe('update_sheet becomes sheet-engine command lines', () => {
  it('name, garment, values, corrections, note, control', () => {
    expect(
      sheetLines({ customer: 'Geeta Akka', garment: 'blouse', values: { length: 15, chest: 36.25 }, correct: { waist: 32 }, remove: ['neck'], note: 'sleeve till elbow', control: 'done' }),
    ).toEqual(['Geeta Akka, blouse', 'length 15, chest 36.25', 'waist wrong 32', 'remove neck', 'note sleeve till elbow', 'done']);
    expect(sheetLines({ customer: 'Geeta Akka' })).toEqual(['customer Geeta Akka']);
    expect(sheetLines({ garment: 'shirt' })).toEqual(['shirt']);
    expect(sheetLines({ values: { chest: 'x' }, control: 'maybe' })).toEqual([]);
  });

  it('runs them and returns what Gaj said plus the sheet', async () => {
    const { e, ran } = env();
    const r = (await runTool('update_sheet', { values: { armhole: 14.5 }, control: 'done' }, e)) as { gaj_said: string; sheet: { missing_required: string[] } };
    expect(ran).toEqual(['armhole 14.5', 'done']);
    expect(r.gaj_said).toBe('Uddha 15. Sari ideya?');
    expect(r.sheet.missing_required).toEqual(['chest', 'waist']);
  });
});

describe('book lookups', () => {
  it('two Sunitas: asks which one', async () => {
    const r = (await runTool('read_measurements', { name: 'Sunita', garment: 'blouse' }, env().e)) as { ask_which: boolean; choices: unknown[] };
    expect(r.ask_which).toBe(true);
    expect(r.choices).toHaveLength(2);
  });
  it('the area picks one', async () => {
    const r = (await runTool('read_measurements', { name: 'Sunita', area: 'kolar' }, env().e)) as { records: Array<{ values: Record<string, number> }> };
    expect(r.records).toHaveLength(1);
    expect(r.records[0]!.values.chest).toBe(34);
  });
  it('newest record wins', async () => {
    const r = (await runTool('read_measurements', { name: 'Ramesh' }, env().e)) as { records: Array<{ values: Record<string, number> }> };
    expect(r.records).toHaveLength(1);
    expect(r.records[0]!.values.chest).toBe(41);
  });
  it('find_customers groups by person', async () => {
    const r = (await runTool('find_customers', { name: 'Ramesh' }, env().e)) as { matches: unknown[] };
    expect(r.matches).toHaveLength(1);
  });
});

describe('schedule and memos', () => {
  it('naale: Ramesh trial and Sunita delivery', async () => {
    const r = (await runTool('schedule', { day: 'naale' }, env().e)) as { items: Array<{ customer: string; what: string }> };
    expect(r.items.map((i) => `${i.customer} ${i.what}`).sort()).toEqual(['Ramesh Bhaiya trial', 'Sunita Didi delivery']);
  });
  it('a memo with a due day shows up in the schedule, and can be completed', async () => {
    const { e } = env();
    const a = (await runTool('add_memo', { text: 'Meena ge phone maadbeku', due: 'naale' }, e)) as { id: string; due: string };
    expect(a.due).toBe('Sunday 29 November (tomorrow)');
    const s = (await runTool('schedule', { day: 'tomorrow' }, e)) as { memos: unknown[] };
    expect(s.memos).toHaveLength(1);
    await runTool('complete_memo', { id: a.id }, e);
    expect(((await runTool('list_memos', {}, e)) as { memos: unknown[] }).memos).toHaveLength(0);
  });
  it('order goes through the sheet engine', async () => {
    const { e, ran } = env();
    await runTool('create_order', { quantity: 2, garment: 'blouse', trial: 'budhavaara', delivery: 'mundina shanivaara' }, e);
    expect(ran).toEqual(['2 blouse trial budhavaara delivery mundina shanivaara']);
  });
  it('order for a named customer attaches to their latest record, or asks which', async () => {
    const { e, ran } = env();
    await runTool('create_order', { customer: 'Ramesh', quantity: 1, garment: 'shirt', delivery: 'friday' }, e);
    expect(ran).toEqual(['use Ramesh Bhaiya', '1 shirt delivery friday']);
    const r = (await runTool('create_order', { customer: 'Sunita', quantity: 1, garment: 'blouse' }, e)) as { ask_which: boolean };
    expect(r.ask_which).toBe(true);
  });
});

describe('final reply', () => {
  it('JSON, empty JSON, plain text', () => {
    expect(parseReply('{"text": "Sonta eshtu?", "speech": "ಸೊಂಟ ಎಷ್ಟು?"}')).toEqual({ text: 'Sonta eshtu?', speech: 'ಸೊಂಟ ಎಷ್ಟು?' });
    expect(parseReply('{}')).toBeNull();
    expect(parseReply('')).toBeNull();
    expect(parseReply('Sari')).toEqual({ text: 'Sari', speech: 'Sari' });
    expect(parseReply('text: Monday ge daara, note aaytu. speech: ಸೋಮವಾರಕ್ಕೆ ದಾರ, ನೋಟ್ ಆಯ್ತು.')).toEqual({ text: 'Monday ge daara, note aaytu.', speech: 'ಸೋಮವಾರಕ್ಕೆ ದಾರ, ನೋಟ್ ಆಯ್ತು.' });
    expect(parseReply('"text": "Sari", "speech": "ಸರಿ"')).toEqual({ text: 'Sari', speech: 'ಸರಿ' });
  });
});

describe('read_measurements gives the exact line to say', () => {
  it('say_this comes from the app, not the model', async () => {
    const { e } = env({ sayRecord: (r) => ({ text: `${r.customerName} ok`, speech: 'ಸರಿ' }) });
    const r = (await runTool('read_measurements', { name: 'Sunita', area: 'Kolar' }, e)) as { say_this: { text: string } };
    expect(r.say_this.text).toBe('Sunita Akka ok');
  });
});
