import { useEffect, useState, useCallback } from 'react'
import {
  FilePdf,
  ClockCounterClockwise,
  ShieldCheck,
  Check,
  CalendarBlank,
  X,
} from '@phosphor-icons/react'
import { supabase } from '../lib/supabase'
import { sendBookingEmail } from '../lib/bookingEmail'
import { invalidateCache } from '../lib/cache'
import { useIsDesktop } from '../lib/useIsDesktop'
import StatusBadge from '../components/StatusBadge'
import AuditDrawer from '../components/AuditDrawer'
import { Button } from '../components/ui/button'
import { Card, Alert, Input, Select, Textarea, Skeleton, TableSkeleton, Spinner } from '../components/ui/primitives'
import { Dialog } from '../components/ui/dialog'
import {
  exportMonthlyReportPdf,
  fetchAllBookingsForPeriod,
  findConflictingSlot,
  formatDate,
  formatTime12h,
  isValidTimeRange,
} from '../utils/bookingUtils'
import { getCurrentMonthIST, getMonthDateRange, getTodayIST } from '../utils/availabilityUtils'

const PAGE_SIZE = 25
const EMPTY_COUNTS = {
  total: 0,
  pending: 0,
  awaiting_principal: 0,
  rescheduled: 0,
  approved: 0,
  declined: 0,
  cancelled: 0,
}

