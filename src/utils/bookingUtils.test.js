import assert from 'node:assert/strict'
import test from 'node:test'
import {
  bookingToLetterDetails,
  buildPermissionLetter,
  findConflictingSlot,
  formatDateIST,
  formatTime12h,
  getRecentDecisionLabel,
  isValidTimeRange,
  rangesOverlap,
  resolveLoginEmail,
  timeToMinutes,
  validateBookingFacultyFields,
} from './bookingUtils.js'
import {
  getCalendarDays,
  getCurrentMonthIST,
  getDateSessionAvailability,
  getMonthDateRange,
  getTodayIST,
  hasPendingBookingOnDate,
  toLocalDateString,
} from './availabilityUtils.js'
import {
  filterAndSortHalls,
  getLargestHall,
  parseMinCapacity,
} from './hallSearchUtils.js'

test('resolveLoginEmail appends domain for short department IDs and preserves full emails', () => {
  assert.equal(resolveLoginEmail('CS'), 'cs@sjc-hall.local')
  assert.equal(resolveLoginEmail('  Manager  '), 'manager@sjc-hall.local')
  assert.equal(resolveLoginEmail('principal@sjc.edu'), 'principal@sjc.edu')
  assert.equal(resolveLoginEmail(''), '')
})

test('timeToMinutes and formatTime12h handle HH:MM and HH:MM:SS', () => {
  assert.equal(timeToMinutes('09:30'), 570)
  assert.equal(timeToMinutes('14:15:00'), 855)
  assert.equal(timeToMinutes('25:00'), null)
  assert.equal(formatTime12h('00:00'), '12:00 AM')
  assert.equal(formatTime12h('12:30:00'), '12:30 PM')
  assert.equal(formatTime12h('16:05'), '4:05 PM')
})

test('isValidTimeRange and rangesOverlap detect valid and overlapping ranges', () => {
  assert.equal(isValidTimeRange('09:00', '11:00'), true)
  assert.equal(isValidTimeRange('11:00', '09:00'), false)
  assert.equal(isValidTimeRange('10:00', '10:00'), false)

  assert.equal(rangesOverlap('09:00', '11:00', '10:30', '12:00'), true)
  assert.equal(rangesOverlap('09:00', '11:00', '11:00', '13:00'), false)
})

test('findConflictingSlot ignores self, declined, other halls, and other dates', () => {
  const existing = [
    {
      id: 'b-1',
      hall_id: 'h-1',
      event_date: '2026-12-25',
      start_time: '10:00:00',
      end_time: '12:00:00',
      status: 'approved',
    },
    {
      id: 'b-2',
      hall_id: 'h-1',
      event_date: '2026-12-25',
      start_time: '14:00:00',
      end_time: '16:00:00',
      status: 'declined',
    },
  ]

  assert.equal(
    findConflictingSlot(
      { id: 'b-3', hall_id: 'h-1', event_date: '2026-12-25', start_time: '11:00', end_time: '13:00' },
      existing
    )?.id,
    'b-1'
  )
  assert.equal(
    findConflictingSlot(
      { id: 'b-1', hall_id: 'h-1', event_date: '2026-12-25', start_time: '10:00', end_time: '12:00' },
      existing
    ),
    null
  )
  assert.equal(
    findConflictingSlot(
      { id: 'b-4', hall_id: 'h-1', event_date: '2026-12-25', start_time: '14:30', end_time: '15:30' },
      existing
    ),
    null
  )
  assert.equal(
    findConflictingSlot(
      { id: 'b-5', hall_id: 'h-2', event_date: '2026-12-25', start_time: '10:00', end_time: '12:00' },
      existing
    ),
    null
  )
})

test('validateBookingFacultyFields validates name, ID, email, and 10-digit phone', () => {
  const valid = { facultyName: 'Dr. Kumar', facultyId: 'FAC-102', email: 'kumar@sjc.edu', phone: '9876543210' }
  assert.equal(validateBookingFacultyFields(valid), '')
  assert.match(validateBookingFacultyFields({ ...valid, facultyName: ' ' }), /name/i)
  assert.match(validateBookingFacultyFields({ ...valid, facultyId: '' }), /ID/i)
  assert.match(validateBookingFacultyFields({ ...valid, email: 'bad-email' }), /email/i)
  assert.match(validateBookingFacultyFields({ ...valid, phone: '12345' }), /10 digits/i)
  assert.match(validateBookingFacultyFields({ ...valid, phone: '' }), /10 digits/i)
})

