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
  return <div className={cn('animate-pulse rounded-xl bg-[#BFDBFE]/55', className)} />
}
