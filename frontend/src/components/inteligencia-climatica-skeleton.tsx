import { Skeleton } from '@/src/components/ui/skeleton';

const BAR_HEIGHTS = [72, 118, 54, 146, 90, 132, 64, 108, 84, 126, 60, 96];

export function InteligenciaClimaticaSkeleton() {
  return (
    <div className="w-full space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="bg-white rounded-xl border border-stone-200 p-4 shadow-sm flex flex-col justify-between h-28"
          >
            <div className="flex justify-between items-start">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-7 w-7 rounded-md" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-3 w-36" />
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white border border-stone-200 rounded-xl p-4 shadow-sm">
        <div className="flex justify-between items-center mb-4">
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-4 w-40" />
        </div>
        <div className="h-64 w-full flex items-end justify-between gap-2 px-2">
          {BAR_HEIGHTS.map((height, idx) => (
            <div key={idx} className="flex-1 flex flex-col items-center gap-2">
              <Skeleton className="w-full rounded-t-sm" style={{ height: `${height}px` }} />
              <Skeleton className="h-3 w-8" />
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 md:gap-4">
        <div className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-4 shadow-sm h-64 flex flex-col justify-between">
          <Skeleton className="h-4 w-48" />
          <div className="space-y-3">
            {[82, 64, 52, 40, 30].map((w, idx) => (
              <div key={idx} className="flex items-center gap-3">
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-4 rounded-sm" style={{ width: `${w}%` }} />
              </div>
            ))}
          </div>
        </div>
        <div className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-4 shadow-sm h-64 flex flex-col justify-between">
          <Skeleton className="h-4 w-48" />
          <div className="space-y-3">
            {[76, 62, 48, 36, 26].map((w, idx) => (
              <div key={idx} className="flex items-center gap-3">
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-4 rounded-sm" style={{ width: `${w}%` }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
