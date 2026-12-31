import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  FilePdf,
  Plus,
  PencilSimple,
  Trash,
  PaperPlaneTilt,
  CalendarBlank,
  X,
  ClockCounterClockwise,
} from '@phosphor-icons/react'
import { supabase } from '../lib/supabase'
import { sendBookingEmail } from '../lib/bookingEmail'
import { invalidateCache } from '../lib/cache'
import StatusBadge from '../components/StatusBadge'
import AuditDrawer from '../components/AuditDrawer'
import { Button } from '../components/ui/button'
import { Card, Alert, Input, Textarea, Select, TableSkeleton, Spinner } from '../components/ui/primitives'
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
import { cn } from '../lib/utils'
import { useIsDesktop } from '../lib/useIsDesktop'
import { getHallImage } from '../utils/hallImages'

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

const EMPTY_HALL = {
  name: '',
  capacity: 150,
  has_ac: true,
  description: '',
  did_you_know: '',
  amenities: 'Projector, Sound System',
  image_key: '',
  is_active: true,
}

async function getEdgeFunctionErrorMessage(error) {
  const response = error?.context
  if (!response || typeof response.text !== 'function') {
    return error?.message || 'Failed to save department.'
  }

  const responseText = await response.text()
  if (!responseText) return error?.message || 'Failed to save department.'

  try {
    const responseBody = JSON.parse(responseText)
    if (typeof responseBody?.error === 'string') return responseBody.error
  } catch {
    return responseText
  }

  return error?.message || responseText
}

