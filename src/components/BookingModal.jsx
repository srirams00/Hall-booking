import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle,
  Clock,
  Info,
} from '@phosphor-icons/react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { getCached, setCached, invalidateCache } from '../lib/cache'
import { useAuth } from '../context/AuthContext'
import { getHallImage } from '../utils/hallImages'
import {
  formatDate,
  formatTime12h,
  isValidTimeRange,
  parseFlexibleTime,
  rangesOverlap,
  validateBookingFacultyFields,
} from '../utils/bookingUtils'
import {
  getCalendarDays,
  getCurrentMonthIST,
  getDateSessionAvailability,
  getTodayIST,
  hasPendingBookingOnDate,
  toLocalDateString,
} from '../utils/availabilityUtils'
import { cn } from '../lib/utils'
import { Dialog } from './ui/dialog'
import { Button } from './ui/button'
import { Input, Textarea, Select, Alert, Spinner } from './ui/primitives'

const SESSION_LABELS = {
  morning: 'Morning (until 1:00 PM)',
  afternoon: 'Afternoon (from 1:00 PM)',
}

const SESSION_COLORS = {
  available: 'bg-emerald-500',
  approved: 'bg-red-600',
  pending: 'bg-amber-400',
}

const STATUS_LABELS = {
  approved: 'Booked',
  pending: 'Waiting for manager',
}

const SESSION_STATUS_LABELS = {
  available: 'Available',
  approved: 'Booked',
  pending: 'Waiting',
}

const getMonthRange = (monthDate) => ({
  from: toLocalDateString(new Date(monthDate.getFullYear(), monthDate.getMonth(), 1)),
  to: toLocalDateString(new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0)),
})

