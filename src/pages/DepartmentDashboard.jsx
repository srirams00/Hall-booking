import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Plus, ClockCounterClockwise, PencilSimple, XCircle } from '@phosphor-icons/react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import StatusBadge from '../components/StatusBadge'
import AuditDrawer from '../components/AuditDrawer'
import { Button } from '../components/ui/button'
import { Card, Alert, Input, Textarea, Skeleton } from '../components/ui/primitives'
import { Dialog } from '../components/ui/dialog'
import { formatDate, formatTime12h, isValidTimeRange, rangesOverlap } from '../utils/bookingUtils'

export default function DepartmentDashboard() {
  const { profile } = useAuth()
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [selectedBooking, setSelectedBooking] = useState(null)

  const [editTarget, setEditTarget] = useState(null)
  const [editForm, setEditForm] = useState({ date: '', start: '', end: '', title: '', audience: '', note: '' })
  const [approvedSlots, setApprovedSlots] = useState([])
  const [submitting, setSubmitting] = useState(false)

  const loadBookings = useCallback(async () => {
    if (!supabase || !profile?.department_id) {
      setLoading(false)
      return
    }
    const { data, error: fetchError } = await supabase
      .from('bookings')
      .select('*, hall:halls(id, name, capacity), department:departments(id, code, name)')
      .eq('department_id', profile.department_id)
      .order('created_at', { ascending: false })

    if (fetchError) setError(fetchError.message)
    else setBookings(data || [])
    setLoading(false)
  }, [profile?.department_id])

  useEffect(() => {
    const id = setTimeout(() => { loadBookings() }, 0)
    return () => clearTimeout(id)
  }, [loadBookings])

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
      .rpc('get_approved_slots', { p_hall_id: booking.hall_id, p_from_date: new Date().toISOString().split('T')[0] })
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
    loadBookings()
  }

  const handleCancel = async (bookingId) => {
    setError('')
    const { error: updateError } = await supabase
      .from('bookings')
      .update({ status: 'cancelled' })
      .eq('id', bookingId)
    if (updateError) {
      setError(updateError.message)
      return
    }
    loadBookings()
  }

  const counts = {
    total: bookings.length,
    pending: bookings.filter((b) => b.status === 'pending').length,
    rescheduled: bookings.filter((b) => b.status === 'rescheduled').length,
    approved: bookings.filter((b) => b.status === 'approved').length,
    declined: bookings.filter((b) => b.status === 'declined').length,
  }

  return (
    <div>
      {/* Cobalt Header Band */}
      <section className="bg-[#1A5BFA] py-8 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <div>
            <h1 className="text-3xl font-extrabold text-white">Department Bookings</h1>
            <p className="mt-1 text-sm text-white/85">
              {profile?.department?.name || profile?.display_name}
              {profile?.department?.code ? (
                <span className="ml-2 rounded bg-white/15 px-2 py-0.5 font-mono text-xs">{profile.department.code}</span>
              ) : null}
            </p>
          </div>
          <Link to="/halls">
            <Button variant="onBrand">
              <Plus size={16} weight="bold" />
              New Booking Request
            </Button>
          </Link>
        </div>
      </section>

      {/* #BFDBFE KPI Strip */}
      <section className="border-b border-[#93C5FD]/60 bg-[#BFDBFE]">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-3 px-4 py-4 sm:grid-cols-5 sm:px-6">
          {[
            { label: 'Total Requests', value: counts.total },
            { label: 'Pending Review', value: counts.pending },
            { label: 'Action Needed', value: counts.rescheduled },
            { label: 'Approved', value: counts.approved },
            { label: 'Declined', value: counts.declined },
          ].map((c) => (
            <div key={c.label} className="rounded-xl border border-white bg-white/95 px-4 py-3">
              <p className="text-xs font-semibold text-[#334E88]">{c.label}</p>
              <p className="mt-0.5 font-[var(--font-display)] text-2xl font-extrabold text-[#0B1F52] tabular-nums">
                {c.value}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 sm:px-6">
        {counts.rescheduled > 0 && (
          <Alert tone="info">
            <strong>Action needed:</strong> The Manager requested a date/time change on{' '}
            <strong>{counts.rescheduled}</strong> booking(s). Review the note and click{' '}
            <strong>Edit &amp; Resubmit</strong> to send it back for final approval.
          </Alert>
        )}
        {error && <Alert tone="error">{error}</Alert>}
        {message && <Alert tone="success">{message}</Alert>}

        <Card className="overflow-hidden">
          {loading ? (
            <div className="flex flex-col gap-3 p-6">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : bookings.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-semibold text-[#0B1F52]">No booking requests yet.</p>
              <Link to="/halls" className="mt-3 inline-block">
                <Button size="sm">Browse halls to submit your first request</Button>
              </Link>
            </div>
          ) : (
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
                  {bookings.map((b) => (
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
                          <Button variant="ghost" size="sm" onClick={() => setSelectedBooking(b)}>
                            <ClockCounterClockwise size={14} weight="bold" />
                            History
                          </Button>
                          {(b.status === 'pending' || b.status === 'rescheduled') && (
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
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setEditTarget(null)}>Cancel</Button>
              <Button type="submit" disabled={submitting || Boolean(resubmitConflict)}>
                {submitting ? 'Resubmitting...' : 'Resubmit for Approval'}
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      <AuditDrawer booking={selectedBooking} onClose={() => setSelectedBooking(null)} />
    </div>
  )
}
