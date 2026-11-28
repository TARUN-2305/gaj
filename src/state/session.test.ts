import { describe, expect, it } from 'vitest';
import { DEMO_SCRIPTS, type DemoLine } from '../speech/demoScripts';
import type { MeasurementRecord, Order } from '../domain/types';
import type { Lang } from './prompts';
import { begin, handle, initialState, type Ctx, type Effect, type SessionState } from './session';

/** Drives the pure state machine exactly as the app does, with no screen taps after begin(). */
function harness(lang: Lang, records: MeasurementRecord[] = [], now = Date.UTC(2026, 10, 27, 6)) {
  let id = 0;
  const ctx: Ctx = { now, newId: () => `id${++id}`, records };
  let s: SessionState = initialState(lang);
  const spoken: string[] = [];
  const saved: MeasurementRecord[] = [];
  const orders: Order[] = [];
  const effects: Effect[] = [];
  const apply = (fx: Effect[]) => {
    for (const e of fx) {
      effects.push(e);
      if (e.type === 'say') spoken.push(e.prompt.text);
      if (e.type === 'saveRecord') {
        saved.push(e.record);
        records.unshift(e.record);
      }
      if (e.type === 'saveOrder') orders.push(e.order);
    }
  };
  const start = (partial: Parameters<typeof begin>[1] = null) => {
    const r = begin(s, partial);
    s = r.state;
    apply(r.effects);
  };
  const say = (line: DemoLine | string, confidence = 0.92) => {
    const u = typeof line === 'string' ? { transcript: line, confidence } : line;
    const r = handle(s, { ...u, tier: 4 }, ctx);
    s = r.state;
    apply(r.effects);
    return s;
  };
  return { start, say, spoken, saved, orders, effects, get state() { return s; } };
}

describe('hands-free capture cycle (demo mode, no taps after the first)', () => {
  it('Hinglish: capture → clarify → readback → correct → save', () => {
    const h = harness('hi-IN');
    h.start();
    expect(h.spoken.at(-1)).toBe('Naam aur kapda boliye.');

    const lines = DEMO_SCRIPTS['hi-IN'].find((x) => x.id === 'hi-capture')!.lines;
    h.say(lines[0]!);
    expect(h.spoken.at(-1)).toBe('Meera Didi, blouse. Boliye.');

    h.say(lines[1]!); // chhaati chhiyaasi → out of range, not written
    expect(h.state.phase).toBe('CLARIFY');
    expect(h.spoken.at(-1)).toBe('Chhaati chhiyaasi inch? Phir boliye.');
    expect(h.state.draft!.values.chest).toBeUndefined();
    expect(h.state.draft!.values.length).toBe(15);

    h.say(lines[2]!); // chhaati chhattis
    expect(h.state.phase).toBe('LISTENING');
    expect(h.state.draft!.values.chest).toBe(36);

    const before = h.spoken.length;
    h.say(lines[3]!); // fields map silently
    h.say(lines[4]!); // note, silently
    expect(h.spoken.length).toBe(before);
    expect(h.state.draft!.notes).toEqual(['aastin kohni tak']);

    h.say(lines[5]!); // ho gaya
    expect(h.state.phase).toBe('READBACK');
    expect(h.spoken.at(-1)).toBe(
      'Lambai pandrah, Chhaati chhattis, Kamar tees, Bazu sawa teen, Gala saat. Armhole khaali. Theek hai?',
    );

    h.say(lines[6]!); // kamar galat, battees
    expect(h.spoken.at(-1)).toBe('Kamar battees. Theek hai?');
    expect(h.state.phase).toBe('READBACK');

    h.say(lines[7]!); // haan
    expect(h.spoken.at(-1)).toBe('Save ho gaya.');
    expect(h.state.phase).toBe('SAVED');
    expect(h.saved).toHaveLength(1);
    expect(h.saved[0]).toMatchObject({
      customerName: 'Meera Didi',
      garment: 'blouse',
      values: { length: 15, chest: 36, waist: 32, sleeve: 3.25, neck: 7 },
      notes: ['aastin kohni tak'],
      tier: 4,
    });
  });

  it('Kanglish: the same cycle in Kannada', () => {
    const h = harness('kn-IN');
    h.start();
    expect(h.spoken.at(-1)).toBe('Hesaru mattu batte heli.');
    for (const line of DEMO_SCRIPTS['kn-IN'].find((x) => x.id === 'kn-capture')!.lines) h.say(line);
    expect(h.spoken).toEqual([
      'Hesaru mattu batte heli.',
      'Lakshmi Akka, ravike. Heli.',
      'Ede embattaaru inch-a? Matte heli.',
      'Uddha hadinaidu, Ede moovattaaru kaalu, Sonta moovattu, Tolu hanneradu, Kuttige elu. Armhole kaali. Sari ideya?',
      'Sonta moovatteradu. Sari ideya?',
      'Save aaytu.',
    ]);
    expect(h.saved[0]).toMatchObject({
      customerName: 'Lakshmi Akka',
      garment: 'blouse',
      values: { length: 15, chest: 36.25, waist: 32, sleeve: 12, neck: 7 },
      notes: ['tolu monakai tanaka'],
    });
  });

  it('Kannada script demo saves', () => {
    const h = harness('kn-IN');
    h.start();
    for (const line of DEMO_SCRIPTS['kn-IN'].find((x) => x.id === 'kn-capture-script')!.lines) h.say(line);
    expect(h.saved[0]).toMatchObject({
      customerName: 'ಗೀತಾ ಅಕ್ಕ',
      values: { length: 16, chest: 38.5, waist: 32, sleeve: 11.25 },
    });
  });

  it('English demo saves after a correction', () => {
    const h = harness('en-IN');
    h.start();
    for (const line of DEMO_SCRIPTS['en-IN'].find((x) => x.id === 'en-capture')!.lines) h.say(line);
    expect(h.spoken).toContain('Waist 31. Is that right?');
    expect(h.saved[0]).toMatchObject({
      customerName: 'Asha Madam',
      values: { length: 15, chest: 36.25, waist: 31, sleeve: 12 },
    });
  });
});

