export const BOOKING_STATUS = {
  pending: 'pending',
  awaitingPrincipal: 'awaiting_principal',
  approved: 'approved',
  declined: 'declined',
  rescheduled: 'rescheduled',
  cancelled: 'cancelled',
}

export const STATUS_META = {
  pending: { label: 'Manager Review', className: 'bg-amber-50 text-amber-900 ring-amber-200' },
  awaiting_principal: { label: 'Awaiting Principal', className: 'bg-sky-50 text-sky-900 ring-sky-200' },
  approved: { label: 'Approved', className: 'bg-emerald-50 text-emerald-900 ring-emerald-200' },
  declined: { label: 'Declined', className: 'bg-rose-50 text-rose-900 ring-rose-200' },
  rescheduled: { label: 'Action Needed', className: 'bg-[#BFDBFE] text-[#0B1F52] ring-[#93C5FD]' },
  cancelled: { label: 'Cancelled', className: 'bg-slate-100 text-slate-600 ring-slate-200' },
}

export function resolveLoginEmail(loginId, domain = 'sjc-hall.local') {
  const cleaned = String(loginId || '').trim().toLowerCase()
  if (!cleaned) return ''
  return cleaned.includes('@') ? cleaned : `${cleaned}@${domain}`
}

export function timeToMinutes(timeStr) {
  if (!timeStr) return null
  const match = String(timeStr).trim().match(/^(\d{2}):(\d{2})(?::\d{2})?$/)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours > 23 || minutes > 59) return null
  return hours * 60 + minutes
}

export function parseFlexibleTime(input) {
  const raw = String(input || '').trim().toUpperCase()
  if (!raw) return ''
  const match12 = raw.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/)
  if (match12) {
    let h = Number(match12[1])
    const m = Number(match12[2] || '0')
    const period = match12[3]
    if (h < 1 || h > 12 || m > 59) return ''
    if (period === 'PM' && h < 12) h += 12
    if (period === 'AM' && h === 12) h = 0
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }
  const match24 = raw.match(/^(\d{1,2}):(\d{2})$/)
  if (match24) {
    const h = Number(match24[1])
    const m = Number(match24[2])
    if (h > 23 || m > 59) return ''
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }
  return ''
}

export function formatTime12h(timeStr) {
  const total = timeToMinutes(timeStr)
  if (total === null) return String(timeStr || '')
  const hours24 = Math.floor(total / 60)
  const minutes = String(total % 60).padStart(2, '0')
  const period = hours24 >= 12 ? 'PM' : 'AM'
  const hours12 = hours24 % 12 || 12
  return `${hours12}:${minutes} ${period}`
}

