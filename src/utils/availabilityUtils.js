import { timeToMinutes } from './bookingUtils.js'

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
  if (slots.some((slot) => slot.status === 'pending' && overlapsSession(slot, sessionRange))) {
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
  return slots.some((slot) => slot.event_date === dateString && slot.status === 'pending')
}
