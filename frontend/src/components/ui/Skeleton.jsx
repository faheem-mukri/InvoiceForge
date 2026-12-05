import { cn } from '@/lib/utils';

// Animated loading placeholder matching semantic muted surface tokens.
export default function Skeleton({ className = '' }) {
  return (
    <div
      className={cn('animate-pulse motion-reduce:animate-none rounded-md bg-muted', className)}
    />
  );
}

export function SkeletonText({ lines = 3, className = '' }) {
  return (
    <div aria-busy="true" className={cn('space-y-2', className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          className={`h-3 ${i === lines - 1 ? 'w-2/3' : 'w-full'}`}
        />
      ))}
    </div>
  );
}

export function SkeletonCards({ count = 4 }) {
  return (
    <div aria-busy="true" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-lg border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-8 w-8 rounded-md" />
          </div>
          <Skeleton className="h-7 w-28 mt-4" />
          <Skeleton className="h-3 w-16 mt-2" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonTable({ rows = 5, columns = 5 }) {
  return (
    <div aria-busy="true" className="rounded-lg border border-border bg-card overflow-hidden">
      <div className="px-4 py-3 border-b border-border">
        <Skeleton className="h-3 w-24" />
      </div>
      <div className="divide-y divide-border/70">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex items-center gap-4 px-4 py-3.5">
            {Array.from({ length: columns }).map((_, c) => (
              <Skeleton
                key={c}
                className={`h-3 ${c === 0 ? 'w-24' : c === columns - 1 ? 'w-16 ml-auto' : 'flex-1'}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