export default function BookingModal({ hall, onClose, onBooked }) {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const isManager = profile?.role === 'manager'
  const canBook = profile?.role === 'department' || isManager
  const today = getTodayIST()
  const [step, setStep] = useState(1)
  const [departments, setDepartments] = useState(() => getCached('departments:list', 5 * 60 * 1000) || [])
  const [selectedDeptId, setSelectedDeptId] = useState('')
  const [approveNow, setApproveNow] = useState(true)
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID())
  const [date, setDate] = useState(today)
  const [displayMonth, setDisplayMonth] = useState(() => {
    const [y, m] = getCurrentMonthIST().split('-').map(Number)
    return new Date(y, m - 1, 1)
  })
  const [startTimeText, setStartTimeText] = useState('')
  const [endTimeText, setEndTimeText] = useState('')
  const startTime = parseFlexibleTime(startTimeText)
  const endTime = parseFlexibleTime(endTimeText)
  const [facultyName, setFacultyName] = useState('')
  const [facultyId, setFacultyId] = useState('')
  const [facultyEmail, setFacultyEmail] = useState('')
  const [facultyPhone, setFacultyPhone] = useState('')
  const [facultyPhoneReady, setFacultyPhoneReady] = useState(false)
  const [eventTitle, setEventTitle] = useState('')
  const [expectedAudience, setExpectedAudience] = useState('')
  const [isPriority, setIsPriority] = useState(false)
  const [priorityReason, setPriorityReason] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submittedBooking, setSubmittedBooking] = useState(null)
  const [calendarSlots, setCalendarSlots] = useState([])
  const [availabilityLoading, setAvailabilityLoading] = useState(false)
  const [availabilityError, setAvailabilityError] = useState('')
  const [availabilityNotice, setAvailabilityNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const monthRange = useMemo(() => getMonthRange(displayMonth), [displayMonth])
  const calendarDays = useMemo(() => getCalendarDays(displayMonth), [displayMonth])
  const monthLabel = displayMonth.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  })

  useEffect(() => {
    if (!hall || !supabase) {
      setCalendarSlots([])
      setAvailabilityError('Availability is unavailable until the booking service is configured.')
      setAvailabilityLoading(false)
      return
    }

    let active = true
    const cacheKey = `calendar:${hall.id}:${monthRange.from}`
    const cached = getCached(cacheKey, 60 * 1000)
    if (cached) {
      setCalendarSlots(cached)
      setAvailabilityError('')
      setAvailabilityNotice('')
      setAvailabilityLoading(false)
      return () => { active = false }
    }

    const loadAvailability = async () => {
      setCalendarSlots([])
      setAvailabilityError('')
      setAvailabilityNotice('')
      setAvailabilityLoading(true)

      try {
        const { data, error: fetchError } = await supabase.rpc('get_hall_calendar_slots', {
          p_hall_id: hall.id,
          p_from_date: monthRange.from,
          p_to_date: monthRange.to,
        })

        if (!active) return

        if (fetchError?.code === 'PGRST202') {
          setAvailabilityNotice(
            'Waiting requests may not appear until the calendar availability update is applied.'
          )
          const [approvedResult, pendingResult] = await Promise.all([
            supabase.rpc('get_approved_slots', {
              p_hall_id: hall.id,
              p_from_date: monthRange.from,
            }),
            profile?.id
              ? supabase
                  .from('bookings')
                  .select('event_date, start_time, end_time, status')
                  .eq('hall_id', hall.id)
                  .eq('status', 'pending')
                  .gte('event_date', monthRange.from)
                  .lte('event_date', monthRange.to)
              : Promise.resolve({ data: [], error: null }),
          ])

          if (!active) return

          if (approvedResult.error || pendingResult.error) {
            setAvailabilityError(
              [approvedResult.error, pendingResult.error]
                .filter(Boolean)
                .map((requestError) => requestError.message)
                .join(' ')
            )
          }

          if (approvedResult.error) {
            setCalendarSlots([])
          } else {
            const approvedSlots = (approvedResult.data || [])
              .filter((slot) => slot.event_date <= monthRange.to)
              .map((slot) => ({
                event_date: slot.event_date,
                start_time: slot.start_time,
                end_time: slot.end_time,
                status: 'approved',
              }))
            setCalendarSlots([...approvedSlots, ...(pendingResult.data || [])])
          }
        } else if (fetchError) {
          setAvailabilityError(fetchError.message)
          setCalendarSlots([])
        } else {
          const rows = data || []
          setCalendarSlots(rows)
          setCached(cacheKey, rows)
        }
      } catch (requestError) {
        if (!active) return
        setAvailabilityError(
          requestError instanceof Error ? requestError.message : 'Failed to load hall availability.'
        )
      } finally {
        if (active) setAvailabilityLoading(false)
      }
    }

    loadAvailability()

    return () => {
      active = false
    }
  }, [hall, monthRange, profile?.id])

  useEffect(() => {
    if (!isManager || !supabase) return
    if (getCached('departments:list', 5 * 60 * 1000)) return
    let active = true
    supabase
      .from('departments')
      .select('id, code, name')
      .order('code')
      .then(({ data }) => {
        if (!active || !data) return
        setDepartments(data)
        setCached('departments:list', data)
      })
    return () => { active = false }
  }, [isManager])

  if (!hall) return null

  const selectedDept = isManager
    ? departments.find((d) => d.id === selectedDeptId) || null
    : profile?.department || null
  const departmentName = selectedDept?.name || ''
  const slotsForDate = calendarSlots
    .filter((slot) => slot.event_date === date)
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
  const approvedSlotsForDate = slotsForDate.filter((slot) => slot.status === 'approved')
  const pendingSlotsForDate = slotsForDate.filter((slot) => slot.status === 'pending')
  const validTimeRange = isValidTimeRange(startTime, endTime)
  const conflict = validTimeRange
    ? approvedSlotsForDate.find((slot) =>
        rangesOverlap(startTime, endTime, slot.start_time, slot.end_time)
      )
    : null
  const pendingOverlap = validTimeRange
    ? pendingSlotsForDate.find((slot) =>
        rangesOverlap(startTime, endTime, slot.start_time, slot.end_time)
      )
    : null
  const calendarAvailability = getDateSessionAvailability(calendarSlots, date)
  const previousMonth = new Date(displayMonth.getFullYear(), displayMonth.getMonth() - 1, 1)
  const canGoBack =
    previousMonth.getFullYear() > new Date().getFullYear() ||
    (previousMonth.getFullYear() === new Date().getFullYear() &&
      previousMonth.getMonth() >= new Date().getMonth())

  const changeMonth = (offset) => {
    const nextMonth = new Date(displayMonth.getFullYear(), displayMonth.getMonth() + offset, 1)
    setDisplayMonth(nextMonth)
    setDate('')
    setStartTimeText('')
    setEndTimeText('')
    setError('')
  }

  const handleContinue = () => {
    setError('')
    if (!profile) {
      navigate('/login')
      return
    }
    if (!canBook) {
      setError('Only department or Hall Manager accounts can submit booking requests.')
      return
    }
    if (!date) {
      setError('Choose an available date on the calendar.')
      return
    }
    if (!validTimeRange) {
      setError('Choose a valid start and end time.')
      return
    }
    if (conflict) {
      setError(
        `This time overlaps an approved booking (${formatTime12h(conflict.start_time)} – ${formatTime12h(conflict.end_time)}).`
      )
      return
    }
    setStep(2)
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    setError('')

    if (!profile) {
      navigate('/login')
      return
    }
    if (!canBook) {
      setError('Only department or Hall Manager accounts can submit booking requests.')
      return
    }
    if (!date || !validTimeRange) {
      setError('Choose a date and a valid time range.')
      setStep(1)
      return
    }
    if (conflict) {
      setError(
        `This time overlaps an approved booking (${formatTime12h(conflict.start_time)} – ${formatTime12h(conflict.end_time)}).`
      )
      setStep(1)
      return
    }
    if (isManager && !selectedDeptId) {
      setError('Select a department to book for.')
      return
    }
    const facultyError = validateBookingFacultyFields({
      facultyName,
      facultyId,
      email: facultyEmail,
      phone: facultyPhone,
    })
    if (facultyError) {
      setError(facultyError)
      return
    }
    if (!eventTitle.trim()) {
      setError('Event title is required.')
      return
    }
    const audience = Number(expectedAudience)
    if (!Number.isInteger(audience) || audience < 1 || audience > hall.capacity) {
      setError(`Expected audience count must be between 1 and ${hall.capacity}.`)
      return
    }
    if (isPriority && !priorityReason.trim()) {
      setError('Add a reason for marking this request as high priority.')
      return
    }
    if (!supabase) {
      setError('The booking service is not configured.')
      return
    }

    setConfirmOpen(true)
  }

  const handleConfirmedSubmit = async () => {
    setError('')
    setSubmitting(true)
    const audience = Number(expectedAudience)
    let inserted = null
    let insertError = null
    const nextStatus = isManager && approveNow ? 'approved' : 'pending'
    try {
      const result = await supabase
        .from('bookings')
        .insert({
          hall_id: hall.id,
          department_id: isManager ? selectedDeptId : profile.department_id,
          created_by: profile.id,
          event_date: date,
          start_time: startTime,
          end_time: endTime,
          event_title: eventTitle.trim(),
          expected_audience: audience,
          contact_name: facultyName.trim(),
          faculty_id: facultyId.trim(),
          contact_email: facultyEmail.trim().toLowerCase(),
          contact_phone: facultyPhone.trim(),
          is_priority: isPriority,
          priority_reason: isPriority ? priorityReason.trim() : '',
          idempotency_key: idempotencyKey,
          status: nextStatus,
          ...(nextStatus === 'approved'
            ? { decided_by: profile.id, decided_at: new Date().toISOString() }
            : {}),
        })
        .select('booking_code')
        .single()
      inserted = result.data
      insertError = result.error
    } catch (requestError) {
      setConfirmOpen(false)
      setError(
        requestError instanceof Error ? requestError.message : 'Failed to submit the booking request.'
      )
      return
    } finally {
      setSubmitting(false)
    }

    if (insertError) {
      setConfirmOpen(false)
      if (insertError.code === '23505' && /idempotency/i.test(insertError.message || '')) {
        const { data: existing, error: fetchExistingErr } = await supabase
          .from('bookings')
          .select('booking_code, event_date, start_time, end_time, event_title, status, is_priority, priority_reason, hall:halls(name), department:departments(name)')
          .eq('idempotency_key', idempotencyKey)
          .eq('created_by', profile.id)
          .maybeSingle()

        if (!fetchExistingErr && existing) {
          invalidateCache(`calendar:${hall.id}:`)
          setSubmittedBooking({
            booking_code: existing.booking_code,
            hallName: existing.hall?.name || hall.name,
            departmentName: existing.department?.name || departmentName,
            date: existing.event_date,
            startTime: String(existing.start_time).slice(0, 5),
            endTime: String(existing.end_time).slice(0, 5),
            eventTitle: existing.event_title,
            status: existing.status,
            isPriority: existing.is_priority,
            priorityReason: existing.priority_reason || '',
          })
          onBooked?.()
          return
        }
        setError('This request was already submitted. Check your dashboard to view its booking code and current status.')
        return
      }
      setError(insertError.message)
      return
    }
    setIdempotencyKey(crypto.randomUUID())
    invalidateCache(`calendar:${hall.id}:`)
    setConfirmOpen(false)
    setSubmittedBooking({
      booking_code: inserted?.booking_code || 'Submitted',
      hallName: hall.name,
      departmentName,
      date,
      startTime,
      endTime,
      eventTitle: eventTitle.trim(),
      status: nextStatus,
      isPriority,
      priorityReason: isPriority ? priorityReason.trim() : '',
    })
    onBooked?.()
  }

  return (
    <>
    <Dialog
      open={Boolean(hall)}
      onClose={onClose}
      title="Hall Booking Registration"
      subtitle={`${hall.name} — Capacity: ${hall.capacity} guests (${hall.has_ac ? 'AC' : 'Non-AC'})`}
      maxWidth="max-w-[min(96vw,1440px)]"
    >
      <form
        onSubmit={step === 2 ? handleSubmit : (e) => e.preventDefault()}
        className="flex flex-col gap-5"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold sm:flex-nowrap sm:gap-3">
          <span className={cn('rounded-full px-3 py-1.5 whitespace-nowrap', step === 1 ? 'bg-[#1A5BFA] text-white' : 'bg-[#EFF5FF] text-[#334E88]')}>
            1. Date &amp; time
          </span>
          <span className="hidden h-px flex-1 bg-[#BFDBFE] sm:block" />
          <span className={cn('rounded-full px-3 py-1.5 whitespace-nowrap', step === 2 ? 'bg-[#1A5BFA] text-white' : 'bg-[#EFF5FF] text-[#334E88]')}>
            2. Faculty &amp; event
          </span>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] xl:gap-8">
          <aside className="flex min-w-0 flex-col gap-4">
            <img
              src={getHallImage(hall.image_key)}
              alt={`${hall.name} hall`}
              width={900}
              height={563}
              decoding="async"
              className="aspect-[16/10] w-full rounded-2xl border border-[#BFDBFE] object-cover"
            />
            <section className="flex flex-col gap-3">
              <div>
                <h4 className="text-lg font-bold text-[#0B1F52] sm:text-xl">{hall.name}</h4>
                <p className="mt-1 text-sm text-[#334E88]">{hall.description || 'Hall details are not available.'}</p>
              </div>
              <div className="grid grid-cols-1 gap-2 text-sm min-[380px]:grid-cols-2">
                <div className="rounded-xl bg-[#EFF5FF] p-3">
                  <p className="text-xs text-[#334E88]">Capacity</p>
                  <p className="font-bold text-[#0B1F52]">{hall.capacity} guests</p>
                </div>
                <div className="rounded-xl bg-[#EFF5FF] p-3">
                  <p className="text-xs text-[#334E88]">Air conditioning</p>
                  <p className="font-bold text-[#0B1F52]">{hall.has_ac ? 'Available' : 'Not available'}</p>
                </div>
              </div>
              {hall.amenities?.length > 0 && (
                <div>
                  <h5 className="text-xs font-bold uppercase tracking-wide text-[#334E88]">Specifications</h5>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {hall.amenities.map((amenity) => (
                      <span key={amenity} className="rounded-lg bg-[#EFF5FF] px-2.5 py-1 text-xs font-medium text-[#0B1F52]">
                        {amenity}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {hall.did_you_know?.trim() && (
                <div className="rounded-2xl border border-[#D97706]/40 bg-[#FFFBEB] p-4">
                  <h5 className="flex items-center gap-2 text-sm font-bold text-[#B45309]">
                    <Info size={17} weight="fill" className="text-[#D97706]" />
                    Did you know?
                  </h5>
                  <p className="mt-2 text-sm text-[#78350F]">{hall.did_you_know}</p>
                </div>
              )}
            </section>
          </aside>

          <section className="min-w-0">
            {step === 1 ? (
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h4 className="text-lg font-bold text-[#0B1F52]">Choose a date</h4>
                    <p className="text-xs text-[#334E88]">Select a day to see its booked and waiting times.</p>
                  </div>
                  <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end">
                    <button
                      type="button"
                      aria-label="Previous month"
                      disabled={!canGoBack}
                      onClick={() => changeMonth(-1)}
                      className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-[#BFDBFE] text-[#0B1F52] transition hover:bg-[#EFF5FF] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ArrowLeft size={17} weight="bold" />
                    </button>
                    <p className="inline-flex min-w-0 flex-1 items-center justify-center gap-2 text-center text-sm font-bold text-[#0B1F52] sm:min-w-32 sm:flex-none">
                      {monthLabel}
                      {availabilityLoading && <Spinner className="size-3.5 text-[#1A5BFA]" />}
                    </p>
                    <button
                      type="button"
                      aria-label="Next month"
                      onClick={() => changeMonth(1)}
                      className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-[#BFDBFE] text-[#0B1F52] transition hover:bg-[#EFF5FF]"
                    >
                      <ArrowRight size={17} weight="bold" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center sm:gap-1.5">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((dayName) => (
                    <span key={dayName} className="pb-1 text-[10px] font-semibold text-[#334E88] sm:text-[11px]">
                      {dayName}
                    </span>
                  ))}
                  {Array.from({ length: calendarDays[0]?.date.getDay() ?? 0 }, (_, index) => (
                    <span key={`empty-${index}`} aria-hidden="true" />
                  ))}
                  {calendarDays.map((calendarDay) => {
                    const availability = getDateSessionAvailability(calendarSlots, calendarDay.dateString)
                    const isPast = calendarDay.dateString < today
                    const disabled = isPast || availabilityLoading
                    const isSelected = date === calendarDay.dateString
                    const isAllAvailable = availability.morning === 'available' && availability.afternoon === 'available'
                    const isAllBooked = availability.morning === 'approved' && availability.afternoon === 'approved'
                    const hasApprovedSession = availability.morning === 'approved' || availability.afternoon === 'approved'
                    const hasPendingBooking = hasPendingBookingOnDate(calendarSlots, calendarDay.dateString)
                    const accessibleStatus = isPast
                      ? 'Past date, unavailable'
                      : `Morning ${availability.morning}, afternoon ${availability.afternoon}`
                    return (
                      <button
                        key={calendarDay.dateString}
                        type="button"
                        disabled={disabled}
                        aria-label={`${formatDate(calendarDay.dateString)}. ${accessibleStatus}`}
                        aria-pressed={isSelected}
                        onClick={() => {
                          setDate(calendarDay.dateString)
                          setError('')
                        }}
                        className={cn(
                          'relative flex h-10 min-w-0 items-center justify-center overflow-hidden rounded-lg text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1A5BFA] sm:h-11',
                          isPast
                            ? 'cursor-not-allowed border border-white bg-white text-slate-400 ring-1 ring-slate-100'
                            : hasPendingBooking
                              ? 'border-2 border-amber-400 bg-white text-[#0B1F52]'
                              : isAllAvailable
                                ? isSelected
                                  ? 'border-2 border-emerald-500 bg-emerald-500 text-white'
                                  : 'border-2 border-emerald-500 bg-white text-slate-600 hover:bg-emerald-50'
                                : isAllBooked
                                  ? 'border border-red-600 bg-red-600 text-white hover:brightness-95'
                                  : hasApprovedSession
                                    ? 'border border-slate-200 text-white hover:brightness-95'
                                    : 'border border-slate-200 text-[#0B1F52] hover:brightness-95',
                          !isPast && disabled && 'cursor-not-allowed opacity-60',
                          isSelected && !isAllAvailable && 'shadow-md'
                        )}
                      >
                        {!isPast && !hasPendingBooking && !isAllAvailable && !isAllBooked && (
                          <span className="absolute inset-0 grid grid-cols-2" aria-hidden="true">
                            <span className={SESSION_COLORS[availability.morning]} />
                            <span className={SESSION_COLORS[availability.afternoon]} />
                          </span>
                        )}
                        <span className={cn('relative', !isPast && !isAllAvailable && !hasPendingBooking && 'drop-shadow-xs')}>
                          {calendarDay.date.getDate()}
                        </span>
                      </button>
                    )
                  })}
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-[#334E88]">
                  <span className="inline-flex items-center gap-1.5">
                    <i className="size-2.5 rounded-full border-2 border-emerald-500 bg-white" /> Available
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <i className="size-2.5 rounded-full bg-red-600" /> Booked
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <i className="size-2.5 rounded-full bg-amber-400" /> Requested
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <i className="size-2.5 rounded-full border border-slate-200 bg-white" /> Past date
                  </span>
                </div>
                <p className="text-[11px] text-[#334E88]">Each date is split into morning (until 1:00 PM) and afternoon sessions. Past dates are unavailable.</p>

                {availabilityError && <Alert tone="error">{availabilityError}</Alert>}
                {availabilityNotice && <Alert tone="warning">{availabilityNotice}</Alert>}

                {date && (
                  <div className="rounded-xl border border-[#BFDBFE] bg-[#F8FAFF] p-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#0B1F52]">
                      <Calendar size={16} weight="bold" className="text-[#1A5BFA]" />
                      {formatDate(date)}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#334E88]">
                      {Object.entries(calendarAvailability).map(([session, status]) => (
                        <span key={session}>
                          {SESSION_LABELS[session].split(' ')[0]}: {SESSION_STATUS_LABELS[status]}
                        </span>
                      ))}
                    </div>
                    {slotsForDate.length === 0 ? (
                      <p className="mt-2 text-xs text-emerald-800">No existing requests or approved bookings on this date.</p>
                    ) : (
                      <ul className="mt-2 flex flex-col gap-1.5">
                        {slotsForDate.map((slot, index) => (
                          <li key={`${slot.status}-${slot.start_time}-${index}`} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 text-[#0B1F52]">
                              <Clock size={14} weight="bold" />
                              {formatTime12h(slot.start_time)} – {formatTime12h(slot.end_time)}
                            </span>
                            <span className={cn(
                              'rounded-full px-2 py-0.5 font-semibold',
                              slot.status === 'approved' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-900'
                            )}>
                              {STATUS_LABELS[slot.status]}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-sm">
                    <span className="font-semibold text-[#0B1F52]">Starting time</span>
                    <Input
                      type="text"
                      inputMode="text"
                      value={startTimeText}
                      onChange={(e) => {
                        setStartTimeText(e.target.value)
                        setError('')
                      }}
                      placeholder="e.g. 9:30 AM or 09:30"
                      required
                    />
                    {startTimeText.trim() && !startTime ? (
                      <span className="text-[11px] text-rose-600">Try 9:30 AM or 14:30</span>
                    ) : startTime ? (
                      <span className="text-[11px] text-emerald-700 tabular-nums">Parsed as {formatTime12h(startTime)}</span>
                    ) : null}
                  </label>
                  <label className="flex flex-col gap-1.5 text-sm">
                    <span className="font-semibold text-[#0B1F52]">Ending time</span>
                    <Input
                      type="text"
                      inputMode="text"
                      value={endTimeText}
                      onChange={(e) => {
                        setEndTimeText(e.target.value)
                        setError('')
                      }}
                      placeholder="e.g. 12:30 PM or 16:30"
                      required
                    />
                    {endTimeText.trim() && !endTime ? (
                      <span className="text-[11px] text-rose-600">Try 12:30 PM or 16:30</span>
                    ) : endTime ? (
                      <span className="text-[11px] text-emerald-700 tabular-nums">Parsed as {formatTime12h(endTime)}</span>
                    ) : null}
                  </label>
                </div>
                {conflict && (
                  <Alert tone="error">
                    This time overlaps an approved booking ({formatTime12h(conflict.start_time)} – {formatTime12h(conflict.end_time)}).
                  </Alert>
                )}
                {pendingOverlap && (
                  <Alert tone="info">
                    A request for this time is waiting for manager review. You may still continue, but the manager will resolve any overlapping requests.
                  </Alert>
                )}
                {error && <Alert tone="error">{error}</Alert>}
                <div className="flex justify-end pt-1">
                  <Button
                    type="button"
                    onClick={handleContinue}
                    disabled={availabilityLoading || Boolean(availabilityError)}
                    className="min-h-11 w-full sm:min-h-10 sm:w-auto"
                  >
                    Continue booking
                    <ArrowRight size={16} weight="bold" />
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                <div>
                  <h4 className="text-lg font-bold text-[#0B1F52]">Faculty and event information</h4>
                  <p className="mt-1 text-xs text-[#334E88]">
                    {hall.name} · {formatDate(date)} · {formatTime12h(startTime)} – {formatTime12h(endTime)}
                  </p>
                </div>

                {!profile ? (
                  <Alert tone="info" className="flex flex-wrap items-center justify-between gap-3">
                    <span>Sign in with your Department ID to enter faculty and event details.</span>
                    <Button type="button" size="sm" onClick={() => navigate('/login')}>Sign in</Button>
                  </Alert>
                ) : (
                  <>
                    <section className="flex flex-col gap-3">
                      <h5 className="border-b border-[#BFDBFE] pb-1.5 text-xs font-bold uppercase tracking-wider text-[#334E88]">
                        Faculty information
                      </h5>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="flex flex-col gap-1.5 text-sm">
                          <span className="font-semibold text-[#0B1F52]">Faculty name</span>
                          <Input required value={facultyName} onChange={(e) => setFacultyName(e.target.value)} placeholder="Enter faculty name" />
                        </label>
                        <label className="flex flex-col gap-1.5 text-sm">
                          <span className="font-semibold text-[#0B1F52]">Faculty ID</span>
                          <Input required value={facultyId} onChange={(e) => setFacultyId(e.target.value)} placeholder="e.g. FAC-102" />
                        </label>
                        <label className="flex flex-col gap-1.5 text-sm">
                          <span className="font-semibold text-[#0B1F52]">Department</span>
                          {isManager ? (
                            <Select
                              required
                              aria-label="Select department"
                              value={selectedDeptId}
                              onChange={(e) => setSelectedDeptId(e.target.value)}
                            >
                              <option value="">Choose a department…</option>
                              {departments.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.name} ({d.code})
                                </option>
                              ))}
                            </Select>
                          ) : (
                            <Input value={departmentName || 'Unassigned'} readOnly disabled />
                          )}
                        </label>
                        <label className="flex flex-col gap-1.5 text-sm">
                          <span className="font-semibold text-[#0B1F52]">Faculty email ID</span>
                          <Input type="email" required value={facultyEmail} onChange={(e) => setFacultyEmail(e.target.value)} placeholder="faculty@sjc.edu" />
                        </label>
                        <label className="flex flex-col gap-1.5 text-sm">
                          <span className="font-semibold text-[#0B1F52]">Faculty phone number</span>
                          <Input
                            name="booking-faculty-phone"
                            type="tel"
                            autoComplete="off"
                            readOnly={!facultyPhoneReady}
                            onFocus={() => setFacultyPhoneReady(true)}
                            required
                            maxLength={10}
                            value={facultyPhone}
                            onChange={(e) => setFacultyPhone(e.target.value.replace(/\D/g, ''))}
                            placeholder="10-digit mobile number"
                          />
                        </label>
                      </div>
                    </section>

                    <section className="flex flex-col gap-3">
                      <h5 className="border-b border-[#BFDBFE] pb-1.5 text-xs font-bold uppercase tracking-wider text-[#334E88]">
                        Event information
                      </h5>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="flex flex-col gap-1.5 text-sm">
                          <span className="font-semibold text-[#0B1F52]">Event title</span>
                          <Input required value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} placeholder="e.g. National Seminar on AI" />
                        </label>
                        <label className="flex flex-col gap-1.5 text-sm">
                          <span className="font-semibold text-[#0B1F52]">Expected audience count</span>
                          <Input
                            type="number"
                            min="1"
                            max={hall.capacity}
                            required
                            value={expectedAudience}
                            onChange={(e) => setExpectedAudience(e.target.value)}
                            placeholder={`Max ${hall.capacity}`}
                          />
                        </label>
                      </div>
                    </section>

                    <section className="flex flex-col gap-3">
                      <h5 className="border-b border-[#BFDBFE] pb-1.5 text-xs font-bold uppercase tracking-wider text-[#334E88]">
                        Priority
                      </h5>
                      <label className="flex items-start gap-2.5 text-sm text-[#0B1F52] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isPriority}
                          onChange={(e) => {
                            setIsPriority(e.target.checked)
                            if (!e.target.checked) setPriorityReason('')
                          }}
                          className="mt-0.5 size-4 rounded border-[#BFDBFE] text-[#D97706] focus:ring-[#D97706]"
                        />
                        <span>
                          <span className="font-semibold">High priority request</span>
                          <span className="block text-xs text-[#334E88]">
                            Check only for urgent events such as chief guest visits or accreditation reviews.
                          </span>
                        </span>
                      </label>
                      {isPriority && (
                        <label className="flex flex-col gap-1.5 text-sm">
                          <span className="font-semibold text-[#0B1F52]">Reason for high priority</span>
                          <Textarea
                            rows={2}
                            required
                            value={priorityReason}
                            onChange={(e) => setPriorityReason(e.target.value)}
                            placeholder="Explain why this booking needs urgent review."
                          />
                        </label>
                      )}
                      {isManager && (
                        <label className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-sm text-[#0B1F52] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={approveNow}
                            onChange={(e) => setApproveNow(e.target.checked)}
                            className="mt-0.5 size-4 rounded border-emerald-300 text-emerald-600 focus:ring-emerald-600"
                          />
                          <span>
                            <span className="font-semibold">Approve immediately</span>
                            <span className="block text-xs text-emerald-900/80">
                              Uncheck to save this booking as Pending Review instead.
                            </span>
                          </span>
                        </label>
                      )}
                    </section>
                  </>
                )}

                {error && <Alert tone="error">{error}</Alert>}
                <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:flex-wrap sm:justify-between">
                  <Button
                    type="button"
                    variant="secondary"
                    className="min-h-11 w-full sm:min-h-10 sm:w-auto"
                    onClick={() => { setStep(1); setError('') }}
                  >
                    <ArrowLeft size={16} weight="bold" />
                    Back to calendar
                  </Button>
                  {profile && (
                    <Button type="submit" disabled={submitting} className="min-h-11 w-full sm:min-h-10 sm:w-auto">
                      {submitting ? 'Submitting…' : 'Submit booking request'}
                      {!submitting && <CheckCircle size={16} weight="bold" />}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      </form>
    </Dialog>

    <Dialog
      open={confirmOpen}
      onClose={() => { if (!submitting) setConfirmOpen(false) }}
      title="Confirm booking request"
      subtitle="Double-check every detail before sending this request for review."
      maxWidth="max-w-lg"
    >
      <div className="flex flex-col gap-4">
        <dl className="grid gap-2.5 rounded-xl border border-[#BFDBFE] bg-[#F5F9FF] p-4 text-sm text-[#0B1F52]">
          <div className="flex justify-between gap-3">
            <dt className="text-[#334E88]">Hall</dt>
            <dd className="font-semibold text-right">{hall.name}</dd>
          </div>
          {isManager && (
            <div className="flex justify-between gap-3">
              <dt className="text-[#334E88]">Department</dt>
              <dd className="font-semibold text-right">{departmentName}</dd>
            </div>
          )}
          {isManager && (
            <div className="flex justify-between gap-3">
              <dt className="text-[#334E88]">Status on submit</dt>
              <dd className={cn('font-semibold text-right', approveNow ? 'text-emerald-700' : 'text-[#B45309]')}>
                {approveNow ? 'Approved immediately' : 'Pending review'}
              </dd>
            </div>
          )}
          <div className="flex justify-between gap-3">
            <dt className="text-[#334E88]">Date &amp; time</dt>
            <dd className="font-semibold text-right tabular-nums">
              {formatDate(date)} · {formatTime12h(startTime)} – {formatTime12h(endTime)}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-[#334E88]">Faculty</dt>
            <dd className="font-semibold text-right">{facultyName.trim()} ({facultyId.trim()})</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-[#334E88]">Contact</dt>
            <dd className="text-right text-xs text-[#334E88] tabular-nums">
              {facultyEmail.trim().toLowerCase()} · {facultyPhone.trim()}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-[#334E88]">Event</dt>
            <dd className="font-semibold text-right">{eventTitle.trim()} ({expectedAudience} guests)</dd>
          </div>
          {isPriority && (
            <div className="border-t border-[#D97706]/30 pt-2.5">
              <dt className="text-xs font-bold uppercase tracking-wide text-[#B45309]">High priority</dt>
              <dd className="mt-0.5 text-xs text-[#78350F]">{priorityReason.trim()}</dd>
            </div>
          )}
        </dl>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" disabled={submitting} onClick={() => setConfirmOpen(false)}>
            Go back and edit
          </Button>
          <Button disabled={submitting} onClick={handleConfirmedSubmit}>
            {submitting ? (
              <>
                <Spinner />
                Submitting…
              </>
            ) : (
              'Confirm and submit'
            )}
          </Button>
        </div>
      </div>
    </Dialog>

    <Dialog
      open={Boolean(submittedBooking)}
      onClose={onClose}
      title={submittedBooking?.status === 'approved' ? 'Booking confirmed' : 'Booking requested'}
      subtitle={submittedBooking?.status === 'approved' ? 'This booking is approved and locked on the calendar.' : 'Your request is waiting for review.'}
      maxWidth="max-w-md"
    >
      {submittedBooking && (
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <CheckCircle size={22} weight="fill" className="mt-0.5 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold">
                {submittedBooking.status === 'approved'
                  ? `Booking approved for ${submittedBooking.departmentName}.`
                  : 'Your booking request has been sent.'}
              </p>
              <p className="mt-1 text-xs text-emerald-800">
                {isManager
                  ? 'Manage or view this booking anytime in the Manager Console.'
                  : 'Track its approval status anytime in My Bookings.'}
              </p>
            </div>
          </div>
          <dl className="grid gap-2 rounded-xl border border-[#BFDBFE] bg-[#F5F9FF] p-4 text-sm text-[#0B1F52]">
            <div className="flex justify-between gap-3">
              <dt className="text-[#334E88]">Booking ID</dt>
              <dd className="font-mono font-bold text-[#1A5BFA]">{submittedBooking.booking_code}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#334E88]">Hall</dt>
              <dd className="font-semibold">{submittedBooking.hallName}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#334E88]">Date &amp; time</dt>
              <dd className="font-semibold tabular-nums">
                {formatDate(submittedBooking.date)} · {formatTime12h(submittedBooking.startTime)} – {formatTime12h(submittedBooking.endTime)}
              </dd>
            </div>
            {submittedBooking.isPriority && (
              <div className="flex justify-between gap-3 border-t border-[#D97706]/30 pt-2">
                <dt className="font-semibold text-[#B45309]">Priority</dt>
                <dd className="font-semibold text-[#B45309]">High priority</dd>
              </div>
            )}
          </dl>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={onClose}>Done</Button>
            <Button onClick={() => { onClose(); navigate(isManager ? '/manager' : '/department') }}>
              {isManager ? 'View Manager Console' : 'View my bookings'}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
    </>
  )
}
