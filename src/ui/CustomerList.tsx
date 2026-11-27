import { useEffect, useMemo, useState } from 'react';
import { nameSimilarity } from '../domain/names';
import * as store from '../state/db';
import { dateText, garmentLabel } from '../state/prompts';
import type { Gaj } from '../state/useGaj';
import { Button, Card, Header, tr } from './kit';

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
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-4">
      <Header title={tr(lang, 'Naap book', 'Alate pustaka', 'Naap book')} onBack={onBack} />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={tr(lang, 'Naam ya jagah…', 'Hesaru athava ooru…', 'Name or area…')}
        className="min-h-tap w-full rounded-xl border border-gray-600 bg-gray-800 px-3 text-xl"
        aria-label="Search customers"
      />
      <ul className="flex flex-col gap-2">
        {shown.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onOpen(r.id)}
              className="min-h-tap w-full rounded-2xl border border-gray-700 bg-gray-900 px-4 py-3 text-left active:bg-gray-800"
            >
              <span className="block text-2xl font-bold">{r.customerName}</span>
              <span className="text-lg text-gray-300">
                {garmentLabel(r.garment, lang)}
                {r.area ? ` · ${r.area}` : ''} · {dateText(r.createdAt)}
              </span>
            </button>
          </li>
        ))}
        {shown.length === 0 && <p className="text-gray-400">—</p>}
      </ul>
      <DataTools gaj={gaj} />
    </main>
  );
}

function DataTools({ gaj }: { gaj: Gaj }) {
  const [pinMsg, setPinMsg] = useState('');
  const [newPin, setNewPin] = useState('');
  return (
    <Card className="mt-4 flex flex-col gap-3">
      <h2 className="text-xl font-bold">Data · stays on this device</h2>
      <div className="flex flex-wrap gap-2">
        <Button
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
          ⬇ Export JSON
        </Button>
        <Button
          variant="danger"
          onClick={async () => {
            if (window.confirm('Delete every record, order and the PIN from this device? This cannot be undone.')) await gaj.wipe();
          }}
        >
          Wipe all
        </Button>
      </div>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!/^\d{4}$/.test(newPin)) {
            setPinMsg('PIN must be 4 digits.');
            return;
          }
          await store.setPin(newPin);
          setNewPin('');
          setPinMsg('PIN set. The list asks for it next time.');
        }}
      >
        <input
          inputMode="numeric"
          maxLength={4}
          value={newPin}
          onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
          placeholder="4-digit PIN"
          aria-label="New PIN"
          className="min-h-tap w-40 rounded-xl border border-gray-600 bg-gray-800 px-3 text-xl tracking-widest"
        />
        <Button type="submit">Set PIN</Button>
        <Button
          variant="ghost"
          onClick={async () => {
            await store.clearPin();
            setPinMsg('PIN removed.');
          }}
        >
          Remove PIN
        </Button>
      </form>
      {pinMsg && <p className="text-base text-gray-300">{pinMsg}</p>}
      <p className="text-base text-gray-500">The PIN is a prototype privacy gate, not real security.</p>
    </Card>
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
    <main className="mx-auto flex max-w-sm flex-col gap-4 px-4 py-6">
      <Header title="PIN" onBack={onBack} />
      <p className="text-center text-5xl tracking-[0.5em]" aria-live="polite">
        {'●'.repeat(pin.length).padEnd(4, '○')}
      </p>
      {bad && <p className="text-center text-xl text-red-400">Wrong PIN</p>}
      <div className="grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k) =>
          k === '' ? (
            <span key="blank" />
          ) : (
            <Button
              key={k}
              className="text-center text-3xl"
              onClick={() => (k === '⌫' ? setPin(pin.slice(0, -1)) : void press(k))}
            >
              {k}
            </Button>
          ),
        )}
      </div>
    </main>
  );
}
