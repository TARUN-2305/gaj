import { useState } from 'react';
import { useGaj } from './state/useGaj';
import CustomerList from './ui/CustomerList';
import HomeScreen from './ui/HomeScreen';
import RecordDetail from './ui/RecordDetail';
import SessionScreen from './ui/SessionScreen';

type Screen =
  | { name: 'home' }
  | { name: 'session'; demoId: string | null }
  | { name: 'customers' }
  | { name: 'record'; id: string };

export default function App() {
  const gaj = useGaj();
  const [screen, setScreen] = useState<Screen>({ name: 'home' });

  switch (screen.name) {
    case 'session':
      return <SessionScreen gaj={gaj} demoId={screen.demoId} onDone={() => setScreen({ name: 'home' })} />;
    case 'customers':
      return (
        <CustomerList
          gaj={gaj}
          onOpen={(id) => setScreen({ name: 'record', id })}
          onBack={() => setScreen({ name: 'home' })}
        />
      );
    case 'record':
      return <RecordDetail gaj={gaj} id={screen.id} onBack={() => setScreen({ name: 'customers' })} />;
    default:
      return (
        <HomeScreen
          gaj={gaj}
          onStart={() => {
            setScreen({ name: 'session', demoId: null });
            void gaj.startSession(true);
          }}
          onDemo={(demoId) => {
            setScreen({ name: 'session', demoId });
            if (gaj.session.phase === 'IDLE') void gaj.startSession(false);
          }}
          onCustomers={() => setScreen({ name: 'customers' })}
        />
      );
  }
}
