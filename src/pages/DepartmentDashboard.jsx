import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Plus, ClockCounterClockwise, FilePdf, PencilSimple, XCircle } from '@phosphor-icons/react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import StatusBadge from '../components/StatusBadge'
import AuditDrawer from '../components/AuditDrawer'
import RecentBookingsStrip from '../components/RecentBookingsStrip'
import { Button } from '../components/ui/button'
import { Card, Alert, Input, Textarea, TableSkeleton, Spinner } from '../components/ui/primitives'
import { Dialog } from '../components/ui/dialog'
import {
  bookingToLetterDetails,
  exportPermissionLetterPdf,
  formatDate,
  formatTime12h,
  isValidTimeRange,
  rangesOverlap,
} from '../utils/bookingUtils'
import { getTodayIST } from '../utils/availabilityUtils'
import { cn } from '../lib/utils'
import { useIsDesktop } from '../lib/useIsDesktop'

const PAGE_SIZE = 25

const BOOKING_SELECT =
  'id, booking_code, hall_id, department_id, event_date, start_time, end_time, event_title, expected_audience, contact_name, faculty_id, contact_email, contact_phone, status, manager_note, created_at, updated_at, decided_at, hall:halls(id, name, capacity), department:departments(id, code, name)'

const EMPTY_COUNTS = {
  total: 0,
  pending: 0,
  awaiting_principal: 0,
  rescheduled: 0,
  approved: 0,
  declined: 0,
  cancelled: 0,
}

const DEPT_STATUS_FILTERS = [
  ['all', 'All', 'total'],
  ['approved', 'Approved', 'approved'],
  ['pending', 'Manager Review', 'pending'],
  ['awaiting_principal', 'Awaiting Principal', 'awaiting_principal'],
  ['rescheduled', 'Action Needed', 'rescheduled'],
  ['declined', 'Declined', 'declined'],
  ['cancelled', 'Cancelled', 'cancelled'],
]

