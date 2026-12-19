import { useState } from "react";
import { BOOKING_STATUS } from "../utils/bookingWorkflow";
import "./UserDashboard.css";

const UserDashboard = ({
  currentUser,
  staffUserId,
  staffId,
  bookings,
  halls = [],
  onResubmitBooking,
  onBackHome,
}) => {
  const [editingBooking, setEditingBooking] = useState(null);
  const [resubmitForm, setResubmitForm] = useState({
    hallName: "",
    date: "",
    timeSlots: "",
    eventTitle: "",
    expectedAudience: "",
  });
  const [resubmitError, setResubmitError] = useState("");

  const myBookings = bookings.filter(
    (booking) =>
      booking.staffUserId
        ? booking.staffUserId === staffUserId
        : booking.staffInformation?.staffId === staffId
  );
  const total = myBookings.length;
  const pending = myBookings.filter((booking) =>
    [
      BOOKING_STATUS.managerReview,
      BOOKING_STATUS.headApproval,
      BOOKING_STATUS.returned,
    ].includes(booking.status)
  ).length;
  const approved = myBookings.filter((booking) => booking.status === BOOKING_STATUS.approved).length;
  const rejected = myBookings.filter((booking) => booking.status === BOOKING_STATUS.rejected).length;

  const openResubmitForm = (booking) => {
    setEditingBooking(booking);
    setResubmitForm({
      hallName: booking.hallName,
      date: booking.date,
      timeSlots: (booking.timeSlots || []).join(", "),
      eventTitle: booking.eventInformation?.title || "",
      expectedAudience: String(booking.eventInformation?.expectedAudience || ""),
    });
    setResubmitError("");
  };

  const updateResubmitField = (event) => {
    setResubmitForm((form) => ({ ...form, [event.target.name]: event.target.value }));
  };

  const submitResubmission = (event) => {
    event.preventDefault();
    const timeSlots = resubmitForm.timeSlots.split(",").map((slot) => slot.trim()).filter(Boolean);
    if (timeSlots.length === 0 || !resubmitForm.eventTitle.trim()) {
      setResubmitError("Enter an event title and at least one time slot.");
      return;
    }

    const result = onResubmitBooking(editingBooking.id, {
      hallName: resubmitForm.hallName,
      date: resubmitForm.date,
      timeSlots,
      eventInformation: {
        title: resubmitForm.eventTitle.trim(),
        expectedAudience: Number(resubmitForm.expectedAudience),
      },
    });
    if (result?.error) {
      setResubmitError(result.error);
      return;
    }

    setEditingBooking(null);
    setResubmitError("");
  };

  return (
    <div className="user-dashboard-container">
      <header className="dashboard-header">
        <div className="header-info">
          <button className="back-btn" onClick={onBackHome}>
            ← Back to Home
          </button>
          <h2>Staff Dashboard</h2>
          <p className="welcome-msg">
            Logged in as: <strong>{currentUser || "Department Staff"}</strong>
          </p>
        </div>
        <div className="user-profile-badge">
          <div className="profile-avatar">
            {(currentUser || "S").charAt(0).toUpperCase()}
          </div>
          <div className="profile-details">
            <span className="profile-role">Department Staff</span>
            <span className="profile-email">Staff ID: {staffId}</span>
          </div>
        </div>
      </header>

      <section className="stats-row">
        <div className="stat-card total">
          <div className="stat-number">{total}</div>
          <div className="stat-label">Total Requests</div>
        </div>
        <div className="stat-card pending">
          <div className="stat-number">{pending}</div>
          <div className="stat-label">In Review</div>
        </div>
        <div className="stat-card approved">
          <div className="stat-number">{approved}</div>
          <div className="stat-label">Approved</div>
        </div>
        <div className="stat-card rejected">
          <div className="stat-number">{rejected}</div>
          <div className="stat-label">Rejected</div>
        </div>
      </section>

      <section className="booking-history-section">
        <h3 className="section-title">My Booking Requests</h3>
        {myBookings.length === 0 ? (
          <div className="no-bookings-placeholder">
            <h4>No Booking Requests Found</h4>
            <p>Browse venues and submit a request to track its progress here.</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="bookings-table">
              <thead>
                <tr>
                  <th>Booking ID</th>
                  <th>Venue / Hall</th>
                  <th>Event Title</th>
                  <th>Date</th>
                  <th>Selected Slots</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {myBookings.map((booking) => {
                  const statusTone = booking.status === BOOKING_STATUS.approved
                    ? "approved"
                    : booking.status === BOOKING_STATUS.rejected
                      ? "rejected"
                      : "pending";
                  const statusNote = booking.status === BOOKING_STATUS.returned
                    ? booking.managerNote
                    : booking.rejectionReason;

                  return (
                    <tr key={booking.id}>
                      <td><span className="booking-id-tag">{booking.id}</span></td>
                      <td><strong>{booking.hallName}</strong></td>
                      <td>{booking.eventInformation?.title || "N/A"}</td>
                      <td>
                        {new Date(booking.date).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>
                      <td>
                        <div className="slots-list-cell">
                          {(booking.timeSlots || []).map((slot, index) => (
                            <span key={`${booking.id}-${index}`} className="time-slot-badge">{slot}</span>
                          ))}
                        </div>
                      </td>
                      <td>
                        <div className="status-badge-container">
                          <span className={`status-badge ${statusTone}`}>{booking.status}</span>
                        </div>
                        {statusNote && <p className="booking-status-note">{statusNote}</p>}
                      </td>
                      <td>
                        {booking.status === BOOKING_STATUS.returned ? (
                          <button
                            type="button"
                            className="resubmit-booking-btn"
                            onClick={() => openResubmitForm(booking)}
                          >
                            Edit &amp; Resubmit
                          </button>
                        ) : (
                          <span className="booking-action-placeholder">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editingBooking && (
        <div className="resubmit-modal-overlay" onClick={() => setEditingBooking(null)}>
          <form
            className="resubmit-modal"
            onSubmit={submitResubmission}
            onClick={(event) => event.stopPropagation()}
          >
            <h3>Edit returned request</h3>
            <p>The Manager's note: {editingBooking.managerNote}</p>
            <label>
              Hall
              <select name="hallName" value={resubmitForm.hallName} onChange={updateResubmitField} required>
                {halls.map((hall) => (
                  <option key={hall._id || hall.id} value={hall.title}>{hall.title}</option>
                ))}
              </select>
            </label>
            <label>
              Date
              <input name="date" type="date" value={resubmitForm.date} onChange={updateResubmitField} required />
            </label>
            <label>
              Time slot(s)
              <input
                name="timeSlots"
                value={resubmitForm.timeSlots}
                onChange={updateResubmitField}
                placeholder="09:30 AM - 12:30 PM"
                required
              />
            </label>
            <label>
              Event title
              <input name="eventTitle" value={resubmitForm.eventTitle} onChange={updateResubmitField} required />
            </label>
            <label>
              Expected audience
              <input
                name="expectedAudience"
                type="number"
                min="1"
                value={resubmitForm.expectedAudience}
                onChange={updateResubmitField}
                required
              />
            </label>
            {resubmitError && <p className="resubmit-error">{resubmitError}</p>}
            <div className="resubmit-modal-actions">
              <button type="button" onClick={() => setEditingBooking(null)}>Cancel</button>
              <button type="submit">Resubmit to Manager</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default UserDashboard;