test('calendar returns only dates for the selected month', () => {
  const monthDate = new Date(2026, 11, 1)
  const days = getCalendarDays(monthDate)

  assert.equal(days.length, 31)
  assert.equal(days[0]?.dateString, '2026-12-01')
  assert.equal(days[days.length - 1]?.dateString, '2026-12-31')
  assert.equal(days.every((day) => day.inMonth), true)
  assert.equal(days.some((day) => day.dateString === '2026-11-30'), false)
  assert.equal(days.some((day) => day.dateString === '2027-01-01'), false)
  assert.equal(toLocalDateString(new Date(2026, 11, 1)), '2026-12-01')
})

test('calendar marks approved and pending time ranges in their AM/PM session', () => {
  const slots = [
    { event_date: '2026-12-21', start_time: '10:00:00', end_time: '13:00:00', status: 'approved' },
    { event_date: '2026-12-21', start_time: '15:00:00', end_time: '16:00:00', status: 'pending' },
  ]

  assert.deepEqual(getDateSessionAvailability(slots, '2026-12-21'), {
    morning: 'approved',
    afternoon: 'pending',
  })
  assert.deepEqual(getDateSessionAvailability([], '2026-12-21'), {
    morning: 'available',
    afternoon: 'available',
  })
})

test('calendar treats requests awaiting Principal review as pending reservations', () => {
  const slots = [
    { event_date: '2026-12-21', start_time: '09:00:00', end_time: '10:00:00', status: 'awaiting_principal' },
  ]

  assert.deepEqual(getDateSessionAvailability(slots, '2026-12-21'), {
    morning: 'pending',
    afternoon: 'available',
  })
  assert.equal(hasPendingBookingOnDate(slots, '2026-12-21'), true)
})

test('getTodayIST handles IST midnight and year boundaries accurately', () => {
  // 2026-12-25 20:00 UTC is 2026-12-26 01:30 IST
  const utcEvening = new Date('2026-12-25T20:00:00.000Z')
  assert.equal(getTodayIST(utcEvening), '2026-12-26')
  assert.equal(getCurrentMonthIST(utcEvening), '2026-12')

  // 2026-12-31 19:00 UTC is 2027-01-01 00:30 IST
  const yearBoundary = new Date('2026-12-31T19:00:00.000Z')
  assert.equal(getTodayIST(yearBoundary), '2027-01-01')
  assert.equal(getCurrentMonthIST(yearBoundary), '2027-01')
})

test('getMonthDateRange computes exact inclusive month boundaries including leap years', () => {
  assert.deepEqual(getMonthDateRange('2026-12'), { from: '2026-12-01', to: '2026-12-31' })
  assert.deepEqual(getMonthDateRange('2024-02'), { from: '2024-02-01', to: '2024-02-29' })
  assert.deepEqual(getMonthDateRange('2026-02'), { from: '2026-02-01', to: '2026-02-28' })
  assert.equal(getMonthDateRange('invalid'), null)
})

test('calendar places an approved session in the matching AM or PM half', () => {
  assert.deepEqual(
    getDateSessionAvailability(
      [{ event_date: '2026-12-21', start_time: '10:00:00', end_time: '12:00:00', status: 'approved' }],
      '2026-12-21'
    ),
    { morning: 'approved', afternoon: 'available' }
  )
  assert.deepEqual(
    getDateSessionAvailability(
      [{ event_date: '2026-12-21', start_time: '14:00:00', end_time: '16:00:00', status: 'approved' }],
      '2026-12-21'
    ),
    { morning: 'available', afternoon: 'approved' }
  )
})

test('calendar detects any pending booking on a date even when approved booking takes session precedence', () => {
  const slots = [
    { event_date: '2026-12-21', start_time: '10:00:00', end_time: '13:00:00', status: 'approved' },
    { event_date: '2026-12-21', start_time: '11:00:00', end_time: '12:00:00', status: 'pending' },
    { event_date: '2026-12-22', start_time: '15:00:00', end_time: '16:00:00', status: 'pending' },
  ]

  assert.deepEqual(getDateSessionAvailability(slots, '2026-12-21'), {
    morning: 'approved',
    afternoon: 'available',
  })
  assert.equal(hasPendingBookingOnDate(slots, '2026-12-21'), true)
  assert.equal(hasPendingBookingOnDate(slots, '2026-12-22'), true)
  assert.equal(hasPendingBookingOnDate(slots, '2026-12-23'), false)
})

