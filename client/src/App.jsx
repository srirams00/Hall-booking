import { useState, useEffect, useRef } from "react";
import About from "./pages/About";
import Navbar from "./components/Navbar/Navbar";
import Home from "./pages/Home";
import Browse from "./pages/browse/browse";
import LoginPage from "./components/Login/Login";
import Footer from "./components/Footer/Footer";
import UserDashboard from "./pages/UserDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import HeadDashboard from "./pages/HeadDashboard";
import {
  authenticateDemoUser,
  DEMO_HEAD,
  DEMO_MANAGER,
  initializeDemoDepartments,
  initializeDemoStaffAccounts,
} from "./utils/demoData";
import {
  BOOKING_STATUS,
  createBookingRequest,
  transitionHeadBooking,
  transitionManagerBooking,
  resubmitReturnedBooking,
} from "./utils/bookingWorkflow";

const getStoredSession = () => {
  const savedSession = localStorage.getItem("hall_session");
  if (savedSession) {
    return JSON.parse(savedSession);
  }

  const legacyAdmin = localStorage.getItem("hall_current_admin");
  if (legacyAdmin) {
    return {
      id: DEMO_HEAD.id,
      role: "head",
      loginId: DEMO_HEAD.username,
      displayName: legacyAdmin,
    };
  }

  const legacyUser = localStorage.getItem("hall_current_user");
  if (legacyUser) {
    const storedUsers = JSON.parse(localStorage.getItem("hall_users") || "[]");
    const account = storedUsers.find(
      (user) => user.username?.toLowerCase() === legacyUser.toLowerCase()
    );
    return {
      id: account?.id || null,
      role: "staff",
      loginId: account?.staffId || legacyUser,
      staffId: account?.staffId || account?.username || legacyUser,
      displayName: account?.name || legacyUser,
      departmentId: account?.departmentId || "",
      department: account?.department || "Unassigned Department",
      email: account?.email || "",
      phoneNumber: account?.phoneNumber || "",
    };
  }

  return null;
};

const viewForSession = (session) => {
  if (session?.role === "manager") return "manager-dashboard";
  if (session?.role === "head") return "head-dashboard";
  return "home";
};

const getInitialView = (session) => {
  if (window.location.pathname === "/manager") {
    return session?.role === "manager" ? "manager-dashboard" : "login";
  }
  if (window.location.pathname === "/admin") {
    return session?.role === "head" ? "head-dashboard" : "login";
  }
  return session ? viewForSession(session) : "home";
};

