import axios from 'axios';

// Live Production Backend URL
const API_BASE_URL = 'https://tablez.in/tabletimeconnect/API';

// Axios instance configured with headers
const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ==========================================
// 🔐 AUTHENTICATION ENDPOINTS
// ==========================================

// Common Login API call for Super Admin, Restaurant Admin & Staff
export const loginUser = async (credentials) => {
  return await api.post('/login.php', credentials);
};

// ==========================================
// 🏢 RESTAURANT RESOLUTION HELPER
// ==========================================
export const resolveUserRestaurant = (parsedUser, restaurantsList = []) => {
  if (!parsedUser) return null;

  // 1. Direct restaurant_id from user object (comes directly from database login API)
  const directId =
    parsedUser.restaurant_id ||
    parsedUser.restaurantId ||
    parsedUser.resto_id ||
    parsedUser.restaurant?.id;

  if (directId) {
    const matched = restaurantsList.find((r) => String(r.id) === String(directId));
    return {
      id: String(directId),
      name: matched?.name || parsedUser.restaurant_name || parsedUser.restaurantName || `Restaurant #${directId}`,
    };
  }

  // 2. Match by Admin Email / Name / Phone from restaurants list
  const userEmail = (parsedUser.email || parsedUser.username || "").toLowerCase().trim();
  const userName = (parsedUser.name || "").toLowerCase().trim();
  const userPhone = (parsedUser.phone || "").trim();

  const matched = restaurantsList.find((r) => {
    const rAdminEmail = String(r.adminEmail || r.email || "").toLowerCase().trim();
    const rAdminName = String(r.adminName || r.name || "").toLowerCase().trim();
    const rAdminPhone = String(r.adminPhone || r.phone || "").trim();

    if (userEmail && rAdminEmail && (userEmail === rAdminEmail || userEmail.includes(rAdminEmail))) return true;
    if (userName && rAdminName && (userName === rAdminName || rAdminName.includes(userName) || userName.includes(rAdminName))) return true;
    if (userPhone && rAdminPhone && userPhone === rAdminPhone) return true;
    return false;
  });

  if (matched) {
    return {
      id: String(matched.id),
      name: matched.name,
    };
  }

  // 3. Fallback: if restaurant list exists, pick first one or default
  if (restaurantsList.length > 0) {
    return {
      id: String(restaurantsList[0].id),
      name: restaurantsList[0].name,
    };
  }

  return { id: "9", name: "vikas resto" };
};

// ==========================================
// 👑 SUPER ADMIN ENDPOINTS
// ==========================================

// Add a new Restaurant (along with Restaurant Admin credentials)
export const addRestaurant = async (restaurantData) => {
  return await api.post('/add_restaurant.php', restaurantData);
};

// Get all Restaurants list
export const getAllRestaurants = async () => {
  return await api.get('/get_restaurants.php');
};

// Get single Restaurant details
export const getRestaurantById = async (id) => {
  return await api.get(`/restaurants/${id}`);
};

// Toggle Restaurant Status (ACTIVE / INACTIVE)
export const toggleRestaurantStatus = async (id, status) => {
  return await api.post('/update_restaurant.php', { id, status });
};

// Update Restaurant Details
export const updateRestaurant = async (restaurantData) => {
  return await api.post('/update_restaurant.php', restaurantData);
};

// Delete a Restaurant
export const deleteRestaurant = async (id) => {
  return await api.post('/delete_restaurant.php', { id });
};

// ==========================================
// 🚪 ROOM MANAGEMENT ENDPOINTS (खोल्या)
// ==========================================

// Get all rooms for a restaurant
export const getRooms = async (restaurantId) => {
  return await api.get(`/get_rooms.php?restaurant_id=${restaurantId}`);
};

// Add a new room
export const addRoom = async (roomData) => {
  return await api.post('/add_room.php', roomData);
};

// Delete a room
export const deleteRoom = async (roomId) => {
  return await api.post('/delete_room.php', { id: roomId });
};

// ==========================================
// 🪑 TABLE MANAGEMENT ENDPOINTS (टेबल्स)
// ==========================================

// Get all tables for a restaurant
export const getTables = async (restaurantId) => {
  return await api.get(`/get_tables.php?restaurant_id=${restaurantId}`);
};

// Add a new table
export const addTable = async (tableData) => {
  return await api.post('/add_table.php', tableData);
};

// Update table status (AVAILABLE, OCCUPIED, RESERVED, CLEANING, OUT_OF_SERVICE)
export const updateTableStatus = async (tableId, status, info = '') => {
  return await api.post('/update_table.php', { id: tableId, status, info });
};

// Delete a table
export const deleteTable = async (tableId) => {
  return await api.post('/delete_table.php', { id: tableId });
};

