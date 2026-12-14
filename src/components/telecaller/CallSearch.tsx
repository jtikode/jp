/** A plain GET form, so searching works on any phone without extra script. */
export function CallSearch({ query }: { query: string }) {
  return (
    <form className="flex gap-2" role="search">
      <input
        type="search"
        name="q"
        defaultValue={query}
        placeholder="Search shop name, code or phone"
        className="min-h-11 min-w-0 flex-1 rounded-xl border-2 border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
      />
      <button type="submit" className="min-h-11 rounded-xl bg-slate-800 px-4 text-sm font-semibold text-white">
        Search
      </button>
    </form>
  );
}