export default function DepartmentDashboard() {
  const { profile } = useAuth()
  const isDesktop = useIsDesktop()
  const [bookings, setBookings] = useState([])
  const [recentBookings, setRecentBookings] = useState([])
  const [totalCount, setTotalCount] = useState(0)
  const [counts, setCounts] = useState(EMPTY_COUNTS)
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [summaryLoading, setSummaryLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [selectedBooking, setSelectedBooking] = useState(null)
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')

  const [editTarget, setEditTarget] = useState(null)
  const [editForm, setEditForm] = useState({ date: '', start: '', end: '', title: '', audience: '', note: '' })
  const [approvedSlots, setApprovedSlots] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [downloadingId, setDownloadingId] = useState(null)

  const loadSummary = useCallback(async ({ showRefresh = false } = {}) => {
    if (!supabase || !profile?.department_id) {
      setSummaryLoading(false)
      return
    }
    if (showRefresh) setRefreshing(true)

    const [recentRes, countRes] = await Promise.all([
      supabase
        .from('bookings')
        .select(BOOKING_SELECT)
        .eq('department_id', profile.department_id)
        .order('created_at', { ascending: false })
        .limit(3),
      supabase.rpc('get_booking_counts'),
    ])

    if (recentRes.error) setError(recentRes.error.message)
    else setRecentBookings(recentRes.data || [])

    if (!countRes.error && countRes.data) {
      setCounts({ ...EMPTY_COUNTS, ...countRes.data })
    }
    setSummaryLoading(false)
    setRefreshing(false)
  }, [profile?.department_id])

  const loadBookings = useCallback(async () => {
    if (!supabase || !profile?.department_id) {
      setLoading(false)
      return
    }
    const from = page * PAGE_SIZE
    const to = from + PAGE_SIZE - 1
    let query = supabase
      .from('bookings')
      .select(BOOKING_SELECT, { count: 'exact' })
      .eq('department_id', profile.department_id)
      .order('created_at', { ascending: false })
      .range(from, to)

    if (statusFilter !== 'all') query = query.eq('status', statusFilter)
    const q = search.trim()
    if (q) {
      query = query.or(`booking_code.ilike.%${q}%,event_title.ilike.%${q}%,contact_name.ilike.%${q}%`)
    }

    const listRes = await query

    if (listRes.error) setError(listRes.error.message)
    else {
      setBookings(listRes.data || [])
      setTotalCount(listRes.count || 0)
    }
    setLoading(false)
  }, [profile?.department_id, page, statusFilter, search])

  useEffect(() => {
    const id = setTimeout(() => { loadSummary() }, 0)
    return () => clearTimeout(id)
  }, [loadSummary])

  useEffect(() => {
    const id = setTimeout(() => { loadBookings() }, 0)
    return () => clearTimeout(id)
  }, [loadBookings])

  const handleRefresh = useCallback(async () => {
    setError('')
    await Promise.all([loadSummary({ showRefresh: true }), loadBookings()])
  }, [loadSummary, loadBookings])

  const focusActionNeeded = () => {
    setStatusFilter('rescheduled')
    setPage(0)
    const section = document.getElementById('all-bookings-heading')
    if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const openResubmit = (booking) => {
    setError('')
    setMessage('')
    setEditTarget(booking)
    setEditForm({
      date: booking.event_date,
      start: String(booking.start_time).slice(0, 5),
      end: String(booking.end_time).slice(0, 5),
      title: booking.event_title,
      audience: String(booking.expected_audience),
      note: '',
    })
    supabase
      .rpc('get_approved_slots', { p_hall_id: booking.hall_id, p_from_date: getTodayIST() })
      .then(({ data }) => setApprovedSlots(data || []))
  }

  const resubmitConflict =
    editTarget && isValidTimeRange(editForm.start, editForm.end)
      ? approvedSlots.find(
          (s) =>
            s.event_date === editForm.date &&
            rangesOverlap(editForm.start, editForm.end, s.start_time, s.end_time)
        )
      : null

  const handleDownloadPdf = async (booking) => {
    setError('')
    setDownloadingId(booking.id)
    try {
      const details = bookingToLetterDetails(
        booking,
        profile?.department?.name || profile?.display_name
      )
      await exportPermissionLetterPdf(details)
    } catch (err) {
      setError(err?.message || 'Unable to generate PDF right now.')
    } finally {
      setDownloadingId(null)
    }
  }

  const handleResubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!isValidTimeRange(editForm.start, editForm.end)) {
      setError('End time must be after start time.')
      return
    }
    if (resubmitConflict) {
      setError(`This slot overlaps with "${resubmitConflict.event_title}".`)
      return
    }
    setSubmitting(true)
    const { error: rpcError } = await supabase.rpc('resubmit_booking', {
      p_booking_id: editTarget.id,
      p_event_date: editForm.date,
      p_start_time: editForm.start,
      p_end_time: editForm.end,
      p_event_title: editForm.title.trim(),
      p_expected_audience: Number(editForm.audience),
      p_note: editForm.note.trim(),
    })
    setSubmitting(false)

    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setEditTarget(null)
    setMessage('Updated request resubmitted for Manager re-approval.')
    await Promise.all([loadSummary(), loadBookings()])
  }

  const handleCancel = async (bookingId) => {
    setError('')
    const previousBookings = bookings
    const previousRecent = recentBookings
    setBookings((list) => list.map((b) => (b.id === bookingId ? { ...b, status: 'cancelled' } : b)))
    setRecentBookings((list) => list.map((b) => (b.id === bookingId ? { ...b, status: 'cancelled' } : b)))
    const { error: rpcError } = await supabase.rpc('cancel_booking', {
      p_booking_id: bookingId,
      p_note: '',
    })
    if (rpcError) {
      setBookings(previousBookings)
      setRecentBookings(previousRecent)
      setError(rpcError.message)
      return
    }
    setMessage('Booking cancelled.')
    await Promise.all([loadSummary(), loadBookings()])
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  const filteredBookings = bookings

  return (
    <div>
      {/* Page Header Band */}
      <section className="w-full bg-white py-6 text-[#334E88] sm:py-8">
        <div className="fluid-container flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <h1 className="fluid-page-title pb-0.5 font-extrabold text-[#1A5BFA]">
              Department Bookings
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[#334E88]">
              <span>{profile?.department?.name || profile?.display_name}</span>
              {profile?.department?.code ? (
                <span className="rounded bg-[#BFDBFE] px-2 py-0.5 font-mono text-xs font-semibold text-[#0B1F52]">
                  {profile.department.code}
                </span>
              ) : null}
            </p>
          </div>
          <Link to="/halls" className="w-full shrink-0 sm:w-auto">
            <Button variant="primary" className="min-h-11 w-full sm:min-h-10 sm:w-auto">
              <Plus size={16} weight="bold" />
              New Booking Request
            </Button>
          </Link>
        </div>
      </section>

      {/* Priority Last 3 Requests Strip */}
      <RecentBookingsStrip
        bookings={recentBookings}
        loading={summaryLoading}
        refreshing={refreshing}
        downloadingId={downloadingId}
        onRefresh={handleRefresh}
        onDownloadPdf={handleDownloadPdf}
        onResubmit={openResubmit}
        onViewHistory={setSelectedBooking}
      />

      <section className="fluid-container flex flex-col gap-4 py-6 sm:py-8">
        {counts.rescheduled > 0 && (
          <Alert tone="info" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p>
              <strong>Action needed:</strong> The Manager requested a date/time change on{' '}
              <strong>{counts.rescheduled}</strong> booking(s). Review the note and click{' '}
              <strong>Edit &amp; Resubmit</strong> to send it back to the Hall Manager for review.
            </p>
            {statusFilter !== 'rescheduled' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={focusActionNeeded}
                className="shrink-0 self-start sm:self-center"
              >
                Show Action Needed
              </Button>
            )}
          </Alert>
        )}
        {error && <Alert tone="error">{error}</Alert>}
        {message && <Alert tone="success">{message}</Alert>}

        {!loading && counts.total > 0 && (
          <div className="flex flex-col gap-3">
            <h2 id="all-bookings-heading" className="text-base font-extrabold tracking-tight text-[#0B1F52] sm:text-lg">
              All Bookings
            </h2>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                {DEPT_STATUS_FILTERS.map(([key, label, countKey]) => {
                  const active = statusFilter === key
                  const countValue = counts[countKey] ?? 0
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => { setStatusFilter(key); setPage(0) }}
                      className={cn(
                        'inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
                        active
                          ? 'bg-[#1A5BFA] text-white'
                          : 'bg-white text-[#0B1F52] ring-1 ring-[#BFDBFE] hover:bg-[#EFF5FF]'
                      )}
                    >
                      <span>{label}</span>
                      <span
                        className={cn(
                          'rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums',
                          active ? 'bg-white/20 text-white' : 'bg-[#EFF5FF] text-[#334E88]'
                        )}
                      >
                        {countValue}
                      </span>
                    </button>
                  )
                })}
              </div>
              <Input
                aria-label="Search department bookings"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(0) }}
                placeholder="Search code, hall, event..."
                className="w-full sm:max-w-xs"
              />
            </div>
          </div>
        )}

        <Card className="overflow-hidden">
          {loading ? (
            <TableSkeleton rows={4} />
          ) : counts.total === 0 ? (
            <div className="p-8 text-center sm:p-12">
              <p className="text-sm font-semibold text-[#0B1F52]">No booking requests yet.</p>
              <Link to="/halls" className="mt-3 inline-block">
                <Button size="sm">Browse halls to submit your first request</Button>
              </Link>
            </div>
          ) : filteredBookings.length === 0 ? (
            <div className="p-8 text-center sm:p-12">
              <p className="text-sm font-semibold text-[#0B1F52]">No bookings match this filter.</p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-3"
                onClick={() => {
                  setStatusFilter('all')
                  setSearch('')
                }}
              >
                Show all bookings
              </Button>
            </div>
          ) : !isDesktop ? (
            <>
              {/* Mobile card layout */}
              <div className="divide-y divide-[#BFDBFE]">
                {filteredBookings.map((b) => (
                  <div key={b.id} className="flex flex-col gap-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-xs text-[#334E88] tabular-nums">{b.booking_code}</p>
                        <p className="font-bold text-[#0B1F52]">{b.hall?.name}</p>
                        <p className="text-sm text-[#334E88]">{b.event_title}</p>
                      </div>
                      <StatusBadge status={b.status} />
                    </div>
                    <div className="text-xs text-[#0B1F52] tabular-nums">
                      <span className="font-semibold">{formatDate(b.event_date)}</span>
                      <span className="mx-1.5 text-[#334E88]">•</span>
                      <span className="text-[#334E88]">{formatTime12h(b.start_time)} – {formatTime12h(b.end_time)}</span>
                    </div>
                    {b.manager_note && (
                      <p className="rounded-lg bg-[#EFF5FF] p-2.5 text-xs text-[#334E88]">
                        <strong className="text-[#0B1F52]">Manager note:</strong> {b.manager_note}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {b.status === 'rescheduled' && (
                        <Button size="sm" className="min-h-9 flex-1" onClick={() => openResubmit(b)}>
                          <PencilSimple size={14} weight="bold" />
                          Edit &amp; Resubmit
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        className="min-h-9"
                        disabled={downloadingId === b.id}
                        aria-label={`Download permission letter PDF for ${b.booking_code}`}
                        onClick={() => handleDownloadPdf(b)}
                      >
                        {downloadingId === b.id ? <Spinner className="size-3.5" /> : <FilePdf size={14} weight="bold" />}
                        {downloadingId === b.id ? 'Preparing…' : 'Download PDF'}
                      </Button>
                      <Button variant="secondary" size="sm" className="min-h-9" onClick={() => setSelectedBooking(b)}>
                        <ClockCounterClockwise size={14} weight="bold" />
                        History
                      </Button>
                      {(b.status === 'pending' || b.status === 'awaiting_principal' || b.status === 'rescheduled') && (
                        <Button variant="ghost" size="sm" className="min-h-9 text-rose-700 hover:bg-rose-50" onClick={() => handleCancel(b.id)}>
                          <XCircle size={14} weight="bold" />
                          Cancel
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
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
                      <th className="px-4 py-3">Hall</th>
                      <th className="px-4 py-3">Event</th>
                      <th className="px-4 py-3">Date &amp; Time</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Manager Note</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFF5FF]">
                    {filteredBookings.map((b) => (
                      <tr key={b.id} className="hover:bg-[#F5F9FF]">
                        <td className="px-4 py-3 font-mono text-xs text-[#334E88] tabular-nums">{b.booking_code}</td>
                        <td className="px-4 py-3 font-semibold text-[#0B1F52]">{b.hall?.name}</td>
                        <td className="px-4 py-3 text-[#0B1F52]">{b.event_title}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-[#0B1F52] tabular-nums">
                          <div className="font-medium">{formatDate(b.event_date)}</div>
                          <div className="text-xs text-[#334E88]">
                            {formatTime12h(b.start_time)} – {formatTime12h(b.end_time)}
                          </div>
                        </td>
                        <td className="px-4 py-3"><StatusBadge status={b.status} /></td>
                        <td className="max-w-xs px-4 py-3 text-xs text-[#334E88]">{b.manager_note || '—'}</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {b.status === 'rescheduled' && (
                              <Button size="sm" onClick={() => openResubmit(b)}>
                                <PencilSimple size={14} weight="bold" />
                                Edit &amp; Resubmit
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={downloadingId === b.id}
                              title="Download permission letter PDF"
                              aria-label={`Download permission letter PDF for ${b.booking_code}`}
                              onClick={() => handleDownloadPdf(b)}
                            >
                              {downloadingId === b.id ? <Spinner className="size-3.5" /> : <FilePdf size={14} weight="bold" />}
                              {downloadingId === b.id ? 'Preparing…' : 'PDF'}
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setSelectedBooking(b)}>
                              <ClockCounterClockwise size={14} weight="bold" />
                              History
                            </Button>
                            {(b.status === 'pending' || b.status === 'awaiting_principal' || b.status === 'rescheduled') && (
                              <Button variant="ghost" size="sm" className="text-rose-700 hover:bg-rose-50" onClick={() => handleCancel(b.id)}>
                                <XCircle size={14} weight="bold" />
                                Cancel
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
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
      </section>

      <Dialog
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Review & Resubmit Booking"
        subtitle={editTarget ? `${editTarget.booking_code} — ${editTarget.hall?.name}` : ''}
      >
        {editTarget && (
          <form onSubmit={handleResubmit} className="flex flex-col gap-4">
            {editTarget.manager_note && (
              <Alert tone="info">
                <strong>Manager request:</strong> {editTarget.manager_note}
              </Alert>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-semibold text-[#0B1F52]">Date</span>
                <Input type="date" required value={editForm.date} onChange={(e) => setEditForm((f) => ({ ...f, date: e.target.value }))} />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-semibold text-[#0B1F52]">Start</span>
                <Input type="time" required value={editForm.start} onChange={(e) => setEditForm((f) => ({ ...f, start: e.target.value }))} />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-semibold text-[#0B1F52]">End</span>
                <Input type="time" required value={editForm.end} onChange={(e) => setEditForm((f) => ({ ...f, end: e.target.value }))} />
              </label>
            </div>
            {resubmitConflict && (
              <Alert tone="error">
                Overlaps with approved booking &ldquo;{resubmitConflict.event_title}&rdquo; ({formatTime12h(resubmitConflict.start_time)}–{formatTime12h(resubmitConflict.end_time)}).
              </Alert>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-semibold text-[#0B1F52]">Event Title</span>
                <Input required value={editForm.title} onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))} />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-semibold text-[#0B1F52]">Expected Audience</span>
                <Input type="number" min="1" max={editTarget.hall?.capacity || 9999} required value={editForm.audience} onChange={(e) => setEditForm((f) => ({ ...f, audience: e.target.value }))} />
              </label>
            </div>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-[#0B1F52]">Reply Note to Manager (optional)</span>
              <Textarea rows={2} value={editForm.note} onChange={(e) => setEditForm((f) => ({ ...f, note: e.target.value }))} placeholder="Confirm the proposed date or explain your edits..." />
            </label>
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <Button variant="secondary" className="min-h-10 w-full sm:w-auto" onClick={() => setEditTarget(null)}>Cancel</Button>
              <Button type="submit" className="min-h-10 w-full sm:w-auto" disabled={submitting || Boolean(resubmitConflict)}>
                {submitting ? (
                  <>
                    <Spinner />
                    Resubmitting…
                  </>
                ) : (
                  'Resubmit for Approval'
                )}
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      <AuditDrawer
        booking={selectedBooking}
        onClose={() => setSelectedBooking(null)}
        onDownloadPdf={handleDownloadPdf}
        downloadingPdf={Boolean(selectedBooking && downloadingId === selectedBooking.id)}
      />
    </div>
  )
}