describe('state machine rules', () => {
  it('a missing required field blocks readback with one question', () => {
    const h = harness('hi-IN');
    h.start();
    h.say('Sunita didi, blouse');
    h.say('lambai pandrah');
    h.say('ho gaya');
    expect(h.state.phase).toBe('LISTENING');
    expect(h.spoken.at(-1)).toBe('Chhaati, Kamar baaki hai.');
  });

  it('fields and "ho gaya" in one breath go straight to readback', () => {
    const h = harness('hi-IN');
    h.start();
    h.say('Sunita didi, blouse');
    h.say('lambai pandrah chhaati chhattis kamar tees ho gaya');
    expect(h.state.phase).toBe('READBACK');
  });

  it('conflict asks once and a bare number resolves it', () => {
    const h = harness('hi-IN');
    h.start();
    h.say('Sunita didi, blouse');
    h.say('kamar tees');
    h.say('kamar battees');
    expect(h.spoken.at(-1)).toBe('Kamar do baar aaya — tees ya battees?');
    h.say('battees');
    expect(h.state.phase).toBe('LISTENING');
    expect(h.state.draft!.values.waist).toBe(32);
  });

  it('unheard field: the answer with its name is accepted', () => {
    const h = harness('kn-IN');
    h.start();
    h.say('Sunita akka, ravike');
    h.say('sonta, ede moovattaaru');
    expect(h.spoken.at(-1)).toBe('Sonta kelisalilla, matte heli.');
    h.say('sonta moovattu');
    expect(h.state.draft!.values).toMatchObject({ waist: 30, chest: 36 });
    expect(h.state.phase).toBe('LISTENING');
  });

  it('low confidence asks again and writes nothing', () => {
    const h = harness('hi-IN');
    h.start();
    h.say('Sunita didi, blouse');
    h.say('chhaati chhattis', 0.45);
    expect(h.spoken.at(-1)).toBe('Thoda phir boliye.');
    expect(h.state.draft!.values).toEqual({});
  });

  it('low confidence "haan" does not save', () => {
    const h = harness('hi-IN');
    h.start();
    h.say('Sunita didi, blouse');
    h.say('lambai pandrah chhaati chhattis kamar tees ho gaya');
    h.say('haan', 0.5);
    expect(h.saved).toHaveLength(0);
    expect(h.state.phase).toBe('READBACK');
  });

  it('"gala hata do" clears a field and says so', () => {
    const h = harness('hi-IN');
    h.start();
    h.say('Sunita didi, blouse');
    h.say('gala saat');
    h.say('gala hata do');
    expect(h.state.draft!.values.neck).toBeUndefined();
    expect(h.spoken.at(-1)).toBe('Gala hata diya.');
  });

  it('"kuttige tegedu haaku" clears in Kannada', () => {
    const h = harness('kn-IN');
    h.start();
    h.say('Sunita akka, ravike');
    h.say('kuttige elu');
    h.say('kuttige tegedu haaku');
    expect(h.state.draft!.values.neck).toBeUndefined();
    expect(h.spoken.at(-1)).toBe('Kuttige tegede.');
  });

  it('"nahi" at readback goes back to listening', () => {
    const h = harness('hi-IN');
    h.start();
    h.say('Sunita didi, blouse');
    h.say('lambai pandrah chhaati chhattis kamar tees ho gaya');
    h.say('nahi');
    expect(h.state.phase).toBe('LISTENING');
    expect(h.spoken.at(-1)).toBe('Boliye, kya badalna hai?');
  });

  it('a name is asked for when only the garment was given', () => {
    const h = harness('hi-IN');
    h.start();
    h.say('blouse');
    h.say('lambai pandrah chhaati chhattis kamar tees ho gaya');
    expect(h.spoken.at(-1)).toBe('Naam boliye.');
    h.say('Kavita ji');
    expect(h.state.phase).toBe('READBACK');
    expect(h.state.draft!.customerName).toBe('Kavita Ji');
  });

  it('band karo / nilisi stop the session', () => {
    for (const [lang, word] of [['hi-IN', 'band karo'], ['kn-IN', 'nilisi'], ['en-IN', 'stop']] as const) {
      const h = harness(lang);
      h.start();
      h.say(word);
      expect(h.state.phase).toBe('IDLE');
      expect(h.effects.some((e) => e.type === 'stopListening')).toBe(true);
    }
  });

  it('every successful parse persists the draft', () => {
    const h = harness('hi-IN');
    h.start();
    h.say('Sunita didi, blouse');
    h.say('kamar tees');
    const persisted = h.effects.filter((e) => e.type === 'persistDraft');
    expect(persisted).toHaveLength(2);
  });

  it('an unfinished draft is offered back at start', () => {
    const h = harness('hi-IN');
    h.start({
      id: 'p1',
      customerName: 'Sunita Didi',
      garment: 'blouse',
      values: { chest: 36 },
      notes: [],
      rawPhrases: { chest: 'chhaati chhattis' },
      createdAt: 0,
      tier: 1,
    } as never);
    expect(h.spoken.at(-1)).toBe('Sunita Didi ka naap adhoora hai — jaari rakhein?');
    h.say('haan');
    expect(h.state.draft!.values.chest).toBe(36);
    h.say('lambai pandrah kamar tees ho gaya');
    expect(h.state.phase).toBe('READBACK');
  });

  it('a second customer mid-capture is refused, not mixed in', () => {
    const h = harness('hi-IN');
    h.start();
    h.say('Sunita didi, blouse');
    h.say('kamar tees');
    h.say('Ramesh bhaiya, shirt');
    expect(h.spoken.at(-1)).toBe('Pehle Sunita Didi ka naap poora karein.');
    expect(h.state.draft!.customerName).toBe('Sunita Didi');
  });

  it('noise before a session starts does not create a record', () => {
    const h = harness('hi-IN');
    h.start();
    h.say('um');
    expect(h.state.draft).toBeNull();
  });
});

