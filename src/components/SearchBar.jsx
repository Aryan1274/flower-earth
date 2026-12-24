import { useState } from 'react';

export default function SearchBar({ onSearch, notFound }) {
  const [query, setQuery] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    onSearch?.(trimmed);
  };

  return (
    <div className="fixed top-3 right-3 z-40 flex flex-col items-end sm:top-5 sm:right-5">
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-1 rounded-full border border-white/20 bg-slate-950/70 px-2.5 py-1.5 shadow-lg backdrop-blur-md transition focus-within:border-sky-300/55 focus-within:shadow-[0_0_20px_rgba(86,200,255,0.25)] sm:gap-1.5 sm:px-3.5"
      >
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search..."
          autoComplete="off"
          spellCheck={false}
          aria-label="Search flower or friend name"
          className="w-24 bg-transparent text-xs text-white placeholder-slate-400 outline-none sm:w-48"
        />
        <button
          type="submit"
          aria-label="Search"
          className="flex h-6 w-6 items-center justify-center rounded-full text-sky-200 transition hover:bg-white/10 active:scale-90 cursor-pointer"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="h-3.5 w-3.5"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" strokeLinecap="round" />
          </svg>
        </button>
      </form>

      {notFound && (
        <div className="mt-1.5 rounded-full border border-rose-300/30 bg-slate-950/75 px-3 py-1 text-[11px] text-rose-200 backdrop-blur-md">
          No match found
        </div>
      )}
    </div>
  );
}
