/**
 * Local-only storage (IndexedDB via Dexie). Nothing is ever sent anywhere.
 */
import Dexie, { type Table } from 'dexie';
import type { Memo, MeasurementRecord, Order } from '../domain/types';
import { seedMemos, seedOrders, seedRecords } from './seed';
import type { Draft } from './session';

interface Meta {
  key: string;
  value: unknown;
}

class GajDB extends Dexie {
  records!: Table<MeasurementRecord, string>;
  orders!: Table<Order, string>;
  drafts!: Table<Draft, string>;
  meta!: Table<Meta, string>;
  memos!: Table<Memo, string>;

  constructor() {
    super('gaj');
    this.version(1).stores({
      records: 'id, customerName, garment, createdAt',
      orders: 'id, recordId, trialDate, deliveryDate, createdAt',
      drafts: 'id',
      meta: 'key',
    });
    // v2: shop memos and reminders (Jarvis)
    this.version(2).stores({ memos: 'id, due, done, createdAt' });
  }
}

export const db = new GajDB();

export async function ensureSeeded(now = Date.now()): Promise<void> {
  const seeded = await db.meta.get('seeded');
  if (seeded) return;
  await db.transaction('rw', db.records, db.orders, db.memos, db.meta, async () => {
    await db.records.bulkPut(seedRecords(now));
    await db.orders.bulkPut(seedOrders(now));
    await db.memos.bulkPut(seedMemos(now));
    await db.meta.put({ key: 'seeded', value: now });
  });
}

export async function allRecords(): Promise<MeasurementRecord[]> {
  return (await db.records.toArray()).sort((a, b) => b.createdAt - a.createdAt);
}
export async function allOrders(): Promise<Order[]> {
  return (await db.orders.toArray()).sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveRecord(r: MeasurementRecord): Promise<void> {
  await db.records.put(r);
}
export async function deleteRecord(id: string): Promise<void> {
  await db.transaction('rw', db.records, db.orders, async () => {
    await db.records.delete(id);
    await db.orders.where('recordId').equals(id).delete();
  });
}
export async function saveOrder(o: Order): Promise<void> {
  await db.orders.put(o);
}

/** One in-progress draft at a time. Written after every successful parse. */
export async function putDraft(d: Draft): Promise<void> {
  await db.transaction('rw', db.drafts, async () => {
    await db.drafts.clear();
    await db.drafts.put(structuredClone(d));
  });
}
export async function getDraft(): Promise<Draft | null> {
  return (await db.drafts.toCollection().first()) ?? null;
}
export async function clearDraft(): Promise<void> {
  await db.drafts.clear();
}

export async function allMemos(): Promise<Memo[]> {
  return db.memos.orderBy('createdAt').toArray();
}

export async function saveMemo(m: Memo): Promise<void> {
  await db.memos.put(m);
}

// ---- export / wipe ----------------------------------------------------------

export async function exportJson(): Promise<string> {
  const [records, orders] = await Promise.all([allRecords(), allOrders()]);
  return JSON.stringify({ app: 'gaj', exportedAt: new Date().toISOString(), records, orders }, null, 2);
}

export async function wipeAll(): Promise<void> {
  await db.transaction('rw', [db.records, db.orders, db.drafts, db.meta, db.memos], async () => {
    await Promise.all([db.records.clear(), db.orders.clear(), db.drafts.clear(), db.meta.clear(), db.memos.clear()]);
    await db.meta.put({ key: 'seeded', value: -1 }); // don't re-seed after a wipe
  });
}

/** Back to the first-run sample data (for demos): everything else is erased. */
export async function resetDemo(now = Date.now()): Promise<void> {
  await wipeAll();
  await db.meta.delete('seeded');
  await ensureSeeded(now);
}

// ---- prototype PIN gate (not real security; see README) ---------------------

async function hash(pin: string): Promise<string> {
  const data = new TextEncoder().encode(`gaj-pin:${pin}`);
  if (crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 2166136261; // FNV-1a fallback outside secure contexts
  for (const b of data) h = Math.imul(h ^ b, 16777619);
  return (h >>> 0).toString(16);
}

export async function hasPin(): Promise<boolean> {
  return !!(await db.meta.get('pin'));
}
export async function setPin(pin: string): Promise<void> {
  await db.meta.put({ key: 'pin', value: await hash(pin) });
}
export async function clearPin(): Promise<void> {
  await db.meta.delete('pin');
}
export async function checkPin(pin: string): Promise<boolean> {
  const stored = await db.meta.get('pin');
  return !!stored && stored.value === (await hash(pin));
}
