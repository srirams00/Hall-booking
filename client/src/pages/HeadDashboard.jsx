import { useState } from "react";
import { BOOKING_STATUS } from "../utils/bookingWorkflow";
import "./HeadDashboard.css";

const HeadDashboard = ({ currentHead, bookings, onDecideBooking, onLogout, onBackHome }) => {
  const [rejectingBookingId, setRejectingBookingId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [actionError, setActionError] = useState("");
  const pendingBookings = bookings.filter(
    (booking) => booking.status === BOOKING_STATUS.headApproval
  );

  const decideBooking = (bookingId, action, reason = "") => {
    const result = onDecideBooking(bookingId, action, reason);
    if (result?.error) {
      setActionError(result.error);
      return;
    }

    setRejectingBookingId(null);
    setRejectionReason("");
    setActionError("");
  };

  return (
    <div className="head-dashboard">
      <header className="head-dashboard-header">
        <div>
          <p>St. Joseph's College Hall Allocation</p>
          <h1>Head Approval</h1>
          <span>Signed in as {currentHead}</span>
        </div>
        <div className="head-dashboard-actions">
          <button type="button" onClick={onBackHome}>Home</button>
          <button type="button" onClick={onLogout}>Logout</button>
        </div>
      </header>

      <main className="head-dashboard-content">
        <div className="head-queue-heading">
          <div>
            <h2>Requests awaiting your decision</h2>
            <p>Only bookings checked and forwarded by the Manager appear here.</p>
          </div>
          <span className="head-queue-count">{pendingBookings.length} pending</span>
        </div>

        {pendingBookings.length === 0 ? (
          <div className="head-empty-state">There are no requests waiting for Head approval.</div>
        ) : (
          <div className="head-booking-list">
            {pendingBookings.map((booking) => (
              <article className="head-booking-card" key={booking.id}>
                <div className="head-booking-card-heading">
                  <div>
                    <span className="head-booking-id">{booking.id}</span>
                    <h3>{booking.hallName}</h3>
                  </div>
                  <span className="head-pending-badge">Pending Head Approval</span>
                </div>
                <div className="head-booking-details">
                  <p><strong>Staff:</strong> {booking.staffInformation?.name} ({booking.staffInformation?.staffId})</p>
                  <p><strong>Department:</strong> {booking.staffInformation?.department}</p>
                  <p><strong>Event:</strong> {booking.eventInformation?.title}</p>
                  <p><strong>Audience:</strong> {booking.eventInformation?.expectedAudience}</p>
                  <p><strong>Date:</strong> {new Date(booking.date).toLocaleDateString()}</p>
                  <p><strong>Time:</strong> {booking.timeSlots?.join(", ")}</p>
                  {booking.managerNote && <p><strong>Manager note:</strong> {booking.managerNote}</p>}
                </div>
                <div className="head-decision-actions">
                  <button
                    type="button"
                    className="head-approve-btn"
                    onClick={() => decideBooking(booking.id, "approve")}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    className="head-reject-btn"
                    onClick={() => {
                      setRejectingBookingId(rejectingBookingId === booking.id ? null : booking.id);
                      setRejectionReason("");
                      setActionError("");
                    }}
                  >
                    Reject
                  </button>
                </div>
                {actionError && rejectingBookingId !== booking.id && (
                  <p className="head-action-error">{actionError}</p>
                )}
                {rejectingBookingId === booking.id && (
                  <div className="head-rejection-form">
                    <label htmlFor={`rejection-reason-${booking.id}`}>Reason for rejection</label>
                    <textarea
                      id={`rejection-reason-${booking.id}`}
                      value={rejectionReason}
                      onChange={(event) => setRejectionReason(event.target.value)}
                      placeholder="Explain why this request is rejected"
                    />
                    {actionError && <p className="head-action-error">{actionError}</p>}
                    <button
                      type="button"
                      className="head-reject-btn"
                      disabled={!rejectionReason.trim()}
                      onClick={() => decideBooking(booking.id, "reject", rejectionReason)}
                    >
                      Confirm Rejection
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default HeadDashboard;
