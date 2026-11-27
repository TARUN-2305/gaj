import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { Lang } from '../state/prompts';

/** Pick a UI string for the current language. */
export function tr(lang: Lang, hi: string, kn: string, en: string): string {
  return lang === 'hi-IN' ? hi : lang === 'kn-IN' ? kn : en;
}

// ---- icons: stroke 2 on a 24px grid, always next to a word -----------------

const PATHS = {
  mic: (
    <>
      <rect x="9" y="2.5" width="6" height="12" rx="3" />
      <path d="M5 10.5v.5a7 7 0 0 0 14 0v-.5M12 18v3.5" />
    </>
  ),
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="1.5" />,
  speaker: <path d="M11 5 6.5 9H3v6h3.5l4.5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />,
  book: <path d="M5 19.5V5a2 2 0 0 1 2-2h12v15H7a2 2 0 0 0-2 2 2 2 0 0 0 2 2h12M9 7h6" />,
  back: <path d="M19 12H5M11 18l-6-6 6-6" />,
  play: <path d="M8 5v14l11-7z" />,
  keyboard: <path d="M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13" />,
  download: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  lock: <path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" />,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`inline-block h-[1.1em] w-[1.1em] shrink-0 ${className}`}
    >
      {PATHS[name]}
    </svg>
  );
}

// ---- buttons ----------------------------------------------------------------

type Variant = 'primary' | 'secondary' | 'danger' | 'quiet';

const VARIANTS: Record<Variant, string> = {
  // the one primary action: tape yellow, ink text
  primary: 'bg-tape text-tape-ink font-semibold hover:bg-tape/90',
  secondary: 'bg-surface text-ink border border-muted/50 hover:border-ink',
  danger: 'bg-paper text-alert border-2 border-alert font-semibold hover:bg-alert hover:text-paper',
  quiet: 'bg-transparent text-ink underline decoration-line decoration-2 underline-offset-[6px] hover:decoration-ink',
};

export function Button({
  variant = 'secondary',
  icon,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: IconName; children: ReactNode }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-tap min-w-tap items-center gap-2 rounded px-4 py-2 text-left transition-colors duration-150 disabled:opacity-40 ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

/** A section: heading sits closer to its content than to the previous section. */
export function Section({ title, children, className = '' }: { title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`mt-10 ${className}`}>
      <h2 className="mb-3 text-xl">{title}</h2>
      {children}
    </section>
  );
}

/** A ruled list, like a page of the naap book. */
export function Ruled({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <ul className={`divide-y divide-line border-y border-line ${className}`}>{children}</ul>;
}

export function Screen({ children, narrow = false }: { children: ReactNode; narrow?: boolean }) {
  return <main className={`mx-auto w-full ${narrow ? 'max-w-sm' : 'max-w-xl'} px-4 pb-16 pt-5`}>{children}</main>;
}

export function TopBar({ title, onBack, backLabel }: { title: ReactNode; onBack: () => void; backLabel: string }) {
  return (
    <header className="flex items-center gap-2">
      <Button variant="quiet" icon="back" onClick={onBack} className="-ml-3 no-underline">
        <span className="sr-only">{backLabel}</span>
      </Button>
      <h1 className="text-2xl">{title}</h1>
    </header>
  );
}
