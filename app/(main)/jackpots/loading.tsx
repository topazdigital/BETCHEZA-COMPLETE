export default function Loading() {
  return (
    <div id="jp" className="-mt-3 sm:-mt-4">
      <div className="mx-auto max-w-[1440px] animate-pulse space-y-2.5 px-2 py-3 sm:space-y-3 sm:px-4 sm:py-5">
        <div className="h-[150px] rounded-2xl bg-white/5 sm:h-[180px]" />
        <div className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-14 rounded-xl bg-white/5" />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-[132px] rounded-xl bg-white/5" />
          ))}
        </div>
        <div className="h-64 rounded-xl bg-white/5" />
      </div>
    </div>
  );
}
