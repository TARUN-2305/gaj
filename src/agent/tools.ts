/**
 * Jarvis tools: what the agent (Groq LLM) can do, run here in the browser
 * because the book lives here (IndexedDB). Each tool takes the model's JSON
 * arguments and returns a small JSON result the model reads.
 *
 * update_sheet and create_order go through the sheet engine (the state
 * machine) as command lines, so range questions, read-back, order confirmation
 * and "save only after a spoken yes" stay exactly as they were. The rest read
 * the book, the schedule and the memos directly.
 */
import { parseSpokenDate } from '../domain/dates';
import { NAME_MATCH_THRESHOLD, nameSimilarity } from '../domain/names';
import { getSchema } from '../domain/schemas';
import type { MeasurementRecord, Memo, Order } from '../domain/types';

export interface SheetView {
  phase: string;
  customer?: string;
  garment?: string;
  values: Record<string, number>;
  fields: string[];
  missing_required: string[];
  empty_optional: string[];
  notes: string[];
}

export interface ToolEnv {
  /** run one command line through the sheet engine; returns what Gaj said */
  exec(line: string): Promise<string[]>;
  /** make this saved record the one an order attaches to */
  useRecord(r: MeasurementRecord): void;
  /** the exact spoken line for a saved record (Kannada/Hindi number words done right) */
  sayRecord?(r: MeasurementRecord): { text: string; speech: string };
  sheet(): SheetView;
  records(): MeasurementRecord[];
  orders(): Order[];
  memos(): Memo[];
  saveMemo(m: Memo): Promise<void>;
  now(): number;
  newId(): string;
}

type Args = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
/** "Saturday 28 November (today)": how a person says it, so the agent can speak it as is. */
export function spokenDay(t: number, now?: number): string {
  const d = new Date(t);
  const out = d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  if (now === undefined) return out;
  const n = new Date(now);
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime()) / 86_400_000);
  return diff === 0 ? `${out} (today)` : diff === 1 ? `${out} (tomorrow)` : out;
}
const nameMatches = (q: string, n: string) => nameSimilarity(q, n) >= NAME_MATCH_THRESHOLD;

const fmt = (n: number) => String(Math.round(n * 100) / 100);
const pairs = (o: unknown) =>
  o && typeof o === 'object'
    ? Object.entries(o as Record<string, unknown>).filter(([, v]) => typeof v === 'number' && Number.isFinite(v)) as Array<[string, number]>
    : [];

/** The command lines update_sheet turns into, in order. Exported for tests. */
export function sheetLines(a: Args): string[] {
  const lines: string[] = [];
  const customer = str(a.customer);
  const garment = str(a.garment);
  if (customer && garment) lines.push(`${customer}, ${garment}`);
  else if (customer) lines.push(`customer ${customer}`);
  else if (garment) lines.push(garment);
  const vals = pairs(a.values);
  if (vals.length) lines.push(vals.map(([k, v]) => `${k} ${fmt(v)}`).join(', '));
  for (const [k, v] of pairs(a.correct)) lines.push(`${k} wrong ${fmt(v)}`);
  if (Array.isArray(a.remove)) for (const k of a.remove) if (typeof k === 'string') lines.push(`remove ${k}`);
  const note = str(a.note);
  if (note) lines.push(`note ${note}`);
  const control = str(a.control);
  if (control && ['done', 'yes', 'no', 'stop'].includes(control)) lines.push(control);
  return lines;
}

function recordSummary(r: MeasurementRecord) {
  return {
    customer: r.customerName,
    area: r.area ?? null,
    garment: r.garment,
    taken: spokenDay(r.createdAt),
    values: r.values,
    notes: r.notes,
  };
}

function orderSummary(o: Order, now?: number) {
  return {
    customer: o.customerName,
    quantity: o.quantity,
    garment: o.garment,
    trial: o.trialDate ? spokenDay(o.trialDate, now) : null,
    delivery: o.deliveryDate ? spokenDay(o.deliveryDate, now) : null,
  };
}

