export default function HomeScreen() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-8 px-4 py-8">
      <header className="text-center">
        <h1 className="text-5xl font-bold tracking-tight">Gaj · गज</h1>
        <p className="mt-2 text-gray-300">Hands-free naap book</p>
      </header>
      <button
        type="button"
        className="min-h-tap w-full rounded-2xl bg-amber-400 px-6 py-8 text-3xl font-bold text-gray-950 active:bg-amber-500"
      >
        Naap shuru
      </button>
    </main>
  );
}
