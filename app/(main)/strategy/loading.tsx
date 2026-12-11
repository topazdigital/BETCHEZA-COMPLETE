export default function Loading() {
  return (
    <div className="w-full animate-pulse px-3 py-4 sm:px-4 sm:py-6">
      <div className="mb-4 h-32 w-full rounded-2xl bg-muted" />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(240px,280px)_1fr_minmax(220px,280px)]">
        <div className="hidden h-64 rounded-xl bg-muted lg:block" />
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-14 w-full rounded-xl bg-muted" />
          ))}
        </div>
        <div className="hidden h-52 rounded-xl bg-muted lg:block" />
      </div>
    </div>
  );
}
