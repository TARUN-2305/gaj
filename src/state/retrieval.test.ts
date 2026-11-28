import { describe, expect, it } from 'vitest';
import { parseSpokenDate } from '../domain/dates';
import { nameSimilarity, nameTokens, transliterate } from '../domain/names';
import type { MeasurementRecord, Order } from '../domain/types';
import { DEMO_SCRIPTS } from '../speech/demoScripts';
import { dateText, type Lang } from './prompts';
import { seedRecords } from './seed';
import { begin, handle, initialState, type Ctx, type SessionState } from './session';

const NOW = new Date(2026, 10, 27, 11, 0).getTime(); // Friday 27 Nov 2026, local time

function harness(lang: Lang, records: MeasurementRecord[] = seedRecords(NOW)) {
  let id = 0;
  const ctx: Ctx = { now: NOW, newId: () => `id${++id}`, records };
  let s: SessionState = initialState(lang);
  const spoken: string[] = [];
  const orders: Order[] = [];
  const run = (fx: ReturnType<typeof handle>['effects']) => {
    for (const e of fx) {
      if (e.type === 'say') spoken.push(e.prompt.text);
      if (e.type === 'saveRecord') records.unshift(e.record);
      if (e.type === 'saveOrder') orders.push(e.order);
    }
  };
  const r = begin(s, null);
  s = r.state;
  run(r.effects);
  return {
    spoken,
    orders,
    say(t: string, confidence = 0.92) {
      const x = handle(s, { transcript: t, confidence, tier: 4 }, ctx);
      s = x.state;
      run(x.effects);
      return s;
    },
    get state() {
      return s;
    },
  };
}

describe('names', () => {
  it('transliterates Devanagari and Kannada', () => {
    expect(transliterate('मीरा')).toBe('miiraa');
    expect(transliterate('रमेश')).toBe('ramesh');
    expect(transliterate('ಮೀರಾ')).toBe('miiraa');
    expect(transliterate('ಅಕ್ಕ')).toBe('akka');
    expect(transliterate('ಸುನೀತಾ')).toBe('suniitaa');
  });
  it('Mira = Meera = मीरा = ಮೀರಾ', () => {
    for (const a of ['Mira', 'Meera', 'मीरा', 'ಮೀರಾ']) {
      for (const b of ['Mira', 'Meera', 'मीरा', 'ಮೀರಾ']) expect(nameSimilarity(a, b)).toBe(1);
    }
  });
  it('strips honorifics in Hindi, Kannada and English', () => {
    expect(nameTokens('Sunita Didi')).toEqual(['sunita']);
    expect(nameTokens('Sunita akka')).toEqual(['sunita']);
    expect(nameTokens('ಸುನೀತಾ ಅಕ್ಕ')).toEqual(['sunita']);
    expect(nameTokens('Ramesh anna')).toEqual(['rames']); // phonetic fold: sh → s
    expect(nameTokens('Asha madam')).toEqual(['asa']);
    expect(nameTokens('रमेश भैया')).toEqual(['rames']);
  });
  it('tolerates Sunita / Sunitha, Lakshmi / Laxmi but not different names', () => {
    expect(nameSimilarity('Sunitha', 'Sunita')).toBe(1);
    expect(nameSimilarity('Laxmi', 'Lakshmi')).toBeGreaterThanOrEqual(0.6);
    expect(nameSimilarity('Ramesh', 'Suresh')).toBeLessThan(0.8);
    expect(nameSimilarity('Sunita', 'Sumitra')).toBeLessThan(0.8);
  });
});

describe('spoken dates (today is Friday 27 November 2026)', () => {
  const cases: Array<[string, string | null]> = [
    ['budhwar', '2 December'],
    ['agle shanivaar', '5 December'],
    ['shanivaar', '28 November'],
    ['ಬುಧವಾರ', '2 December'],
    ['budhavaara', '2 December'],
    ['mundina shanivaara', '5 December'],
    ['next saturday', '5 December'],
    ['shukravar', '4 December'],
    ['aaj', '27 November'],
    ['kal', '28 November'],
    ['naale', '28 November'],
    ['parson', '29 November'],
    ['naadiddu', '29 November'],
    ['day after tomorrow', '29 November'],
    ['5 December', '5 December'],
    ['December 10', '10 December'],
    ['das tareekh', '10 December'],
    ['30 tareekh', '30 November'],
    ['ಹತ್ತು ತಾರೀಖು', '10 December'],
    ['10 ಡಿಸೆಂಬರ್', '10 December'],
    ['paanch', null],
    ['jaldi', null],
  ];
  it.each(cases)('%s → %s', (text, want) => {
    const ms = parseSpokenDate(text, NOW);
    expect(ms === null ? null : dateText(ms)).toBe(want);
  });
});

