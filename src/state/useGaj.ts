/**
 * The app controller: owns the session state and wires every input tier into
 * the one state machine, then executes its effects (speak, persist, save).
 *
 * Listening, best first:
 *   speech service (Sarvam if a key is set, else open-source Whisper on this
 *   server) → browser Web Speech → typed box. Demo lines go straight in.
 * Speaking, best first:
 *   speech service (Sarvam Bulbul, else open-source Piper) → browser voice →
 *   text on screen + beep.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MeasurementRecord, Memo, Order, Tier } from '../domain/types';
import { Jarvis } from '../agent/jarvis';
import { sheetView, type ToolEnv } from '../agent/tools';
import { getSchema } from '../domain/schemas';
import { callAgent } from '../speech/agentClient';
import { MicCapture } from '../speech/capture';
import { enableOnDevice, Recognizer, requestMic, speechApi, type RecFailure } from '../speech/recognizer';
import { fetchHealth, playAudio, serverAsr, serverTts, stopAudio, type Health } from '../speech/serverSpeech';
import { cancelSpeech, onSpeakerStatus, reportServerVoice, speak, type SpeakerStatus } from '../speech/speaker';
import * as store from './db';
import { fieldLabel, prompts, type Lang, type Prompt } from './prompts';
import { endsWithDone } from './commands';
import { begin, handle, initialState, stop, type Effect, type SessionState, type Utterance } from './session';

const LANG_KEY = 'gaj.lang';

function loadLang(): Lang {
  try {
    const v = localStorage.getItem(LANG_KEY);
    if (v === 'hi-IN' || v === 'kn-IN' || v === 'en-IN') return v;
  } catch {
    /* private mode */
  }
  return 'kn-IN'; // Kanglish first: the shops this is built for are in Karnataka
}

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export type InputEngine = 'server' | 'browser' | 'typed';

export interface MicInfo {
  /** what the next utterance will come from */
  tier: Tier;
  engine: InputEngine;
  /** e.g. "Whisper tiny · Kannada (open source, this server)" */
  label: string;
  listening: boolean;
  /** live input level 0..~0.3 while the server path listens */
  level: number;
  failure?: RecFailure;
  onDevice: boolean;
  onDeviceMessage?: string;
  apiPresent: boolean;
}

const LANG_NAME: Record<Lang, string> = { 'kn-IN': 'Kannada', 'hi-IN': 'Hindi', 'en-IN': 'English' };

function asrLabel(h: Health | null, lang: Lang): string | null {
  const s = h?.asr?.[lang];
  if (!s || s.engine === 'none') return null;
  return s.engine === 'sarvam' ? 'Sarvam saaras · cloud' : `${s.local.name ?? 'Whisper'} · open source, this server`;
}

function ttsLabel(h: Health | null, lang: Lang, engine?: string): string {
  if (engine === 'sarvam' || h?.tts?.[lang]?.engine === 'sarvam') return 'Sarvam Bulbul · cloud';
  return `${h?.tts?.[lang]?.local.name ?? 'Piper'} · open source`;
}

/** "Kannada speech model 42%" while the server is still fetching it. */
export function downloadNote(h: Health | null, lang: Lang): string | null {
  if (!h) return null;
  const parts: string[] = [];
  for (const kind of ['asr', 'tts'] as const) {
    const s = h[kind]?.[lang];
    if (s && s.engine === 'none' && s.local.state !== 'ready') {
      const what = kind === 'asr' ? 'listening model' : 'voice';
      parts.push(
        s.local.state === 'error'
          ? `${LANG_NAME[lang]} ${what} failed to download`
          : `${LANG_NAME[lang]} ${what} downloading ${Math.round(s.local.progress * 100)}%`,
      );
    }
  }
  return parts.length ? parts.join(' · ') : null;
}

