/**
 * The Jarvis loop: what was heard → Groq (server) → tool calls run here →
 * results back → … → a final reply. At most MAX_STEPS model calls per turn.
 *
 * Memory: the conversation of the last few turns is kept (user lines, tool
 * calls and results, replies), so "aa customer" or "same as before" work.
 */
import type { Lang, Prompt } from '../state/prompts';
import { runTool, type ToolEnv } from './tools';

export interface ChatMessage {
  role: 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>;
  tool_call_id?: string;
}

export interface JarvisTurn {
  reply: Prompt | null;
  /** tool calls this turn, for the screen ("Artha") */
  actions: string[];
  /** true if the sheet engine spoke during the turn */
  engineSpoke: boolean;
}

const MAX_STEPS = 5;
const KEEP_TURNS = 3;

async function step(messages: ChatMessage[], lang: Lang): Promise<ChatMessage> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 25_000);
  try {
    const r = await fetch('/api/jarvis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, lang }),
      signal: ctl.signal,
    });
    if (!r.ok) throw new Error(`jarvis ${r.status}`);
    return ((await r.json()) as { message: ChatMessage }).message;
  } finally {
    clearTimeout(t);
  }
}

/** {"text","speech"} | {} | plain text → a prompt or silence. */
export function parseReply(content: string): Prompt | null {
  const c = content.trim();
  if (!c) return null;
  const m = /\{[\s\S]*\}/.exec(c);
  if (m) {
    try {
      const j = JSON.parse(m[0]) as { text?: unknown; speech?: unknown };
      const text = typeof j.text === 'string' ? j.text.trim() : '';
      if (!text) return null;
      return { text, speech: typeof j.speech === 'string' && j.speech.trim() ? j.speech.trim() : text };
    } catch {
      /* not JSON after all */
    }
  }
  // "text: ... speech: ..." (or with quotes) instead of JSON
  const kv = /\btext"?\s*[:=]\s*"?([\s\S]*?)"?\s*[,;\n]?\s*"?\bspeech"?\s*[:=]\s*"?([\s\S]*?)"?\s*\}?\s*$/i.exec(c);
  if (kv && kv[1]!.trim()) return { text: kv[1]!.trim(), speech: kv[2]!.trim() || kv[1]!.trim() };
  const only = /^\s*"?text"?\s*[:=]\s*"?([\s\S]*?)"?\s*$/i.exec(c);
  if (only && only[1]!.trim()) return { text: only[1]!.trim(), speech: only[1]!.trim() };
  return { text: c, speech: c };
}

export class Jarvis {
  private history: ChatMessage[][] = [];

  reset(): void {
    this.history = [];
  }

  async turn(heard: string, lang: Lang, situation: unknown, env: ToolEnv, spoke: () => boolean): Promise<JarvisTurn> {
    const today = new Date(env.now());
    const turn: ChatMessage[] = [
      {
        role: 'user',
        content: JSON.stringify({ heard, today: today.toDateString(), situation }),
      },
    ];
    const actions: string[] = [];
    let reply: Prompt | null = null;
    for (let i = 0; i < MAX_STEPS; i++) {
      let msg: ChatMessage;
      try {
        msg = await step([...this.history.flat(), ...turn], lang);
      } catch (e) {
        // Tools already ran this turn: end it quietly. Falling back now would
        // run the same words a second time (a second order, say).
        if (actions.length) break;
        throw e;
      }
      turn.push(msg);
      if (!msg.tool_calls?.length) {
        reply = parseReply(msg.content);
        break;
      }
      let ended = false;
      for (const call of msg.tool_calls) {
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>;
        } catch {
          /* leave empty; the tool reports what is missing */
        }
        // speaking is a tool too, so a reply can never leak its own format
        if (call.function.name === 'say' || call.function.name === 'stay_quiet') {
          const text = typeof args.text === 'string' ? args.text.trim() : '';
          const speech = typeof args.speech === 'string' ? args.speech.trim() : '';
          if (call.function.name === 'say' && text) reply = { text, speech: speech || text };
          turn.push({ role: 'tool', tool_call_id: call.id, content: '{"ok":true}' });
          ended = true;
          continue;
        }
        actions.push(`${call.function.name}(${JSON.stringify(args)})`);
        let result: unknown;
        try {
          result = await runTool(call.function.name, args, env);
        } catch (e) {
          result = { error: String(e) };
        }
        turn.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) });
      }
      if (ended) break;
    }
    this.history = [...this.history, turn].slice(-KEEP_TURNS);
    return { reply, actions, engineSpoke: spoke() };
  }
}