// ==========================================
// 🚶 WALK-IN CUSTOMER ENDPOINTS (थेट ग्राहक)
// ==========================================

// Get all walk-ins for a restaurant
export const getWalkIns = async (restaurantId) => {
  return await api.get(`/get_walkins.php?restaurant_id=${restaurantId}`);
};

// Add a new walk-in (Seated or Waitlist)
export const addWalkIn = async (walkInData) => {
  return await api.post('/add_walkin.php', walkInData);
};

// Update walk-in status (e.g. SEATED, WAITING, COMPLETED, CANCELLED)
export const updateWalkInStatus = async (walkInId, status, tableId = null) => {
  return await api.post('/update_walkin.php', { id: walkInId, status, table_id: tableId });
};

// Update full walk-in details (name, phone, guests, table, status, notes)
export const updateWalkIn = async (walkInData) => {
  return await api.post('/update_walkin.php', walkInData);
};

// ==========================================
// 🍽️ CUSTOMER / PUBLIC RESERVATION ENDPOINTS
// ==========================================

// Search Restaurants by City/Location
export const getRestaurantsByLocation = async (city) => {
  return await api.get(`/get_restaurants.php?city=${city}`);
};

// Check Table Availability
export const checkTableAvailability = async (restaurantId, bookingData) => {
  return await api.post(`/check_availability.php`, { restaurant_id: restaurantId, ...bookingData });
};

// Create / Add New Reservation (टेबल बुकिंग सेव्ह करणे)
export const createReservation = async (reservationData) => {
  return await api.post('/add_reservation.php', reservationData);
};

// Update Reservation Status (Confirmed, Arrived, Seated, Completed, Cancelled, No-show)
export const updateReservationStatus = async (statusData) => {
  try {
    return await api.post('/update_reservation.php', statusData);
  } catch (err) {
    // Fallback attempt to alternate endpoint if applicable
    return await api.post('/update_reservation_status.php', statusData);
  }
};

// Update full reservation details
export const updateReservation = async (reservationData) => {
  return await api.post('/update_reservation.php', reservationData);
};

// Get Reservations for a restaurant (or by date)
export const getReservations = async (restaurantId, date = '') => {
  const url = date
    ? `/get_reservations.php?restaurant_id=${restaurantId}&date=${date}`
    : `/get_reservations.php?restaurant_id=${restaurantId}`;
  return await api.get(url);
};

// ==========================================
// 🧑‍🍳 STAFF & TABLE ALLOCATION API (100% DYNAMIC - HOSTINGER)
// ==========================================

// Get all staff members for a restaurant from MySQL Database
export const getStaffMembers = async (restaurantId) => {
  return await api.get(`/staff/get_staff.php?restaurant_id=${restaurantId}`);
};

// Add a new staff member to MySQL Database
export const addStaffMember = async (staffData) => {
  return await api.post("/staff/add_staff.php", staffData);
};

// Update an existing staff member in MySQL Database
export const updateStaffMember = async (staffData) => {
  return await api.post("/staff/update_staff.php", staffData);
};

// Delete a staff member from MySQL Database
export const deleteStaffMember = async (staffId) => {
  return await api.post("/staff/delete_staff.php", { id: staffId });
};

// Assign tables to a staff member in MySQL Database
export const assignTablesToStaff = async (staffId, tableList) => {
  return await api.post("/staff/assign_tables.php", {
    staff_id: staffId,
    assignedTables: tableList,
  });
};

// Get slot settings & shifts
export const getSlotSettings = async (restaurantId) => {
  return await api.get(`/get_slot_settings.php?restaurant_id=${restaurantId}`);
};

// Save slot settings & shifts
export const saveSlotSettings = async (payload) => {
  return await api.post("/save_slot_settings.php", payload);
};

export const timeToMinutes = (timeStr) => {
  if (!timeStr) return 0;
  const clean = String(timeStr).trim().toLowerCase();
  const isPM = clean.includes("pm");
  const isAM = clean.includes("am");
  const pure = clean.replace(/(am|pm)/g, "").trim();
  const parts = pure.split(":");
  if (parts.length < 2) return 0;

  let hours = parseInt(parts[0], 10) || 0;
  const minutes = parseInt(parts[1], 10) || 0;

  if (isPM && hours < 12) hours += 12;
  if (isAM && hours === 12) hours = 0;

  return hours * 60 + minutes;
};

export const sortReservationsByTime = (reservations = [], ascending = true) => {
  return [...reservations].sort((a, b) => {
    const timeA = timeToMinutes(a.reservation_time || a.time || "");
    const timeB = timeToMinutes(b.reservation_time || b.time || "");
    return ascending ? timeA - timeB : timeB - timeA;
  });
};

