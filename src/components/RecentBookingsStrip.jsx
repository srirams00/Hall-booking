import {
  ArrowsClockwise,
  CheckCircle,
  Clock,
  ClockCounterClockwise,
  FilePdf,
  PencilSimple,
  Prohibit,
  WarningCircle,
  XCircle,
} from '@phosphor-icons/react'
import { Button } from './ui/button'
import { Skeleton, Spinner } from './ui/primitives'
import { formatDate, formatTime12h, getRecentDecisionLabel } from '../utils/bookingUtils'
import { cn } from '../lib/utils'

const RECENT_STATUS_META = {
  approved: {
    label: 'Approved',
    hint: 'Booking confirmed',
    border: 'border-l-emerald-500',
    headerBg: 'bg-emerald-50/85',
    text: 'text-emerald-900',
    iconColor: 'text-emerald-600',
    noteBg: 'bg-emerald-50/60 text-emerald-900 border-emerald-200/80',
    Icon: CheckCircle,
  },
  pending: {
    label: 'Manager Review',
    hint: 'Sent to the Hall Manager',
    border: 'border-l-amber-500',
    headerBg: 'bg-amber-50/85',
    text: 'text-amber-900',
    iconColor: 'text-amber-600',
    noteBg: 'bg-amber-50/60 text-amber-900 border-amber-200/80',
    Icon: Clock,
  },
  awaiting_principal: {
    label: 'Awaiting Principal',
    hint: 'Forwarded by the Hall Manager',
    border: 'border-l-sky-500',
    headerBg: 'bg-sky-50/85',
    text: 'text-sky-900',
    iconColor: 'text-sky-600',
    noteBg: 'bg-sky-50/60 text-sky-900 border-sky-200/80',
    Icon: Clock,
  },
  rescheduled: {
    label: 'Action Needed',
    hint: 'Date/time change requested',
    border: 'border-l-[#1A5BFA]',
    headerBg: 'bg-[#EFF5FF]',
    text: 'text-[#0B1F52]',
    iconColor: 'text-[#1A5BFA]',
    noteBg: 'bg-[#EFF5FF] text-[#0B1F52] border-[#93C5FD]',
    Icon: WarningCircle,
  },
  declined: {
    label: 'Declined',
    hint: 'Request not approved',
    border: 'border-l-rose-500',
    headerBg: 'bg-rose-50/85',
    text: 'text-rose-900',
    iconColor: 'text-rose-600',
    noteBg: 'bg-rose-50/70 text-rose-900 border-rose-200/80',
    Icon: XCircle,
  },
  cancelled: {
    label: 'Cancelled',
    hint: 'Withdrawn by department',
    border: 'border-l-slate-400',
    headerBg: 'bg-slate-50',
    text: 'text-slate-700',
    iconColor: 'text-slate-500',
    noteBg: 'bg-slate-50 text-slate-700 border-slate-200',
    Icon: Prohibit,
  },
}

const FALLBACK_META = {
  label: 'Unknown',
  hint: '',
  border: 'border-l-slate-300',
  headerBg: 'bg-slate-50',
  text: 'text-slate-700',
  iconColor: 'text-slate-500',
  noteBg: 'bg-slate-50 text-slate-700 border-slate-200',
  Icon: Clock,
}

function RecentBookingsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3" aria-busy="true" aria-label="Loading recent booking statuses">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border border-white bg-white/95 shadow-sm">
          <div className="flex items-center justify-between border-b border-[#EFF5FF] px-4 py-3">
            <Skeleton className="h-5 w-28 rounded-full" />
            <Skeleton className="h-3.5 w-20 rounded" />
          </div>
          <div className="flex flex-col gap-2.5 p-4">
            <Skeleton className="h-5 w-3/4 rounded" />
            <Skeleton className="h-4 w-1/2 rounded" />
            <Skeleton className="h-3.5 w-2/3 rounded" />
            <div className="mt-2 flex items-center justify-between border-t border-[#EFF5FF] pt-3">
              <Skeleton className="h-3.5 w-24 rounded" />
              <Skeleton className="h-8 w-20 rounded-lg" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export default function RecentBookingsStrip({
  bookings = [],
  loading = false,
  refreshing = false,
  downloadingId = null,
  onRefresh,
  onDownloadPdf,
  onResubmit,
  onViewHistory,
}) {
  if (!loading && bookings.length === 0) {
    return null
  }

  const gridClass =
    bookings.length === 1
      ? 'grid-cols-1 max-w-lg'
      : bookings.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 md:grid-cols-3'

  return (
    <section
      aria-labelledby="recent-requests-heading"
      className="w-full border-b border-[#93C5FD]/60 bg-[#BFDBFE]"
    >
      <div className="fluid-container py-5 sm:py-6">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2
              id="recent-requests-heading"
              className="text-base font-extrabold tracking-tight text-[#0B1F52] sm:text-lg"
            >
              Last 3 Requests
            </h2>
            <p className="text-xs font-medium text-[#334E88] sm:text-sm">
              Quick check on whether your newest hall bookings are confirmed
            </p>
          </div>
          {onRefresh && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onRefresh}
              disabled={loading || refreshing}
              className="border-white bg-white/95 text-[#0B1F52] hover:bg-white"
            >
              <ArrowsClockwise
                size={14}
                weight="bold"
                className={cn(refreshing && 'animate-spin')}
              />
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </Button>
          )}
        </div>

        {loading ? (
          <RecentBookingsSkeleton />
        ) : (
          <div className={cn('fade-in grid gap-3', gridClass)}>
            {bookings.map((b, index) => {
              const meta = RECENT_STATUS_META[b.status] || FALLBACK_META
              const StatusIcon = meta.Icon
              const decisionLabel = getRecentDecisionLabel(b)
              const showNote = Boolean(b.manager_note?.trim())
              const isLatest = index === 0

              return (
                <article
                  key={b.id}
                  className={cn(
                    'flex h-full flex-col overflow-hidden rounded-2xl border border-white border-l-4 bg-white shadow-[0_2px_8px_rgba(11,31,82,0.06)] transition hover:shadow-[0_6px_16px_rgba(11,31,82,0.1)]',
                    meta.border
                  )}
                >
                  {/* Status verdict header */}
                  <div
                    className={cn(
                      'flex items-start justify-between gap-2 border-b border-[#EFF5FF] px-4 py-3',
                      meta.headerBg
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <StatusIcon
                        size={22}
                        weight="fill"
                        aria-hidden="true"
                        className={cn('shrink-0', meta.iconColor)}
                      />
                      <div className="min-w-0 leading-tight">
                        <p className={cn('text-sm font-extrabold', meta.text)}>
                          {meta.label}
                        </p>
                        {meta.hint && (
                          <p className="text-[11px] font-medium text-[#334E88]">
                            {meta.hint}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {isLatest && (
                        <span className="rounded-full bg-[#1A5BFA] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                          Latest
                        </span>
                      )}
                      <span className="font-mono text-[11px] font-semibold text-[#334E88] tabular-nums">
                        {b.booking_code}
                      </span>
                    </div>
                  </div>

                  {/* Core booking details */}
                  <div className="flex flex-1 flex-col gap-2.5 p-4">
                    <div className="min-w-0">
                      <h3
                        title={b.event_title}
                        className="truncate text-base font-bold text-[#0B1F52]"
                      >
                        {b.event_title}
                      </h3>
                      <p className="mt-0.5 text-sm font-semibold text-[#334E88]">
                        {b.hall?.name}
                      </p>
                    </div>

                    <p className="text-xs font-medium text-[#0B1F52] tabular-nums">
                      <span>{formatDate(b.event_date)}</span>
                      <span className="mx-1.5 text-[#334E88]/60">•</span>
                      <span className="text-[#334E88]">
                        {formatTime12h(b.start_time)} – {formatTime12h(b.end_time)}
                      </span>
                    </p>

                    {showNote && (
                      <p
                        title={b.manager_note}
                        className={cn(
                          'line-clamp-2 rounded-lg border px-2.5 py-2 text-xs',
                          meta.noteBg
                        )}
                      >
                        <strong className="font-semibold">
                          {b.status === 'declined' ? 'Reason: ' : 'Manager note: '}
                        </strong>
                        {b.manager_note}
                      </p>
                    )}

                    {/* Footer timestamp & actions */}
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#EFF5FF] pt-3">
                      <span className="text-[11px] font-medium text-[#334E88] tabular-nums">
                        {decisionLabel}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {b.status === 'rescheduled' && onResubmit && (
                          <Button size="sm" onClick={() => onResubmit(b)}>
                            <PencilSimple size={14} weight="bold" />
                            Edit &amp; Resubmit
                          </Button>
                        )}
                        {onDownloadPdf && (
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={downloadingId === b.id}
                            title="Download permission letter PDF"
                            aria-label={`Download permission letter PDF for ${b.booking_code}`}
                            onClick={() => onDownloadPdf(b)}
                          >
                            {downloadingId === b.id ? <Spinner className="size-3.5" /> : <FilePdf size={14} weight="bold" />}
                            {downloadingId === b.id ? 'Preparing…' : 'PDF'}
                          </Button>
                        )}
                        {onViewHistory && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onViewHistory(b)}
                          >
                            <ClockCounterClockwise size={14} weight="bold" />
                            History
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
