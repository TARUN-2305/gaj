/**
 * The hands-free session state machine.
 *
 *   IDLE → LISTENING → PARSING → CLARIFY → READBACK → SAVED, plus RETRIEVING
 *
 * Pure and synchronous: `handle(state, utterance, ctx)` returns the next state
 * and a list of effects (speak, persist, save). The React layer executes the
 * effects. Every input tier (mic, on-device mic, typed box, demo buttons) goes
 * through this same function, so demo mode exercises the real pipeline.
 */
import { normalizeWord, readQuantity, tokenize, type Token } from '../domain/numbers';
import { LOW_CONFIDENCE_THRESHOLD, isFillerWord, parseUtterance } from '../domain/parser';
import { GENERIC_SCHEMA, getSchema } from '../domain/schemas';
import { NAME_MATCH_THRESHOLD, nameSimilarity, nameTokens } from '../domain/names';
import type {
  FieldSpec,
  GarmentKey,
  GarmentSchema,
  Issue,
  MeasurementRecord,
  Order,
  Tier,
} from '../domain/types';
import * as C from './commands';
import { orderHandler, pendingOrderHandler } from './orders';
import { prompts, type Lang, type Prompt } from './prompts';
import { choiceHandler, retrieveHandler } from './retrieve';

export type Phase =
  | 'IDLE'
  | 'LISTENING'
  | 'PARSING'
  | 'CLARIFY'
  | 'READBACK'
  | 'SAVED'
  | 'RETRIEVING';

/** A record being captured. Persisted after every successful parse. */
export interface Draft {
  id: string;
  customerName?: string;
  area?: string;
  garment?: GarmentKey;
  values: Record<string, number>;
  notes: string[];
  rawPhrases: Record<string, string>;
  createdAt: number;
  tier: Tier;
}

export interface OrderDraft {
  recordId: string;
  customerName: string;
  garment: string;
  quantity: number;
  trialDate?: number;
  deliveryDate?: number;
}

export interface SessionState {
  phase: Phase;
  lang: Lang;
  draft: Draft | null;
  /** the one clarification currently asked */
  pending: Issue | null;
  /** the next utterance is the customer's name */
  awaiting: 'name' | null;
  /** last spoken prompt, mirrored on screen */
  prompt: Prompt | null;
  lastHeard: string;
  /** field keys changed by the last utterance, for highlighting */
  changed: string[];
  /** last saved or read-out record: the target of a spoken order */
  lastRecord: MeasurementRecord | null;
  /** retrieval matched more than one customer */
  choices: MeasurementRecord[] | null;
  orderDraft: OrderDraft | null;
  /** an unfinished draft found at start, awaiting "continue?" */
  resume: Draft | null;
}

export interface Utterance {
  transcript: string;
  confidence: number;
  tier: Tier;
}

export interface Ctx {
  now: number;
  newId: () => string;
  /** saved records, any order */
  records: MeasurementRecord[];
}

export type Effect =
  | { type: 'say'; prompt: Prompt }
  | { type: 'persistDraft'; draft: Draft }
  | { type: 'clearDraft' }
  | { type: 'saveRecord'; record: MeasurementRecord }
  | { type: 'saveOrder'; order: Order }
  | { type: 'stopListening' };

export interface Step {
  state: SessionState;
  effects: Effect[];
}

export function initialState(lang: Lang = 'hi-IN'): SessionState {
  return {
    phase: 'IDLE',
    lang,
    draft: null,
    pending: null,
    awaiting: null,
    prompt: null,
    lastHeard: '',
    changed: [],
    lastRecord: null,
    choices: null,
    orderDraft: null,
    resume: null,
  };
}

export function schemaOf(d: Draft | null | undefined): GarmentSchema {
  return getSchema(d?.garment) ?? GENERIC_SCHEMA;
}

export function fieldSpec(key: string, garment?: string): FieldSpec | undefined {
  return (
    getSchema(garment)?.fields.find((f) => f.key === key) ??
    GENERIC_SCHEMA.fields.find((f) => f.key === key)
  );
}