describe('voice retrieval', () => {
  it('two Sunitas → one spoken choice, answered by area', () => {
    const h = harness('hi-IN');
    h.say('Sunita didi ka blouse naap sunao');
    expect(h.spoken.at(-1)).toBe('Do Sunita hain — ek Kolar, ek Nehru Nagar. Kaunsi?');
    h.say('Kolar wali');
    expect(h.spoken.at(-1)).toMatch(/^Sunita Akka ka blouse: Lambai saadhe chaudah, Chhaati chautis/);
  });

  it('Kanglish: the same choice, answered by ordinal', () => {
    const h = harness('kn-IN');
    h.say('Sunita akka ravike alate heli');
    expect(h.spoken.at(-1)).toBe('Ibbaru Sunita iddaare — obbaru Kolar, obbaru Nehru Nagar. Yaaru?');
    h.say('eradaneya');
    expect(h.spoken.at(-1)).toMatch(/^Sunita Didi avara ravike: Uddha hadinaidu, Ede moovattaaru/);
  });

  it('a unique name reads straight away, in any script', () => {
    const h = harness('hi-IN');
    h.say('Ramesh bhaiya ka shirt naap sunao');
    expect(h.spoken.at(-1)).toMatch(/^Ramesh Bhaiya ka shirt: Lambai untees/);
    h.say('रमेश का नाप सुनाओ');
    expect(h.spoken.at(-1)).toMatch(/^Ramesh Bhaiya ka shirt/);
  });

  it('name plus area picks one Sunita without asking', () => {
    const h = harness('hi-IN');
    h.say('Sunita Nehru Nagar ka naap sunao');
    expect(h.spoken.at(-1)).toMatch(/^Sunita Didi ka blouse/);
  });

  it('pichhla naap / kone alate → most recent', () => {
    const h = harness('hi-IN');
    h.say('pichhla naap sunao');
    expect(h.spoken.at(-1)).toMatch(/^Arjun ka pant/);
    const k = harness('kn-IN');
    k.say('kone alate heli');
    expect(k.spoken.at(-1)).toMatch(/^Arjun avara pant/);
  });

  it('unknown name is reported, not guessed', () => {
    const h = harness('hi-IN');
    h.say('Suresh ka naap sunao');
    expect(h.spoken.at(-1)).toBe('Suresh ka naap nahi mila.');
  });

  it('English retrieval', () => {
    const h = harness('en-IN');
    h.say('read Ramesh shirt measurements');
    expect(h.spoken.at(-1)).toMatch(/^Ramesh Bhaiya's shirt: Length 29, Chest 40, Shoulder 17 and a half/);
  });
});

describe('spoken orders', () => {
  it('brief example: do blouse, trial budhwar, delivery agle shanivaar', () => {
    const h = harness('hi-IN');
    for (const l of DEMO_SCRIPTS['hi-IN'].find((x) => x.id === 'hi-capture')!.lines) h.say(l.transcript, l.confidence);
    h.say('do blouse, trial budhwar, delivery agle shanivaar');
    expect(h.spoken.at(-1)).toBe('Do blouse, trial 2 December, delivery 5 December. Theek hai?');
    h.say('haan');
    expect(h.spoken.at(-1)).toBe('Order save ho gaya.');
    expect(h.orders[0]).toMatchObject({ customerName: 'Meera Didi', garment: 'blouse', quantity: 2 });
    expect(dateText(h.orders[0]!.trialDate!)).toBe('2 December');
    expect(dateText(h.orders[0]!.deliveryDate!)).toBe('5 December');
  });

  it('Kanglish order after reading a record out', () => {
    const h = harness('kn-IN');
    h.say('Arjun alate heli');
    h.say('eradu pant, trial budhavaara, delivery mundina shanivaara');
    expect(h.spoken.at(-1)).toBe('Eradu pant, trial 2 December, delivery 5 December. Sari ideya?');
    h.say('sari');
    expect(h.orders[0]).toMatchObject({ recordId: 'seed-arjun', quantity: 2, garment: 'trouser' });
  });

  it('no record yet → asks for one first', () => {
    const h = harness('hi-IN', []);
    h.say('do blouse, trial budhwar');
    expect(h.spoken.at(-1)).toBe('Pehle naap boliye ya sunaiye.');
  });

  it('an unclear date is asked again', () => {
    const h = harness('hi-IN');
    h.say('Arjun ka naap sunao');
    h.say('ek pant, delivery jaldi');
    expect(h.spoken.at(-1)).toBe('Delivery ki tareekh phir boliye.');
  });

  it('"nahi" cancels', () => {
    const h = harness('en-IN');
    h.say('read Arjun measurements');
    h.say('one trouser, delivery tomorrow');
    h.say('no');
    expect(h.spoken.at(-1)).toBe('Order cancelled.');
    expect(h.orders).toHaveLength(0);
  });
});

describe('"next" said on the same weekday', () => {
  it('Saturday 28 Nov: mundina shanivaara is 5 Dec, budhavaara is 2 Dec', async () => {
    const { parseSpokenDate } = await import('../domain/dates');
    const sat = new Date(2026, 10, 28, 11).getTime();
    expect(new Date(parseSpokenDate('mundina shanivaara', sat)!).getDate()).toBe(5);
    expect(new Date(parseSpokenDate('budhavaara', sat)!).getDate()).toBe(2);
    // said on a Monday, next Saturday skips this week's
    const mon = new Date(2026, 10, 23, 11).getTime();
    expect(new Date(parseSpokenDate('next saturday', mon)!).getDate()).toBe(5);
  });
});