export function formatDate(dateStr) {
  if (!dateStr) return ''
  const [y, m, d] = String(dateStr).slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return String(dateStr)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function formatDateIST(isoStr) {
  if (!isoStr) return ''
  const date = new Date(isoStr)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function getRecentDecisionLabel(booking) {
  if (!booking) return ''
  if (booking.status === BOOKING_STATUS.approved && booking.decided_at) {
    return `Approved ${formatDateIST(booking.decided_at)}`
  }
  if (booking.status === BOOKING_STATUS.declined && booking.decided_at) {
    return `Declined ${formatDateIST(booking.decided_at)}`
  }
  if (booking.status === BOOKING_STATUS.rescheduled && booking.decided_at) {
    return `Updated ${formatDateIST(booking.decided_at)}`
  }
  if (booking.status === BOOKING_STATUS.awaitingPrincipal && booking.decided_at) {
    return `Forwarded to Principal ${formatDateIST(booking.decided_at)}`
  }
  if (booking.created_at) {
    return `Requested ${formatDateIST(booking.created_at)}`
  }
  return ''
}

export function isValidTimeRange(startTime, endTime) {
  const start = timeToMinutes(startTime)
  const end = timeToMinutes(endTime)
  return start !== null && end !== null && start < end
}

export function rangesOverlap(startA, endA, startB, endB) {
  const a1 = timeToMinutes(startA)
  const a2 = timeToMinutes(endA)
  const b1 = timeToMinutes(startB)
  const b2 = timeToMinutes(endB)
  if ([a1, a2, b1, b2].some((v) => v === null)) return false
  return a1 < b2 && b1 < a2
}

export function findConflictingSlot(candidate, existingBookings) {
  return (
    existingBookings.find(
      (b) =>
        b.id !== candidate.id &&
        b.status === BOOKING_STATUS.approved &&
        b.hall_id === candidate.hall_id &&
        b.event_date === candidate.event_date &&
        rangesOverlap(candidate.start_time, candidate.end_time, b.start_time, b.end_time)
    ) || null
  )
}

export function validateBookingFacultyFields({ facultyName, facultyId, email, phone }) {
  if (!String(facultyName || '').trim()) return 'Faculty name is required.'
  if (!String(facultyId || '').trim()) return 'Faculty ID is required.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim())) {
    return 'Enter a valid faculty email ID.'
  }
  if (!/^[0-9]{10}$/.test(String(phone || '').trim())) {
    return 'Faculty phone number must be exactly 10 digits.'
  }
  return ''
}

export function buildPermissionLetter({
  departmentName,
  eventTitle,
  eventDate,
  hallName,
  startTime,
  endTime,
  expectedAudience,
  facultyName,
  facultyEmail,
  facultyPhone,
}) {
  const dept = String(departmentName || 'Department').trim()
  const event = String(eventTitle || 'Event').trim()
  const hall = String(hallName || 'college hall').trim()
  const formattedDate = formatDate(eventDate) || String(eventDate || '')
  const timeRange =
    startTime && endTime
      ? ` from ${formatTime12h(startTime)} to ${formatTime12h(endTime)}`
      : ''
  const audienceText =
    expectedAudience && Number(expectedAudience) > 0
      ? `, for an expected audience of approximately ${Number(expectedAudience)} guests`
      : ''
  const contactParts = [
    facultyName && `Faculty Coordinator: ${String(facultyName).trim()}`,
    facultyEmail && `Email: ${String(facultyEmail).trim()}`,
    facultyPhone && `Phone: ${String(facultyPhone).trim()}`,
  ].filter(Boolean)

  return {
    fromLines: [
      'From',
      'The Head of the Department',
      `Department of ${dept}`,
      "St. Joseph's College (Autonomous)",
      'Tiruchirappalli.',
    ],
    toLines: [
      'To',
      'The Rev. Fr. Secretary',
      "St. Joseph's College (Autonomous)",
      'Tiruchirappalli.',
    ],
    salutation: 'Respected Rev. Fr. Secretary,',
    subject: `Subject: Request for Permission to Use the ${hall} for Conducting "${event}" – Regarding.`,
    bodyParagraphs: [
      `I kindly request you to permit us to use the ${hall} to conduct "${event}", organised by the Department of ${dept}, on ${formattedDate}${timeRange}${audienceText}.`,
      'Kindly allot the hall for the above-mentioned programme.',
      'Thank you for your kind consideration and support.',
    ],
    closingLines: [
      'Yours faithfully,',
      '',
      'Head of the Department',
      `Department of ${dept}`,
      "St. Joseph's College (Autonomous)",
      'Tiruchirappalli.',
    ],
    footerLine: contactParts.join('  |  '),
  }
}

export function bookingToLetterDetails(booking, fallbackDepartmentName = '') {
  if (!booking) return null
  return {
    departmentName: booking.department?.name || fallbackDepartmentName || 'Department',
    eventTitle: booking.event_title,
    eventDate: booking.event_date,
    hallName: booking.hall?.name,
    startTime: booking.start_time,
    endTime: booking.end_time,
    expectedAudience: booking.expected_audience,
    facultyName: booking.contact_name,
    facultyEmail: booking.contact_email,
    facultyPhone: booking.contact_phone,
    bookingCode: booking.booking_code,
  }
}

export async function exportPermissionLetterPdf(details) {
  const { jsPDF } = await import('jspdf')
  const letter = buildPermissionLetter(details)
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const marginX = 22
  const maxWidth = 166
  let y = 26

  doc.setFont('times', 'normal')
  doc.setFontSize(12)

  const writeLines = (lines, lineHeight = 6) => {
    lines.forEach((line) => {
      if (!line) {
        y += lineHeight
        return
      }
      doc.text(line, marginX, y)
      y += lineHeight
    })
  }

  writeLines(letter.fromLines)
  y += 6
  writeLines(letter.toLines)
  y += 8
  doc.text(letter.salutation, marginX, y)
  y += 9

  doc.setFont('times', 'bold')
  const subjectLines = doc.splitTextToSize(letter.subject, maxWidth)
  doc.text(subjectLines, marginX, y)
  y += subjectLines.length * 6 + 6

  doc.setFont('times', 'normal')
  letter.bodyParagraphs.forEach((para) => {
    const wrapped = doc.splitTextToSize(para, maxWidth)
    doc.text(wrapped, marginX, y)
    y += wrapped.length * 6.5 + 4
  })

  y += 6
  writeLines(letter.closingLines, 6)

  if (letter.footerLine) {
    const footerY = Math.min(Math.max(y + 16, 260), 274)
    doc.setDrawColor(191, 219, 254)
    doc.line(marginX, footerY - 6, marginX + maxWidth, footerY - 6)
    doc.setFontSize(10)
    doc.setTextColor(51, 78, 136)
    const wrappedFooter = doc.splitTextToSize(letter.footerLine, maxWidth)
    doc.text(wrappedFooter, marginX, footerY)
  }

  const slug = String(details.bookingCode || details.eventTitle || 'request')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  doc.save(`sjc-hall-permission-${slug || 'request'}.pdf`)
}

export async function fetchAllBookingsForPeriod(supabaseClient, { from, to, pageSize = 500 }) {
  const rows = []
  let offset = 0
  while (true) {
    const { data, error } = await supabaseClient
      .from('bookings')
      .select('booking_code, event_title, event_date, start_time, end_time, expected_audience, status, hall:halls(name), department:departments(code, name)')
      .gte('event_date', from)
      .lte('event_date', to)
      .order('event_date', { ascending: true })
      .order('start_time', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1)
    if (error) throw error
    const batch = data || []
    rows.push(...batch)
    if (batch.length < pageSize) break
    offset += pageSize
  }
  return rows
}

export async function exportMonthlyReportPdf({ bookings, monthLabel, title = 'SJC Hall Booking Report' }) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'landscape' })
  doc.setFontSize(16)
  doc.text(title, 14, 16)
  doc.setFontSize(10)
  doc.text(`Period: ${monthLabel}  |  Total records: ${bookings.length}`, 14, 23)

  const headers = ['Code', 'Hall', 'Department', 'Event', 'Date', 'Time', 'Audience', 'Status']
  const colX = [14, 38, 82, 126, 178, 206, 245, 265]
  let y = 33

  doc.setFont(undefined, 'bold')
  doc.setFontSize(9)
  headers.forEach((h, i) => doc.text(h, colX[i], y))
  y += 3
  doc.line(14, y, 285, y)
  y += 6

  doc.setFont(undefined, 'normal')
  bookings.forEach((b) => {
    if (y > 190) {
      doc.addPage()
      y = 20
    }
    const row = [
      b.booking_code || '-',
      String(b.hall?.name || b.hall_name || '-').slice(0, 22),
      String(b.department?.name || b.department?.code || '-').slice(0, 22),
      String(b.event_title || '-').slice(0, 26),
      formatDate(b.event_date),
      `${formatTime12h(b.start_time)}-${formatTime12h(b.end_time)}`,
      String(b.expected_audience ?? '-'),
      String(b.status || '-').toUpperCase(),
    ]
    row.forEach((cell, i) => doc.text(cell, colX[i], y))
    y += 7
  })

  doc.save(`sjc-hall-report-${monthLabel.replace(/\s+/g, '-').toLowerCase()}.pdf`)
}
