export const BOOKING_STATUS = {
  managerReview: "Pending Manager Review",
  headApproval: "Pending Head Approval",
  returned: "Returned to Staff",
  approved: "Approved",
  rejected: "Rejected",
};

export const parseTimeToMinutes = (timeString) => {
  if (!timeString) return null;

  const match = timeString.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3].toUpperCase();

  if (hours < 1 || hours > 12 || minutes > 59) return null;
  if (period === "PM" && hours < 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;
  return hours * 60 + minutes;
};

export const slotsOverlap = (slotA, slotB) => {
  const [startA, endA] = slotA.split(" - ").map(parseTimeToMinutes);
  const [startB, endB] = slotB.split(" - ").map(parseTimeToMinutes);

  if ([startA, endA, startB, endB].some((time) => time === null)) return false;
  return startA < endB && startB < endA;
};

export const findApprovedConflict = (booking, bookings) =>
  bookings.find(
    (existing) =>
      existing.id !== booking.id &&
      existing.status === BOOKING_STATUS.approved &&
      existing.date === booking.date &&
      existing.hallName?.toLowerCase() === booking.hallName?.toLowerCase() &&
      (existing.timeSlots || []).some((existingSlot) =>
        (booking.timeSlots || []).some((requestedSlot) =>
          slotsOverlap(requestedSlot, existingSlot)
        )
      )
  ) || null;

const appendHistory = (booking, status, actor, note, timestamp) => ({
  ...booking,
  status,
  workflowHistory: [
    ...(booking.workflowHistory || []),
    {
      status,
      actor,
      note,
      timestamp,
    },
  ],
});

export const createBookingRequest = (booking, timestamp = new Date().toISOString()) => ({
  ...booking,
  status: BOOKING_STATUS.managerReview,
  managerNote: "",
  rejectionReason: "",
  workflowHistory: [
    {
      status: BOOKING_STATUS.managerReview,
      actor: booking.staffInformation?.staffId || "Staff",
      note: "Request submitted for manager review.",
      timestamp,
    },
  ],
});

export const transitionManagerBooking = (
  booking,
  action,
  reason,
  bookings,
  timestamp = new Date().toISOString()
) => {
  if (booking.status !== BOOKING_STATUS.managerReview) {
    return { error: "Only requests awaiting manager review can be updated." };
  }

  if (action === "return") {
    const managerNote = reason.trim();
    if (!managerNote) {
      return { error: "Add a reason before returning this request to Staff." };
    }

    return {
      booking: {
        ...appendHistory(booking, BOOKING_STATUS.returned, "Manager", managerNote, timestamp),
        managerNote,
      },
    };
  }

  if (action === "forward") {
    const conflict = findApprovedConflict(booking, bookings);
    if (conflict) {
      return {
        error: `Unavailable: conflicts with approved booking ${conflict.id} (${conflict.timeSlots.join(", ")}).`,
        conflict,
      };
    }

    return {
      booking: appendHistory(
        booking,
        BOOKING_STATUS.headApproval,
        "Manager",
        "Availability checked; forwarded to Head.",
        timestamp
      ),
    };
  }

  return { error: "Unknown manager action." };
};

export const transitionHeadBooking = (
  booking,
  action,
  reason,
  bookings,
  timestamp = new Date().toISOString()
) => {
  if (booking.status !== BOOKING_STATUS.headApproval) {
    return { error: "Only requests forwarded by the Manager can be decided." };
  }

  if (action === "approve") {
    const conflict = findApprovedConflict(booking, bookings);
    if (conflict) {
      return {
        error: `Cannot approve: conflicts with approved booking ${conflict.id} (${conflict.timeSlots.join(", ")}).`,
        conflict,
      };
    }

    return {
      booking: {
        ...appendHistory(
          booking,
          BOOKING_STATUS.approved,
          "Head",
          "Booking approved.",
          timestamp
        ),
        approvalDate: timestamp,
      },
    };
  }

  if (action === "reject") {
    const rejectionReason = reason.trim();
    if (!rejectionReason) {
      return { error: "Add a reason before rejecting this request." };
    }

    return {
      booking: {
        ...appendHistory(
          booking,
          BOOKING_STATUS.rejected,
          "Head",
          rejectionReason,
          timestamp
        ),
        rejectionReason,
      },
    };
  }

  return { error: "Unknown Head action." };
};

export const resubmitReturnedBooking = (booking, changes, staffId, timestamp = new Date().toISOString()) => {
  if (booking.status !== BOOKING_STATUS.returned) {
    return { error: "Only returned requests can be edited and resubmitted." };
  }
  if (!changes.hallName?.trim() || !changes.date || !changes.eventInformation?.title?.trim()) {
    return { error: "Hall, date, and event title are required." };
  }
  if (!Number.isInteger(Number(changes.eventInformation.expectedAudience)) || Number(changes.eventInformation.expectedAudience) < 1) {
    return { error: "Expected audience must be a positive whole number." };
  }
  const validSlots = (changes.timeSlots || []).every((slot) => {
    const [start, end] = slot.split(" - ").map(parseTimeToMinutes);
    return start !== null && end !== null && start < end;
  });
  if (!changes.timeSlots?.length || !validSlots) {
    return { error: "Enter valid time slots in HH:MM AM - HH:MM PM format." };
  }

  const updatedBooking = {
    ...booking,
    ...changes,
    eventInformation: {
      ...booking.eventInformation,
      ...changes.eventInformation,
    },
    managerNote: "",
    rejectionReason: "",
  };

  return {
    booking: appendHistory(
      updatedBooking,
      BOOKING_STATUS.managerReview,
      staffId,
      "Updated request resubmitted for manager review.",
      timestamp
    ),
  };
};
