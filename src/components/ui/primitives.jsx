import { cn } from '../../lib/utils'

export function Card({ className, ...props }) {
  return (
    <div
      className={cn('rounded-2xl border border-[#BFDBFE] bg-white shadow-[0_1px_2px_rgba(11,31,82,0.05)]', className)}
      {...props}
    />
  )
}

export function Badge({ className, children, ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap',
        className
      )}
      {...props}
    >
      {children}
    </span>
  )
}

export function Input({ className, ...props }) {
  return (
    <input
      className={cn(
        'h-10 w-full min-w-0 rounded-xl border border-[#BFDBFE] bg-white px-3 text-base text-[#0B1F52] placeholder:text-[#334E88]/60 focus:border-[#1A5BFA] focus:outline-none focus:ring-2 focus:ring-[#1A5BFA]/20 disabled:bg-[#EFF5FF] disabled:text-[#334E88] sm:text-sm',
        className
      )}
      {...props}
    />
  )
}

export function Textarea({ className, ...props }) {
  return (
    <textarea
      className={cn(
        'w-full rounded-xl border border-[#BFDBFE] bg-white px-3 py-2 text-base text-[#0B1F52] placeholder:text-[#334E88]/60 focus:border-[#1A5BFA] focus:outline-none focus:ring-2 focus:ring-[#1A5BFA]/20 sm:text-sm',
        className
      )}
      {...props}
    />
  )
}

export function Select({ className, ...props }) {
  return (
    <select
      className={cn(
        'h-10 min-w-0 max-w-full rounded-xl border border-[#BFDBFE] bg-white px-3 text-base text-[#0B1F52] focus:border-[#1A5BFA] focus:outline-none focus:ring-2 focus:ring-[#1A5BFA]/20 sm:text-sm',
        className
      )}
      {...props}
    />
  )
}

export function Alert({ className, tone = 'info', ...props }) {
  const tones = {
    info: 'border-[#93C5FD] bg-[#BFDBFE]/45 text-[#0B1F52]',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    error: 'border-rose-200 bg-rose-50 text-rose-900',
    warning: 'border-amber-200 bg-amber-50 text-amber-900',
  }
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('rounded-xl border px-4 py-3 text-sm', tones[tone], className)}
      {...props}
    />
  )
}

export function Skeleton({ className }) {
  return <div aria-hidden="true" className={cn('skeleton-shimmer rounded-xl', className)} />
}

export function Spinner({ className }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent',
        className
      )}
    />
  )
}

export function TableSkeleton({ rows = 5 }) {
  return (
    <div aria-busy="true" aria-label="Loading records">
      {/* Mobile card skeleton */}
      <div className="divide-y divide-[#BFDBFE]/60 md:hidden">
        {Array.from({ length: Math.min(rows, 3) }).map((_, i) => (
          <div key={i} className="flex flex-col gap-2.5 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-3 w-20 rounded" />
                <Skeleton className="h-4 w-36 rounded" />
                <Skeleton className="h-3 w-28 rounded" />
              </div>
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <Skeleton className="h-3 w-40 rounded" />
            <div className="flex gap-2 pt-1">
              <Skeleton className="h-8 w-20 rounded-lg" />
              <Skeleton className="h-8 w-20 rounded-lg" />
            </div>
          </div>
        ))}
      </div>

      {/* Desktop table skeleton */}
      <div className="hidden overflow-x-auto md:block">
        <div className="border-b border-[#BFDBFE] bg-[#EFF5FF] px-4 py-3">
          <div className="grid grid-cols-6 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-3 w-16 rounded" />
            ))}
          </div>
        </div>
        <div className="divide-y divide-[#EFF5FF]">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="grid grid-cols-6 items-center gap-4 px-4 py-3.5">
              <Skeleton className="h-3.5 w-20 rounded" />
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-4 w-32 rounded" />
                <Skeleton className="h-3 w-24 rounded" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-3.5 w-28 rounded" />
                <Skeleton className="h-3 w-20 rounded" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-3.5 w-20 rounded" />
                <Skeleton className="h-3 w-24 rounded" />
              </div>
              <Skeleton className="h-5 w-20 rounded-full" />
              <div className="flex justify-end gap-1.5">
                <Skeleton className="h-8 w-16 rounded-lg" />
                <Skeleton className="h-8 w-16 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
