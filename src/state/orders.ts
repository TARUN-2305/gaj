/**
 * Spoken orders, after a record is saved or read out:
 *   "do blouse, trial budhwar, delivery agle shanivaar"
 *   "eradu ravike, trial budhavaara, delivery mundina shanivaara"
 * → "Do blouse, trial 2 December, delivery 5 December. Theek hai?" → save.
 */
import { parseSpokenDate } from '../domain/dates';
import { readQuantity, tokenize } from '../domain/numbers';
import { GARMENTS } from '../domain/schemas';
import type { Order } from '../domain/types';
import * as C from './commands';
import { prompts } from './prompts';
import type { Handler } from './session';

const GARMENT_WORDS = new Map<string, string>();
for (const g of GARMENTS) {
  for (const a of g.aliases) {
    const t = tokenize(a).filter((x) => !x.sep);
    if (t.length === 1) GARMENT_WORDS.set(t[0]!.norm, g.key);
  }
}

/** Yes/no to "… Theek hai?" for an order. */
export const pendingOrderHandler: Handler = (run, toks) => {
  const od = run.st.orderDraft;
  if (!od) return false;
  if (C.isYes(toks) || (C.findPhrase(toks, C.DONE)?.[1] === toks.length)) {
    const order: Order = { id: run.ctx.newId(), createdAt: run.ctx.now, ...od };
    run.fx.push({ type: 'saveOrder', order });
    run.st.orderDraft = null;
    run.st.phase = 'SAVED';
    run.say(prompts.orderSaved(run.lang));
    return true;
  }
  if (C.isNo(toks)) {
    run.st.orderDraft = null;
    run.say(prompts.orderCancelled(run.lang));
    return true;
  }
  run.st.orderDraft = null; // re-stated or moved on
  return false;
};

export const orderHandler: Handler = (run, toks) => {
  const ti = toks.findIndex((t) => C.TRIAL.has(t.norm));
  const di = toks.findIndex((t) => C.DELIVERY.has(t.norm));
  if (ti < 0 && di < 0) return false;

  const base = run.st.lastRecord;
  if (!base) {
    run.say(prompts.needRecord(run.lang));
    return true;
  }

  const firstKw = Math.min(...[ti, di].filter((i) => i >= 0));
  const head = toks.slice(0, firstKw);
  const q = head.length ? readQuantity(head, 0) : null;
  const quantity = q && Number.isInteger(q.value) && q.value >= 1 && q.value <= 50 ? q.value : 1;
  const garment = head.map((t) => GARMENT_WORDS.get(t.norm)).find(Boolean) ?? base.garment;

  const segment = (i: number, other: number) => toks.slice(i + 1, other > i ? other : toks.length);
  let trialDate: number | undefined;
  let deliveryDate: number | undefined;
  if (ti >= 0) {
    const d = parseSpokenDate(segment(ti, di), run.ctx.now);
    if (d === null) {
      run.say(prompts.dateUnclear(run.lang, 'trial'));
      return true;
    }
    trialDate = d;
  }
  if (di >= 0) {
    const d = parseSpokenDate(segment(di, ti), run.ctx.now);
    if (d === null) {
      run.say(prompts.dateUnclear(run.lang, 'delivery'));
      return true;
    }
    deliveryDate = d;
  }

  run.st.orderDraft = {
    recordId: base.id,
    customerName: base.customerName,
    garment,
    quantity,
    ...(trialDate !== undefined ? { trialDate } : {}),
    ...(deliveryDate !== undefined ? { deliveryDate } : {}),
  };
  run.say(prompts.orderConfirm(run.lang, quantity, garment, trialDate, deliveryDate));
  return true;
};
