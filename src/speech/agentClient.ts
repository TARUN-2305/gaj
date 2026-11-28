/**
 * The AI agent (Sarvam LLM, server-side) rewrites a messy transcript into one
 * line of Gaj's command language. This module calls it and, crucially, checks
 * its work: every number in the rewritten line must have been spoken in the
 * original transcript. An agent can fix a misheard word; it can never supply a
 * measurement nobody said.
 */
import { CM_PER_INCH, readQuantity, tokenize } from '../domain/numbers';
import type { Lang } from '../state/prompts';

/** What the thinker sees about the session. */
export interface AgentContext {
  phase: string;
  garment?: string;
  customer?: string;
  asked?: string;
  filled?: Record<string, number>;
  missing_required?: string[];
  empty_optional?: string[];
  /** every field this garment has; nothing else exists */
  fields?: string[];
  recent?: Array<{ heard: string; said: string }>;
  labels?: Record<string, string>;
}

export interface AgentResult {
  /** a line in Gaj's command language, or "" */
  commands: string;
  unclear: boolean;
  /** what the thinker would like Gaj to say, if anything (before filtering) */
  reply: { text: string; speech: string } | null;
  engine: string;
  ms: number;
}

/** null = agent unavailable (no key, error, timeout): use the transcript as is. */
export async function callAgent(transcript: string, lang: Lang, context: AgentContext): Promise<AgentResult | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 12_000);
  try {
    const r = await fetch('/api/agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript, lang, context }),
      signal: ctl.signal,
    });
    return r.ok ? ((await r.json()) as AgentResult) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

const round = (n: number) => Math.round(n * 100) / 100;

/** Every quantity readable anywhere in what was actually heard. */
export function numbersSpoken(raw: string): Set<number> {
  const toks = tokenize(raw).filter((t) => !t.sep);
  const out = new Set<number>();
  // left to right, consuming each quantity whole, exactly like the parser:
  // "sawa chhattis" is 36.25 only, so an agent cannot quietly drop the fraction
  for (let i = 0; i < toks.length; ) {
    const q = readQuantity(toks, i);
    if (!q) {
      i++;
      continue;
    }
    out.add(round(q.value));
    out.add(round(q.value / CM_PER_INCH)); // spoken in centimetres
    i += q.consumed;
  }
  return out;
}

/** Numbers in the agent's line that nobody said. Empty = safe to run. */
export function unspokenNumbers(canonical: string, raw: string): number[] {
  const said = numbersSpoken(raw);
  return [...canonical.matchAll(/\d+(?:\.\d+)?/g)].map((m) => round(Number(m[0]))).filter((n) => !said.has(n));
}

// ---------------------------------------------------------------------------
// The filter for replies. The thinker may phrase things freely, but a reply is
// only spoken if it is short, quotes no number that is not on the sheet or was
// not just spoken, and does not claim an outcome only the state machine can
// produce (saving, an order placed).
// ---------------------------------------------------------------------------

const CLAIMS = /\b(saved?|saving|stored|recorded|order (?:placed|saved|confirmed))\b|ಸೇವ್|ಉಳಿಸಿ|सेव|सहेज/i;

export interface ReplyCheck {
  ok: boolean;
  reason?: string;
}

export function checkReply(
  reply: { text: string; speech: string } | null,
  opts: { filled: Record<string, number>; transcript: string; phase: string; lang?: Lang },
): ReplyCheck {
  if (!reply || !reply.text.trim()) return { ok: false, reason: 'empty' };
  if (reply.text.length > 160 || reply.speech.length > 220) return { ok: false, reason: 'too long' };
  const allowed = new Set<number>([...Object.values(opts.filled).map(round), ...numbersSpoken(opts.transcript)]);
  for (const part of [reply.text, reply.speech]) {
    for (const m of part.matchAll(/\d+(?:\.\d+)?/g)) {
      if (!allowed.has(round(Number(m[0])))) return { ok: false, reason: `number ${m[0]} is not on the sheet` };
    }
  }
  // the reply must be in the session's language: no Kannada script in a Hindi reply and vice versa
  const wrongScript = opts.lang === 'hi-IN' ? /[\u0C80-\u0CFF]/ : opts.lang === 'kn-IN' ? /[\u0900-\u097F]/ : /[\u0900-\u097F\u0C80-\u0CFF]/;
  if (opts.lang && (wrongScript.test(reply.text) || wrongScript.test(reply.speech))) return { ok: false, reason: 'wrong script' };
  if (opts.phase !== 'SAVED' && (CLAIMS.test(reply.text) || CLAIMS.test(reply.speech))) {
    return { ok: false, reason: 'claims an outcome' };
  }
  return { ok: true };
}
