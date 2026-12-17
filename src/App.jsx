import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login";
import SuperAdminDashboard from "./pages/SuperAdminDashboard";
import RestaurantDashboard from "./pages/RestaurantDashboard";
import TableManagement from "./pages/TableManagement";
import Reservations from "./pages/Reservations";
import WalkIns from "./pages/WalkIns";
import CustomerPortal from "./pages/CustomerPortal";
import AdminStaffManagement from "./pages/AdminStaffManagement";
import StaffDashboard from "./pages/StaffDashboard";
import StaffMyTables from "./pages/StaffMyTables";
import StaffReservations from "./pages/StaffReservations";
import StaffProfile from "./pages/StaffProfile";
import StaffNotifications from "./pages/StaffNotifications";
import SlotShiftSettings from "./pages/SlotShiftSettings";
import CustomerWaitlist from "./pages/CustomerWaitlist";
import Customers from "./pages/Customers";

// Remove any legacy mock/localStorage tables, rooms, reservations & staff mock data
try {
  Object.keys(localStorage).forEach((key) => {
    if (
      key.startsWith("ttc_tables_") ||
      key.startsWith("ttc_rooms_") ||
      key.startsWith("ttc_reservations_") ||
      key.startsWith("ttc_customer_bookings") ||
      key.startsWith("ttc_staff_list_")
    ) {
      localStorage.removeItem(key);
    }
  });

  // Clean cached mock assignedTables inside ttc_user if it had dummy data
  const rawUser = localStorage.getItem("ttc_user");
  if (rawUser) {
    const u = JSON.parse(rawUser);
    if (Array.isArray(u.assignedTables)) {
      const mockMatches = ["Table 1", "Table 2", "Table 5", "Table 6"];
      if (
        u.assignedTables.length === 4 &&
        mockMatches.every((m) => u.assignedTables.includes(m))
      ) {
        u.assignedTables = [];
        localStorage.setItem("ttc_user", JSON.stringify(u));
      }
    }
  }
} catch (e) {}

// Role-based Route Protection Guards
function AdminRoute({ children }) {
  try {
    const rawUser = localStorage.getItem("ttc_user");
    if (!rawUser) return <Navigate to="/login" replace />;
    const user = JSON.parse(rawUser);
    const role = (user?.role || "").toUpperCase();
    if (role === "STAFF" || role.includes("WAITER") || role.includes("CAPTAIN")) {
      return <Navigate to="/staff/dashboard" replace />;
    }
    if (role === "SUPER_ADMIN") {
      return <Navigate to="/superadmin/restaurants" replace />;
    }
    return children;
  } catch {
    return <Navigate to="/login" replace />;
  }
}

function StaffRoute({ children }) {
  try {
    const rawUser = localStorage.getItem("ttc_user");
    if (!rawUser) return <Navigate to="/login" replace />;
    const user = JSON.parse(rawUser);
    const role = (user?.role || "").toUpperCase();
    if (role === "SUPER_ADMIN") {
      return <Navigate to="/superadmin/restaurants" replace />;
    }
    if (role === "RESTAURANT_ADMIN" || role.includes("ADMIN") || role.includes("MANAGER")) {
      return <Navigate to="/admin/dashboard" replace />;
    }
    return children;
  } catch {
    return <Navigate to="/login" replace />;
  }
}

function SuperAdminRoute({ children }) {
  try {
    const rawUser = localStorage.getItem("ttc_user");
    if (!rawUser) return <Navigate to="/login" replace />;
    const user = JSON.parse(rawUser);
    const role = (user?.role || "").toUpperCase();
    if (role !== "SUPER_ADMIN") {
      if (role === "STAFF" || role.includes("WAITER") || role.includes("CAPTAIN")) {
        return <Navigate to="/staff/dashboard" replace />;
      }
      return <Navigate to="/admin/dashboard" replace />;
    }
    return children;
  } catch {
    return <Navigate to="/login" replace />;
  }
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Customer Public Landing / Table Booking Portal */}
        <Route path="/" element={<CustomerPortal />} />
        <Route path="/book" element={<CustomerPortal />} />
        <Route path="/home" element={<CustomerPortal />} />

        {/* Customer QR Waitlist & Live Tracking (Step 2) */}
        <Route path="/waitlist" element={<CustomerWaitlist />} />
        <Route path="/waitlist/:restoId" element={<CustomerWaitlist />} />
        <Route path="/waitlist-status" element={<CustomerWaitlist />} />

        {/* Common Authentication Route */}
        <Route path="/login" element={<Login />} />

        {/* Super Admin Routes */}
        <Route path="/superadmin" element={<Navigate to="/superadmin/addrestrunt" replace />} />
        <Route path="/superadmin/addrestrunt" element={<SuperAdminRoute><SuperAdminDashboard /></SuperAdminRoute>} />
        <Route path="/superadmin/restaurants" element={<SuperAdminRoute><SuperAdminDashboard /></SuperAdminRoute>} />
        <Route path="/superadmin/overview" element={<SuperAdminRoute><SuperAdminDashboard /></SuperAdminRoute>} />

        {/* Restaurant Admin Dashboard, Tables, Reservations & Walk-ins Routes */}
        <Route path="/admin/dashboard" element={<AdminRoute><RestaurantDashboard /></AdminRoute>} />
        <Route path="/dashboard" element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="/admin/tables" element={<AdminRoute><TableManagement /></AdminRoute>} />
        <Route path="/tables" element={<Navigate to="/admin/tables" replace />} />
        <Route path="/admin/reservations" element={<AdminRoute><Reservations /></AdminRoute>} />
        <Route path="/reservations" element={<Navigate to="/admin/reservations" replace />} />
        <Route path="/admin/walk-ins" element={<AdminRoute><WalkIns /></AdminRoute>} />
        <Route path="/walk-ins" element={<Navigate to="/admin/walk-ins" replace />} />
        <Route path="/admin/slot-settings" element={<AdminRoute><SlotShiftSettings /></AdminRoute>} />
        <Route path="/slot-settings" element={<Navigate to="/admin/slot-settings" replace />} />
        <Route path="/admin/customers" element={<AdminRoute><Customers /></AdminRoute>} />
        <Route path="/customers" element={<Navigate to="/admin/customers" replace />} />

        {/* Admin Staff Management Routes */}
        <Route path="/admin/staff" element={<AdminRoute><AdminStaffManagement /></AdminRoute>} />
        <Route path="/admin/staff/add" element={<AdminRoute><AdminStaffManagement /></AdminRoute>} />
        <Route path="/admin/staff/assign" element={<AdminRoute><AdminStaffManagement /></AdminRoute>} />
        <Route path="/admin/reports" element={<AdminRoute><AdminStaffManagement /></AdminRoute>} />
        <Route path="/staff-report" element={<Navigate to="/admin/staff" replace />} />

        {/* Staff Portal Routes */}
        <Route path="/staff" element={<Navigate to="/staff/dashboard" replace />} />
        <Route path="/staff/dashboard" element={<StaffRoute><StaffDashboard /></StaffRoute>} />
        <Route path="/staff/my-tables" element={<StaffRoute><StaffMyTables /></StaffRoute>} />
        <Route path="/staff/reservations" element={<StaffRoute><StaffReservations /></StaffRoute>} />
        <Route path="/staff/profile" element={<StaffRoute><StaffProfile /></StaffRoute>} />
        <Route path="/staff/notifications" element={<StaffRoute><StaffNotifications /></StaffRoute>} />
        <Route path="/staff/tables" element={<Navigate to="/staff/my-tables" replace />} />

        {/* Catch-all route */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
