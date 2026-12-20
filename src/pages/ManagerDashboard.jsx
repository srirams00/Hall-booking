import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  FilePdf,
  Plus,
  PencilSimple,
  Check,
  CalendarBlank,
  X,
  ClockCounterClockwise,
} from '@phosphor-icons/react'
import { supabase } from '../lib/supabase'
import StatusBadge from '../components/StatusBadge'
import AuditDrawer from '../components/AuditDrawer'
import { Button } from '../components/ui/button'
import { Card, Alert, Input, Textarea, Select, Skeleton } from '../components/ui/primitives'
import { Dialog } from '../components/ui/dialog'
import { HALL_IMAGE_OPTIONS } from '../utils/hallImages'
import {
  exportMonthlyReportPdf,
  findConflictingSlot,
  formatDate,
  formatTime12h,
  isValidTimeRange,
} from '../utils/bookingUtils'
import { cn } from '../lib/utils'

const EMPTY_HALL = {
  name: '',
  capacity: 150,
  has_ac: true,
  description: '',
  amenities: 'Projector, Sound System',
  image_key: 'sail',
  is_active: true,
}

export default function ManagerDashboard() {
  const [tab, setTab] = useState('requests')
  const [bookings, setBookings] = useState([])
  const [halls, setHalls] = useState([])
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [statusFilter, setStatusFilter] = useState('pending')
  const [selectedBooking, setSelectedBooking] = useState(null)

  const [declineTarget, setDeclineTarget] = useState(null)
  const [declineReason, setDeclineReason] = useState('')
  const [rescheduleTarget, setRescheduleTarget] = useState(null)
  const [rescheduleForm, setRescheduleForm] = useState({ date: '', start: '', end: '', note: '' })
  const [busyId, setBusyId] = useState(null)

  const [hallModalOpen, setHallModalOpen] = useState(false)
  const [editingHallId, setEditingHallId] = useState(null)
  const [hallForm, setHallForm] = useState(EMPTY_HALL)

  const now = new Date()
  const [reportMonth, setReportMonth] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  )
  const [exporting, setExporting] = useState(false)

  const loadAll = useCallback(async () => {
    if (!supabase) return
    setError('')
    const [bRes, hRes, dRes] = await Promise.all([
      supabase
        .from('bookings')
        .select('*, hall:halls(id, name), department:departments(id, code, name)')
        .order('created_at', { ascending: false }),
      supabase.from('halls').select('*').order('name'),
      supabase.from('departments').select('*').order('code'),
    ])
    if (bRes.error) setError(bRes.error.message)
    else setBookings(bRes.data || [])
    if (hRes.error) setError(hRes.error.message)
    else setHalls(hRes.data || [])
    if (dRes.error) setError(dRes.error.message)
    else setDepartments(dRes.data || [])
    setLoading(false)
  }, [])

  useEffect(() => {
    const id = setTimeout(() => { loadAll() }, 0)
    return () => clearTimeout(id)
  }, [loadAll])

  const filteredBookings = useMemo(() => {
    if (statusFilter === 'all') return bookings
    return bookings.filter((b) => b.status === statusFilter)
  }, [bookings, statusFilter])

  const reportBookings = useMemo(
    () => bookings.filter((b) => String(b.event_date || '').startsWith(reportMonth)),
    [bookings, reportMonth]
  )

  const handleDecision = async (bookingId, action, opts = {}) => {
    setError('')
    setMessage('')
    setBusyId(bookingId)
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
      setError(rpcError.message)
      return false
    }
    setMessage(
      action === 'approve'
        ? 'Booking accepted.'
        : action === 'decline'
          ? 'Booking declined.'
          : 'Date change request sent to department for confirmation.'
    )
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
          bookings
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

  const saveHall = async (e) => {
    e.preventDefault()
    setError('')
    const payload = {
      name: hallForm.name.trim(),
      capacity: Number(hallForm.capacity),
      has_ac: Boolean(hallForm.has_ac),
      description: hallForm.description.trim(),
      amenities: hallForm.amenities.split(',').map((s) => s.trim()).filter(Boolean),
      image_key: hallForm.image_key,
      is_active: Boolean(hallForm.is_active),
    }
    const { error: saveError } = editingHallId
      ? await supabase.from('halls').update(payload).eq('id', editingHallId)
      : await supabase.from('halls').insert(payload)

    if (saveError) {
      setError(saveError.message)
      return
    }
    setHallModalOpen(false)
    setMessage(editingHallId ? 'Hall updated.' : 'Hall added.')
    loadAll()
  }

  const handleExportPdf = async () => {
    setExporting(true)
    try {
      await exportMonthlyReportPdf({ bookings: reportBookings, monthLabel: reportMonth })
    } finally {
      setExporting(false)
    }
  }

  const counts = {
    pending: bookings.filter((b) => b.status === 'pending').length,
    rescheduled: bookings.filter((b) => b.status === 'rescheduled').length,
    approved: bookings.filter((b) => b.status === 'approved').length,
    declined: bookings.filter((b) => b.status === 'declined').length,
  }

  return (
    <div>
      {/* Cobalt Header Band */}
      <section className="bg-[#1A5BFA] py-8 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-4 px-4 sm:px-6">
          <div>
            <h1 className="text-3xl font-extrabold text-white">Manager Console</h1>
            <p className="mt-1 text-sm text-white/85">
              Accept, decline, or request date changes on department hall bookings.
            </p>
          </div>
          <div className="flex flex-wrap gap-1 rounded-xl bg-white/15 p-1">
            {[
              ['requests', `Requests (${counts.pending})`],
              ['halls', `Halls (${halls.length})`],
              ['departments', `Departments (${departments.length})`],
              ['reports', 'Reports'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={cn(
                  'rounded-lg px-3.5 py-1.5 text-sm font-semibold transition cursor-pointer',
                  tab === key ? 'bg-white text-[#1A5BFA]' : 'text-white/90 hover:bg-white/10'
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* #BFDBFE KPI Strip */}
      <section className="border-b border-[#93C5FD]/60 bg-[#BFDBFE]">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-3 px-4 py-4 sm:grid-cols-4 sm:px-6">
          {[
            { label: 'Pending Review', value: counts.pending },
            { label: 'Awaiting Dept Reply', value: counts.rescheduled },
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
        {error && <Alert tone="error">{error}</Alert>}
        {message && <Alert tone="success">{message}</Alert>}

        {loading ? (
          <Card className="flex flex-col gap-3 p-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </Card>
        ) : tab === 'requests' ? (
          <>
            <div className="flex flex-wrap gap-2">
              {['pending', 'rescheduled', 'approved', 'declined', 'cancelled', 'all'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={cn(
                    'rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition cursor-pointer',
                    statusFilter === st
                      ? 'bg-[#1A5BFA] text-white'
                      : 'bg-white text-[#0B1F52] ring-1 ring-[#BFDBFE] hover:bg-[#EFF5FF]'
                  )}
                >
                  {st}
                </button>
              ))}
            </div>

            <Card className="overflow-hidden">
              {filteredBookings.length === 0 ? (
                <p className="p-10 text-center text-sm text-[#334E88]">No bookings match this filter.</p>
              ) : (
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
                      {filteredBookings.map((b) => {
                        const conflict = b.status === 'pending' ? findConflictingSlot(b, bookings) : null
                        return (
                          <tr key={b.id} className="hover:bg-[#F5F9FF]">
                            <td className="px-4 py-3 font-mono text-xs text-[#334E88] tabular-nums">{b.booking_code}</td>
                            <td className="px-4 py-3">
                              <p className="font-semibold text-[#0B1F52]">{b.hall?.name}</p>
                              <p className="text-xs text-[#334E88] tabular-nums">{b.event_title} • {b.expected_audience} guests</p>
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
                                {b.status === 'pending' && (
                                  <Button
                                    variant="success"
                                    size="sm"
                                    disabled={busyId === b.id || Boolean(conflict)}
                                    onClick={() => handleDecision(b.id, 'approve')}
                                  >
                                    <Check size={14} weight="bold" /> Accept
                                  </Button>
                                )}
                                {(b.status === 'pending' || b.status === 'approved') && (
                                  <>
                                    <Button
                                      variant="accent"
                                      size="sm"
                                      disabled={busyId === b.id}
                                      onClick={() => openReschedule(b)}
                                    >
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
                                  <ClockCounterClockwise size={14} weight="bold" /> History
                                </Button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        ) : tab === 'halls' ? (
          <>
            <div className="flex justify-end">
              <Button
                onClick={() => {
                  setEditingHallId(null)
                  setHallForm(EMPTY_HALL)
                  setHallModalOpen(true)
                }}
              >
                <Plus size={16} weight="bold" /> Add Hall
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {halls.map((h) => (
                <Card key={h.id} className="flex flex-col gap-2 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-[#0B1F52]">{h.name}</h3>
                      <p className="text-xs text-[#334E88] tabular-nums">
                        {h.capacity} guests • {h.has_ac ? 'AC' : 'Non-AC'} • {h.is_active ? 'Active' : 'Inactive'}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit ${h.name}`}
                      onClick={() => {
                        setEditingHallId(h.id)
                        setHallForm({
                          name: h.name,
                          capacity: h.capacity,
                          has_ac: h.has_ac,
                          description: h.description || '',
                          amenities: (h.amenities || []).join(', '),
                          image_key: h.image_key || 'sail',
                          is_active: h.is_active,
                        })
                        setHallModalOpen(true)
                      }}
                    >
                      <PencilSimple size={16} weight="bold" />
                    </Button>
                  </div>
                  <p className="text-sm text-[#334E88]">{h.description}</p>
                </Card>
              ))}
            </div>
          </>
        ) : tab === 'departments' ? (
          <Card className="overflow-hidden">
            <div className="border-b border-[#BFDBFE] bg-[#EFF5FF] px-5 py-3 text-xs text-[#334E88]">
              Create each department&apos;s login in <strong>Supabase Dashboard → Authentication → Users</strong> using <code>&lt;code&gt;@sjc-hall.local</code> and link it in <code>public.profiles</code>.
            </div>
            <table className="min-w-full divide-y divide-[#BFDBFE] text-left text-sm">
              <thead className="bg-[#EFF5FF] text-xs font-bold uppercase tracking-wider text-[#334E88]">
                <tr>
                  <th className="px-5 py-3">ID Code</th>
                  <th className="px-5 py-3">Department Name</th>
                  <th className="px-5 py-3">Login Email Convention</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF5FF]">
                {departments.map((d) => (
                  <tr key={d.id}>
                    <td className="px-5 py-3 font-mono text-xs font-semibold text-[#1A5BFA]">{d.code}</td>
                    <td className="px-5 py-3 font-medium text-[#0B1F52]">{d.name}</td>
                    <td className="px-5 py-3 font-mono text-xs text-[#334E88]">{d.code.toLowerCase()}@sjc-hall.local</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        ) : (
          <Card className="flex flex-wrap items-center justify-between gap-4 p-6">
            <div className="flex items-center gap-3">
              <label className="text-sm font-semibold text-[#0B1F52]" htmlFor="mgr-month">Month:</label>
              <Input id="mgr-month" type="month" value={reportMonth} onChange={(e) => setReportMonth(e.target.value)} className="w-auto" />
              <span className="text-sm text-[#334E88] tabular-nums">{reportBookings.length} booking(s)</span>
            </div>
            <Button onClick={handleExportPdf} disabled={exporting}>
              <FilePdf size={17} weight="bold" />
              {exporting ? 'Preparing PDF...' : 'Export PDF Report'}
            </Button>
          </Card>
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
            The department will review, optionally edit, and resubmit for your final approval.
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

      <Dialog
        open={hallModalOpen}
        onClose={() => setHallModalOpen(false)}
        title={editingHallId ? 'Edit Hall' : 'Add Hall'}
      >
        <form onSubmit={saveHall} className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-[#0B1F52]">Hall Name</span>
              <Input required value={hallForm.name} onChange={(e) => setHallForm((f) => ({ ...f, name: e.target.value }))} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-[#0B1F52]">Capacity</span>
              <Input type="number" min="1" required value={hallForm.capacity} onChange={(e) => setHallForm((f) => ({ ...f, capacity: e.target.value }))} />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[#0B1F52]">Description</span>
            <Textarea rows={2} value={hallForm.description} onChange={(e) => setHallForm((f) => ({ ...f, description: e.target.value }))} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-[#0B1F52]">Amenities (comma-separated)</span>
              <Input value={hallForm.amenities} onChange={(e) => setHallForm((f) => ({ ...f, amenities: e.target.value }))} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-[#0B1F52]">Image Preset</span>
              <Select value={hallForm.image_key} onChange={(e) => setHallForm((f) => ({ ...f, image_key: e.target.value }))}>
                {HALL_IMAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </Select>
            </label>
          </div>
          <div className="flex gap-6 pt-1 text-sm text-[#0B1F52]">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={hallForm.has_ac} onChange={(e) => setHallForm((f) => ({ ...f, has_ac: e.target.checked }))} />
              Air-conditioned
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={hallForm.is_active} onChange={(e) => setHallForm((f) => ({ ...f, is_active: e.target.checked }))} />
              Active for booking
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setHallModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save Hall</Button>
          </div>
        </form>
      </Dialog>

      <AuditDrawer booking={selectedBooking} onClose={() => setSelectedBooking(null)} />
    </div>
  )
}
