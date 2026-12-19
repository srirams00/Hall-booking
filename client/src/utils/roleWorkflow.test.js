import assert from "node:assert/strict";
import test from "node:test";
import {
  authenticateDemoUser,
  DEMO_DEPARTMENTS,
  initializeDemoStaffAccounts,
} from "./demoData.js";
import {
  BOOKING_STATUS,
  findApprovedConflict,
  resubmitReturnedBooking,
  transitionHeadBooking,
  transitionManagerBooking,
} from "./bookingWorkflow.js";

class MemoryStorage {
  values = new Map();

  getItem(key) {
    return this.values.get(key) || null;
  }

  setItem(key, value) {
    this.values.set(key, value);
  }
}

const request = (overrides = {}) => ({
  id: "BK-TEST",
  hallName: "Jubilee Building",
  date: "2026-12-20",
  timeSlots: ["10:00 AM - 11:00 AM"],
  staffUserId: "USR-DEPT-01",
  staffInformation: {
    name: "Staff Member 001",
    staffId: "STAFF-001",
    department: "Department 01",
  },
  eventInformation: {
    title: "Test event",
    expectedAudience: 20,
  },
  status: BOOKING_STATUS.managerReview,
  ...overrides,
});

test("seeds 26 department-linked Staff accounts and authenticates each role", () => {
  const storage = new MemoryStorage();
  const users = initializeDemoStaffAccounts(storage);

  assert.equal(DEMO_DEPARTMENTS.length, 26);
  assert.equal(users.length, 26);
  assert.equal(users[0].departmentId, "DEPT-01");
  assert.equal(authenticateDemoUser("STAFF-001", "staff123", users).role, "staff");
  assert.equal(authenticateDemoUser("manager", "manager123", users).role, "manager");
  assert.equal(authenticateDemoUser("principal", "Adminsjc123", users).role, "head");
  assert.equal(authenticateDemoUser("STAFF-001", "wrong", users), null);
});

test("Manager can forward available requests but must return conflicting ones with a reason", () => {
  const booking = request();
  const approvedBooking = request({
    id: "BK-APPROVED",
    status: BOOKING_STATUS.approved,
    timeSlots: ["10:30 AM - 11:30 AM"],
  });
  const adjacentBooking = request({
    id: "BK-ADJACENT",
    status: BOOKING_STATUS.approved,
    timeSlots: ["11:00 AM - 12:00 PM"],
  });

  assert.equal(findApprovedConflict(booking, [approvedBooking]), approvedBooking);
  assert.equal(findApprovedConflict(booking, [adjacentBooking]), null);
  assert.match(
    transitionManagerBooking(booking, "forward", "", [approvedBooking]).error,
    /Unavailable/
  );
  assert.match(
    transitionManagerBooking(booking, "return", "", []).error,
    /reason/
  );

  const returned = transitionManagerBooking(booking, "return", "Choose another time", []);
  assert.equal(returned.booking.status, BOOKING_STATUS.returned);
  assert.equal(returned.booking.managerNote, "Choose another time");

  const forwarded = transitionManagerBooking(booking, "forward", "", []);
  assert.equal(forwarded.booking.status, BOOKING_STATUS.headApproval);
});

test("Head can decide only forwarded requests and approval rechecks availability", () => {
  const forwarded = request({ status: BOOKING_STATUS.headApproval });
  const competingApproved = request({
    id: "BK-APPROVED",
    status: BOOKING_STATUS.approved,
    timeSlots: ["10:30 AM - 11:30 AM"],
  });

  assert.match(
    transitionHeadBooking(forwarded, "approve", "", [competingApproved]).error,
    /Cannot approve/
  );
  assert.match(
    transitionHeadBooking(request(), "approve", "", []).error,
    /forwarded/
  );
  assert.equal(
    transitionHeadBooking(forwarded, "approve", "", []).booking.status,
    BOOKING_STATUS.approved
  );
  assert.match(
    transitionHeadBooking(forwarded, "reject", "", []).error,
    /reason/
  );
  assert.equal(
    transitionHeadBooking(forwarded, "reject", "Not approved", []).booking.status,
    BOOKING_STATUS.rejected
  );
});

test("Staff can edit and resubmit only requests returned by the Manager", () => {
  const returned = request({
    status: BOOKING_STATUS.returned,
    managerNote: "Choose another date",
  });
  const result = resubmitReturnedBooking(
    returned,
    {
      hallName: "Jubilee Building",
      date: "2026-12-21",
      timeSlots: ["11:00 AM - 12:00 PM"],
      eventInformation: { title: "Updated event", expectedAudience: 30 },
    },
    "STAFF-001"
  );

  assert.equal(result.booking.status, BOOKING_STATUS.managerReview);
  assert.equal(result.booking.date, "2026-12-21");
  assert.ok(resubmitReturnedBooking(request(), {}, "STAFF-001").error);
  assert.match(
    resubmitReturnedBooking(
      returned,
      {
        hallName: "Jubilee Building",
        date: "2026-12-21",
        timeSlots: ["broken"],
        eventInformation: { title: "Updated event", expectedAudience: 30 },
      },
      "STAFF-001"
    ).error,
    /valid time slots/
  );
});
