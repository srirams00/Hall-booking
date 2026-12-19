export const DEMO_STAFF_PASSWORD = "staff123";

export const DEMO_MANAGER = {
  id: "DEMO-MANAGER",
  username: "manager",
  password: "manager123",
  role: "manager",
  displayName: "Hall Manager",
};

export const DEMO_HEAD = {
  id: "DEMO-HEAD",
  username: "principal",
  password: "Adminsjc123",
  role: "head",
  displayName: "Fr. Principal",
};

export const DEMO_DEPARTMENTS = Array.from({ length: 26 }, (_, index) => {
  const number = String(index + 1).padStart(2, "0");

  return {
    id: `DEPT-${number}`,
    name: `Department ${number}`,
  };
});

export const createDemoStaffAccounts = () =>
  DEMO_DEPARTMENTS.map((department, index) => {
    const number = String(index + 1).padStart(3, "0");

    return {
      id: `USR-${department.id}`,
      username: `Staff Member ${number}`,
      name: `Staff Member ${number}`,
      staffId: `STAFF-${number}`,
      password: DEMO_STAFF_PASSWORD,
      email: `staff${number}@sjc.edu`,
      phoneNumber: `900000${String(index + 1).padStart(4, "0")}`,
      departmentId: department.id,
      department: department.name,
      role: "staff",
    };
  });

const normalizeStaffAccount = (user, index) => {
  const username = user.username || user.name || `Staff Member ${index + 1}`;
  const staffId = user.staffId || user.username || user.id || `STAFF-${String(index + 1).padStart(3, "0")}`;

  return {
    ...user,
    id: user.id || `USR-${staffId}`,
    username,
    name: user.name || username,
    staffId,
    password: user.password || DEMO_STAFF_PASSWORD,
    email: user.email || user.emailId || "",
    phoneNumber: user.phoneNumber || "",
    departmentId: user.departmentId || "",
    department: user.department || "Unassigned Department",
    role: "staff",
  };
};

export const initializeDemoDepartments = (storage) => {
  const saved = storage.getItem("hall_departments");
  if (saved) {
    return JSON.parse(saved);
  }

  storage.setItem("hall_departments", JSON.stringify(DEMO_DEPARTMENTS));
  return DEMO_DEPARTMENTS;
};

export const initializeDemoStaffAccounts = (storage) => {
  const saved = storage.getItem("hall_users");
  const existingUsers = saved ? JSON.parse(saved) : [];
  const normalizedUsers = Array.isArray(existingUsers)
    ? existingUsers.map(normalizeStaffAccount)
    : [];

  if (storage.getItem("hall_mock_accounts_seeded") === "true") {
    return normalizedUsers;
  }

  const knownStaffIds = new Set(normalizedUsers.map((user) => user.staffId.toLowerCase()));
  const seededUsers = createDemoStaffAccounts().filter(
    (user) => !knownStaffIds.has(user.staffId.toLowerCase())
  );
  const users = [...normalizedUsers, ...seededUsers];

  storage.setItem("hall_users", JSON.stringify(users));
  storage.setItem("hall_mock_accounts_seeded", "true");
  return users;
};

const createSession = (account) => ({
  id: account.id,
  role: account.role,
  loginId: account.username,
  displayName: account.displayName || account.name || account.username,
  ...(account.role === "staff"
    ? {
        staffId: account.staffId,
        departmentId: account.departmentId,
        department: account.department,
        email: account.email,
        phoneNumber: account.phoneNumber,
      }
    : {}),
});

export const authenticateDemoUser = (loginId, password, staffAccounts) => {
  const normalizedLoginId = loginId.trim().toLowerCase();
  const fixedAccounts = [DEMO_MANAGER, DEMO_HEAD];
  const fixedAccount = fixedAccounts.find(
    (account) =>
      account.username.toLowerCase() === normalizedLoginId &&
      account.password === password
  );

  if (fixedAccount) {
    return createSession(fixedAccount);
  }

  const staffAccount = staffAccounts.find(
    (account) =>
      account.staffId.toLowerCase() === normalizedLoginId &&
      account.password === password
  );

  return staffAccount ? createSession(staffAccount) : null;
};