/** The single tap. Offers to resume an unfinished draft if there is one. */
export function begin(prev: SessionState, partial: Draft | null): Step {
  const st: SessionState = {
    ...initialState(prev.lang),
    lastRecord: prev.lastRecord,
    phase: 'LISTENING',
  };
  let prompt: Prompt;
  if (partial && (partial.customerName || Object.keys(partial.values).length)) {
    st.resume = partial;
    prompt = prompts.resume(st.lang, partial.customerName ?? '—');
  } else {
    prompt = prompts.start(st.lang);
  }
  st.prompt = prompt;
  return { state: st, effects: [{ type: 'say', prompt }] };
}

/** Stop from the screen (the spoken "band karo" does the same). */
export function stop(prev: SessionState): Step {
  return {
    state: { ...prev, phase: 'IDLE', pending: null, awaiting: null, choices: null, orderDraft: null, resume: null },
    effects: [{ type: 'stopListening' }],
  };
}

export function setLang(prev: SessionState, lang: Lang): SessionState {
  return { ...prev, lang };
}

// ---------------------------------------------------------------------------

/** Internal mutable step. */
class Run {
  st: SessionState;
  fx: Effect[] = [];
  constructor(
    prev: SessionState,
    readonly u: Utterance,
    readonly ctx: Ctx,
  ) {
    this.st = { ...prev, lastHeard: u.transcript.trim(), changed: [] };
  }
  get lang(): Lang {
    return this.st.lang;
  }
  say(p: Prompt): void {
    this.st.prompt = p;
    this.fx.push({ type: 'say', prompt: p });
  }
  persist(): void {
    if (this.st.draft) this.fx.push({ type: 'persistDraft', draft: this.st.draft });
  }
  result(): Step {
    // A question stays on screen until it is answered; once the machine is
    // just listening again, an old prompt would be misleading.
    const spoke = this.fx.some((e) => e.type === 'say');
    if (!spoke && this.st.phase !== 'CLARIFY' && this.st.phase !== 'READBACK') this.st.prompt = null;
    return { state: this.st, effects: this.fx };
  }
  ensureDraft(): Draft {
    if (!this.st.draft) {
      this.st.draft = {
        id: this.ctx.newId(),
        values: {},
        notes: [],
        rawPhrases: {},
        createdAt: this.ctx.now,
        tier: this.u.tier,
      };
    }
    return this.st.draft;
  }
}

/** A command handler: returns true if it consumed the utterance. */
export type Handler = (run: Run, toks: Token[]) => boolean;
export type { Run };

// Checked in order before ordinary capture. (retrieve.ts / orders.ts import
// only types from this module, so there is no runtime cycle.)
const handlers: Handler[] = [
  pendingOrderHandler,
  choiceHandler,
  orderHandler,
  retrieveHandler,
];

export function handle(prev: SessionState, u: Utterance, ctx: Ctx): Step {
  const text = u.transcript.trim();
  if (!text || prev.phase === 'IDLE') return { state: prev, effects: [] };

  const run = new Run(prev, u, ctx);
  const toks = C.words(text);
  const st = run.st;

  if (C.isStop(toks)) {
    Object.assign(st, {
      phase: 'IDLE',
      pending: null,
      awaiting: null,
      choices: null,
      orderDraft: null,
      resume: null,
    });
    run.say(prompts.stopped(run.lang));
    run.fx.push({ type: 'stopListening' });
    return run.result();
  }

  // below the confidence bar nothing is written and no command is obeyed
  if (u.confidence < LOW_CONFIDENCE_THRESHOLD) {
    if (st.phase === 'LISTENING' || st.phase === 'CLARIFY') {
      st.phase = 'CLARIFY';
      st.pending = { kind: 'low_confidence', text };
    }
    run.say(prompts.lowConfidence(run.lang));
    return run.result();
  }

  if (st.resume) {
    if (C.isYes(toks)) {
      st.draft = st.resume;
      st.resume = null;
      run.say(prompts.opener(run.lang, st.draft.customerName, st.draft.garment));
    } else if (C.isNo(toks)) {
      st.resume = null;
      run.fx.push({ type: 'clearDraft' });
      run.say(prompts.start(run.lang));
    } else {
      // Not a yes or no: the tailor has moved on. Asking again would loop, so
      // keep the old draft only if they named that same customer, then
      // handle what they said as usual.
      const old = st.resume;
      st.resume = null;
      const first = old.customerName ? nameTokens(old.customerName)[0] : undefined;
      const sameName = !!first && toks.some((t) => nameSimilarity(t.orig, first) >= NAME_MATCH_THRESHOLD);
      if (sameName) {
        st.draft = old;
      } else {
        run.fx.push({ type: 'clearDraft' });
      }
      return proceed(run, toks, text);
    }
    return run.result();
  }

  return proceed(run, toks, text);
}