export async function runTool(name: string, a: Args, env: ToolEnv): Promise<unknown> {
  switch (name) {
    case 'update_sheet': {
      const lines = sheetLines(a);
      if (!lines.length) return { error: 'nothing to change', sheet: env.sheet() };
      const said: string[] = [];
      for (const l of lines) said.push(...(await env.exec(l)));
      return { ran: lines, gaj_said: said.join(' ') || null, sheet: env.sheet() };
    }

    case 'find_customers': {
      const q = str(a.name) ?? '';
      const hits = env.records().filter((r) => nameMatches(q, r.customerName));
      const people = new Map<string, { customer: string; area: string | null; garments: string[]; last: string }>();
      for (const r of hits) {
        const k = `${r.customerName}|${r.area ?? ''}`;
        const p = people.get(k) ?? { customer: r.customerName, area: r.area ?? null, garments: [], last: spokenDay(r.createdAt, env.now()) };
        if (!p.garments.includes(r.garment)) p.garments.push(r.garment);
        people.set(k, p);
      }
      return { matches: [...people.values()] };
    }

    case 'read_measurements': {
      const q = str(a.name) ?? '';
      const garment = str(a.garment);
      const area = str(a.area)?.toLowerCase();
      let hits = env.records().filter((r) => nameMatches(q, r.customerName) && (!garment || r.garment === garment));
      if (area) hits = hits.filter((r) => (r.area ?? '').toLowerCase().includes(area));
      if (!hits.length) return { found: 0 };
      // newest record per person and garment
      const latest = new Map<string, MeasurementRecord>();
      for (const r of [...hits].sort((x, y) => y.createdAt - x.createdAt)) {
        const k = `${r.customerName}|${r.area ?? ''}|${r.garment}`;
        if (!latest.has(k)) latest.set(k, r);
      }
      const list = [...latest.values()];
      const people = new Set(list.map((r) => `${r.customerName}|${r.area ?? ''}`));
      return people.size > 1
        ? { found: list.length, ask_which: true, choices: list.map((r) => ({ customer: r.customerName, area: r.area ?? null, garment: r.garment })) }
        : {
            found: list.length,
            records: list.map(recordSummary),
            // the exact line to speak: number words are done in code, not by the model
            say_this: env.sayRecord ? list.map((r) => env.sayRecord!(r)).reduce((a, b) => ({ text: `${a.text} ${b.text}`, speech: `${a.speech} ${b.speech}` })) : undefined,
          };
    }

    case 'create_order': {
      const q = Math.max(1, Math.round(Number(a.quantity) || 1));
      const garment = str(a.garment) ?? env.sheet().garment ?? 'blouse';
      const who = str(a.customer);
      if (who) {
        const area = str(a.area)?.toLowerCase();
        let hits = env.records().filter((r) => nameMatches(who, r.customerName) && r.garment === garment);
        if (area) hits = hits.filter((r) => (r.area ?? '').toLowerCase().includes(area));
        const people = new Set(hits.map((r) => `${r.customerName}|${r.area ?? ''}`));
        if (!hits.length) return { error: `no saved ${garment} measurements for ${who}; measure first` };
        if (people.size > 1) {
          return { ask_which: true, choices: [...people].map((k) => ({ customer: k.split('|')[0], area: k.split('|')[1] || null })) };
        }
        env.useRecord([...hits].sort((x, y) => y.createdAt - x.createdAt)[0]!);
      }
      let line = `${q} ${garment}`;
      const trial = str(a.trial);
      const delivery = str(a.delivery);
      if (trial) line += ` trial ${trial}`;
      if (delivery) line += ` delivery ${delivery}`;
      const said = await env.exec(line);
      return { ran: [line], gaj_said: said.join(' ') || null };
    }

    case 'schedule': {
      const now = env.now();
      const start = parseSpokenDate(str(a.day) ?? 'today', now) ?? parseSpokenDate('today', now)!;
      const days = Math.min(31, Math.max(1, Math.round(Number(a.days) || 1)));
      const end = start + days * 86_400_000;
      const inRange = (t?: number) => t !== undefined && t >= start && t < end;
      const items = env
        .orders()
        .flatMap((o) => [
          ...(inRange(o.trialDate) ? [{ when: o.trialDate!, what: 'trial', ...orderSummary(o, now) }] : []),
          ...(inRange(o.deliveryDate) ? [{ when: o.deliveryDate!, what: 'delivery', ...orderSummary(o, now) }] : []),
        ])
        .sort((x, y) => x.when - y.when)
        .map(({ when, ...rest }) => ({ day: spokenDay(when, env.now()), ...rest }));
      const memos = env.memos().filter((m) => !m.done && inRange(m.due)).map((m) => ({ id: m.id, text: m.text, due: spokenDay(m.due!, env.now()) }));
      return { from: spokenDay(start, env.now()), days, items, memos };
    }

    case 'add_memo': {
      const text = str(a.text);
      if (!text) return { error: 'empty memo' };
      const dueWords = str(a.due);
      const due = dueWords ? parseSpokenDate(dueWords, env.now()) ?? undefined : undefined;
      const m: Memo = { id: env.newId(), text, due, done: false, createdAt: env.now() };
      await env.saveMemo(m);
      return { saved: true, id: m.id, due: due ? spokenDay(due, env.now()) : null, due_not_understood: !!dueWords && !due };
    }

    case 'list_memos': {
      const open = env
        .memos()
        .filter((m) => !m.done)
        .sort((x, y) => (x.due ?? Infinity) - (y.due ?? Infinity) || x.createdAt - y.createdAt);
      return { memos: open.map((m) => ({ id: m.id, text: m.text, due: m.due ? spokenDay(m.due, env.now()) : null })) };
    }

    case 'complete_memo': {
      const m = env.memos().find((x) => x.id === str(a.id));
      if (!m) return { error: 'no such memo' };
      await env.saveMemo({ ...m, done: true });
      return { done: true, text: m.text };
    }

    default:
      return { error: `unknown tool ${name}` };
  }
}

/** The sheet as the agent sees it. */
export function sheetView(phase: string, draft?: { customerName?: string; garment?: string; values: Record<string, number>; notes: string[] }): SheetView {
  const schema = getSchema(draft?.garment);
  const values = draft?.values ?? {};
  return {
    phase,
    customer: draft?.customerName,
    garment: draft?.garment,
    values,
    fields: schema?.fields.map((f) => f.key) ?? [],
    missing_required: schema?.fields.filter((f) => f.required && values[f.key] === undefined).map((f) => f.key) ?? [],
    empty_optional: schema?.fields.filter((f) => !f.required && values[f.key] === undefined).map((f) => f.key) ?? [],
    notes: draft?.notes ?? [],
  };
}