export default function ManagerDashboard() {
  const isDesktop = useIsDesktop()
  const [tab, setTab] = useState('requests')
  const [bookings, setBookings] = useState([])
  const [approvedSlots, setApprovedSlots] = useState([])
  const [totalCount, setTotalCount] = useState(0)
  const [counts, setCounts] = useState(EMPTY_COUNTS)
  const [page, setPage] = useState(0)
  const [halls, setHalls] = useState([])
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [statusFilter, setStatusFilter] = useState('pending')
  const [requestSearch, setRequestSearch] = useState('')
  const [selectedBooking, setSelectedBooking] = useState(null)

  const [declineTarget, setDeclineTarget] = useState(null)
  const [declineReason, setDeclineReason] = useState('')
  const [rescheduleTarget, setRescheduleTarget] = useState(null)
  const [rescheduleForm, setRescheduleForm] = useState({ date: '', start: '', end: '', note: '' })
  const [busyId, setBusyId] = useState(null)

  const [hallModalOpen, setHallModalOpen] = useState(false)
  const [editingHallId, setEditingHallId] = useState(null)
  const [hallForm, setHallForm] = useState(EMPTY_HALL)
  const [editingHallImageKey, setEditingHallImageKey] = useState('')
  const [hallError, setHallError] = useState('')
  const [savingHall, setSavingHall] = useState(false)
  const [deleteHallTarget, setDeleteHallTarget] = useState(null)
  const [deleteHallError, setDeleteHallError] = useState('')
  const [deletingHallId, setDeletingHallId] = useState(null)

  // Department CRUD state
  const [deptSearch, setDeptSearch] = useState('')
  const [deptModalOpen, setDeptModalOpen] = useState(false)
  const [editingDeptId, setEditingDeptId] = useState(null)
  const [deptForm, setDeptForm] = useState({ code: '', name: '', email: '', password: '' })
  const [deptFieldReady, setDeptFieldReady] = useState({
    code: false,
    name: false,
    email: false,
    password: false,
  })
  const [deptError, setDeptError] = useState('')
  const [savingDept, setSavingDept] = useState(false)
  const [deleteDeptTarget, setDeleteDeptTarget] = useState(null)
  const [deleteDeptError, setDeleteDeptError] = useState('')
  const [deletingDeptId, setDeletingDeptId] = useState(null)

  const [reportMonth, setReportMonth] = useState(() => getCurrentMonthIST())
  const [exporting, setExporting] = useState(false)

  const loadAll = useCallback(async () => {
    if (!supabase) return
    setError('')
    const from = page * PAGE_SIZE
    const to = from + PAGE_SIZE - 1
    let bQuery = supabase
      .from('bookings')
      .select('id, booking_code, hall_id, department_id, event_date, start_time, end_time, event_title, expected_audience, contact_name, faculty_id, contact_email, contact_phone, status, manager_note, created_at, hall:halls(id, name), department:departments(id, code, name)', { count: 'exact' })
      .range(from, to)

    if (statusFilter !== 'all') bQuery = bQuery.eq('status', statusFilter)
    bQuery = bQuery.order('created_at', { ascending: false })

    const q = requestSearch.trim()
    if (q) {
      bQuery = bQuery.or(`booking_code.ilike.%${q}%,event_title.ilike.%${q}%,contact_name.ilike.%${q}%`)
    }

    const [bRes, approvedRes, countRes, hRes, dRes] = await Promise.all([
      bQuery,
      supabase
        .from('bookings')
        .select('id, booking_code, hall_id, event_date, start_time, end_time, status')
        .eq('status', 'approved')
        .gte('event_date', getTodayIST()),
      supabase.rpc('get_booking_counts'),
      supabase.from('halls').select('id, name, capacity, has_ac, description, did_you_know, amenities, image_key, is_active').order('name'),
      supabase
        .from('departments')
        .select('id, code, name, profiles(id, email, role)')
        .order('code'),
    ])
    if (bRes.error) setError(bRes.error.message)
    else {
      setBookings(bRes.data || [])
      setTotalCount(bRes.count || 0)
    }
    if (!approvedRes.error) setApprovedSlots(approvedRes.data || [])
    if (!countRes.error && countRes.data) {
      setCounts({ ...EMPTY_COUNTS, ...countRes.data })
    }
    if (hRes.error) setError(hRes.error.message)
    else setHalls(hRes.data || [])
    if (dRes.error) setError(dRes.error.message)
    else setDepartments(dRes.data || [])
    setLoading(false)
  }, [page, statusFilter, requestSearch])

  useEffect(() => {
    const id = setTimeout(() => { loadAll() }, 0)
    return () => clearTimeout(id)
  }, [loadAll])

  const filteredBookings = bookings
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  const handleDecision = async (bookingId, action, opts = {}) => {
    setError('')
    setMessage('')
    setBusyId(bookingId)
    const previous = bookings
    const nextStatus =
      action === 'forward'
        ? 'awaiting_principal'
        : action === 'approve'
          ? 'approved'
          : action === 'decline'
            ? 'declined'
            : 'rescheduled'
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
      action === 'forward'
        ? 'Booking forwarded to the Principal.'
        : action === 'approve'
          ? 'Booking accepted.'
          : action === 'decline'
            ? 'Booking declined.'
            : 'Date change request sent to department for confirmation.'
    invalidateCache('calendar:')
    if (action === 'forward') {
      setMessage(baseMsg)
    } else {
      const mailRes = await sendBookingEmail({ bookingId, kind: 'status_update' })
      if (mailRes.ok) {
        setMessage(`${baseMsg} Email notification sent to staff.`)
      } else {
        setMessage(baseMsg)
        setError(`Booking updated, but the email notification could not be sent: ${mailRes.error}`)
      }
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

  const saveHall = async (e) => {
    e.preventDefault()
    setError('')
    setHallError('')
    setSavingHall(true)
    const trimmedImageKey = hallForm.image_key.trim()
    const trimmedDidYouKnow = hallForm.did_you_know.trim()
    const hasDidYouKnowColumn =
      halls.length === 0 || halls.some((h) => Object.prototype.hasOwnProperty.call(h, 'did_you_know'))
    const payload = {
      name: hallForm.name.trim(),
      capacity: Number(hallForm.capacity),
      has_ac: Boolean(hallForm.has_ac),
      description: hallForm.description.trim(),
      amenities: hallForm.amenities.split(',').map((s) => s.trim()).filter(Boolean),
      is_active: Boolean(hallForm.is_active),
    }
    if (hasDidYouKnowColumn || trimmedDidYouKnow) {
      payload.did_you_know = trimmedDidYouKnow
    }
    if (!editingHallId || trimmedImageKey) {
      payload.image_key = trimmedImageKey
    }

    const persistHall = (data) =>
      editingHallId
        ? supabase.from('halls').update(data).eq('id', editingHallId)
        : supabase.from('halls').insert(data)

    let { error: saveError } = await persistHall(payload)

    const isMissingDidYouKnow =
      saveError && /did_you_know/i.test(saveError.message || '') && /schema cache|column/i.test(saveError.message || '')

    if (isMissingDidYouKnow && !trimmedDidYouKnow && 'did_you_know' in payload) {
      const retryPayload = { ...payload }
      delete retryPayload.did_you_know
      ;({ error: saveError } = await persistHall(retryPayload))
    }

    setSavingHall(false)

    if (saveError) {
      if (isMissingDidYouKnow && trimmedDidYouKnow) {
        setHallError(
          'Your database is missing the "did_you_know" column. Run supabase/migrations/004_hall_facts_calendar.sql in Supabase SQL Editor, or leave "Did you know?" blank to save other changes.'
        )
      } else {
        setHallError(saveError.message)
      }
      return
    }
    setHallError('')
    setHallModalOpen(false)
    setEditingHallImageKey('')
    setMessage(editingHallId ? 'Hall updated.' : 'Hall added.')
    invalidateCache('halls:')
    loadAll()
  }

  const deleteHall = async () => {
    if (!deleteHallTarget) return

    setDeleteHallError('')
    setDeletingHallId(deleteHallTarget.id)
    const { error: deleteError } = await supabase
      .from('halls')
      .delete()
      .eq('id', deleteHallTarget.id)
      .select('id')
      .single()
    setDeletingHallId(null)

    if (deleteError) {
      setDeleteHallError(
        `Could not delete "${deleteHallTarget.name}". It may be linked to existing bookings. ${deleteError.message}`
      )
      return
    }

    setDeleteHallTarget(null)
    setMessage(`Hall "${deleteHallTarget.name}" deleted.`)
    invalidateCache('halls:')
    await loadAll()
  }

  const handleExportPdf = async () => {
    const range = getMonthDateRange(reportMonth)
    if (!range) return
    setExporting(true)
    setError('')
    try {
      const rows = await fetchAllBookingsForPeriod(supabase, range)
      await exportMonthlyReportPdf({ bookings: rows, monthLabel: reportMonth })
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
            <h1 className="fluid-page-title pb-0.5 font-extrabold text-[#1A5BFA]">
              Manager Console
            </h1>
            <p className="mt-1 text-sm text-[#334E88]">
              Review department requests, forward them to the Principal, or request changes.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center lg:w-auto">
            <Link to="/halls" className="w-full shrink-0 sm:w-auto">
              <Button variant="secondary" size="sm" className="min-h-10 w-full sm:w-auto">
                <Plus size={15} weight="bold" />
                Book for Department
              </Button>
            </Link>
            <div className="grid w-full grid-cols-2 gap-1 rounded-xl border border-[#BFDBFE] bg-[#EFF5FF] p-1 sm:flex sm:w-auto sm:flex-wrap">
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
                  'min-h-9 rounded-lg px-3 py-1.5 text-center text-xs font-semibold whitespace-nowrap transition cursor-pointer sm:px-3.5 sm:text-sm',
                  tab === key
                    ? 'bg-[#1A5BFA] text-white shadow-sm'
                    : 'text-[#334E88] hover:bg-[#BFDBFE]/50 hover:text-[#0B1F52]'
                )}
              >
                {label}
              </button>
            ))}
            </div>
          </div>
        </div>
      </section>

      {/* #BFDBFE KPI Strip */}
      <section className="w-full border-b border-[#93C5FD]/60 bg-[#BFDBFE]">
        <div className="fluid-container grid grid-cols-2 gap-3 py-4 sm:grid-cols-4">
          {[
            { key: 'pending', label: 'Manager Review', value: counts.pending },
            { key: 'awaiting_principal', label: 'Awaiting Principal', value: counts.awaiting_principal },
            { key: 'rescheduled', label: 'Awaiting Dept Reply', value: counts.rescheduled },
            { key: 'approved', label: 'Approved', value: counts.approved },
            { key: 'declined', label: 'Declined', value: counts.declined },
          ].map((c) => {
            const active = tab === 'requests' && statusFilter === c.key
            return (
              <button
                key={c.key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setTab('requests')
                  setStatusFilter(c.key)
                  setPage(0)
                }}
                className={cn(
                  'cursor-pointer rounded-xl border px-4 py-3 text-left transition hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1A5BFA]',
                  active
                    ? 'border-[#1A5BFA] bg-white ring-2 ring-[#1A5BFA]/25'
                    : 'border-white bg-white/95 hover:border-[#1A5BFA]/50'
                )}
              >
                <p className="text-xs font-semibold text-[#334E88]">{c.label}</p>
                <p className="fluid-kpi-value mt-0.5 font-[var(--font-display)] font-extrabold text-[#0B1F52] tabular-nums">
                  {c.value}
                </p>
              </button>
            )
          })}
        </div>
      </section>

      <section className="fluid-container flex flex-col gap-4 py-6 sm:py-8">
        {error && <Alert tone="error">{error}</Alert>}
        {message && <Alert tone="success">{message}</Alert>}

        {loading ? (
          <Card className="overflow-hidden">
            <TableSkeleton rows={5} />
          </Card>
        ) : tab === 'requests' ? (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                {[
                  ['pending', 'Manager Review'],
                  ['awaiting_principal', 'Awaiting Principal'],
                  ['rescheduled', 'Awaiting Dept Reply'],
                  ['approved', 'Approved'],
                  ['declined', 'Declined'],
                  ['cancelled', 'Cancelled'],
                  ['all', 'All'],
                ].map(([st, label]) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => { setStatusFilter(st); setPage(0) }}
                    className={cn(
                      'min-h-9 rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition cursor-pointer',
                      statusFilter === st
                        ? 'bg-[#1A5BFA] text-white'
                        : 'bg-white text-[#0B1F52] ring-1 ring-[#BFDBFE] hover:bg-[#EFF5FF]'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <Input
                aria-label="Search booking requests"
                value={requestSearch}
                onChange={(e) => { setRequestSearch(e.target.value); setPage(0) }}
                placeholder="Search code, hall, event, faculty..."
                className="w-full sm:max-w-xs"
              />
            </div>

            <Card className="overflow-hidden">
              {filteredBookings.length === 0 ? (
                <p className="p-8 text-center text-sm text-[#334E88] sm:p-10">No bookings match this filter.</p>
              ) : !isDesktop ? (
                <>
                  {/* Mobile card layout */}
                  <div className="divide-y divide-[#BFDBFE]">
                    {filteredBookings.map((b) => {
                      const conflict = b.status === 'pending' ? findConflictingSlot(b, approvedSlots) : null
                      return (
                        <div key={b.id} className="flex flex-col gap-3 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-mono text-xs text-[#334E88] tabular-nums">{b.booking_code}</p>
                              <p className="font-bold text-[#0B1F52]">{b.hall?.name}</p>
                              <p className="text-xs text-[#334E88] tabular-nums">{b.event_title} • {b.expected_audience} guests</p>
                            </div>
                            <StatusBadge status={b.status} />
                          </div>
                          {conflict && (
                            <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 tabular-nums">
                              Conflicts with {conflict.booking_code} ({formatTime12h(conflict.start_time)}–{formatTime12h(conflict.end_time)})
                            </p>
                          )}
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
                            {b.status === 'pending' && (
                              <Button
                                variant="success"
                                size="sm"
                                className="min-h-9"
                                disabled={busyId === b.id}
                                onClick={() => handleDecision(b.id, 'forward')}
                              >
                                <PaperPlaneTilt size={14} weight="bold" /> Send to Principal
                              </Button>
                            )}
                            {(b.status === 'pending' || b.status === 'approved') && (
                              <>
                                <Button
                                  variant="accent"
                                  size="sm"
                                  className="min-h-9"
                                  disabled={busyId === b.id}
                                  onClick={() => openReschedule(b)}
                                >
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
                              <ClockCounterClockwise size={14} weight="bold" /> History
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
                        {filteredBookings.map((b) => {
                          const conflict = b.status === 'pending' ? findConflictingSlot(b, approvedSlots) : null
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
                                      disabled={busyId === b.id}
                                      onClick={() => handleDecision(b.id, 'forward')}
                                    >
                                      <PaperPlaneTilt size={14} weight="bold" /> Send to Principal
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
          </>
        ) : tab === 'halls' ? (
          <>
            <div className="flex justify-end">
              <Button
                className="w-full sm:w-auto"
                onClick={() => {
                  setEditingHallId(null)
                  setHallForm(EMPTY_HALL)
                  setEditingHallImageKey('')
                  setHallError('')
                  setHallModalOpen(true)
                }}
              >
                <Plus size={16} weight="bold" /> Add Hall
              </Button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 3xl:grid-cols-5 2xl:gap-6">
              {halls.map((h) => (
                <Card key={h.id} className="flex h-full flex-col gap-2 overflow-hidden p-4 sm:p-5">
                  <img
                    src={getHallImage(h.image_key)}
                    alt={h.name}
                    width={900}
                    height={563}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[16/10] w-full rounded-lg bg-[#EFF5FF] object-cover"
                  />
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-bold text-[#0B1F52]">{h.name}</h2>
                      <p className="text-xs text-[#334E88] tabular-nums">
                        {h.capacity} guests • {h.has_ac ? 'AC' : 'Non-AC'} • {h.is_active ? 'Active' : 'Inactive'}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit ${h.name}`}
                        onClick={() => {
                          setEditingHallId(h.id)
                          setEditingHallImageKey(h.image_key || '')
                          setHallForm({
                            name: h.name,
                            capacity: h.capacity,
                            has_ac: h.has_ac,
                            description: h.description || '',
                            did_you_know: h.did_you_know || '',
                            amenities: (h.amenities || []).join(', '),
                            image_key: /^https?:\/\//i.test(h.image_key || '') ? h.image_key : '',
                            is_active: h.is_active,
                          })
                          setHallError('')
                          setHallModalOpen(true)
                        }}
                      >
                        <PencilSimple size={16} weight="bold" />
                      </Button>
                      <Button
                        variant="danger"
                        size="icon"
                        aria-label={`Delete ${h.name}`}
                        onClick={() => {
                          setDeleteHallError('')
                          setDeleteHallTarget(h)
                        }}
                      >
                        <Trash size={16} weight="bold" />
                      </Button>
                    </div>
                  </div>
                  <p className="flex-1 text-sm text-[#334E88]">{h.description}</p>
                  {h.did_you_know && (
                    <p className="rounded-lg bg-[#EFF5FF] p-3 text-xs text-[#334E88]">
                      <strong className="text-[#0B1F52]">Did you know?</strong> {h.did_you_know}
                    </p>
                  )}
                </Card>
              ))}
            </div>
          </>
        ) : tab === 'departments' ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Input
                aria-label="Search departments"
                value={deptSearch}
                onChange={(e) => setDeptSearch(e.target.value)}
                placeholder="Search departments by code, name, or email..."
                className="w-full sm:max-w-sm"
              />
              <Button
                onClick={() => {
                  setEditingDeptId(null)
                  setDeptForm({ code: '', name: '', email: '', password: '' })
                  setDeptFieldReady({ code: false, name: false, email: false, password: false })
                  setDeptError('')
                  setDeptModalOpen(true)
                }}
              >
                <Plus size={16} weight="bold" /> Add Department
              </Button>
            </div>

            <Card className="overflow-hidden">
              {(() => {
                const q = deptSearch.trim().toLowerCase()
                const rows = departments.filter((d) => {
                  const prof = (d.profiles || []).find((p) => p.role === 'department')
                  const email = prof?.email || ''
                  return (
                    !q ||
                    d.code.toLowerCase().includes(q) ||
                    d.name.toLowerCase().includes(q) ||
                    email.toLowerCase().includes(q)
                  )
                })
                if (rows.length === 0) {
                  return <p className="p-8 text-center text-sm text-[#334E88]">No departments found.</p>
                }
                const openEdit = (d) => {
                  const prof = (d.profiles || []).find((p) => p.role === 'department')
                  setEditingDeptId(d.id)
                  setDeptForm({
                    code: d.code,
                    name: d.name,
                    email: prof?.email || `${d.code.toLowerCase()}@sjc-hall.local`,
                    password: '',
                  })
                  setDeptFieldReady({ code: false, name: false, email: false, password: false })
                  setDeptError('')
                  setDeptModalOpen(true)
                }
                return !isDesktop ? (
                  <>
                    {/* Mobile card layout */}
                    <div className="divide-y divide-[#EFF5FF]">
                      {rows.map((d) => {
                        const prof = (d.profiles || []).find((p) => p.role === 'department')
                        return (
                          <div key={d.id} className="flex flex-col gap-2 p-4">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-semibold text-[#1A5BFA]">{d.code}</span>
                              <span className={cn(
                                'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                                prof ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'
                              )}>
                                {prof ? 'Active' : 'No Login'}
                              </span>
                            </div>
                            <p className="text-sm font-semibold text-[#0B1F52]">{d.name}</p>
                            <p className="truncate font-mono text-xs text-[#334E88]">{prof?.email || 'Not configured'}</p>
                            <div className="flex gap-2 pt-1">
                              <Button variant="secondary" size="sm" onClick={() => openEdit(d)}>
                                <PencilSimple size={14} weight="bold" /> Edit
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-rose-700 hover:bg-rose-50"
                                onClick={() => {
                                  setDeleteDeptTarget(d)
                                  setDeleteDeptError('')
                                }}
                              >
                                <Trash size={14} weight="bold" /> Delete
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
                            <th className="px-5 py-3">ID Code</th>
                            <th className="px-5 py-3">Department Name</th>
                            <th className="px-5 py-3">Login Email</th>
                            <th className="px-5 py-3">Status</th>
                            <th className="px-5 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFF5FF]">
                          {rows.map((d) => {
                            const prof = (d.profiles || []).find((p) => p.role === 'department')
                            return (
                              <tr key={d.id} className="hover:bg-[#F5F9FF]">
                                <td className="px-5 py-3 font-mono text-xs font-semibold text-[#1A5BFA]">{d.code}</td>
                                <td className="px-5 py-3 font-medium text-[#0B1F52]">{d.name}</td>
                                <td className="px-5 py-3 font-mono text-xs text-[#334E88]">{prof?.email || 'Not configured'}</td>
                                <td className="px-5 py-3">
                                  <span className={cn(
                                    'inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold',
                                    prof ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'
                                  )}>
                                    {prof ? 'Active' : 'No Login'}
                                  </span>
                                </td>
                                <td className="px-5 py-3 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1">
                                    <Button variant="ghost" size="sm" onClick={() => openEdit(d)}>
                                      <PencilSimple size={14} weight="bold" /> Edit
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="text-rose-700 hover:bg-rose-50"
                                      onClick={() => {
                                        setDeleteDeptTarget(d)
                                        setDeleteDeptError('')
                                      }}
                                    >
                                      <Trash size={14} weight="bold" /> Delete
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
                )
              })()}
            </Card>
          </div>
        ) : (
          <Card className="flex flex-col items-stretch justify-between gap-4 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:p-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
              <label className="text-sm font-semibold text-[#0B1F52]" htmlFor="mgr-month">Month:</label>
              <Input id="mgr-month" type="month" value={reportMonth} onChange={(e) => setReportMonth(e.target.value)} className="w-full sm:w-auto" />
              <span className="text-sm text-[#334E88] tabular-nums">Full month export ({reportMonth})</span>
            </div>
            <Button onClick={handleExportPdf} disabled={exporting} className="min-h-11 w-full sm:min-h-10 sm:w-auto">
              {exporting ? <Spinner /> : <FilePdf size={17} weight="bold" />}
              {exporting ? 'Preparing PDF…' : 'Export PDF Report'}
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
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" className="min-h-10 w-full sm:w-auto" onClick={() => setDeclineTarget(null)}>Cancel</Button>
            <Button
              variant="danger"
              className="min-h-10 w-full sm:w-auto"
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" className="min-h-10 w-full sm:w-auto" onClick={() => setRescheduleTarget(null)}>Cancel</Button>
            <Button type="submit" className="min-h-10 w-full sm:w-auto" disabled={Boolean(rescheduleConflict)}>Send Change Request</Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={hallModalOpen}
        onClose={() => {
          setHallError('')
          setHallModalOpen(false)
        }}
        title={editingHallId ? 'Edit Hall' : 'Add Hall'}
      >
        <form onSubmit={saveHall} className="flex flex-col gap-3">
          {hallError && <Alert tone="error">{hallError}</Alert>}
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
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[#0B1F52]">Did you know? (optional)</span>
            <Textarea
              rows={2}
              value={hallForm.did_you_know}
              onChange={(e) => setHallForm((f) => ({ ...f, did_you_know: e.target.value }))}
              placeholder="Share an interesting fact about this hall"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-[#0B1F52]">Amenities (comma-separated)</span>
              <Input value={hallForm.amenities} onChange={(e) => setHallForm((f) => ({ ...f, amenities: e.target.value }))} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-[#0B1F52]">
                {editingHallId ? 'Image URL (optional)' : 'Image URL'}
              </span>
              <Input
                type="url"
                required={!editingHallId}
                pattern="https?://.+"
                value={hallForm.image_key}
                onChange={(e) => setHallForm((f) => ({ ...f, image_key: e.target.value }))}
                placeholder={editingHallId ? 'Leave blank to keep current image' : 'https://example.com/hall-image.jpg'}
              />
            </label>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-[#0B1F52]">
              {hallForm.image_key.trim() ? 'Image preview' : 'Current image'}
            </span>
            {hallForm.image_key.trim() || editingHallImageKey ? (
              <img
                src={getHallImage(hallForm.image_key.trim() || editingHallImageKey)}
                alt={`${hallForm.name || 'Hall'} image preview`}
                className="aspect-[16/9] max-h-56 w-full rounded-xl bg-[#EFF5FF] object-cover"
              />
            ) : (
              <div className="flex aspect-[16/9] items-center justify-center rounded-xl bg-[#EFF5FF] px-4 text-center text-sm text-[#334E88]">
                Enter an image URL to preview it.
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 pt-1 text-sm text-[#0B1F52]">
            <label className="inline-flex min-h-9 items-center gap-2">
              <input type="checkbox" checked={hallForm.has_ac} onChange={(e) => setHallForm((f) => ({ ...f, has_ac: e.target.checked }))} />
              Air-conditioned
            </label>
            <label className="inline-flex min-h-9 items-center gap-2">
              <input type="checkbox" checked={hallForm.is_active} onChange={(e) => setHallForm((f) => ({ ...f, is_active: e.target.checked }))} />
              Active for booking
            </label>
          </div>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              className="min-h-10 w-full sm:w-auto"
              onClick={() => {
                setHallError('')
                setHallModalOpen(false)
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={savingHall} className="min-h-10 w-full sm:w-auto">
              {savingHall ? 'Saving...' : 'Save Hall'}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(deleteHallTarget)}
        onClose={() => {
          setDeleteHallTarget(null)
          setDeleteHallError('')
        }}
        title="Delete Hall"
        subtitle={deleteHallTarget?.name || ''}
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-[#334E88]">
            Are you sure you want to permanently delete this hall? Halls linked to existing bookings cannot be deleted.
          </p>
          {deleteHallError && <Alert tone="error">{deleteHallError}</Alert>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              className="min-h-10 w-full sm:w-auto"
              disabled={Boolean(deletingHallId)}
              onClick={() => {
                setDeleteHallTarget(null)
                setDeleteHallError('')
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              className="min-h-10 w-full sm:w-auto"
              disabled={Boolean(deletingHallId)}
              onClick={deleteHall}
            >
              {deletingHallId ? 'Deleting...' : 'Delete Hall'}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={deptModalOpen}
        onClose={() => {
          setDeptModalOpen(false)
          setDeptError('')
        }}
        title={editingDeptId ? 'Edit Department' : 'Add Department'}
        subtitle={editingDeptId ? 'Leave password blank to keep the existing password.' : 'Creates the department record and its login account.'}
      >
        <form
          autoComplete="off"
          onSubmit={async (e) => {
            e.preventDefault()
            setDeptError('')
            const code = deptForm.code.trim().toUpperCase()
            const name = deptForm.name.trim()
            const email = deptForm.email.trim().toLowerCase()
            if (!/^[A-Z0-9_-]{2,12}$/.test(code)) {
              setDeptError('ID Code must be 2–12 letters, numbers, hyphens, or underscores.')
              return
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
              setDeptError('Enter a valid login email address.')
              return
            }
            if (!name) {
              setDeptError('Department name is required.')
              return
            }
            if ((!editingDeptId || deptForm.password) && deptForm.password.length < 8) {
              setDeptError('Password must be at least 8 characters.')
              return
            }
            const duplicateCode = departments.find(
              (department) =>
                department.id !== editingDeptId && department.code.toUpperCase() === code
            )
            if (duplicateCode) {
              setDeptError(`Department ID Code "${code}" already exists.`)
              return
            }
            setSavingDept(true)
            try {
              const { data, error: fnErr } = await supabase.functions.invoke('manage-department', {
                body: {
                  action: editingDeptId ? 'update' : 'create',
                  id: editingDeptId || undefined,
                  code,
                  name,
                  email,
                  password: deptForm.password,
                },
              })
              if (fnErr || data?.error) {
                setDeptError(
                  data?.error ||
                    (fnErr ? await getEdgeFunctionErrorMessage(fnErr) : 'Failed to save department.')
                )
                return
              }
              setDeptModalOpen(false)
              setMessage(editingDeptId ? 'Department updated.' : 'Department and login created.')
              loadAll()
            } catch (requestError) {
              setDeptError(
                requestError instanceof Error ? requestError.message : 'Failed to save department.'
              )
            } finally {
              setSavingDept(false)
            }
          }}
          className="flex flex-col gap-3"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-[#0B1F52]">ID Code</span>
              <Input
                name="department-code"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                readOnly={!deptFieldReady.code}
                onFocus={() => setDeptFieldReady((ready) => ({ ...ready, code: true }))}
                required
                minLength={2}
                maxLength={12}
                pattern="[A-Za-z0-9_-]{2,12}"
                title="Use 2–12 letters, numbers, hyphens, or underscores."
                value={deptForm.code}
                onChange={(e) => {
                  const code = e.target.value.toUpperCase()
                  setDeptForm((f) => {
                    const previousGeneratedEmail = f.code
                      ? `${f.code.toLowerCase()}@sjc-hall.local`
                      : ''
                    const shouldUpdateEmail =
                      !editingDeptId && (!f.email || f.email === previousGeneratedEmail)
                    const isValidCode = /^[A-Z0-9_-]{2,12}$/.test(code)
                    return {
                      ...f,
                      code,
                      email: shouldUpdateEmail
                        ? isValidCode
                          ? `${code.toLowerCase()}@sjc-hall.local`
                          : ''
                        : f.email,
                    }
                  })
                }}
                placeholder="e.g. CS"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-[#0B1F52]">Department Name</span>
              <Input
                name="department-name"
                autoComplete="off"
                readOnly={!deptFieldReady.name}
                onFocus={() => setDeptFieldReady((ready) => ({ ...ready, name: true }))}
                required
                value={deptForm.name}
                onChange={(e) => setDeptForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Computer Science"
              />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[#0B1F52]">Login Email</span>
            <Input
              name="department-login-email"
              type="email"
              autoComplete="off"
              readOnly={!deptFieldReady.email}
              onFocus={() => setDeptFieldReady((ready) => ({ ...ready, email: true }))}
              required
              value={deptForm.email}
              onChange={(e) => setDeptForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="cs@sjc-hall.local"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[#0B1F52]">
              {editingDeptId ? 'New Password (optional)' : 'Password (min 8 chars)'}
            </span>
            <Input
              name="department-login-password"
              type="password"
              autoComplete="new-password"
              readOnly={!deptFieldReady.password}
              onFocus={() => setDeptFieldReady((ready) => ({ ...ready, password: true }))}
              required={!editingDeptId}
              minLength={editingDeptId ? undefined : 8}
              value={deptForm.password}
              onChange={(e) => setDeptForm((f) => ({ ...f, password: e.target.value }))}
              placeholder={editingDeptId ? 'Leave blank to keep current password' : 'Enter a strong password'}
            />
          </label>
          {deptError && <Alert tone="error">{deptError}</Alert>}
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDeptModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={savingDept}>
              {savingDept ? 'Saving...' : editingDeptId ? 'Save Changes' : 'Create Department'}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(deleteDeptTarget)}
        onClose={() => {
          setDeleteDeptTarget(null)
          setDeleteDeptError('')
        }}
        title="Delete Department"
        subtitle={deleteDeptTarget ? `${deleteDeptTarget.code} — ${deleteDeptTarget.name}` : ''}
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-[#334E88]">
            Deletes the department and its login account. Departments with existing bookings cannot be deleted.
          </p>
          {deleteDeptError && <Alert tone="error">{deleteDeptError}</Alert>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              disabled={Boolean(deletingDeptId)}
              onClick={() => {
                setDeleteDeptTarget(null)
                setDeleteDeptError('')
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={Boolean(deletingDeptId)}
              onClick={async () => {
                setDeleteDeptError('')
                setDeletingDeptId(deleteDeptTarget.id)
                const { data, error: fnErr } = await supabase.functions.invoke('manage-department', {
                  body: { action: 'delete', id: deleteDeptTarget.id },
                })
                setDeletingDeptId(null)
                if (fnErr || data?.error) {
                  setDeleteDeptError(data?.error || fnErr?.message || 'Failed to delete department.')
                  return
                }
                setDeleteDeptTarget(null)
                setMessage('Department deleted.')
                loadAll()
              }}
            >
              {deletingDeptId ? 'Deleting...' : 'Delete Department'}
            </Button>
          </div>
        </div>
      </Dialog>

      <AuditDrawer booking={selectedBooking} onClose={() => setSelectedBooking(null)} />
    </div>
  )
}