export const STAFF_STATUS_ACTIONS = [
  {
    key: "SEATED",
    dbStatus: "Confirmed",
    labelEn: "Seat Customer",
    labelMr: "टेबलवर बसवा",
    tableStatus: "OCCUPIED",
    color: "bg-emerald-600 hover:bg-emerald-700 text-white",
    borderColor: "border-emerald-500",
    icon: "🪑",
    desc: "Marks customer as seated and changes table to OCCUPIED",
  },
  {
    key: "ARRIVED",
    dbStatus: "Confirmed",
    labelEn: "Mark Arrived",
    labelMr: "हजर",
    tableStatus: "RESERVED",
    color: "bg-blue-600 hover:bg-blue-700 text-white",
    borderColor: "border-blue-500",
    icon: "✅",
    desc: "Customer has arrived at restaurant premises",
  },
  {
    key: "COMPLETED",
    dbStatus: "Completed",
    labelEn: "Mark Completed",
    labelMr: "पूर्ण झाले / टेबल मोकळे करा",
    tableStatus: "AVAILABLE",
    color: "bg-purple-600 hover:bg-purple-700 text-white",
    borderColor: "border-purple-500",
    icon: "🏁",
    desc: "Dining completed, frees table to available",
  },
  {
    key: "ABSENT",
    dbStatus: "Cancelled",
    labelEn: "Absent",
    labelMr: "गैरहजर",
    tableStatus: "AVAILABLE",
    color: "bg-amber-600 hover:bg-amber-700 text-white",
    borderColor: "border-amber-500",
    icon: "❌",
    desc: "Customer did not show up, frees up the table",
  },
  {
    key: "CANCEL",
    dbStatus: "Cancelled",
    labelEn: "Cancel",
    labelMr: "रद्द करा",
    tableStatus: "AVAILABLE",
    color: "bg-rose-600 hover:bg-rose-700 text-white",
    borderColor: "border-rose-500",
    icon: "🚫",
    desc: "Reservation cancelled, table released to available",
  },
];

export const TABLE_STATUS_OPTIONS = [
  {
    id: "OCCUPIED",
    status: "OCCUPIED",
    title: "Occupied",
    desc: "Table in use",
    color: "text-rose-600",
    bgColor: "bg-rose-50",
    borderColor: "border-rose-300",
    activeBorder: "border-rose-500 ring-2 ring-rose-200",
    badgeClass: "bg-rose-100 text-rose-700 border-rose-200",
    icon: "🍽️",
  },
  {
    id: "CLEANING",
    status: "CLEANING",
    title: "Cleaning",
    desc: "Needs cleaning",
    color: "text-amber-600",
    bgColor: "bg-amber-50",
    borderColor: "border-amber-300",
    activeBorder: "border-amber-500 ring-2 ring-amber-200",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    icon: "🧹",
  },
  {
    id: "CONFIRM",
    status: "RESERVED",
    title: "Confirm",
    desc: "Reservation confirmed",
    color: "text-blue-600",
    bgColor: "bg-blue-50",
    borderColor: "border-blue-300",
    activeBorder: "border-blue-500 ring-2 ring-blue-200",
    badgeClass: "bg-blue-100 text-blue-700 border-blue-200",
    icon: "📅",
  },
  {
    id: "COMPLETE",
    status: "AVAILABLE",
    title: "Complete",
    desc: "Visit finished",
    color: "text-emerald-600",
    bgColor: "bg-emerald-50",
    borderColor: "border-emerald-300",
    activeBorder: "border-emerald-500 ring-2 ring-emerald-200",
    badgeClass: "bg-emerald-100 text-emerald-700 border-emerald-200",
    icon: "✅",
  },
];

// ==========================================
// 🎟️ WAITLIST MANAGEMENT ENDPOINTS (टप्पा १)
// ==========================================

// 1. Customer joins waitlist (QR Scan or Walk-in)
export const joinWaitlist = async (payload) => {
  return await api.post('/join_waitlist.php', payload);
};

// 2. Fetch all active waiting and notified guests for admin / staff
export const getWaitlistByRestaurant = async (restaurantId) => {
  return await api.get(`/get_waitlist.php?restaurant_id=${restaurantId}`);
};

// 3. Customer live tracking status
export const getWaitlistLiveStatus = async ({ id, phone, restaurantId }) => {
  if (id) {
    return await api.get(`/get_waitlist.php?id=${id}`);
  }
  return await api.get(`/get_waitlist.php?restaurant_id=${restaurantId}&phone=${encodeURIComponent(phone)}`);
};

// 4. Update waitlist entry status (NOTIFIED, SEATED, CANCELLED, NO_SHOW)
export const updateWaitlistStatus = async (payload) => {
  return await api.post('/update_waitlist_status.php', payload);
};

export default api;