function App() {
  const [currentSession, setCurrentSession] = useState(getStoredSession);
  const [currentView, setCurrentView] = useState(() => getInitialView(getStoredSession()));
  const bookingSequence = useRef(0);
  const userSequence = useRef(0);
  const hallSequence = useRef(0);

  const [bookings, setBookings] = useState([]);
  const [users, setUsers] = useState(() => initializeDemoStaffAccounts(window.localStorage));
  const [departments, setDepartments] = useState(() => initializeDemoDepartments(window.localStorage));
  const [loginHistory, setLoginHistory] = useState([]);
  const [halls, setHalls] = useState([]);
  const currentUser = currentSession?.role === "staff" ? currentSession.displayName : null;
  const currentAdmin = ["manager", "head"].includes(currentSession?.role)
    ? currentSession.displayName
    : null;
  const currentRole = currentSession?.role || null;

  // Loaders with local storage fallbacks
  const loadBookingsFallback = () => {
    const saved = localStorage.getItem("hall_bookings");
    if (saved) {
      const loaded = JSON.parse(saved).map((booking) => ({
        ...booking,
        status: booking.status === "Pending" ? BOOKING_STATUS.managerReview : booking.status,
      }));
      setBookings(loaded);
      localStorage.setItem("hall_bookings", JSON.stringify(loaded));
    } else {
      const initial = [
        {
          id: "BK-A8B9C2",
          hallName: "Jubilee Building",
          date: "2026-06-03",
          timeSlots: ["11:00 AM - 12:30 PM"],
          staffInformation: {
            name: "Santhosh",
            staffId: "STF-102",
            department: "Computer Science",
            emailId: "santhosh@sjc.edu",
            phoneNumber: "9876543210"
          },
          eventInformation: {
            title: "AI & ML Workshop",
            expectedAudience: 120
          },
          bookingDate: new Date().toISOString(),
          status: "Approved"
        },
        {
          id: "BK-D5E6F1",
          hallName: "Board Room",
          date: "2026-06-04",
          timeSlots: ["2:00 PM - 4:00 PM"],
          staffInformation: {
            name: "Marian",
            staffId: "STF-105",
            department: "Information Technology",
            emailId: "marian@sjc.edu",
            phoneNumber: "9876543211"
          },
          eventInformation: {
            title: "Department Board Meeting",
            expectedAudience: 25
          },
          bookingDate: new Date().toISOString(),
          status: BOOKING_STATUS.managerReview
        }
      ];
      setBookings(initial);
      localStorage.setItem("hall_bookings", JSON.stringify(initial));
    }
  };

  const loadHallsFallback = () => {
    const saved = localStorage.getItem("hall_halls");
    if (saved) {
      setHalls(JSON.parse(saved));
    } else {
      const initial = [
        {
          _id: "hall-1",
          title: "Jubilee Building",
          capacity: "500 Guests",
          ac: true,
          description: "A magnificent grand hall perfect for large college events, conferences, and celebrations with modern infrastructure.",
          amenities: ["Projector", "Sound System", "AC", "chair Access"],
          image: "jubilee"
        },
        {
          _id: "hall-2",
          title: "ComAV Auditorium",
          capacity: "150 Guests",
          ac: true,
          description: "Intimate auditorium suitable for seminars, workshops, and small-scale events with excellent acoustics.",
          amenities: ["Projector", "Sound System", "AC", "Stage"],
          image: "comAV"
        },
        {
          _id: "hall-3",
          title: "Lawley Hall",
          capacity: "1000 Guests",
          ac: false,
          description: "Spacious open-air venue ideal for outdoor festivals, cultural events, and large gatherings.",
          amenities: ["Sound System", "Stage", "Open-Air"],
          image: "lawley"
        },
        {
          _id: "hall-4",
          title: "Board Room",
          capacity: "300 Guests",
          ac: true,
          description: "Executive meeting space with conference facilities, perfect for corporate events and formal gatherings.",
          amenities: ["WiFi", "Projector", "Sound System", "AC", "Conference Table"],
          image: "board_room"
        },
        {
          _id: "hall-5",
          title: "Sail Auditorium",
          capacity: "300 Guests",
          ac: true,
          description: "Modern venue with state-of-the-art facilities suitable for exhibitions, product launches, and networking events.",
          amenities: ["Projector", "Sound System", "AC", "Display Boards"],
          image: "sail"
        },
        {
          _id: "hall-6",
          title: "Toulouse Arena",
          capacity: "2000 Guests",
          ac: false,
          description: "Massive outdoor arena designed for mega events, concerts, and large-scale sports events.",
          amenities: ["Sound System", "Stage", "Open-Air", "Seating"],
          image: "toulouse"
        },
        {
          _id: "hall-7",
          title: "Balam",
          capacity: "300 Guests",
          ac: true,
          description: "Modern venue with state-of-the-art facilities suitable for exhibitions, product launches, and networking events.",
          amenities: ["Projector", "Sound System", "AC", "Display Boards"],
          image: "sail"
        },
        {
          _id: "hall-8",
          title: "Marian Hall",
          capacity: "300 Guests",
          ac: true,
          description: "Modern venue with state-of-the-art facilities suitable for exhibitions, product launches, and networking events.",
          amenities: ["Projector", "Sound System", "AC", "Display Boards"],
          image: "marian"
        },
        {
          _id: "hall-9",
          title: "MCA AV",
          capacity: "300 Guests",
          ac: true,
          description: "Modern venue with state-of-the-art facilities suitable for exhibitions, product launches, and networking events.",
          amenities: ["Projector", "Sound System", "AC", "Display Boards"],
          image: "MCA"
        },
        {
          _id: "hall-10",
          title: "Sequirera",
          capacity: "300 Guests",
          ac: true,
          description: "Modern venue with state-of-the-art facilities suitable for exhibitions, product launches, and networking events.",
          amenities: ["Projector", "Sound System", "AC", "Display Boards"],
          image: "sail"
        },
        {
          _id: "hall-11",
          title: "TV.AV Hall",
          capacity: "300 Guests",
          ac: true,
          description: "Modern venue with state-of-the-art facilities suitable for exhibitions, product launches, and networking events.",
          amenities: ["Projector", "Sound System", "AC", "Display Boards"],
          image: "TV"
        },
        {
          _id: "hall-12",
          title: "KPJ Hall",
          capacity: "300 Guests",
          ac: true,
          description: "Modern venue with state-of-the-art facilities suitable for exhibitions, product launches, and networking events.",
          amenities: ["Projector", "Sound System", "AC", "Display Boards"],
          image: "sail"
        }
      ];
      setHalls(initial);
      localStorage.setItem("hall_halls", JSON.stringify(initial));
    }
  };

  const loadUsersFallback = () => {
    setUsers(initializeDemoStaffAccounts(window.localStorage));
  };

  const loadDepartmentsFallback = () => {
    setDepartments(initializeDemoDepartments(window.localStorage));
  };

  const loadHistoryFallback = () => {
    const saved = localStorage.getItem("hall_login_history");
    if (saved) {
      setLoginHistory(JSON.parse(saved));
    } else {
      const initial = [
        { username: "Santhosh", email: "santhosh@sjc.edu", timestamp: "06/02/2026, 11:30:15 AM" },
        { username: "Marian", email: "marian@sjc.edu", timestamp: "06/02/2026, 11:45:20 AM" }
      ];
      setLoginHistory(initial);
      localStorage.setItem("hall_login_history", JSON.stringify(initial));
    }
  };

  // Load all data from browser storage.
  useEffect(() => {
    const loadInitialData = window.setTimeout(() => {
      loadBookingsFallback();
      loadHallsFallback();
      loadUsersFallback();
      loadDepartmentsFallback();
      loadHistoryFallback();
    }, 0);
    return () => window.clearTimeout(loadInitialData);
  }, []);

  useEffect(() => {
    const handleLocationChange = () => {
      if (window.location.pathname === "/manager") {
        setCurrentView(currentSession?.role === "manager" ? "manager-dashboard" : "login");
      } else if (window.location.pathname === "/admin") {
        setCurrentView(currentSession?.role === "head" ? "head-dashboard" : "login");
      } else {
        setCurrentView("home");
      }
    };
    window.addEventListener("popstate", handleLocationChange);
    return () => window.removeEventListener("popstate", handleLocationChange);
  }, [currentSession]);

  const handleLogin = async (loginId, password) => {
    const session = authenticateDemoUser(loginId, password, users);
    if (!session) return false;

    setCurrentSession(session);
    localStorage.setItem("hall_session", JSON.stringify(session));
    localStorage.removeItem("hall_current_user");
    localStorage.removeItem("hall_current_admin");
    setCurrentView(viewForSession(session));
    if (session.role === "manager") {
      window.history.pushState({}, "", "/manager");
    } else if (session.role === "head") {
      window.history.pushState({}, "", "/admin");
    } else {
      window.history.pushState({}, "", "/");
    }

    loginFallback(session);
    return true;
  };

  const loginFallback = (session) => {
    const log = {
      username: session.displayName,
      email: session.email || "",
      role: session.role,
      department: session.department || "",
      timestamp: new Date().toLocaleString()
    };
    const updatedHistory = [log, ...loginHistory];
    setLoginHistory(updatedHistory);
    localStorage.setItem("hall_login_history", JSON.stringify(updatedHistory));
  };

  const handleLogout = () => {
    setCurrentSession(null);
    localStorage.removeItem("hall_session");
    localStorage.removeItem("hall_current_user");
    localStorage.removeItem("hall_current_admin");
    window.history.pushState({}, "", "/");
    setCurrentView("home");
  };

  const handleNewBooking = async (booking) => {
    if (currentSession?.role !== "staff") return;
    bookingSequence.current = bookings.reduce((highest, item) => {
      const sequence = Number(String(item.id).replace(/^BK-/, ""));
      return Number.isFinite(sequence) ? Math.max(highest, sequence) : highest;
    }, bookingSequence.current);
    const newBookingWithDetails = createBookingRequest({
      ...booking,
      id: `BK-${String(++bookingSequence.current).padStart(6, "0")}`,
      staffUserId: currentSession.id,
    });
    bookingFallback(newBookingWithDetails);
  };

  const bookingFallback = (newBookingWithDetails) => {
    const updated = [newBookingWithDetails, ...bookings];
    setBookings(updated);
    localStorage.setItem("hall_bookings", JSON.stringify(updated));
  };

  const updateBookingFallback = (bookingId, updatedBooking) => {
    const updated = bookings.map((booking) =>
      booking.id === bookingId ? updatedBooking : booking
    );
    setBookings(updated);
    localStorage.setItem("hall_bookings", JSON.stringify(updated));
  };

  const handleManagerBookingAction = (bookingId, action, reason = "") => {
    if (currentSession?.role !== "manager") {
      return { error: "Only the Manager can review booking requests." };
    }

    const booking = bookings.find((item) => item.id === bookingId);
    if (!booking) return { error: "Booking request not found." };

    const result = transitionManagerBooking(booking, action, reason, bookings);
    if (result.error) return result;

    updateBookingFallback(bookingId, result.booking);
    return { success: true };
  };

  const handleHeadBookingAction = (bookingId, action, reason = "") => {
    if (currentSession?.role !== "head") {
      return { error: "Only the Head can decide forwarded requests." };
    }

    const booking = bookings.find((item) => item.id === bookingId);
    if (!booking) return { error: "Booking request not found." };

    const result = transitionHeadBooking(booking, action, reason, bookings);
    if (result.error) return result;

    updateBookingFallback(bookingId, result.booking);
    return { success: true };
  };

  const handleResubmitBooking = (bookingId, changes) => {
    if (currentSession?.role !== "staff") {
      return { error: "Only Staff can update their returned booking requests." };
    }

    const booking = bookings.find(
      (item) =>
        item.id === bookingId &&
        item.staffUserId === currentSession.id
    );
    if (!booking) return { error: "Booking request not found." };

    const result = resubmitReturnedBooking(
      booking,
      changes,
      currentSession.staffId
    );
    if (result.error) return result;

    updateBookingFallback(bookingId, result.booking);
    return { success: true };
  };

  const handleAddUser = (userData) => {
    if (currentSession?.role !== "manager") return { error: "Only the Manager can manage Staff accounts." };
    const staffId = String(userData.staffId || "").trim();
    if (!staffId) return { error: "A Staff ID is required." };
    if ([DEMO_MANAGER.username, DEMO_HEAD.username].includes(staffId.toLowerCase())) {
      return { error: "That Staff ID is reserved for a demo role account." };
    }
    if (users.some((user) => user.staffId.toLowerCase() === staffId.toLowerCase())) {
      return { error: "That Staff ID is already in use." };
    }

    userSequence.current = users.reduce((highest, user) => {
      const match = String(user.id).match(/^USR-(\d+)$/);
      return match ? Math.max(highest, Number(match[1])) : highest;
    }, userSequence.current);
    const newUser = {
      ...userData,
      staffId,
      id: `USR-${String(++userSequence.current).padStart(3, "0")}`,
      username: userData.name,
      role: "staff",
    };
    const updated = [...users, newUser];
    setUsers(updated);
    localStorage.setItem("hall_users", JSON.stringify(updated));
    return { success: true };
  };

  const handleUpdateUser = (userId, userData) => {
    if (currentSession?.role !== "manager") return { error: "Only the Manager can manage Staff accounts." };
    const staffId = String(userData.staffId || "").trim();
    if (!staffId) return { error: "A Staff ID is required." };
    if ([DEMO_MANAGER.username, DEMO_HEAD.username].includes(staffId.toLowerCase())) {
      return { error: "That Staff ID is reserved for a demo role account." };
    }
    if (users.some((user) => user.id !== userId && user.staffId.toLowerCase() === staffId.toLowerCase())) {
      return { error: "That Staff ID is already in use." };
    }

    const updated = users.map((user) =>
      user.id === userId
        ? { ...user, ...userData, staffId, username: userData.name, role: "staff" }
        : user
    );
    setUsers(updated);
    localStorage.setItem("hall_users", JSON.stringify(updated));
    return { success: true };
  };

  const handleDeleteUser = (userId) => {
    if (currentSession?.role !== "manager") return;
    const userToDelete = users.find(u => u.id === userId);
    if (!userToDelete) return;
    deleteUserFallback(userId);

    if (currentSession.id === userToDelete.id) {
      handleLogout();
    }
  };

  const deleteUserFallback = (userId) => {
    const updated = users.filter(u => u.id !== userId);
    setUsers(updated);
    localStorage.setItem("hall_users", JSON.stringify(updated));
  };

  const handleAddHall = async (hallData) => {
    if (currentSession?.role !== "manager") return;
    addHallFallback(hallData);
  };

  const addHallFallback = (hallData) => {
    hallSequence.current = halls.reduce((highest, hall) => {
      const sequence = Number(String(hall._id).replace(/^hall-/, ""));
      return Number.isFinite(sequence) ? Math.max(highest, sequence) : highest;
    }, hallSequence.current);
    const newHall = {
      ...hallData,
      _id: `hall-${String(++hallSequence.current).padStart(6, "0")}`
    };
    const updated = [...halls, newHall];
    setHalls(updated);
    localStorage.setItem("hall_halls", JSON.stringify(updated));
  };

  const handleEditHall = async (hallId, updatedFields) => {
    if (currentSession?.role !== "manager") return;
    editHallFallback(hallId, updatedFields);
  };

  const editHallFallback = (hallId, updatedFields) => {
    const updated = halls.map(h => {
      if (h._id === hallId) {
        return { ...h, ...updatedFields };
      }
      return h;
    });
    setHalls(updated);
    localStorage.setItem("hall_halls", JSON.stringify(updated));
  };

  const handleDeleteHall = async (hallId) => {
    if (currentSession?.role !== "manager") return;
    deleteHallFallback(hallId);
  };

  const deleteHallFallback = (hallId) => {
    const updated = halls.filter(h => h._id !== hallId);
    setHalls(updated);
    localStorage.setItem("hall_halls", JSON.stringify(updated));
  };

  const handleViewChange = (view) => {
    if (view === "dashboard" && currentSession?.role !== "staff") return;
    if (view === "manager-dashboard" && currentSession?.role !== "manager") return;
    if (view === "head-dashboard" && currentSession?.role !== "head") return;
    if (view === "login" && currentSession) return;
    setCurrentView(view);
  };

  return (
    <div className="app-container">
      {!["admin-dashboard", "manager-dashboard", "head-dashboard", "login"].includes(currentView) && (
        <Navbar 
          currentView={currentView} 
          onViewChange={handleViewChange}
          currentUser={currentSession?.displayName || null}
          currentRole={currentRole}
          onLogout={handleLogout}
        />
      )}
      
      {currentView === "manager-dashboard" && currentSession?.role === "manager" && (
        <AdminDashboard 
          currentAdmin={currentAdmin}
          bookings={bookings}
          users={users}
          departments={departments}
          loginHistory={loginHistory}
          onLogout={handleLogout}
          onManagerBookingAction={handleManagerBookingAction}
          onAddUser={handleAddUser}
          onUpdateUser={handleUpdateUser}
          onDeleteUser={handleDeleteUser}
          halls={halls}
          onAddHall={handleAddHall}
          onEditHall={handleEditHall}
          onDeleteHall={handleDeleteHall}
          onBackHome={() => {
            window.history.pushState({}, "", "/");
            setCurrentView("home");
          }}
        />
      )}

      {currentView === "head-dashboard" && currentSession?.role === "head" && (
        <HeadDashboard
          currentHead={currentSession.displayName}
          bookings={bookings}
          onDecideBooking={handleHeadBookingAction}
          onLogout={handleLogout}
          onBackHome={() => {
            window.history.pushState({}, "", "/");
            setCurrentView("home");
          }}
        />
      )}

      {currentView === "login" && (
        <LoginPage 
          onBackHome={() => {
            handleViewChange("home");
          }} 
          onLoginSuccess={handleLogin}
        />
      )}
      
      {currentView === "home" && (
        <Home 
          onViewChange={handleViewChange}
          onSubmitBooking={handleNewBooking} 
          currentUser={currentUser}
          currentRole={currentRole}
          staffProfile={currentRole === "staff" ? currentSession : null}
          bookings={bookings}
          halls={halls}
        />
      )}
      
      {currentView === "browse" && (
        <Browse 
          currentUser={currentUser}
          currentRole={currentRole}
          staffProfile={currentRole === "staff" ? currentSession : null}
          onSubmitBooking={handleNewBooking} 
          onViewChange={handleViewChange}
          bookings={bookings}
          halls={halls}
        />
      )}

      {currentView === "dashboard" && currentSession?.role === "staff" && (
        <UserDashboard 
          currentUser={currentUser}
          staffUserId={currentSession?.id}
          staffId={currentSession?.staffId}
          bookings={bookings}
          halls={halls}
          onResubmitBooking={handleResubmitBooking}
          onBackHome={() => handleViewChange("home")}
        />
      )}
      {currentView === "about" && (
        <About onViewChange={handleViewChange} />
      )}

      {!["admin-dashboard", "manager-dashboard", "head-dashboard", "login"].includes(currentView) && (
        <Footer onViewChange={handleViewChange} currentView={currentView} />
      )}
    </div>
  );
}

export default App;
