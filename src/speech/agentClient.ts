/**
 * The AI agent (Sarvam LLM, server-side) rewrites a messy transcript into one
 * line of Gaj's command language. This module calls it and, crucially, checks
 * its work: every number in the rewritten line must have been spoken in the
 * original transcript. An agent can fix a misheard word; it can never supply a
 * measurement nobody said.
 */
import { CM_PER_INCH, readQuantity, tokenize } from '../domain/numbers';
import type { Lang } from '../state/prompts';

export interface AgentContext {
  phase: string;
  garment?: string;
  customer?: string;
  asked?: string;
  filled?: string[];
}

export interface AgentResult {
  canonical: string;
  unclear: boolean;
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
