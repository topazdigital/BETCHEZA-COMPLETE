export default function Loading() {
  return (
    <div className="animate-pulse space-y-3 p-4">
      <div className="h-24 w-full rounded-xl bg-muted" />
      <div className="h-8 w-48 rounded-lg bg-muted" />
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-16 w-full rounded-xl bg-muted" />
      ))}
    </div>
  );
}
