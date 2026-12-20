import { useEffect, useState } from 'react'
import { Calendar, Clock, CheckCircle, WarningCircle } from '@phosphor-icons/react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { Dialog } from './ui/dialog'
import { Button } from './ui/button'
import { Input, Alert } from './ui/primitives'
import {
  formatDate,
  formatTime12h,
  isValidTimeRange,
  rangesOverlap,
  validateBookingFacultyFields,
} from '../utils/bookingUtils'

const todayStr = () => new Date().toISOString().split('T')[0]

export default function BookingModal({ hall, onClose, onBooked }) {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [date, setDate] = useState(todayStr)
  const [startTime, setStartTime] = useState('09:30')
  const [endTime, setEndTime] = useState('12:30')
  const [facultyName, setFacultyName] = useState('')
  const [facultyId, setFacultyId] = useState('')
  const [facultyEmail, setFacultyEmail] = useState('')
  const [facultyPhone, setFacultyPhone] = useState(profile?.phone || '')
  const [eventTitle, setEventTitle] = useState('')
  const [expectedAudience, setExpectedAudience] = useState('')
  const [approvedSlots, setApprovedSlots] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!hall || !supabase) return
    let active = true
    supabase
      .rpc('get_approved_slots', { p_hall_id: hall.id, p_from_date: todayStr() })
      .then(({ data }) => {
        if (active) setApprovedSlots(data || [])
      })
    return () => { active = false }
  }, [hall])

  if (!hall) return null

  const departmentName = profile?.department?.name || ''
  const slotsForDate = approvedSlots.filter((s) => s.event_date === date)
  const conflict =
    isValidTimeRange(startTime, endTime) &&
    slotsForDate.find((s) => rangesOverlap(startTime, endTime, s.start_time, s.end_time))

  const timeSlotLabel = isValidTimeRange(startTime, endTime)
    ? `${formatTime12h(startTime)} – ${formatTime12h(endTime)}`
    : 'Select a valid time range'

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!profile) {
      navigate('/login')
      return
    }
    if (profile.role !== 'department') {
      setError('Only department accounts can submit booking requests.')
      return
    }
    if (!isValidTimeRange(startTime, endTime)) {
      setError('End time must be after start time.')
      return
    }
    if (conflict) {
      setError(`This slot overlaps with "${conflict.event_title}" (${formatTime12h(conflict.start_time)} – ${formatTime12h(conflict.end_time)}).`)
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
    if (!Number.isInteger(audience) || audience < 1) {
      setError('Expected audience count must be a positive whole number.')
      return
    }

    setSubmitting(true)
    const { error: insertError } = await supabase.from('bookings').insert({
      hall_id: hall.id,
      department_id: profile.department_id,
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
      status: 'pending',
    })
    setSubmitting(false)

    if (insertError) {
      setError(insertError.message)
      return
    }
    onBooked?.()
    onClose()
  }

  return (
    <Dialog
      open={Boolean(hall)}
      onClose={onClose}
      title="Hall Booking Registration"
      subtitle={`${hall.name} — Capacity: ${hall.capacity} guests (${hall.has_ac ? 'AC' : 'Non-AC'})`}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F52]">
              <Calendar size={15} weight="bold" className="text-[#1A5BFA]" /> Date
            </span>
            <Input type="date" min={todayStr()} value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F52]">
              <Clock size={15} weight="bold" className="text-[#1A5BFA]" /> Start
            </span>
            <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F52]">
              <Clock size={15} weight="bold" className="text-[#1A5BFA]" /> End
            </span>
            <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
          </label>
        </div>

        {/* 1. Booking Summary */}
        <section className="rounded-2xl border border-[#93C5FD] bg-[#BFDBFE]/45 p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B1F52]">Booking Summary</h4>
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-[#334E88]">Hall Name</dt>
              <dd className="font-bold text-[#0B1F52]">{hall.name}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#334E88]">Selected Date</dt>
              <dd className="font-bold text-[#0B1F52] tabular-nums">{formatDate(date)}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#334E88]">Time Slots</dt>
              <dd className="font-bold text-[#0B1F52] tabular-nums">{timeSlotLabel}</dd>
            </div>
          </dl>
          <div className="mt-3 border-t border-[#93C5FD]/60 pt-2.5 text-xs">
            {conflict ? (
              <p className="inline-flex items-center gap-1.5 font-semibold text-rose-700">
                <WarningCircle size={15} weight="fill" />
                Overlaps with &ldquo;{conflict.event_title}&rdquo; ({formatTime12h(conflict.start_time)} – {formatTime12h(conflict.end_time)})
              </p>
            ) : slotsForDate.length === 0 ? (
              <p className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                <CheckCircle size={15} weight="fill" />
                No conflicts — all day is currently open.
              </p>
            ) : (
              <div className="text-[#0B1F52]">
                <span className="font-semibold">Approved bookings on {formatDate(date)}:</span>
                <ul className="mt-1 list-disc pl-4 tabular-nums">
                  {slotsForDate.map((s, idx) => (
                    <li key={idx}>
                      {formatTime12h(s.start_time)} – {formatTime12h(s.end_time)} ({s.event_title})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <p className="mt-2.5 text-xs italic text-[#334E88]">
            Note: Please ensure all information is accurate before submitting.
          </p>
        </section>

        {!profile ? (
          <Alert tone="info" className="flex flex-wrap items-center justify-between gap-3">
            <span>Sign in with your Department ID to enter faculty &amp; event details.</span>
            <Button size="sm" onClick={() => navigate('/login')}>Sign In</Button>
          </Alert>
        ) : (
          <>
            {/* 2. Faculty Information */}
            <section className="flex flex-col gap-3">
              <h4 className="border-b border-[#BFDBFE] pb-1.5 text-xs font-bold uppercase tracking-wider text-[#334E88]">
                Faculty Information
              </h4>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="font-semibold text-[#0B1F52]">Venue / Hall Name</span>
                  <Input value={hall.name} readOnly disabled />
                </label>
                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="font-semibold text-[#0B1F52]">Faculty Name</span>
                  <Input
                    required
                    value={facultyName}
                    onChange={(e) => setFacultyName(e.target.value)}
                    placeholder="Enter faculty name"
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="font-semibold text-[#0B1F52]">Faculty ID</span>
                  <Input
                    required
                    value={facultyId}
                    onChange={(e) => setFacultyId(e.target.value)}
                    placeholder="e.g. FAC-102"
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="font-semibold text-[#0B1F52]">Department</span>
                  <Input value={departmentName || 'Unassigned'} readOnly disabled />
                </label>
                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="font-semibold text-[#0B1F52]">Faculty Email ID</span>
                  <Input
                    type="email"
                    required
                    value={facultyEmail}
                    onChange={(e) => setFacultyEmail(e.target.value)}
                    placeholder="faculty@sjc.edu"
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="font-semibold text-[#0B1F52]">Faculty Phone Number</span>
                  <Input
                    type="tel"
                    required
                    maxLength={10}
                    value={facultyPhone}
                    onChange={(e) => setFacultyPhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="10-digit mobile number"
                  />
                </label>
              </div>
            </section>

            {/* 3. Event Information */}
            <section className="flex flex-col gap-3">
              <h4 className="border-b border-[#BFDBFE] pb-1.5 text-xs font-bold uppercase tracking-wider text-[#334E88]">
                Event Information
              </h4>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="font-semibold text-[#0B1F52]">Event Title</span>
                  <Input
                    required
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    placeholder="e.g. National Seminar on AI"
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="font-semibold text-[#0B1F52]">Expected Audience Count</span>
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
          </>
        )}

        {error && <Alert tone="error">{error}</Alert>}

        {profile && (
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={submitting || Boolean(conflict)}>
              {submitting ? 'Submitting...' : 'Submit Request'}
            </Button>
          </div>
        )}
      </form>
    </Dialog>
  )
}
