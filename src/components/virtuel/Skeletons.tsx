export function MatchGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-xl bg-[#0C171A] border border-[#182B30] p-3.5 space-y-3 animate-pulse"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="h-3.5 w-28 rounded bg-[#16282D]" />
            <div className="h-3.5 w-16 rounded bg-[#16282D]" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="h-11 rounded-lg bg-[#122226]" />
            <div className="h-11 rounded-lg bg-[#122226]" />
            <div className="h-11 rounded-lg bg-[#122226]" />
          </div>
          <div className="space-y-1.5">
            <div className="h-3 w-full rounded bg-[#142529]" />
            <div className="h-3 w-3/4 rounded bg-[#142529]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <div className="rounded-xl bg-[#0C171A] border border-[#182B30] overflow-hidden animate-pulse">
      <div className="h-10 bg-[#101F23] border-b border-[#182B30]" />
      <div className="divide-y divide-[#142529]">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-12 px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-4 w-5 rounded bg-[#16282D]" />
              <div className="h-4 w-32 rounded bg-[#16282D]" />
            </div>
            <div className="h-4 w-24 rounded bg-[#16282D]" />
          </div>
        ))}
      </div>
    </div>
  );
}