test('buildPermissionLetter populates dynamic department, hall, event, date, time, audience, and faculty footer', () => {
  const letter = buildPermissionLetter({
    departmentName: 'Computer Science',
    eventTitle: 'National Seminar',
    eventDate: '2026-12-29',
    hallName: 'Board Room',
    startTime: '09:30',
    endTime: '12:30',
    expectedAudience: 40,
    facultyName: 'silvest',
    facultyEmail: 'faculty@sj.com',
    facultyPhone: '1232141243',
  })

  const fullText = [
    ...letter.fromLines,
    ...letter.toLines,
    letter.salutation,
    letter.subject,
    ...letter.bodyParagraphs,
    ...letter.closingLines,
    letter.footerLine,
  ].join('\n')

  assert.match(letter.fromLines.join(' '), /Department of Computer Science/)
  assert.match(letter.subject, /Board Room/)
  assert.match(letter.subject, /National Seminar" – Regarding\./)
  assert.match(letter.bodyParagraphs[0], /Board Room/)
  assert.match(letter.bodyParagraphs[0], /Department of Computer Science/)
  assert.match(letter.bodyParagraphs[0], /29 Dec 2026/)
  assert.match(letter.bodyParagraphs[0], /9:30 AM to 12:30 PM/)
  assert.match(letter.bodyParagraphs[0], /40 guests/)
  assert.match(letter.footerLine, /silvest/)
  assert.match(letter.footerLine, /faculty@sj\.com/)
  assert.match(letter.footerLine, /1232141243/)
  assert.doesNotMatch(fullText, /Information Technology/)
  assert.doesNotMatch(fullText, /\[.*\]/)
})

test('formatDateIST formats ISO timestamps in Asia/Kolkata and ignores invalid values', () => {
  // 2026-12-25 20:00 UTC is 2026-12-26 01:30 IST
  assert.equal(formatDateIST('2026-12-25T20:00:00.000Z'), '26 Dec 2026')
  assert.equal(formatDateIST('2026-12-29T03:00:00.000Z'), '29 Dec 2026')
  assert.equal(formatDateIST('not-a-date'), '')
  assert.equal(formatDateIST(''), '')
  assert.equal(formatDateIST(null), '')
})

test('getRecentDecisionLabel returns status-appropriate IST date labels', () => {
  assert.equal(
    getRecentDecisionLabel({
      status: 'approved',
      decided_at: '2026-12-29T03:00:00.000Z',
      created_at: '2026-12-27T03:00:00.000Z',
    }),
    'Approved 29 Dec 2026'
  )
  assert.equal(
    getRecentDecisionLabel({
      status: 'declined',
      decided_at: '2026-12-28T20:00:00.000Z',
      created_at: '2026-12-27T03:00:00.000Z',
    }),
    'Declined 29 Dec 2026'
  )
  assert.equal(
    getRecentDecisionLabel({
      status: 'rescheduled',
      decided_at: '2026-12-29T05:00:00.000Z',
      created_at: '2026-12-27T03:00:00.000Z',
    }),
    'Updated 29 Dec 2026'
  )
  assert.equal(
    getRecentDecisionLabel({
      status: 'awaiting_principal',
      decided_at: '2026-12-29T03:00:00.000Z',
      created_at: '2026-12-27T03:00:00.000Z',
    }),
    'Forwarded to Principal 29 Dec 2026'
  )
  assert.equal(
    getRecentDecisionLabel({
      status: 'pending',
      decided_at: null,
      created_at: '2026-12-27T03:00:00.000Z',
    }),
    'Requested 27 Dec 2026'
  )
  assert.equal(
    getRecentDecisionLabel({
      status: 'cancelled',
      decided_at: null,
      created_at: '2026-12-26T03:00:00.000Z',
    }),
    'Requested 26 Dec 2026'
  )
  assert.equal(getRecentDecisionLabel(null), '')
})

test('bookingToLetterDetails maps a booking row into permission letter details', () => {
  const details = bookingToLetterDetails(
    {
      booking_code: 'BK-000042',
      event_title: 'chess',
      event_date: '2026-12-29',
      start_time: '09:00:00',
      end_time: '11:00:00',
      expected_audience: 100,
      contact_name: 'kishor',
      contact_email: 'kishor@example.com',
      contact_phone: '9952538080',
      hall: { name: 'ComAV Auditorium' },
      department: { name: 'Computer Science' },
    },
    'Fallback Dept'
  )

  assert.deepEqual(details, {
    departmentName: 'Computer Science',
    eventTitle: 'chess',
    eventDate: '2026-12-29',
    hallName: 'ComAV Auditorium',
    startTime: '09:00:00',
    endTime: '11:00:00',
    expectedAudience: 100,
    facultyName: 'kishor',
    facultyEmail: 'kishor@example.com',
    facultyPhone: '9952538080',
    bookingCode: 'BK-000042',
  })

  assert.equal(bookingToLetterDetails({ event_title: 'Talk' }, 'Physics').departmentName, 'Physics')
  assert.equal(bookingToLetterDetails(null), null)
})

test('parseMinCapacity parses student counts and ignores hall names or invalid values', () => {
  assert.equal(parseMinCapacity('100'), 100)
  assert.equal(parseMinCapacity(' 1,000 '), 1000)
  assert.equal(parseMinCapacity('100+'), 100)
  assert.equal(parseMinCapacity('100 students'), 100)
  assert.equal(parseMinCapacity('for 250 guests'), 250)
  assert.equal(parseMinCapacity('0'), null)
  assert.equal(parseMinCapacity('-50'), null)
  assert.equal(parseMinCapacity(''), null)
  assert.equal(parseMinCapacity('Jubilee Building'), null)
  assert.equal(parseMinCapacity('MCA AV'), null)
})

test('filterAndSortHalls suggests halls with capacity >= target sorted best-fit first', () => {
  const sampleHalls = [
    { id: '1', name: 'Board Room', capacity: 60, has_ac: true, description: 'Meeting space', amenities: ['WiFi'] },
    { id: '2', name: 'ComAV Auditorium', capacity: 150, has_ac: true, description: 'Seminar hall', amenities: ['Projector'] },
    { id: '3', name: 'Jubilee Building', capacity: 500, has_ac: true, description: 'Grand hall', amenities: ['Projector'] },
    { id: '4', name: 'Lawley Hall', capacity: 1000, has_ac: false, description: 'Open-air venue', amenities: ['Stage'] },
    { id: '5', name: 'Toulouse Arena', capacity: 2000, has_ac: false, description: 'Outdoor arena', amenities: ['Open-Air'] },
  ]

  const byQuery = filterAndSortHalls(sampleHalls, { query: '100', sortBy: 'best-fit' })
  assert.equal(byQuery.effectiveMinCapacity, 100)
  assert.deepEqual(byQuery.halls.map((h) => h.name), [
    'ComAV Auditorium',
    'Jubilee Building',
    'Lawley Hall',
    'Toulouse Arena',
  ])

  const exactMatch = filterAndSortHalls(sampleHalls, { minCapacity: 500, acFilter: 'ac', sortBy: 'best-fit' })
  assert.equal(exactMatch.effectiveMinCapacity, 500)
  assert.deepEqual(exactMatch.halls.map((h) => h.name), ['Jubilee Building'])

  const combined = filterAndSortHalls(sampleHalls, { query: 'Stage', minCapacity: '500', sortBy: 'capacity' })
  assert.deepEqual(combined.halls.map((h) => h.name), ['Lawley Hall'])

  const textSearch = filterAndSortHalls(sampleHalls, { query: 'Board', sortBy: 'name' })
  assert.equal(textSearch.effectiveMinCapacity, null)
  assert.deepEqual(textSearch.halls.map((h) => h.name), ['Board Room'])

  const tooLarge = filterAndSortHalls(sampleHalls, { query: '5000', sortBy: 'best-fit' })
  assert.equal(tooLarge.effectiveMinCapacity, 5000)
  assert.equal(tooLarge.halls.length, 0)
  assert.equal(getLargestHall(sampleHalls)?.name, 'Toulouse Arena')
})

test('filterAndSortHalls matches only hall names for 1-char queries and ranks name matches first', () => {
  const sampleHalls = [
    { id: '1', name: 'Balam', capacity: 200, has_ac: true, description: 'Well-equipped hall', amenities: ['Projector'] },
    { id: '2', name: 'ComAV Auditorium', capacity: 150, has_ac: true, description: 'Seminar hall with stage', amenities: ['Projector'] },
    { id: '3', name: 'Jubilee Building', capacity: 500, has_ac: true, description: 'Grand hall', amenities: ['Projector'] },
    { id: '4', name: 'Stage Hall', capacity: 300, has_ac: true, description: 'Auditorium', amenities: ['Sound'] },
  ]

  // Single character "j" must match Jubilee Building only, not halls with "Projector".
  const singleChar = filterAndSortHalls(sampleHalls, { query: 'j', sortBy: 'name' })
  assert.deepEqual(singleChar.halls.map((h) => h.name), ['Jubilee Building'])

  // Multi-character "stage" ranks name match above description match.
  const multiChar = filterAndSortHalls(sampleHalls, { query: 'stage', sortBy: 'name' })
  assert.deepEqual(multiChar.halls.map((h) => h.name), ['Stage Hall', 'ComAV Auditorium'])
})