function proceed(run: Run, toks: Token[], text: string): Step {

  for (const h of handlers) if (h(run, toks)) return run.result();

  capture(run, text);
  return run.result();
}

// ---------------------------------------------------------------------------
// capture, clarify, readback, correction, save
// ---------------------------------------------------------------------------

function pickIssue(issues: Issue[]): Issue | null {
  const order: Issue['kind'][] = ['low_confidence', 'conflict', 'out_of_range', 'unheard'];
  for (const kind of order) {
    const i = issues.find((x) => x.kind === kind);
    if (i) return i;
  }
  return null;
}

function issuePrompt(run: Run, issue: Issue): Prompt {
  const g = run.st.draft?.garment;
  switch (issue.kind) {
    case 'unheard':
      return prompts.unheard(run.lang, fieldSpec(issue.field, g)!);
    case 'out_of_range':
      return prompts.outOfRange(run.lang, fieldSpec(issue.field, g)!, issue.value);
    case 'conflict':
      return prompts.conflict(run.lang, fieldSpec(issue.field, g)!, issue.values);
    default:
      return prompts.lowConfidence(run.lang);
  }
}

const pendingField = (i: Issue | null): string | undefined =>
  i && 'field' in i ? i.field : undefined;

const titleCase = (s: string) =>
  s
    .split(/\s+/)
    .map((w) => (/^[a-z]/i.test(w) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(' ');

function capture(run: Run, text: string): void {
  const st = run.st;
  const all = tokenize(text);
  const toks = all.filter((t) => !t.sep);
  const removed = new Set<Token>();
  const done = C.findPhrase(toks, C.DONE);
  if (done) toks.slice(done[0], done[0] + done[1]).forEach((t) => removed.add(t));
  const rest = () => all.filter((t) => !removed.has(t));
  const restText = () =>
    rest()
      .map((t) => t.orig)
      .join(' ');
  const restWords = () => rest().filter((t) => !t.sep);

  // ---- READBACK answers -----------------------------------------------------
  if (st.phase === 'READBACK') {
    if (C.isYes(toks) || (done && restWords().length === 0)) return save(run);
    if (C.isNo(toks)) {
      st.phase = 'LISTENING';
      run.say(prompts.whatToChange(run.lang));
      return;
    }
  }
  // a stray "haan"/"nahi" while listening changes nothing
  if (C.isYes(toks) || C.isNo(toks)) return;

  // ---- a note on its own (agent form: "note sleeve till elbow") -------------
  const noteCmd = /^note\s+(.+)$/i.exec(restText().trim());
  if (noteCmd) {
    run.ensureDraft().notes.push(noteCmd[1]!.trim());
    run.persist();
    return;
  }

  // ---- the customer's name on its own ---------------------------------------
  // Asked for ("Hesaru heli"), or the first thing said before any garment or
  // measurement ("Lakshmi akka"), or the agent's form "customer Lakshmi Akka".
  const customerCmd = /^customer\s+(.+)$/i.exec(restText().trim());
  if (customerCmd || restWords().length) {
    const probe = customerCmd ? null : parseUtterance(restText(), schemaOf(st.draft), 1);
    const justWords =
      !!probe &&
      !probe.garment &&
      !Object.keys(probe.values).length &&
      !probe.issues.some((i) => i.kind !== 'unknown_term') &&
      !restWords().some((t) => /^\d/.test(t.norm)) &&
      restWords().some((t) => !isFillerWord(t));
    const atStart = !st.draft?.customerName && !st.draft?.garment && !Object.keys(st.draft?.values ?? {}).length;
    if (customerCmd || (justWords && (st.awaiting === 'name' || (atStart && restWords().length <= 4)))) {
      const name = customerCmd
        ? titleCase(customerCmd[1]!.trim())
        : titleCase(
            restWords()
              .filter((t, i, all) => !(i === all.length - 1 && /^(ka|ki|ke|avara)$/.test(t.norm)))
              .map((t) => t.orig)
              .join(' '),
          );
      const d = run.ensureDraft();
      d.customerName = name;
      st.awaiting = null;
      st.phase = 'LISTENING';
      run.persist();
      if (!d.garment) return run.say(prompts.askGarmentFor(run.lang, name));
      if (Object.keys(d.values).length) return readback(run);
      return run.say(prompts.opener(run.lang, name, d.garment));
    }
  }

  // ---- correction: "kamar galat, battees" / "sonta tappu, moovatteradu" ----
  if (C.has(toks, C.WRONG) && st.draft) {
    restWords()
      .filter((t) => C.WRONG.has(t.norm))
      .forEach((t) => removed.add(t));
    const cleaned = restWords()
      .map((t) => t.orig)
      .join(' ');
    const d = st.draft;
    const r = parseUtterance(cleaned, schemaOf(d), run.u.confidence, {});
    const keys = Object.keys(r.values);
    if (keys.length) {
      for (const k of keys) {
        d.values[k] = r.values[k]!;
        d.rawPhrases[k] = r.rawPhrases[k]!;
        st.changed.push(k);
      }
      st.pending = null;
      st.phase = st.phase === 'READBACK' ? 'READBACK' : 'LISTENING';
      run.persist();
      const k = keys[0]!;
      run.say(
        keys.length === 1
          ? prompts.patched(run.lang, fieldSpec(k, d.garment)!, d.values[k]!)
          : prompts.readback(run.lang, d.garment ?? 'blouse', r.values),
      );
      return;
    }
    const issue = pickIssue(r.issues);
    if (issue) {
      st.pending = issue;
      st.phase = 'CLARIFY';
      run.say(issuePrompt(run, issue));
      return;
    }
  }

  // ---- clear: "gala hata do" / "kuttige tegedu haaku" ------------------------
  const clear = C.findPhrase(toks, C.CLEAR);
  if (clear && st.draft) {
    toks.slice(clear[0], clear[0] + clear[1]).forEach((t) => removed.add(t));
    const d = st.draft;
    const r = parseUtterance(restText(), schemaOf(d), 1, {});
    const fields = r.issues.flatMap((i) => (i.kind === 'unheard' ? [i.field] : []));
    if (fields.length) {
      for (const k of fields) {
        delete d.values[k];
        delete d.rawPhrases[k];
        st.changed.push(k);
      }
      run.persist();
      run.say(prompts.cleared(run.lang, fieldSpec(fields[0]!, d.garment)!));
      return;
    }
  }

  // ---- a bare number answering the pending question -------------------------
  const pf = pendingField(st.pending);
  const words = restWords();
  if (pf && st.draft && words.length) {
    const q = readQuantity(words, 0);
    if (q && q.consumed === words.length) {
      const spec = fieldSpec(pf, st.draft.garment)!;
      const value = q.value;
      if (value < spec.min || value > spec.max) {
        st.pending = { kind: 'out_of_range', field: pf, value };
        run.say(prompts.outOfRange(run.lang, spec, value));
        return;
      }
      st.draft.values[pf] = value;
      st.draft.rawPhrases[pf] = q.raw;
      st.changed.push(pf);
      st.pending = null;
      st.phase = 'LISTENING';
      run.persist();
      if (done) readback(run);
      return;
    }
  }

  // ---- ordinary measurement speech ------------------------------------------
  const hadDraft = !!st.draft;
  const d = run.ensureDraft();
  const existing = { ...d.values };
  if (pf) delete existing[pf];
  const r = parseUtterance(restText(), schemaOf(d), run.u.confidence, existing);
  const filled = Object.keys(d.values).length > 0;

  let opened = false;
  if (r.garment && r.garment !== d.garment) {
    if (d.garment && filled) {
      run.say(prompts.finishFirst(run.lang, d.customerName ?? d.garment));
      return;
    }
    d.garment = r.garment as GarmentKey;
    opened = true;
  }
  if (r.customerName && normalizeWord(r.customerName) !== normalizeWord(d.customerName ?? '')) {
    if (d.customerName && filled) {
      run.say(prompts.finishFirst(run.lang, d.customerName));
      return;
    }
    d.customerName = r.customerName;
    opened = true;
  }

  const keys = Object.keys(r.values);
  for (const k of keys) {
    d.values[k] = r.values[k]!;
    d.rawPhrases[k] = r.rawPhrases[k]!;
    st.changed.push(k);
  }
  d.notes.push(...r.notes);

  const issue = pickIssue(r.issues);
  const anything = opened || keys.length > 0 || r.notes.length > 0;
  if (!anything && !issue && !done) {
    // noise ("um", a cough): change nothing, keep any open question
    if (!hadDraft) st.draft = null;
    return;
  }

  if (issue) {
    st.pending = issue;
    st.phase = 'CLARIFY';
    run.say(issuePrompt(run, issue));
  } else {
    st.pending = null;
    st.phase = 'LISTENING';
    if (done) readback(run);
    else if (opened && keys.length === 0) {
      if (d.garment && !d.customerName) {
        st.awaiting = 'name';
        run.say(prompts.askNameFor(run.lang, d.garment));
      } else if (d.customerName && !d.garment) {
        run.say(prompts.askGarmentFor(run.lang, d.customerName));
      } else {
        run.say(prompts.opener(run.lang, d.customerName, d.garment));
      }
    }
  }
  if (anything) run.persist();
}

function readback(run: Run): void {
  const st = run.st;
  const d = st.draft;
  if (!d?.garment) {
    st.phase = 'LISTENING';
    run.say(d ? prompts.askGarment(run.lang) : prompts.start(run.lang));
    return;
  }
  if (!d.customerName) {
    st.phase = 'LISTENING';
    st.awaiting = 'name';
    run.say(prompts.askName(run.lang));
    return;
  }
  const missing = schemaOf(d).fields.filter((f) => f.required && d.values[f.key] === undefined);
  if (missing.length) {
    st.phase = 'LISTENING';
    run.say(prompts.missing(run.lang, missing));
    return;
  }
  st.phase = 'READBACK';
  const empty = schemaOf(d).fields.filter((f) => !f.required && d.values[f.key] === undefined);
  run.say(prompts.readback(run.lang, d.garment, d.values, empty));
}

function save(run: Run): void {
  const st = run.st;
  const d = st.draft!;
  const record: MeasurementRecord = {
    id: d.id,
    customerName: d.customerName!,
    garment: d.garment!,
    values: { ...d.values },
    notes: [...d.notes],
    rawPhrases: { ...d.rawPhrases },
    createdAt: run.ctx.now,
    tier: d.tier,
  };
  if (d.area) record.area = d.area;
  run.fx.push({ type: 'saveRecord', record }, { type: 'clearDraft' });
  st.lastRecord = record;
  st.draft = null;
  st.pending = null;
  st.phase = 'SAVED';
  run.say(prompts.saved(run.lang));
}
