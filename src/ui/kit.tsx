import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { Lang } from '../state/prompts';

/** Pick a UI string for the current language. */
export function tr(lang: Lang, hi: string, kn: string, en: string): string {
  return lang === 'hi-IN' ? hi : lang === 'kn-IN' ? kn : en;
}

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-amber-400 text-gray-950 active:bg-amber-500 font-bold',
  secondary: 'bg-gray-800 text-white active:bg-gray-700 border border-gray-600',
  danger: 'bg-red-700 text-white active:bg-red-800 font-semibold',
  ghost: 'bg-transparent text-amber-300 underline underline-offset-4',
};

export function Button({
  variant = 'secondary',
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; children: ReactNode }) {
  return (
    <button
      type="button"
      className={`min-h-tap min-w-tap rounded-xl px-4 py-2 text-left disabled:opacity-40 ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-gray-700 bg-gray-900 p-4 ${className}`}>{children}</section>;
}

export function Header({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <header className="flex items-center gap-3">
      {onBack && (
        <Button onClick={onBack} aria-label="Back" className="text-2xl">
          ←
        </Button>
      )}
      <h1 className="flex-1 text-3xl font-bold">{title}</h1>
      {right}
    </header>
  );
}
