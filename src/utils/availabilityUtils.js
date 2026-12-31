import { timeToMinutes } from './bookingUtils.js'

export const BOOKING_TIMEZONE = 'Asia/Kolkata'

const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BOOKING_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/**
 * Returns YYYY-MM-DD in Asia/Kolkata regardless of browser/server timezone.
 */
export function getTodayIST(referenceDate = new Date()) {
  return istDateFormatter.format(referenceDate)
}

/**
 * Returns YYYY-MM in Asia/Kolkata regardless of browser/server timezone.
 */
export function getCurrentMonthIST(referenceDate = new Date()) {
  return getTodayIST(referenceDate).slice(0, 7)
}

/**
 * Returns inclusive { from, to } YYYY-MM-DD bounds for a YYYY-MM string.
 */
export function getMonthDateRange(monthStr) {
  const match = String(monthStr || '').match(/^(\d{4})-(\d{2})$/)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  if (month < 1 || month > 12) return null
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return {
    from: `${year}-${String(month).padStart(2, '0')}-01`,
    to: `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
  }
}

const SESSION_RANGES = {
  morning: [0, 13 * 60],
  afternoon: [13 * 60, 24 * 60],
}

export function toLocalDateString(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getCalendarDays(monthDate) {
  const year = monthDate.getFullYear()
  const month = monthDate.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  return Array.from({ length: daysInMonth }, (_, index) => {
    const date = new Date(year, month, index + 1)
    return {
      date,
      dateString: toLocalDateString(date),
      inMonth: true,
    }
  })
}

function overlapsSession(slot, [sessionStart, sessionEnd]) {
  const slotStart = timeToMinutes(slot.start_time)
  const slotEnd = timeToMinutes(slot.end_time)
  return slotStart !== null && slotEnd !== null && slotStart < sessionEnd && slotEnd > sessionStart
}

function sessionStatus(slots, sessionRange) {
  if (slots.some((slot) => slot.status === 'approved' && overlapsSession(slot, sessionRange))) {
    return 'approved'
  }
  if (slots.some(
    (slot) =>
      (slot.status === 'pending' || slot.status === 'awaiting_principal') &&
      overlapsSession(slot, sessionRange)
  )) {
    return 'pending'
  }
  return 'available'
}

export function getDateSessionAvailability(slots, dateString) {
  const dateSlots = slots.filter((slot) => slot.event_date === dateString)
  return {
    morning: sessionStatus(dateSlots, SESSION_RANGES.morning),
    afternoon: sessionStatus(dateSlots, SESSION_RANGES.afternoon),
  }
}

export function hasPendingBookingOnDate(slots, dateString) {
  return slots.some(
    (slot) =>
      slot.event_date === dateString &&
      (slot.status === 'pending' || slot.status === 'awaiting_principal')
  )
}
