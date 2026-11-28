import type { MeasurementRecord, Memo, Order } from '../domain/types';

const DAY = 86_400_000;

/**
 * First-run data so retrieval works within seconds of opening the app.
 * One blouse, one shirt and one trouser customer, plus a second Sunita so the
 * "two customers with the same name" choice can be demonstrated.
 */
export function seedRecords(now: number): MeasurementRecord[] {
  return [
    {
      id: 'seed-sunita-nn',
      customerName: 'Sunita Didi',
      area: 'Nehru Nagar',
      customerPhone: '98xxxxxx10',
      garment: 'blouse',
      values: { length: 15, chest: 36, waist: 30, sleeve: 10, neck: 7, armhole: 15 },
      notes: ['peeche dori'],
      rawPhrases: {
        length: 'lambai pandrah',
        chest: 'chhaati chhattis',
        waist: 'kamar tees',
        sleeve: 'bazu das',
        neck: 'gala saat',
        armhole: 'armhole pandrah',
      },
      createdAt: now - 20 * DAY,
      tier: 3,
    },
    {
      id: 'seed-sunita-kolar',
      customerName: 'Sunita Akka',
      area: 'Kolar',
      garment: 'blouse',
      values: { length: 14.5, chest: 34, waist: 28.5, sleeve: 9.5, neck: 6.5, armhole: 14 },
      notes: [],
      rawPhrases: {
        length: 'uddha hadinaaloovare',
        chest: 'ede moovattnaalku',
        waist: 'sonta ippattentoovare',
        sleeve: 'tolu ombattoovare',
        neck: 'kuttige aaroovare',
        armhole: 'armhole hadinaalku',
      },
      createdAt: now - 8 * DAY,
      tier: 3,
    },
    {
      id: 'seed-ramesh',
      customerName: 'Ramesh Bhaiya',
      area: 'Jayanagar',
      garment: 'shirt',
      values: { length: 29, chest: 40, shoulder: 17.5, sleeve: 24, collar: 15.5, waist: 36 },
      notes: ['half sleeve bhi'],
      rawPhrases: {
        length: 'lambai untees',
        chest: 'chhaati chaalees',
        shoulder: 'kandha saadhe satrah',
        sleeve: 'bazu chaubees',
        collar: 'collar saadhe pandrah',
        waist: 'kamar chhattis',
      },
      createdAt: now - 5 * DAY,
      tier: 3,
    },
    {
      id: 'seed-arjun',
      customerName: 'Arjun',
      area: 'Malleshwaram',
      garment: 'trouser',
      values: { length: 40, waist: 32, hip: 40, thigh: 24, bottom: 15 },
      notes: [],
      rawPhrases: {
        length: 'kaalu uddha nalavattu',
        waist: 'sonta moovatteradu',
        hip: 'hip nalavattu',
        thigh: 'tode ippattnaalku',
        bottom: 'bottom hadinaidu',
      },
      createdAt: now - 2 * DAY,
      tier: 3,
    },
  ];
}

export function seedOrders(now: number): Order[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const t = today.getTime();
  return [
    {
      id: 'seed-order-1',
      recordId: 'seed-sunita-nn',
      customerName: 'Sunita Didi',
      garment: 'blouse',
      quantity: 2,
      trialDate: t,
      deliveryDate: t + 3 * DAY,
      createdAt: now - 6 * DAY,
    },
    {
      id: 'seed-order-2',
      recordId: 'seed-ramesh',
      customerName: 'Ramesh Bhaiya',
      garment: 'shirt',
      quantity: 1,
      deliveryDate: t,
      createdAt: now - 4 * DAY,
    },
  ];
}

/** One reminder so the Orders tab shows what memos look like. */
export function seedMemos(now: number): Memo[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return [
    {
      id: 'seed-memo-1',
      text: 'Sunita Didi ge lining cloth tarisi',
      due: today.getTime() + 2 * DAY,
      done: false,
      createdAt: now - DAY,
    },
  ];
}