describe('on-screen prompt', () => {
  it('a question stays until answered, then clears', () => {
    let s = begin(initialState('hi-IN'), null).state;
    const ctx: Ctx = { now: 0, newId: () => 'x', records: [] };
    const say = (t: string) => (s = handle(s, { transcript: t, confidence: 0.9, tier: 4 }, ctx).state);
    say('Sunita didi, blouse');
    say('chhaati chhiyaasi');
    expect(s.prompt?.text).toBe('Chhaati chhiyaasi inch? Phir boliye.');
    say('um'); // noise does not erase an open question
    expect(s.prompt?.text).toBe('Chhaati chhiyaasi inch? Phir boliye.');
    say('chhaati chhattis');
    expect(s.prompt).toBeNull();
  });
});

describe('one thing at a time: name first, garment later (and the reverse)', () => {
  const run = (lang: 'kn-IN' | 'hi-IN', lines: string[]) => {
    let s = begin(initialState(lang), null).state;
    const ctx: Ctx = { now: 0, newId: () => 'x', records: [] };
    const said: string[] = [];
    for (const t of lines) {
      const r = handle(s, { transcript: t, confidence: 0.9, tier: 1 }, ctx);
      s = r.state;
      r.effects.forEach((e) => e.type === 'say' && said.push(e.prompt.text));
    }
    return { s, said };
  };

  it('name alone → asks which garment → then listens', () => {
    const { s, said } = run('kn-IN', ['Lakshmi akka', 'ravike']);
    expect(said).toEqual(['Lakshmi Akka. Yaava batte — ravike, shirt athava pant?', 'Lakshmi Akka, ravike. Heli.']);
    expect(s.draft).toMatchObject({ customerName: 'Lakshmi Akka', garment: 'blouse' });
  });

  it('garment alone → asks whose → then listens', () => {
    const { s, said } = run('kn-IN', ['ravike', 'Geeta akka']);
    expect(said).toEqual(['Ravike. Yaaradu? Hesaru heli.', 'Geeta Akka, ravike. Heli.']);
    expect(s.draft).toMatchObject({ customerName: 'Geeta Akka', garment: 'blouse' });
  });

  it("the agent's forms: 'customer X' and 'note …'", () => {
    const { s, said } = run('hi-IN', ['customer Meera Didi', 'blouse', 'note sleeve till elbow']);
    expect(said[0]).toBe('Meera Didi. Kaunsa kapda — blouse, shirt ya pant?');
    expect(s.draft).toMatchObject({ customerName: 'Meera Didi', garment: 'blouse', notes: ['sleeve till elbow'] });
  });

  it('read-back names the empty optional fields', () => {
    const { said } = run('kn-IN', ['Lakshmi akka, ravike', 'uddha hadinaidu ede moovattaaru sonta moovattu aaytu']);
    expect(said.at(-1)).toBe('Uddha hadinaidu, Ede moovattaaru, Sonta moovattu. Tolu, Kuttige, Armhole kaali. Sari ideya?');
  });
});