export function useGaj() {
  const [lang, setLangState] = useState<Lang>(loadLang);
  const [session, setSession] = useState<SessionState>(() => initialState(lang));
  const sessionRef = useRef(session);
  /** the machine's phase, unaffected by the transient on-screen PARSING */
  const phaseBeforeParsing = useRef(session.phase);
  const [records, setRecords] = useState<MeasurementRecord[]>([]);
  const recordsRef = useRef<MeasurementRecord[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const ordersRef = useRef<Order[]>([]);
  const [memos, setMemos] = useState<Memo[]>([]);
  const memosRef = useRef<Memo[]>([]);
  const jarvis = useRef(new Jarvis());
  /** while Jarvis runs a turn, everything the sheet engine says is collected here */
  const saidSink = useRef<string[] | null>(null);
  const [interim, setInterim] = useState('');
  /** raw recogniser text, and the agent's reading of it */
  const [heard, setHeard] = useState('');
  const [understood, setUnderstood] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const [typedOpen, setTypedOpen] = useState(false);
  const [speaker, setSpeaker] = useState<SpeakerStatus>({ ttsUnavailable: false, fallback: false });
  const [health, setHealth] = useState<Health | null>(null);
  const healthRef = useRef<Health | null>(null);
  const [mic, setMic] = useState<MicInfo>({
    tier: speechApi() ? 1 : 3,
    engine: speechApi() ? 'browser' : 'typed',
    label: speechApi() ? 'Browser speech' : 'Typed input',
    listening: false,
    level: 0,
    onDevice: false,
    apiPresent: !!speechApi(),
  });
  const recRef = useRef<Recognizer>(new Recognizer());
  const capRef = useRef<MicCapture>(new MicCapture());
  const chain = useRef<Promise<void>>(Promise.resolve());
  const asrChain = useRef<Promise<void>>(Promise.resolve());
  /** did the state machine speak for the last utterance? */
  const lastSpoke = useRef(false);
  const turns = useRef<Array<{ heard: string; said: string }>>([]);

  const commit = useCallback((s: SessionState) => {
    sessionRef.current = s;
    setSession(s);
  }, []);

  const reload = useCallback(async () => {
    const [r, o, m] = await Promise.all([store.allRecords(), store.allOrders(), store.allMemos()]);
    recordsRef.current = r;
    setRecords(r);
    ordersRef.current = o;
    setOrders(o);
    memosRef.current = m;
    setMemos(m);
  }, []);

  const refreshHealth = useCallback(async () => {
    const h = await fetchHealth();
    healthRef.current = h;
    setHealth(h);
    return h;
  }, []);

  useEffect(() => {
    void store.ensureSeeded().then(reload);
    const off = onSpeakerStatus(setSpeaker);
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const h = await refreshHealth();
      const busy = h && (['asr', 'tts'] as const).some((k) => Object.values(h[k]).some((s) => s.local.state === 'downloading' || s.local.state === 'pending'));
      timer = setTimeout(poll, busy ? 3000 : 15000);
    };
    void poll();
    return () => {
      off();
      clearTimeout(timer);
    };
  }, [reload, refreshHealth]);

  // a backgrounded tab kills browser recognition; pick it up again on return
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible' && recRef.current.running) recRef.current.restart();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const say = useCallback(async (p: Prompt) => {
    const rec = recRef.current;
    const cap = capRef.current;
    const lang = sessionRef.current.lang;
    rec.suspend();
    cap.pause();
    setSpeaking(true);
    try {
      const h = healthRef.current;
      let spoken = false;
      if (h?.tts?.[lang] && h.tts[lang].engine !== 'none') {
        try {
          const { audio, engine } = await serverTts(p, lang);
          reportServerVoice(ttsLabel(h, lang, engine));
          await playAudio(audio);
          spoken = true;
        } catch {
          /* fall back to the browser voice */
        }
      }
      if (!spoken) await speak(p, lang);
    } finally {
      setSpeaking(false);
      // a short tail so the end of our own voice isn't heard as speech
      setTimeout(() => cap.resume(), 250);
      rec.resume();
    }
  }, []);

  const stopListening = useCallback(() => {
    recRef.current.stop();
    capRef.current.stop();
    setMic((m) => ({ ...m, listening: false, level: 0 }));
    setInterim('');
  }, []);

  const runEffects = useCallback(
    async (effects: Effect[]) => {
      let dirty = false;
      for (const e of effects) {
        switch (e.type) {
          case 'say':
            await say(e.prompt);
            break;
          case 'persistDraft':
            await store.putDraft(e.draft);
            break;
          case 'clearDraft':
            await store.clearDraft();
            break;
          case 'saveRecord':
            await store.saveRecord(e.record);
            dirty = true;
            break;
          case 'saveOrder':
            await store.saveOrder(e.order);
            dirty = true;
            break;
          case 'stopListening':
            stopListening();
            break;
        }
      }
      if (dirty) await reload();
    },
    [reload, say, stopListening],
  );

  const enqueue = useCallback((job: () => Promise<void>) => {
    chain.current = chain.current.then(job).catch((err) => console.error(err));
    return chain.current;
  }, []);

  /** Every tier ends up here. */
  const submit = useCallback(
    (u: Utterance) =>
      enqueue(async () => {
        const real = phaseBeforeParsing.current;
        if (real === 'IDLE') return;
        // PARSING is shown on screen while the utterance is processed
        commit({ ...sessionRef.current, phase: 'PARSING', lastHeard: u.transcript });
        const step = handle({ ...sessionRef.current, phase: real }, u, {
          now: Date.now(),
          newId,
          records: recordsRef.current,
        });
        phaseBeforeParsing.current = step.state.phase;
        commit(step.state);
        setMic((m) => ({ ...m, tier: u.tier }));
        lastSpoke.current = step.effects.some((e) => e.type === 'say');
        for (const e of step.effects) if (e.type === 'say') saidSink.current?.push(e.prompt.text);
        await runEffects(step.effects);
      }),
    [commit, enqueue, runEffects],
  );

  /** Speak a reply the filter has approved, and show it as the current prompt. */
  const speakReply = useCallback(
    (p: Prompt) =>
      enqueue(async () => {
        commit({ ...sessionRef.current, prompt: p });
        await say(p);
      }),
    [commit, enqueue, say],
  );

  /**
   * Thinker + filter + executor.
   * The thinker (Sarvam LLM, server-side) reads the situation and what was
   * heard, and returns commands and possibly a reply. Both are used as is (no
   * filter). The executor (state machine) runs the commands and still owns
   * range questions, read-back and saving; the thinker's reply is spoken
   * whenever the state machine has nothing to say.
   */
  /**
   * Jarvis (Groq, tool calling). Returns false if it is unavailable or failed,
   * so the caller falls back to the Sarvam thinker or the plain parser.
   */
  const runJarvis = useCallback(
    async (u: Utterance): Promise<boolean> => {
      // health read while the speech service was restarting: look again before giving up on the agent
      const h = healthRef.current?.jarvis ? healthRef.current : await refreshHealth();
      if (!h?.jarvis || h.jarvis.engine === 'none') return false;
      const s = sessionRef.current;
      const said: string[] = [];
      // the question this turn may answer: only one the tailor had already heard
      let canAnswer = phaseBeforeParsing.current === 'READBACK' || phaseBeforeParsing.current === 'CLARIFY' || !!s.resume || !!s.orderDraft || !!s.choices;
      const env: ToolEnv = {
        exec: async (line) => {
          // A yes/no can only answer a question Gaj asked before this turn
          // began, and only once. Otherwise the agent could read back and
          // confirm its own read-back, saving a sheet the tailor never heard.
          if (line === 'yes' || line === 'no') {
            if (!canAnswer) return ['(not run: the tailor has not heard a question yet; wait for their answer)'];
            canAnswer = false;
          }
          const before = said.length;
          await submit({ transcript: line, confidence: Math.max(u.confidence, 0.9), tier: u.tier });
          return said.slice(before);
        },
        useRecord: (r) => commit({ ...sessionRef.current, lastRecord: r }),
        sayRecord: (r) => prompts.recordSet(sessionRef.current.lang, r.customerName, r.garment, r.values),
        sheet: () => sheetView(phaseBeforeParsing.current, sessionRef.current.draft ?? undefined),
        records: () => recordsRef.current,
        orders: () => ordersRef.current,
        memos: () => memosRef.current,
        saveMemo: async (m) => {
          await store.saveMemo(m);
          await reload();
        },
        now: () => Date.now(),
        newId,
      };
      const schema = getSchema(s.draft?.garment);
      const situation = {
        sheet: env.sheet(),
        gaj_last_said: s.prompt?.text ?? null,
        // the field words to use when speaking, in this session's language
        labels: Object.fromEntries((schema?.fields ?? []).map((f) => [f.key, `${fieldLabel(f, s.lang)} / ${s.lang === 'kn-IN' ? f.labelKn : s.lang === 'hi-IN' ? f.labelHi : f.labelEn}`])),
        open_memos: memosRef.current.filter((m) => !m.done).length,
      };
      setInterim('…');
      saidSink.current = said;
      try {
        const t = await jarvis.current.turn(u.transcript, s.lang, situation, env, () => said.length > 0);
        // "… aaytu" at the end of a measuring phrase: make sure the sheet gets its done
        if (endsWithDone(u.transcript) && phaseBeforeParsing.current === 'LISTENING' && sessionRef.current.draft && !t.actions.some((a) => a.includes('"control":"done"'))) {
          t.actions.push('update_sheet {"control":"done"}');
          await env.exec('done');
          t.engineSpoke = said.length > 0;
        }
        setUnderstood(t.actions.map((a) => a.replace(/^(\w+)\((.*)\)$/, '$1 $2')).join(' · '));
        // the sheet engine's words (range question, read-back, saved) are exact; don't talk over them
        if (t.reply && !t.engineSpoke) await speakReply(t.reply);
        return true;
      } catch (e) {
        console.warn('Jarvis failed, falling back', e);
        return said.length > 0; // it already acted; don't run the utterance twice
      } finally {
        saidSink.current = null;
        setInterim('');
      }
    },
    [commit, refreshHealth, reload, submit, speakReply],
  );

  const understandAndSubmit = useCallback(
    async (u: Utterance) => {
      setHeard(u.transcript);
      if (await runJarvis(u)) return;
      const h = healthRef.current;
      if (!h?.agent || h.agent.engine === 'none') {
        setUnderstood('');
        await submit(u);
        return;
      }
      const s = sessionRef.current;
      const schema = getSchema(s.draft?.garment);
      const values = s.draft?.values ?? {};
      setInterim('…');
      const r = await callAgent(u.transcript, s.lang, {
        phase: phaseBeforeParsing.current,
        garment: s.draft?.garment,
        customer: s.draft?.customerName,
        asked: s.prompt?.text,
        filled: values,
        missing_required: schema?.fields.filter((f) => f.required && values[f.key] === undefined).map((f) => f.key),
        empty_optional: schema?.fields.filter((f) => !f.required && values[f.key] === undefined).map((f) => f.key),
        fields: schema?.fields.map((f) => f.key),
        recent: turns.current.slice(-4),
        // the field words to use when speaking, in this session's language
        labels: Object.fromEntries((schema?.fields ?? []).map((f) => [f.key, `${fieldLabel(f, s.lang)} / ${s.lang === 'kn-IN' ? f.labelKn : s.lang === 'hi-IN' ? f.labelHi : f.labelEn}`])),
      });
      setInterim('');
      const remember = () => {
        turns.current = [...turns.current, { heard: u.transcript, said: sessionRef.current.prompt?.text ?? '' }].slice(-6);
      };
      if (!r) {
        setUnderstood('');
        await submit(u); // thinker unreachable: rule-based parser on the raw text
        remember();
        return;
      }
      // no filter: whatever the thinker wants to say is spoken
      const reply = r.reply && r.reply.text.trim() ? r.reply : null;

      if (r.unclear || !r.commands) {
        setUnderstood('');
        if (reply) await speakReply(reply); // the thinker answers or asks for the missing part
        else if (r.unclear) await submit({ ...u, confidence: Math.min(u.confidence, 0.5) }); // "say that again"
        remember();
        return;
      }
      // "customer Geeta Akka, blouse" mixes two forms; the plain one is "Geeta Akka, blouse"
      let commands = r.commands.replace(/^customer\s+([^,]+),\s*(?=\S)/i, '$1, ');
      // "armhole 14.5, done": the values first, then the done on its own
      const tail = /,\s*(done|yes|no|stop)\s*$/i.exec(commands);
      if (tail && tail.index > 0) commands = commands.slice(0, tail.index);
      setUnderstood(tail ? `${commands} → ${tail[1]}` : commands);
      lastSpoke.current = false;
      await submit({ ...u, transcript: commands, confidence: Math.max(u.confidence, 0.9) });
      if (tail && tail.index > 0) {
        lastSpoke.current = false;
        await submit({ ...u, transcript: tail[1]!, confidence: Math.max(u.confidence, 0.9) });
      }
      if (!lastSpoke.current && reply) await speakReply(reply);
      remember();
    },
    [runJarvis, submit, speakReply],
  );

  const onFailure = useCallback((kind: RecFailure, detail?: string) => {
    if (kind === 'language-not-supported' && detail === 'on-device') {
      setMic((m) => ({ ...m, onDevice: false, tier: 1, onDeviceMessage: 'On-device speech is not supported for this language. Using cloud speech.' }));
      return;
    }
    setTypedOpen(true); // Tier 3
    setMic((m) => ({ ...m, listening: false, failure: kind, tier: 3, engine: 'typed', label: 'Typed input' }));
  }, []);

  const startBrowserRecognition = useCallback(async () => {
    if (!speechApi()) {
      onFailure('no-api');
      return;
    }
    const perm = await requestMic();
    if (perm !== 'ok') {
      onFailure(perm === 'denied' ? 'not-allowed' : 'audio-capture');
      return;
    }
    const rec = recRef.current;
    rec.start({
      lang: sessionRef.current.lang,
      onEvent: (e) => {
        if (!e.isFinal) {
          setInterim(e.transcript);
          return;
        }
        setInterim('');
        void understandAndSubmit({ transcript: e.transcript, confidence: e.confidence, tier: e.tier });
      },
      onFailure,
      onListening: (listening) => setMic((m) => ({ ...m, listening })),
    });
    setMic((m) => ({
      ...m,
      failure: undefined,
      engine: 'browser',
      label: rec.processLocally ? 'Browser speech · on-device' : 'Browser speech · cloud',
      tier: rec.processLocally ? 2 : 1,
    }));
  }, [onFailure, understandAndSubmit]);

  /** Server path: our own mic capture → speech service. Falls back on any failure. */
  const startServerCapture = useCallback(async (): Promise<boolean> => {
    const cap = capRef.current;
    const res = await cap.start({
      onSpeechStart: () => setInterim('…'),
      onLevel: (level) => setMic((m) => (Math.abs(m.level - level) > 0.004 ? { ...m, level } : m)),
      onUtterance: (wav) => {
        asrChain.current = asrChain.current.then(async () => {
          const lang = sessionRef.current.lang;
          try {
            const r = await serverAsr(wav, lang);
            setInterim('');
            if (r.transcript) {
              void understandAndSubmit({ transcript: r.transcript, confidence: r.confidence, tier: r.engine === 'sarvam' ? 1 : 2 });
            }
          } catch {
            // service gone or model not ready: switch to browser speech mid-session
            setInterim('');
            cap.stop();
            await startBrowserRecognition();
          }
        });
      },
    });
    if (res !== 'ok') {
      onFailure(res === 'denied' ? 'not-allowed' : 'audio-capture');
      return true; // handled (typed box is open)
    }
    const h = healthRef.current;
    const lang = sessionRef.current.lang;
    setMic((m) => ({
      ...m,
      failure: undefined,
      listening: true,
      engine: 'server',
      label: asrLabel(h, lang) ?? 'Speech service',
      tier: h?.asr?.[lang]?.engine === 'sarvam' ? 1 : 2,
    }));
    return true;
  }, [onFailure, startBrowserRecognition, understandAndSubmit]);

  const startMic = useCallback(async () => {
    const h = await refreshHealth();
    const lang = sessionRef.current.lang;
    if (h?.asr?.[lang] && h.asr[lang].engine !== 'none') {
      if (await startServerCapture()) return;
    }
    await startBrowserRecognition();
  }, [refreshHealth, startBrowserRecognition, startServerCapture]);

  /** The one tap. */
  const startSession = useCallback(
    (withMic = true) =>
      enqueue(async () => {
        await refreshHealth();
        setHeard('');
        setUnderstood('');
        turns.current = [];
        jarvis.current.reset();
        const partial = await store.getDraft();
        const step = begin(sessionRef.current, partial);
        phaseBeforeParsing.current = step.state.phase;
        commit(step.state);
        await runEffects(step.effects);
        if (withMic) await startMic();
      }),
    [commit, enqueue, refreshHealth, runEffects, startMic],
  );

  const stopSession = useCallback(() => {
    cancelSpeech();
    stopAudio();
    stopListening();
    const s = stop(sessionRef.current).state;
    phaseBeforeParsing.current = s.phase;
    commit(s);
  }, [commit, stopListening]);

  /** Tier 4: a canned line through the identical pipeline. */
  const playDemo = useCallback(
    async (transcript: string, confidence: number) => {
      if (sessionRef.current.phase === 'IDLE') await startSession(false);
      await submit({ transcript, confidence, tier: 4 });
    },
    [startSession, submit],
  );

  /** Tier 3: typed transcript, confidence 1. */
  const submitTyped = useCallback(
    async (transcript: string) => {
      if (sessionRef.current.phase === 'IDLE') await startSession(false);
      await understandAndSubmit({ transcript, confidence: 1, tier: 3 });
    },
    [startSession, understandAndSubmit],
  );

  const setLang = useCallback(
    (l: Lang) => {
      setLangState(l);
      try {
        localStorage.setItem(LANG_KEY, l);
      } catch {
        /* private mode */
      }
      commit({ ...sessionRef.current, lang: l });
      recRef.current.restart({ lang: l });
      setMic((m) => (m.engine === 'server' ? { ...m, label: asrLabel(healthRef.current, l) ?? m.label } : m));
    },
    [commit],
  );

  /** Browser-recognition on-device toggle (Chrome 139+). */
  const toggleOnDevice = useCallback(async () => {
    const rec = recRef.current;
    if (rec.processLocally) {
      rec.processLocally = false;
      rec.restart();
      setMic((m) => ({ ...m, onDevice: false, tier: 1, onDeviceMessage: 'Using cloud speech.' }));
      return;
    }
    setMic((m) => ({ ...m, onDeviceMessage: 'Checking on-device speech…' }));
    const r = await enableOnDevice(sessionRef.current.lang);
    if (r.ok) {
      rec.processLocally = true;
      rec.restart();
      setMic((m) => ({ ...m, onDevice: true, tier: 2, onDeviceMessage: `On-device browser speech ready (${r.status}).` }));
    } else {
      setMic((m) => ({
        ...m,
        onDevice: false,
        onDeviceMessage: `On-device browser speech not available for ${sessionRef.current.lang} (${r.status}).`,
      }));
    }
  }, []);

  const readAloud = useCallback(
    (r: MeasurementRecord) =>
      enqueue(() => say(prompts.recordSet(sessionRef.current.lang, r.customerName, r.garment, r.values))),
    [enqueue, say],
  );

  const removeRecord = useCallback(
    async (id: string) => {
      await store.deleteRecord(id);
      await reload();
    },
    [reload],
  );

  const wipe = useCallback(async () => {
    await store.wipeAll();
    await reload();
  }, [reload]);

  /** Sample data back, nothing else: every demo take starts the same. */
  const resetDemo = useCallback(async () => {
    stopSession();
    await store.resetDemo();
    jarvis.current.reset();
    setHeard('');
    setUnderstood('');
    await reload();
  }, [reload, stopSession]);

  return {
    lang,
    setLang,
    session,
    records,
    orders,
    memos,
    interim,
    heard,
    understood,
    speaking,
    speaker,
    mic,
    health,
    typedOpen,
    setTypedOpen,
    startSession,
    stopSession,
    playDemo,
    submitTyped,
    toggleOnDevice,
    readAloud,
    removeRecord,
    wipe,
    resetDemo,
  };
}

export type Gaj = ReturnType<typeof useGaj>;
