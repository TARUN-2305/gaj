import { dateText, garmentLabel } from '../state/prompts';
import type { Gaj } from '../state/useGaj';
import { List, Row, SectionTitle, tr } from './kit';

const DAY = 86_400_000;

export default function OrdersTab({ gaj }: { gaj: Gaj }) {
  const { lang } = gaj;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const today = start.getTime();
  const next = (o: (typeof gaj.orders)[number]) =>
    Math.min(...[o.trialDate, o.deliveryDate].filter((d): d is number => d !== undefined && d >= today), Infinity);

  const sorted = [...gaj.orders].sort((a, b) => next(a) - next(b));
  const groups: Array<[string, typeof sorted]> = [
    [tr(lang, 'Aaj', 'Ivattu', 'Today'), sorted.filter((o) => next(o) < today + DAY)],
    [tr(lang, 'Aage', 'Mundina', 'Upcoming'), sorted.filter((o) => next(o) >= today + DAY && next(o) !== Infinity)],
    [tr(lang, 'Ho chuke', 'Mugididdu', 'Past'), sorted.filter((o) => next(o) === Infinity)],
  ];

  const memos = [...gaj.memos.filter((m) => !m.done)].sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity));
  const reminders =
    memos.length === 0 ? null : (
      <div>
        <SectionTitle>{tr(lang, 'Yaad dilana', 'Nenapu', 'Reminders')}</SectionTitle>
        <List>
          {memos.map((m) => (
            <Row key={m.id} title={m.text} right={m.due ? dateText(m.due) : tr(lang, 'kabhi bhi', 'yaavaga aadru', 'anytime')} />
          ))}
        </List>
      </div>
    );

  if (gaj.orders.length === 0) {
    if (reminders) return reminders;
    return (
      <p className="py-8 text-center text-sm text-muted">
        {tr(
          lang,
          'Abhi koi order nahi. Naap ke baad boliye: "do blouse, trial budhwar".',
          'Innu order illa. Alate nantara heli: "eradu ravike, trial budhavaara".',
          'No orders yet. After a measurement, say: "two blouses, trial Wednesday".',
        )}
      </p>
    );
  }
  return (
    <div>
      {reminders}
      {groups.map(([title, list]) =>
        list.length === 0 ? null : (
          <div key={title}>
            <SectionTitle>{title}</SectionTitle>
            <List>
              {list.map((o) => (
                <Row
                  key={o.id}
                  title={o.customerName}
                  sub={`${o.quantity} ${garmentLabel(o.garment, lang)}`}
                  right={
                    <span className="text-right">
                      {o.trialDate && <span className="block">Trial {dateText(o.trialDate)}</span>}
                      {o.deliveryDate && <span className="block">Delivery {dateText(o.deliveryDate)}</span>}
                    </span>
                  }
                />
              ))}
            </List>
          </div>
        ),
      )}
    </div>
  );
}
