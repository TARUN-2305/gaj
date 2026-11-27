/**
 * Voice retrieval: "Sunita didi ka blouse naap sunao", "Sunita akka ravike
 * alate heli", "pichhla naap", "kone alate". Two or more matching customers →
 * one spoken choice, never a guess.
 */
import { tokenize, type Token } from '../domain/numbers';
import { NAME_MATCH_THRESHOLD, nameSimilarity, nameTokens } from '../domain/names';
import { GARMENTS } from '../domain/schemas';
import type { MeasurementRecord } from '../domain/types';
import * as C from './commands';
import { dateText, prompts } from './prompts';
import type { Handler, Run } from './session';

const GARMENT_WORDS = new Map<string, string>();
for (const g of GARMENTS) {
  for (const a of g.aliases) {
    const t = tokenize(a).filter((x) => !x.sep);
    if (t.length === 1) GARMENT_WORDS.set(t[0]!.norm, g.key);
  }
}

function speakRecord(run: Run, rec: MeasurementRecord): void {
  run.st.lastRecord = rec;
  run.st.choices = null;
  run.st.phase = run.st.draft && Object.keys(run.st.draft.values).length ? 'LISTENING' : 'RETRIEVING';
  run.say(prompts.recordSet(run.lang, rec.customerName, rec.garment, rec.values));
}

const customerKey = (r: MeasurementRecord) => `${nameTokens(r.customerName).join(' ')}|${(r.area ?? '').toLowerCase()}`;
const titleCase = (s: string) => s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());

/** Answer to "Do Sunita hain — ek Nehru Nagar, ek Kolar. Kaunsi?" */
export const choiceHandler: Handler = (run, toks) => {
  const choices = run.st.choices;
  if (!choices) return false;

  // by ordinal: "pehli", "doosri", "modalu", "eradaneya", "second"
  if (toks.length <= 3) {
    const i = C.ORDINALS.findIndex((s, idx) => idx < choices.length && C.has(toks, s));
    if (i >= 0) {
      speakRecord(run, choices[i]!);
      return true;
    }
  }
  // by area: "Kolar", "Kolar wali", "Nehru Nagar"
  const said = toks
    .filter((t) => !C.RETRIEVE_FILLER.has(t.norm))
    .map((t) => t.orig)
    .join(' ');
  const scored = choices
    .map((r) => ({ r, s: r.area ? nameSimilarity(said, r.area) : 0 }))
    .sort((a, b) => b.s - a.s);
  if (scored[0] && scored[0].s >= NAME_MATCH_THRESHOLD && (scored[1]?.s ?? 0) < scored[0].s) {
    speakRecord(run, scored[0].r);
    return true;
  }
  if (C.isNo(toks)) {
    run.st.choices = null;
    return true;
  }
  run.st.choices = null; // something else: drop the question, handle normally
  return false;
};

export const retrieveHandler: Handler = (run, toks) => {
  const asksToRead = C.has(toks, C.RETRIEVE);
  const asksLast = C.has(toks, C.LAST);
  if (!asksToRead && !asksLast) return false;

  let garment: string | undefined;
  const nameWords: Token[] = [];
  for (const t of toks) {
    if (C.RETRIEVE.has(t.norm) || C.LAST.has(t.norm) || C.RETRIEVE_FILLER.has(t.norm)) continue;
    const g = GARMENT_WORDS.get(t.norm);
    if (g) {
      garment ??= g;
      continue;
    }
    nameWords.push(t);
  }
  // "pichhla" alone with other words is probably not a retrieval
  if (!asksToRead && nameWords.length) return false;

  const pool = run.ctx.records
    .filter((r) => !garment || r.garment === garment)
    .sort((a, b) => b.createdAt - a.createdAt);

  if (!nameWords.length) {
    if (!asksLast) {
      run.say(prompts.askWho(run.lang));
      return true;
    }
    if (!pool[0]) run.say(prompts.noRecords(run.lang));
    else speakRecord(run, pool[0]);
    return true;
  }

  const query = nameWords.map((t) => t.orig).join(' ');
  const q = nameTokens(query);
  const best = new Map<string, { r: MeasurementRecord; s: number }>();
  for (const r of pool) {
    const cand = [...nameTokens(r.customerName), ...nameTokens(r.area ?? '')];
    const s = nameSimilarity(q, cand);
    if (s < NAME_MATCH_THRESHOLD) continue;
    const k = customerKey(r);
    const prev = best.get(k);
    if (!prev || s > prev.s) best.set(k, { r, s }); // pool is newest first
  }
  const matches = [...best.values()].sort((a, b) => b.s - a.s || b.r.createdAt - a.r.createdAt);

  const who = titleCase(query);
  if (!matches.length) {
    run.say(prompts.notFound(run.lang, who));
    return true;
  }
  if (matches.length === 1) {
    speakRecord(run, matches[0]!.r);
    return true;
  }
  const top = matches.slice(0, 3).map((m) => m.r);
  run.st.choices = top;
  run.st.phase = 'RETRIEVING';
  const first = nameTokens(query)[0] ?? who;
  const spokenName = titleCase(nameWords.find((t) => nameTokens(t.orig)[0] === first)?.orig ?? who);
  run.say(prompts.choose(run.lang, spokenName, top.map((r) => r.area ?? dateText(r.createdAt))));
  return true;
};