export default function PrincipalDashboard() {
  const isDesktop = useIsDesktop()
  const [bookings, setBookings] = useState([])
  const [approvedSlots, setApprovedSlots] = useState([])
  const [hallUtilization, setHallUtilization] = useState([])
  const [totalCount, setTotalCount] = useState(0)
  const [stats, setStats] = useState(EMPTY_COUNTS)
  const [page, setPage] = useState(0)
  const [halls, setHalls] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [statusFilter, setStatusFilter] = useState('awaiting_principal')
  const [hallFilter, setHallFilter] = useState('all')
  const [selectedBooking, setSelectedBooking] = useState(null)
  const [exporting, setExporting] = useState(false)

  const [busyId, setBusyId] = useState(null)
  const [declineTarget, setDeclineTarget] = useState(null)
  const [declineReason, setDeclineReason] = useState('')
  const [rescheduleTarget, setRescheduleTarget] = useState(null)
  const [rescheduleForm, setRescheduleForm] = useState({ date: '', start: '', end: '', note: '' })

  const [reportMonth, setReportMonth] = useState(() => getCurrentMonthIST())

  const loadAll = useCallback(async () => {
    if (!supabase) return
    const from = page * PAGE_SIZE
    const to = from + PAGE_SIZE - 1
    let bQuery = supabase
      .from('bookings')
      .select('id, booking_code, hall_id, department_id, event_date, start_time, end_time, event_title, expected_audience, contact_name, faculty_id, contact_email, contact_phone, status, manager_note, created_at, hall:halls(id, name), department:departments(id, code, name)', { count: 'exact' })
      .range(from, to)

    if (statusFilter !== 'all') bQuery = bQuery.eq('status', statusFilter)
    if (hallFilter !== 'all') bQuery = bQuery.eq('hall_id', hallFilter)
    bQuery = bQuery.order('event_date', { ascending: false })

    const [bRes, approvedRes, utilRes, countRes, hRes] = await Promise.all([
      bQuery,
      supabase
        .from('bookings')
        .select('id, booking_code, hall_id, event_date, start_time, end_time, status')
        .eq('status', 'approved')
        .gte('event_date', getTodayIST()),
      supabase.rpc('get_hall_utilization'),
      supabase.rpc('get_booking_counts'),
      supabase.from('halls').select('id, name').order('name'),
    ])
    if (bRes.error) setError(bRes.error.message)
    else {
      setBookings(bRes.data || [])
      setTotalCount(bRes.count || 0)
    }
    if (!approvedRes.error) setApprovedSlots(approvedRes.data || [])
    if (!utilRes.error && utilRes.data) {
      setHallUtilization(utilRes.data.map((r) => [r.hall_name, Number(r.booking_count)]))
    }
    if (!countRes.error && countRes.data) {
      setStats({ ...EMPTY_COUNTS, ...countRes.data })
    }
    if (hRes.error) setError(hRes.error.message)
    else setHalls(hRes.data || [])
    setLoading(false)
  }, [page, statusFilter, hallFilter])

  useEffect(() => {
    const id = setTimeout(() => { loadAll() }, 0)
    return () => clearTimeout(id)
  }, [loadAll])

  const handleDecision = async (bookingId, action, opts = {}) => {
    setError('')
    setMessage('')
    setBusyId(bookingId)
    const previous = bookings
    const nextStatus = action === 'approve' ? 'approved' : action === 'decline' ? 'declined' : 'rescheduled'
    setBookings((list) =>
      list.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              status: nextStatus,
              ...(opts.note ? { manager_note: opts.note } : {}),
              ...(opts.date ? { event_date: opts.date } : {}),
              ...(opts.start ? { start_time: opts.start } : {}),
              ...(opts.end ? { end_time: opts.end } : {}),
            }
          : b
      )
    )
    const { error: rpcError } = await supabase.rpc('decide_booking', {
      p_booking_id: bookingId,
      p_action: action,
      p_note: opts.note || '',
      p_new_date: opts.date || null,
      p_new_start_time: opts.start || null,
      p_new_end_time: opts.end || null,
    })
    setBusyId(null)

    if (rpcError) {
      setBookings(previous)
      setError(rpcError.message)
      return false
    }
    const baseMsg =
      action === 'approve'
        ? 'Booking accepted.'
        : action === 'decline'
          ? 'Booking declined.'
          : 'Date change request sent to department for confirmation.'
    invalidateCache('calendar:')
    const mailRes = await sendBookingEmail({ bookingId, kind: 'status_update' })
    if (mailRes.ok) {
      setMessage(`${baseMsg} Email notification sent to staff.`)
    } else {
      setMessage(baseMsg)
      setError(`Booking updated, but the email notification could not be sent: ${mailRes.error}`)
    }
    await loadAll()
    return true
  }

  const openReschedule = (booking) => {
    setError('')
    setRescheduleTarget(booking)
    setRescheduleForm({
      date: booking.event_date,
      start: String(booking.start_time).slice(0, 5),
      end: String(booking.end_time).slice(0, 5),
      note: '',
    })
  }

  const rescheduleConflict =
    rescheduleTarget && isValidTimeRange(rescheduleForm.start, rescheduleForm.end)
      ? findConflictingSlot(
          {
            id: rescheduleTarget.id,
            hall_id: rescheduleTarget.hall_id,
            event_date: rescheduleForm.date,
            start_time: rescheduleForm.start,
            end_time: rescheduleForm.end,
          },
          approvedSlots
        )
      : null

  const submitReschedule = async (e) => {
    e.preventDefault()
    if (!isValidTimeRange(rescheduleForm.start, rescheduleForm.end)) {
      setError('End time must be after start time.')
      return
    }
    const ok = await handleDecision(rescheduleTarget.id, 'reschedule', rescheduleForm)
    if (ok) setRescheduleTarget(null)
  }

  const filtered = bookings
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  const handleExportPdf = async () => {
    const range = getMonthDateRange(reportMonth)
    if (!range) return
    setExporting(true)
    setError('')
    try {
      const rows = await fetchAllBookingsForPeriod(supabase, range)
      await exportMonthlyReportPdf({
        bookings: rows,
        monthLabel: reportMonth,
        title: 'SJC Hall Utilization Report (Principal)',
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export report.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div>
      {/* Page Header Band */}
      <section className="w-full bg-white py-6 text-[#334E88] sm:py-8">
        <div className="fluid-container flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-end">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#BFDBFE] px-3 py-1 text-xs font-semibold text-[#0B1F52]">
              <ShieldCheck size={14} weight="bold" /> Principal Authority
            </span>
            <h1 className="fluid-page-title mt-2 pb-0.5 font-extrabold text-[#1A5BFA]">
              Principal Admin Dashboard
            </h1>
            <p className="mt-1 max-w-[60ch] text-sm text-[#334E88]">
              Review hall bookings, accept, decline, or request date changes, and inspect utilization history.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Input
              type="month"
              value={reportMonth}
              onChange={(e) => setReportMonth(e.target.value)}
              className="w-full border-[#BFDBFE] sm:w-auto"
            />
            <Button variant="primary" className="min-h-10 w-full shrink-0 sm:w-auto" onClick={handleExportPdf} disabled={exporting}>
              {exporting ? <Spinner /> : <FilePdf size={16} weight="bold" />}
              {exporting ? 'Preparing…' : 'Export PDF'}
            </Button>
          </div>
        </div>
      </section>

      {/* #BFDBFE KPI Strip */}
      <section className="w-full border-b border-[#93C5FD]/60 bg-[#BFDBFE]">
        <div className="fluid-container grid grid-cols-2 gap-3 py-4 sm:grid-cols-4">
          {[
            { label: 'Total Requests', value: stats.total, status: 'all' },
            { label: 'Awaiting Principal', value: stats.awaiting_principal, status: 'awaiting_principal' },
            { label: 'Approved', value: stats.approved, status: 'approved' },
            { label: 'Declined', value: stats.declined, status: 'declined' },
          ].map((c) => (
            <Button
              key={c.label}
              variant="secondary"
              aria-pressed={statusFilter === c.status}
              onClick={() => {
                setStatusFilter(c.status)
                setPage(0)
              }}
              className={`min-h-20 w-full flex-col items-start justify-center border px-4 py-3 text-left font-normal ${
                statusFilter === c.status
                  ? 'border-[#1A5BFA] bg-white ring-2 ring-[#1A5BFA]/20 hover:bg-white'
                  : 'border-white bg-white/95 hover:bg-white'
              }`}
            >
              <span className="text-xs font-semibold text-[#334E88]">{c.label}</span>
              <span className="fluid-kpi-value mt-0.5 font-[var(--font-display)] font-extrabold text-[#0B1F52] tabular-nums">
                {c.value}
              </span>
            </Button>
          ))}
        </div>
      </section>

      <section className="fluid-container flex flex-col gap-5 py-6 sm:py-8">
        {error && <Alert tone="error">{error}</Alert>}
        {message && <Alert tone="success">{message}</Alert>}

        {loading ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(240px,320px)_minmax(0,1fr)] xl:grid-cols-[minmax(260px,360px)_minmax(0,1fr)]">
            <Card className="flex flex-col gap-3 p-5">
              <Skeleton className="h-4 w-36 rounded" />
              <Skeleton className="h-4 w-full rounded" />
              <Skeleton className="h-4 w-5/6 rounded" />
              <Skeleton className="h-4 w-4/5 rounded" />
            </Card>
            <Card className="overflow-hidden">
              <TableSkeleton rows={5} />
            </Card>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(240px,320px)_minmax(0,1fr)] xl:grid-cols-[minmax(260px,360px)_minmax(0,1fr)]">
            <Card className="h-fit p-4 sm:p-5">
              <h2 className="text-sm font-bold text-[#0B1F52]">Hall Utilization (Approved)</h2>
              {hallUtilization.length === 0 ? (
                <p className="mt-3 text-xs text-[#334E88]">No approved bookings yet.</p>
              ) : (
                <ul className="mt-3 flex flex-col gap-2.5 text-sm">
                  {hallUtilization.map(([hallName, count]) => (
                    <li key={hallName} className="flex items-center justify-between gap-2">
                      <span className="truncate text-[#0B1F52]">{hallName}</span>
                      <span className="shrink-0 rounded-full bg-[#BFDBFE] px-2.5 py-0.5 text-xs font-bold text-[#0B1F52] tabular-nums">
                        {count}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <div className="flex min-w-0 flex-col gap-4">
              <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
                <Select aria-label="Filter bookings by status" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(0) }} className="w-full sm:w-auto">
                  <option value="all">All Statuses</option>
                  <option value="awaiting_principal">Awaiting Principal</option>
                  <option value="rescheduled">Rescheduled</option>
                  <option value="approved">Approved</option>
                  <option value="declined">Declined</option>
                  <option value="cancelled">Cancelled</option>
                </Select>
                <Select aria-label="Filter bookings by hall" value={hallFilter} onChange={(e) => { setHallFilter(e.target.value); setPage(0) }} className="w-full sm:w-auto">
                  <option value="all">All Halls</option>
                  {halls.map((h) => (
                    <option key={h.id} value={h.id}>{h.name}</option>
                  ))}
                </Select>
              </div>

              <Card className="overflow-hidden">
                {filtered.length === 0 ? (
                  <p className="p-8 text-center text-sm text-[#334E88] sm:p-10">No bookings found.</p>
                ) : !isDesktop ? (
                  <>
                    {/* Mobile card layout */}
                    <div className="divide-y divide-[#BFDBFE]">
                      {filtered.map((b) => {
                        const conflict = b.status === 'awaiting_principal' ? findConflictingSlot(b, approvedSlots) : null
                        return (
                          <div key={b.id} className="flex flex-col gap-3 p-4">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-mono text-xs text-[#334E88] tabular-nums">{b.booking_code}</p>
                                <p className="font-bold text-[#0B1F52]">{b.hall?.name}</p>
                                <p className="text-xs text-[#334E88]">{b.event_title}</p>
                                {conflict && (
                                  <p className="mt-1 text-xs font-semibold text-rose-700 tabular-nums">
                                    Conflicts with {conflict.booking_code}
                                  </p>
                                )}
                              </div>
                              <StatusBadge status={b.status} />
                            </div>
                            <div className="text-xs text-[#0B1F52]">
                              <p className="font-semibold">{b.department?.name || b.department?.code}</p>
                              <p className="text-[#334E88]">{b.contact_name}{b.faculty_id ? ` (${b.faculty_id})` : ''}</p>
                            </div>
                            <div className="text-xs text-[#0B1F52] tabular-nums">
                              <span className="font-semibold">{formatDate(b.event_date)}</span>
                              <span className="mx-1.5 text-[#334E88]">•</span>
                              <span className="text-[#334E88]">{formatTime12h(b.start_time)} – {formatTime12h(b.end_time)}</span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {b.status === 'awaiting_principal' && (
                                <Button
                                  variant="success"
                                  size="sm"
                                  className="min-h-9"
                                  disabled={busyId === b.id || Boolean(conflict)}
                                  onClick={() => handleDecision(b.id, 'approve')}
                                >
                                  <Check size={14} weight="bold" /> Accept
                                </Button>
                              )}
                              {(b.status === 'awaiting_principal' || b.status === 'approved') && (
                                <>
                                  <Button variant="accent" size="sm" className="min-h-9" disabled={busyId === b.id} onClick={() => openReschedule(b)}>
                                    <CalendarBlank size={14} weight="bold" /> Change Date
                                  </Button>
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    className="min-h-9"
                                    disabled={busyId === b.id}
                                    onClick={() => {
                                      setDeclineTarget(b)
                                      setDeclineReason('')
                                    }}
                                  >
                                    <X size={14} weight="bold" /> Decline
                                  </Button>
                                </>
                              )}
                              <Button variant="secondary" size="sm" className="min-h-9" onClick={() => setSelectedBooking(b)}>
                                <ClockCounterClockwise size={14} weight="bold" />
                                View Trail
                              </Button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </>
                ) : (
                  <>
                    {/* Tablet & Desktop table */}
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-[#BFDBFE] text-left text-sm">
                        <thead className="bg-[#EFF5FF] text-xs font-bold uppercase tracking-wider text-[#334E88]">
                          <tr>
                            <th className="px-4 py-3">Code</th>
                            <th className="px-4 py-3">Hall / Event</th>
                            <th className="px-4 py-3">Department / Faculty</th>
                            <th className="px-4 py-3">Date &amp; Time</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFF5FF]">
                          {filtered.map((b) => {
                            const conflict = b.status === 'awaiting_principal' ? findConflictingSlot(b, approvedSlots) : null
                            return (
                              <tr key={b.id} className="hover:bg-[#F5F9FF]">
                                <td className="px-4 py-3 font-mono text-xs text-[#334E88] tabular-nums">{b.booking_code}</td>
                                <td className="px-4 py-3">
                                  <p className="font-semibold text-[#0B1F52]">{b.hall?.name}</p>
                                  <p className="text-xs text-[#334E88]">{b.event_title}</p>
                                  {conflict && (
                                    <p className="mt-1 text-xs font-semibold text-rose-700 tabular-nums">
                                      Conflicts with {conflict.booking_code} ({formatTime12h(conflict.start_time)}–{formatTime12h(conflict.end_time)})
                                    </p>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-[#0B1F52]">
                                  <p className="font-medium">{b.department?.name || b.department?.code}</p>
                                  <p className="text-xs text-[#334E88]">
                                    {b.contact_name}{b.faculty_id ? ` (${b.faculty_id})` : ''}
                                  </p>
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-[#0B1F52] tabular-nums">
                                  <div className="font-medium">{formatDate(b.event_date)}</div>
                                  <div className="text-xs text-[#334E88]">
                                    {formatTime12h(b.start_time)} – {formatTime12h(b.end_time)}
                                  </div>
                                </td>
                                <td className="px-4 py-3"><StatusBadge status={b.status} /></td>
                                <td className="px-4 py-3 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    {b.status === 'awaiting_principal' && (
                                      <Button
                                        variant="success"
                                        size="sm"
                                        disabled={busyId === b.id || Boolean(conflict)}
                                        onClick={() => handleDecision(b.id, 'approve')}
                                      >
                                        <Check size={14} weight="bold" /> Accept
                                      </Button>
                                    )}
                                    {(b.status === 'awaiting_principal' || b.status === 'approved') && (
                                      <>
                                        <Button variant="accent" size="sm" disabled={busyId === b.id} onClick={() => openReschedule(b)}>
                                          <CalendarBlank size={14} weight="bold" /> Change Date
                                        </Button>
                                        <Button
                                          variant="danger"
                                          size="sm"
                                          disabled={busyId === b.id}
                                          onClick={() => {
                                            setDeclineTarget(b)
                                            setDeclineReason('')
                                          }}
                                        >
                                          <X size={14} weight="bold" /> Decline
                                        </Button>
                                      </>
                                    )}
                                    <Button variant="ghost" size="sm" onClick={() => setSelectedBooking(b)}>
                                      <ClockCounterClockwise size={14} weight="bold" />
                                      View Trail
                                    </Button>
                                  </div>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
                {!loading && totalCount > PAGE_SIZE && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#BFDBFE] bg-[#F5F9FF] px-4 py-3 text-xs text-[#334E88]">
                    <span className="tabular-nums">
                      Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, totalCount)} of {totalCount}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
                        Previous
                      </Button>
                      <span className="font-semibold text-[#0B1F52] tabular-nums">
                        {page + 1} / {totalPages}
                      </span>
                      <Button variant="secondary" size="sm" disabled={page + 1 >= totalPages} onClick={() => setPage((p) => p + 1)}>
                        Next
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            </div>
          </div>
        )}
      </section>

      <Dialog
        open={Boolean(declineTarget)}
        onClose={() => setDeclineTarget(null)}
        title={declineTarget ? `Decline ${declineTarget.booking_code}` : 'Decline'}
        subtitle={declineTarget ? `${declineTarget.event_title} — ${declineTarget.hall?.name}` : ''}
      >
        <div className="flex flex-col gap-4">
          <Textarea
            rows={3}
            required
            value={declineReason}
            onChange={(e) => setDeclineReason(e.target.value)}
            placeholder="Explain why this booking is declined..."
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeclineTarget(null)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={!declineReason.trim()}
              onClick={async () => {
                const ok = await handleDecision(declineTarget.id, 'decline', { note: declineReason })
                if (ok) setDeclineTarget(null)
              }}
            >
              Confirm Decline
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title="Request Date Change"
        subtitle={rescheduleTarget ? `${rescheduleTarget.booking_code} — ${rescheduleTarget.hall?.name}` : ''}
      >
        <form onSubmit={submitReschedule} className="flex flex-col gap-4">
          <p className="text-xs text-[#334E88]">
            The department will review, optionally edit, and resubmit for final approval.
          </p>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[#0B1F52]">Proposed Date</span>
            <Input type="date" required value={rescheduleForm.date} onChange={(e) => setRescheduleForm((f) => ({ ...f, date: e.target.value }))} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-[#0B1F52]">Start Time</span>
              <Input type="time" required value={rescheduleForm.start} onChange={(e) => setRescheduleForm((f) => ({ ...f, start: e.target.value }))} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-[#0B1F52]">End Time</span>
              <Input type="time" required value={rescheduleForm.end} onChange={(e) => setRescheduleForm((f) => ({ ...f, end: e.target.value }))} />
            </label>
          </div>
          {rescheduleConflict && (
            <Alert tone="error">
              Conflicts with approved booking {rescheduleConflict.booking_code} ({formatTime12h(rescheduleConflict.start_time)}–{formatTime12h(rescheduleConflict.end_time)}).
            </Alert>
          )}
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[#0B1F52]">Note for Department (optional)</span>
            <Textarea rows={2} value={rescheduleForm.note} onChange={(e) => setRescheduleForm((f) => ({ ...f, note: e.target.value }))} placeholder="Reason for suggesting this date/time..." />
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRescheduleTarget(null)}>Cancel</Button>
            <Button type="submit" disabled={Boolean(rescheduleConflict)}>Send Change Request</Button>
          </div>
        </form>
      </Dialog>

      <AuditDrawer booking={selectedBooking} onClose={() => setSelectedBooking(null)} />
    </div>
  )
}
