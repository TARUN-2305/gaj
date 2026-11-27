import { useEffect, useMemo, useState } from 'react';
import { nameSimilarity } from '../domain/names';
import * as store from '../state/db';
import { dateText, garmentLabel } from '../state/prompts';
import type { Gaj } from '../state/useGaj';
import { Button, Icon, Ruled, Screen, Section, TopBar, tr } from './kit';

export default function CustomerList({ gaj, onOpen, onBack }: { gaj: Gaj; onOpen: (id: string) => void; onBack: () => void }) {
  const [unlocked, setUnlocked] = useState<boolean | null>(null);
  useEffect(() => {
    void store.hasPin().then((has) => setUnlocked(!has));
  }, []);

  if (unlocked === null) return null;
  if (!unlocked) return <PinGate onOk={() => setUnlocked(true)} onBack={onBack} />;
  return <List gaj={gaj} onOpen={onOpen} onBack={onBack} />;
}

function List({ gaj, onOpen, onBack }: { gaj: Gaj; onOpen: (id: string) => void; onBack: () => void }) {
  const { lang } = gaj;
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const sorted = [...gaj.records].sort((a, b) => b.createdAt - a.createdAt);
    if (!q.trim()) return sorted;
    const needle = q.trim().toLowerCase();
    return sorted.filter(
      (r) =>
        r.customerName.toLowerCase().includes(needle) ||
        (r.area ?? '').toLowerCase().includes(needle) ||
        nameSimilarity(q, `${r.customerName} ${r.area ?? ''}`) >= 0.75,
    );
  }, [gaj.records, q]);

  return (
    <Screen>
      <TopBar title={tr(lang, 'Naap book', 'ಅಳತೆ ಪುಸ್ತಕ', 'Naap book')} onBack={onBack} backLabel="Home" />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={tr(lang, 'Naam ya jagah', 'Hesaru athava ooru', 'Name or area')}
        className="mt-4 min-h-tap w-full rounded border border-muted bg-surface px-3 text-lg placeholder:text-muted"
        aria-label="Search customers"
      />
      {shown.length === 0 ? (
        <p className="mt-6 text-muted">{tr(lang, 'Koi naap nahi mila.', 'Yaava alate sikkilla.', 'Nothing found.')}</p>
      ) : (
        <Ruled className="mt-4">
          {shown.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => onOpen(r.id)}
                className="flex min-h-tap w-full items-baseline justify-between gap-3 py-3 text-left hover:bg-surface"
              >
                <span>
                  <span className="block font-display text-xl font-semibold">{r.customerName}</span>
                  <span className="text-muted">
                    {garmentLabel(r.garment, lang)}
                    {r.area ? ` · ${r.area}` : ''}
                  </span>
                </span>
                <span className="num shrink-0 text-muted">{dateText(r.createdAt)}</span>
              </button>
            </li>
          ))}
        </Ruled>
      )}
      <DataTools gaj={gaj} />
    </Screen>
  );
}

function DataTools({ gaj }: { gaj: Gaj }) {
  const [pinMsg, setPinMsg] = useState('');
  const [newPin, setNewPin] = useState('');
  return (
    <Section title="Data on this device" className="mt-14">
      <p className="max-w-[60ch] text-muted">Nothing leaves this phone. Export a copy, or erase everything.</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <Button
          icon="download"
          onClick={async () => {
            const json = await store.exportJson();
            const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = `gaj-naap-book-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}
        >
          Export JSON
        </Button>
        <Button
          variant="danger"
          icon="trash"
          onClick={async () => {
            if (window.confirm('Delete every record, order and the PIN from this device? This cannot be undone.')) await gaj.wipe();
          }}
        >
          Erase all
        </Button>
      </div>

      <h3 className="mb-2 mt-8 flex items-center gap-2 text-lg">
        <Icon name="lock" className="text-muted" />
        PIN for this list
      </h3>
      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!/^\d{4}$/.test(newPin)) {
            setPinMsg('The PIN needs 4 digits.');
            return;
          }
          await store.setPin(newPin);
          setNewPin('');
          setPinMsg('PIN set. The list will ask for it next time.');
        }}
      >
        <input
          inputMode="numeric"
          maxLength={4}
          value={newPin}
          onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
          placeholder="4 digits"
          aria-label="New PIN"
          className="num min-h-tap w-36 rounded border border-muted bg-surface px-3 text-lg tracking-[0.3em] placeholder:tracking-normal placeholder:text-muted"
        />
        <Button type="submit">Set PIN</Button>
        <Button
          variant="quiet"
          onClick={async () => {
            await store.clearPin();
            setPinMsg('PIN removed.');
          }}
        >
          Remove PIN
        </Button>
      </form>
      {pinMsg && <p className="mt-2">{pinMsg}</p>}
      <p className="mt-2 max-w-[60ch] text-muted">A prototype privacy gate, not real security.</p>
    </Section>
  );
}

function PinGate({ onOk, onBack }: { onOk: () => void; onBack: () => void }) {
  const [pin, setPin] = useState('');
  const [bad, setBad] = useState(false);
  const press = async (digit: string) => {
    const next = (pin + digit).slice(0, 4);
    setPin(next);
    setBad(false);
    if (next.length === 4) {
      if (await store.checkPin(next)) onOk();
      else {
        setBad(true);
        setPin('');
      }
    }
  };
  return (
    <Screen narrow>
      <TopBar title="PIN" onBack={onBack} backLabel="Home" />
      <p className="num mt-8 text-center font-display text-3xl tracking-[0.4em]" aria-live="polite">
        {'●'.repeat(pin.length).padEnd(4, '○')}
      </p>
      <p className="mt-2 min-h-[1.5em] text-center font-semibold text-alert">{bad ? 'Wrong PIN. Try again.' : ''}</p>
      <div className="mt-4 grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k) =>
          k === '' ? (
            <span key="blank" />
          ) : (
            <button
              key={k}
              type="button"
              aria-label={k === '⌫' ? 'Delete digit' : k}
              className="num min-h-[64px] rounded bg-surface font-display text-xl font-semibold hover:bg-line"
              onClick={() => (k === '⌫' ? setPin(pin.slice(0, -1)) : void press(k))}
            >
              {k}
            </button>
          ),
        )}
      </div>
    </Screen>
  );
}