describe('resume question does not loop', () => {
  const old = { id: 'old', customerName: 'Lakshmi Akka', garment: 'blouse', values: { length: 15 }, notes: [], rawPhrases: {}, createdAt: 0, tier: 4 as const };
  it('same customer named: keeps the old draft and takes the new words', () => {
    const g = harness('kn-IN');
    g.start(old as never);
    const s = g.say('Lakshmi akka, ravike');
    expect(s.resume).toBeNull();
    expect(s.draft?.values.length).toBe(15);
  });
  it('anything else: drops the old draft and carries on', () => {
    const g = harness('kn-IN');
    g.start(old as never);
    const s = g.say('Geeta akka, ravike');
    expect(s.resume).toBeNull();
    expect(s.draft?.customerName).toMatch(/Geeta/i);
    expect(s.draft?.values.length).toBeUndefined();
    expect(g.effects.some((e) => e.type === 'clearDraft')).toBe(true);
  });
});

describe('endsWithDone', () => {
  it('spots a trailing done word only', async () => {
    const { endsWithDone } = await import('./commands');
    expect(endsWithDone('ಕುತ್ತಿಗೆ 6 5 ಆರ್ಮ್ ಹೋಲ್ 14 ಆಯಿತು')).toBe(true);
    expect(endsWithDone('armhole 14, ho gaya')).toBe(true);
    expect(endsWithDone('aaytu, ede 36')).toBe(false);
    expect(endsWithDone('ede 36')).toBe(false);
  });
});
