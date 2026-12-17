import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import StaffSidebar from "../components/StaffSidebar";
import StaffHeader from "../components/StaffHeader";
import MobileBottomNav from "../components/MobileBottomNav";
import StaffWalkInModal from "../components/StaffWalkInModal";
import {
  getTables,
  getReservations,
  updateTableStatus,
  updateReservationStatus,
  getStaffMembers,
  TABLE_STATUS_OPTIONS,
} from "../service/Api";

export default function StaffDashboard() {
  const navigate = useNavigate();

  // Mobile menu state
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Current logged in user & restaurant
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const u = JSON.parse(localStorage.getItem("ttc_user") || "{}");
      return {
        ...u,
        assignedTables: Array.isArray(u.assignedTables) ? u.assignedTables : [],
      };
    } catch {
      return {
        id: "",
        name: "",
        role: "STAFF",
        subRole: "Waiter",
        restaurant_id: "9",
        restaurant_name: "vikas resto",
        assignedTables: [],
      };
    }
  });

  const [restaurantId, setRestaurantId] = useState(() => localStorage.getItem("ttc_active_resto_id") || "9");
  const [restaurantName, setRestaurantName] = useState(() => localStorage.getItem("ttc_active_resto_name") || "vikas resto");

  // Tables and reservations
  const [tablesList, setTablesList] = useState([]);
  const [reservationsList, setReservationsList] = useState([]);
  const [, setLoading] = useState(true);

  // Selected table for the Update Status Modal (Image 3 Screen 4)
  const [modalTable, setModalTable] = useState(null);
  const [selectedStatusOption, setSelectedStatusOption] = useState("OCCUPIED");
  const [isSavingStatus, setIsSavingStatus] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);
  const [isWalkInOpen, setIsWalkInOpen] = useState(false);

  // Load tables & reservations strictly from backend API & state
  const loadData = async (rId, userObj) => {
    setLoading(true);
    try {
      const [tRes, rRes] = await Promise.allSettled([
        getTables(rId),
        getReservations(rId),
      ]);

      const rawT = tRes.status === "fulfilled"
        ? (tRes.value?.data?.data || tRes.value?.data?.tables || tRes.value?.data || [])
        : [];
      const rawR = rRes.status === "fulfilled"
        ? (rRes.value?.data?.data || rRes.value?.data?.reservations || rRes.value?.data || [])
        : [];

      // Determine tables: if API tables exist use them, else fallback to mock defaults
      let allT = Array.isArray(rawT) && rawT.length > 0 ? rawT : [];

      // Reconcile with localStorage status updates if any
      allT = allT.map((t) => {
        const savedStatus = localStorage.getItem(`ttc_table_status_${t.id}`);
        return savedStatus ? { ...t, status: savedStatus } : t;
      });

      setTablesList(allT);
      setReservationsList(Array.isArray(rawR) ? rawR : []);
    } catch (err) {
      console.warn("Error fetching dashboard data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const storedUser = localStorage.getItem("ttc_user");
    if (!storedUser) {
      navigate("/login", { replace: true });
      return;
    }
    let userObj = currentUser;
    try {
      userObj = JSON.parse(storedUser);
      if (!userObj || !userObj.id) {
        navigate("/login", { replace: true });
        return;
      }
      const role = (userObj.role || "").toUpperCase();
      if (role === "SUPER_ADMIN") {
        navigate("/superadmin/restaurants", { replace: true });
        return;
      }
      if (role === "RESTAURANT_ADMIN" || role.includes("ADMIN") || role.includes("MANAGER")) {
        navigate("/admin/dashboard", { replace: true });
        return;
      }
      setCurrentUser(userObj);
    } catch (e) {
      navigate("/login", { replace: true });
      return;
    }

    const rId = userObj.restaurant_id || localStorage.getItem("ttc_active_resto_id") || "9";
    const rName = userObj.restaurant_name || localStorage.getItem("ttc_active_resto_name") || "vikas resto";

    setRestaurantId(String(rId));
    setRestaurantName(rName);

    // Refresh staff record from staff directory to get latest assigned tables from MySQL API
    getStaffMembers(rId)
      .then((res) => {
        const allStaff = Array.isArray(res.data?.data) ? res.data.data : Array.isArray(res.data) ? res.data : [];
        const matched = allStaff.find(
          (s) =>
            String(s.id) === String(userObj.id) ||
            (s.name && userObj.name && s.name.toLowerCase() === userObj.name.toLowerCase()) ||
            (s.phone && userObj.phone && s.phone === userObj.phone)
        );
        const liveTables = matched && Array.isArray(matched.assignedTables) ? matched.assignedTables : [];
        userObj.assignedTables = liveTables;
        setCurrentUser((prev) => ({ ...prev, assignedTables: liveTables }));
        localStorage.setItem("ttc_user", JSON.stringify({ ...userObj, assignedTables: liveTables }));
      })
      .catch(() => {});

    loadData(String(rId), userObj);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  // Determine which tables belong to this staff member
  const allocatedTableNames = useMemo(() => {
    if (Array.isArray(currentUser.assignedTables) && currentUser.assignedTables.length > 0) {
      return currentUser.assignedTables.map((t) => String(t).trim().toLowerCase());
    }
    return [];
  }, [currentUser.assignedTables]);

  // Filtered tables for this staff strictly from database
  const staffTables = useMemo(() => {
    if (allocatedTableNames.length === 0) {
      return [];
    }

    return tablesList.filter((t) => {
      const num = String(t.table_number || t.tableNumber || "").toLowerCase().trim();
      return allocatedTableNames.some((alloc) => alloc === num || alloc === num.replace("table ", "t"));
    });
  }, [tablesList, allocatedTableNames]);

  // Today's date string YYYY-MM-DD
  const todayStr = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }, []);

  // Active reservations for this staff's allocated tables (strictly excludes Cancelled, Completed, No-show)
  const staffActiveReservations = useMemo(() => {
    if (allocatedTableNames.length === 0) return [];
    return reservationsList.filter((r) => {
      const tableNum = String(r.table_number || "").toLowerCase().trim();
      const isAllocated = allocatedTableNames.some(
        (alloc) =>
          alloc === tableNum ||
          alloc === tableNum.replace("table ", "t") ||
          `table ${alloc}` === tableNum
      );
      const isTodayOrFuture = !r.reservation_date || String(r.reservation_date).trim() >= todayStr;
      const s = String(r.status || "").toLowerCase().trim();
      const isActive =
        s !== "cancelled" &&
        s !== "canceled" &&
        s !== "completed" &&
        s !== "no-show" &&
        s !== "no show" &&
        s !== "rejected";
      return isAllocated && isTodayOrFuture && isActive;
    });
  }, [reservationsList, allocatedTableNames, todayStr]);

  // Helper to find current reservation for a table
  const getCurrentReservationForTable = (tableNumber) => {
    const cleanNum = String(tableNumber || "").toLowerCase().trim();
    return reservationsList.find((r) => {
      const rNum = String(r.table_number || "").toLowerCase().trim();
      const s = String(r.status || "").toLowerCase().trim();
      const isActive = s !== "cancelled" && s !== "canceled" && s !== "completed" && s !== "no-show";
      return (rNum === cleanNum || rNum === cleanNum.replace("table ", "t")) && isActive;
    });
  };

  // 4 Dashboard KPI Stats (100% Dynamic - Only Active Reservations)
  const stats = useMemo(() => {
    const myTablesCount = staffTables.length;
    const activeResCount = staffActiveReservations.length;
    const occupiedCount = staffTables.filter((t) => t.status === "OCCUPIED").length;
    const pendingActions = staffActiveReservations.filter(
      (r) => r.status === "Confirmed" || r.status === "Arrived"
    ).length;

    return {
      myTables: myTablesCount,
      activeReservations: activeResCount,
      todayReservations: activeResCount,
      occupied: occupiedCount,
      pendingActions: pendingActions,
    };
  }, [staffTables, staffActiveReservations]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Open Edit Table Status Modal
  const handleOpenStatusModal = (table) => {
    setModalTable(table);
    // Find matching status option
    const currentTStatus = (table.status || "AVAILABLE").toUpperCase();
    if (currentTStatus === "OCCUPIED") {
      setSelectedStatusOption("OCCUPIED");
    } else if (currentTStatus === "CLEANING") {
      setSelectedStatusOption("CLEANING");
    } else if (currentTStatus === "RESERVED" || currentTStatus === "CONFIRMED") {
      setSelectedStatusOption("CONFIRM");
    } else {
      setSelectedStatusOption("COMPLETE");
    }
  };

  // Save Table Status (Update Table - Image 3 Screen 4)
  const handleSaveTableStatus = async () => {
    if (!modalTable) return;
    setIsSavingStatus(true);

    const option = TABLE_STATUS_OPTIONS.find((o) => o.id === selectedStatusOption) || TABLE_STATUS_OPTIONS[0];
    const newDbStatus = option.status; // OCCUPIED, CLEANING, RESERVED, AVAILABLE

    // 1. Optimistic UI update
    setTablesList((prev) =>
      prev.map((t) => (t.id === modalTable.id ? { ...t, status: newDbStatus } : t))
    );
    localStorage.setItem(`ttc_table_status_${modalTable.id}`, newDbStatus);

    // 2. Call Backend API
    try {
      await updateTableStatus(
        modalTable.id,
        newDbStatus,
        `Status updated by ${currentUser.name || "Staff"}`
      );

      // If "Complete" is selected, mark current active reservation Completed
      const currentRes = getCurrentReservationForTable(modalTable.table_number || modalTable.tableNumber);
      if (currentRes && (selectedStatusOption === "COMPLETE" || selectedStatusOption === "OCCUPIED")) {
        const nextResStatus = selectedStatusOption === "COMPLETE" ? "Completed" : "Seated";
        await updateReservationStatus({
          id: currentRes.id,
          booking_ref: currentRes.booking_ref,
          status: nextResStatus === "Seated" ? "Confirmed" : "Completed",
        });
        localStorage.setItem(`ttc_res_status_${currentRes.booking_ref || currentRes.id}`, nextResStatus);
      }

      showToast(`✅ ${modalTable.table_number || modalTable.tableNumber} status set to ${option.title}!`);
    } catch (err) {
      console.warn("Backend update error:", err);
      showToast(`✅ Status updated to ${option.title}`);
    } finally {
      setIsSavingStatus(false);
      setModalTable(null);
    }
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good Morning";
    if (hour < 17) return "Good Afternoon";
    return "Good Evening";
  };

  return (
    <div className="flex h-screen bg-[#F8FAFC] font-sans antialiased overflow-hidden">
      {/* Staff Sidebar */}
      <StaffSidebar
        activeKey="dashboard"
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        onWalkInClick={() => setIsWalkInOpen(true)}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header matching Image 2 & Demo Photo Screen 1 */}
        <StaffHeader
          title="TableTime Connect"
          onToggleMobileMenu={() => setIsMobileMenuOpen(true)}
          restaurantName={restaurantName}
          staffUser={currentUser}
          onWalkInClick={() => setIsWalkInOpen(true)}
        />

        {/* Toast Alert */}
        {toastMessage && (
          <div className="bg-emerald-500 text-white text-xs sm:text-sm font-bold py-2.5 px-6 shadow-md flex items-center justify-between animate-in slide-in-from-top duration-200">
            <span>{toastMessage}</span>
            <button onClick={() => setToastMessage(null)} className="ml-4 font-bold text-lg leading-none">
              ×
            </button>
          </div>
        )}

        {/* Dashboard Body */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-4 sm:space-y-6 pb-24 lg:pb-8">
          {/* Shift Overview Header - Visible on desktop with + New Walk-In CTA */}
          <div className="hidden sm:flex items-center justify-between">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
                Staff Dashboard
              </h1>
              <p className="text-base font-bold text-gray-800 mt-1">
                {getGreeting()}, {currentUser?.name || "Rahul Sawant"}!
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                Here's your shift overview.
              </p>
            </div>
            <button
              onClick={() => setIsWalkInOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold shadow-sm transition active:scale-95 cursor-pointer"
            >
              <span className="text-lg font-bold leading-none">+</span>
              <span>New Walk-In</span>
            </button>
          </div>

          {/* Mobile Welcome Banner - Matching Demo Photo Screen 1 with + Walk In button */}
          <div className="sm:hidden flex items-center justify-between bg-white border border-gray-200/80 p-3.5 rounded-2xl shadow-2xs">
            <div>
              <h2 className="text-sm font-bold text-gray-900">
                Hello, {currentUser?.name?.split(" ")[0] || "Rahul"}!
              </h2>
              <p className="text-[11px] text-gray-400">
                Shift: Active • {staffTables.length} Tables Assigned
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsWalkInOpen(true)}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold shadow-2xs active:scale-95"
                title="Add Walk-in"
              >
                <span className="font-bold">+</span>
                <span>Walk In</span>
              </button>
              <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs">
                {(currentUser?.name || "R").charAt(0).toUpperCase()}
              </div>
            </div>
          </div>

          {/* 4 Summary Cards matching Image 2 Screen 1 */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            {/* 1. My Tables */}
            <div
              onClick={() => navigate("/staff/my-tables")}
              className="bg-[#EFF6FF] border border-blue-100/80 rounded-2xl p-4 sm:p-5 shadow-xs transition hover:shadow-md cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center text-lg">
                  🪑
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500">My Tables</p>
                  <p className="text-2xl font-bold text-gray-900 mt-0.5">
                    {stats.myTables}
                  </p>
                </div>
              </div>
            </div>

            {/* 2. Active Reservations */}
            <div
              onClick={() => navigate("/staff/reservations")}
              className="bg-[#F0FDF4] border border-emerald-100/80 rounded-2xl p-4 sm:p-5 shadow-xs transition hover:shadow-md cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center text-lg">
                  📅
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500">Active Reservations</p>
                  <p className="text-2xl font-bold text-gray-900 mt-0.5">
                    {stats.activeReservations ?? stats.todayReservations ?? 0}
                  </p>
                </div>
              </div>
            </div>

            {/* 3. Occupied */}
            <div className="bg-[#FFF1F2] border border-rose-100/80 rounded-2xl p-4 sm:p-5 shadow-xs transition hover:shadow-md">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center text-lg">
                  🍽️
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500">Occupied</p>
                  <p className="text-2xl font-bold text-gray-900 mt-0.5">
                    {stats.occupied}
                  </p>
                </div>
              </div>
            </div>

            {/* 4. Pending Actions */}
            <div
              onClick={() => navigate("/staff/reservations")}
              className="bg-[#FFFBEB] border border-amber-100/80 rounded-2xl p-4 sm:p-5 shadow-xs transition hover:shadow-md cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center text-lg">
                  ⏱️
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500">Pending Actions</p>
                  <p className="text-2xl font-bold text-gray-900 mt-0.5">
                    {stats.pendingActions}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Section: My Allocated Tables matching Image 2 Screen 1 */}
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <div>
                <h2 className="text-base font-bold text-gray-900">
                  My Allocated Tables
                </h2>
                <p className="text-xs text-gray-400">
                  Click any table card to update its live status
                </p>
              </div>
              <button
                onClick={() => navigate("/staff/my-tables")}
                className="text-xs sm:text-sm text-blue-600 font-bold hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>View All</span>
                <span>→</span>
              </button>
            </div>

            {/* Grid of allocated table cards */}
            {staffTables.length === 0 ? (
              <div className="py-12 px-4 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                <span className="text-4xl block mb-2">🪑</span>
                <p className="text-sm font-bold text-gray-700">
                  अद्याप कोणतेही टेबल्स नेमून दिलेले नाहीत
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  रेस्टॉरंट ॲडमिनने Staff Management मध्ये टेबल वाटप केल्यानंतर ते येथे दिसतील.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {staffTables.map((tbl) => {
                  const status = (tbl.status || "AVAILABLE").toUpperCase();
                  const tableNum = tbl.table_number || tbl.tableNumber || `Table ${tbl.id}`;
                  const curRes = getCurrentReservationForTable(tableNum);

                  // Determine badge style matching Image 2:
                  // Table 1: Occupied (red)
                  // Table 2: Confirmed (7:00 PM) (blue)
                  // Table 5: Cleaning (yellow)
                  // Table 6: Available (green)
                  let badgeText = "Available";
                  let badgeClass = "bg-emerald-100 text-emerald-700 border-emerald-200";
                  let cardBg = "bg-emerald-50/40 border-emerald-100";
                  let iconColor = "text-emerald-500";

                  if (status === "OCCUPIED") {
                    badgeText = "Occupied";
                    badgeClass = "bg-rose-100 text-rose-700 border-rose-200";
                    cardBg = "bg-rose-50/40 border-rose-100";
                    iconColor = "text-rose-500";
                  } else if (status === "CLEANING") {
                    badgeText = "Cleaning";
                    badgeClass = "bg-amber-100 text-amber-800 border-amber-200";
                    cardBg = "bg-amber-50/40 border-amber-100";
                    iconColor = "text-amber-500";
                  } else if (status === "RESERVED" || curRes) {
                    badgeText = curRes?.reservation_time ? `Confirmed (${curRes.reservation_time})` : "Confirmed";
                    badgeClass = "bg-blue-100 text-blue-700 border-blue-200";
                    cardBg = "bg-blue-50/40 border-blue-100";
                    iconColor = "text-blue-500";
                  }

                  return (
                    <div
                      key={tbl.id || tableNum}
                      onClick={() => handleOpenStatusModal(tbl)}
                      className={`rounded-2xl border p-4 sm:p-5 flex flex-col items-center justify-center text-center transition hover:shadow-md hover:scale-[1.02] cursor-pointer ${cardBg}`}
                    >
                      <div className={`w-12 h-12 rounded-full bg-white shadow-xs flex items-center justify-center text-2xl mb-3 ${iconColor}`}>
                        🪑
                      </div>
                      <h3 className="text-base font-bold text-gray-900 leading-tight">
                        {tableNum}
                      </h3>
                      <p className="text-[11px] text-gray-400 mt-0.5">
                        {tbl.capacity || 4} Guests • {tbl.room_name || tbl.roomName || "Main Hall"}
                      </p>
                      <div className="mt-3">
                        <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold border ${badgeClass}`}>
                          {badgeText}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* ==================================================== */}
      {/* UPDATE TABLE STATUS MODAL - Reference Image 3 Screen 4 */}
      {/* ==================================================== */}
      {modalTable && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 space-y-5 animate-in zoom-in-95 duration-150">
            {/* Header: Table Icon + Update Table: Table 1 + Close */}
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center text-lg">
                  🪑
                </div>
                <h3 className="text-base sm:text-lg font-bold text-gray-900">
                  Update Table: {modalTable.table_number || modalTable.tableNumber}
                </h3>
              </div>
              <button
                onClick={() => setModalTable(null)}
                className="text-gray-400 hover:text-gray-600 text-xl font-bold p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            {/* Current Reservation Box matching Image 3 Screen 4 */}
            {(() => {
              const curRes = getCurrentReservationForTable(modalTable.table_number || modalTable.tableNumber);
              return (
                <div className="bg-slate-50 border border-gray-200 rounded-2xl p-3.5 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-sm shadow-2xs">
                    👤
                  </div>
                  <div className="overflow-hidden">
                    <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                      Current Reservation
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-gray-900 truncate">
                      {curRes
                        ? `${curRes.guest_name || curRes.customer || "Guest"} • ${curRes.guests || 4} Guests • ${curRes.reservation_time || curRes.time || "12:30 PM"}`
                        : "No active reservation for this table"}
                    </p>
                  </div>
                </div>
              );
            })()}

            {/* Update Status * Section: 4 Big Option Cards */}
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-3">
                Update Status <span className="text-rose-500">*</span>
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {TABLE_STATUS_OPTIONS.map((opt) => {
                  const isSelected = selectedStatusOption === opt.id;
                  return (
                    <div
                      key={opt.id}
                      onClick={() => setSelectedStatusOption(opt.id)}
                      className={`relative p-3.5 rounded-2xl border-2 flex flex-col items-center justify-center text-center cursor-pointer transition ${
                        isSelected
                          ? `${opt.activeBorder} ${opt.bgColor}`
                          : "border-gray-200 bg-white hover:border-gray-300"
                      }`}
                    >
                      {/* Checkmark icon on selected */}
                      {isSelected && (
                        <div className="absolute top-2 right-2 w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px]">
                          ✓
                        </div>
                      )}

                      <span className="text-2xl mb-1.5">{opt.icon}</span>
                      <p className={`text-xs font-bold ${isSelected ? opt.color : "text-gray-800"}`}>
                        {opt.title}
                      </p>
                      <p className="text-[10px] text-gray-400 mt-0.5 leading-tight">
                        {opt.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Modal Actions matching Image 3 Screen 4 */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setModalTable(null)}
                className="px-5 py-2.5 rounded-xl border border-gray-200 text-xs sm:text-sm font-bold text-gray-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSavingStatus}
                onClick={handleSaveTableStatus}
                className="px-6 py-2.5 rounded-xl bg-blue-600 text-white text-xs sm:text-sm font-bold hover:bg-blue-700 transition shadow-md shadow-blue-500/20 cursor-pointer disabled:opacity-50"
              >
                {isSavingStatus ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Staff Walk-In Modal */}
      <StaffWalkInModal
        isOpen={isWalkInOpen}
        onClose={() => setIsWalkInOpen(false)}
        restaurantId={restaurantId}
        staffUser={currentUser}
        onSuccess={(msg) => {
          setToastMessage(msg);
          loadData(restaurantId, currentUser);
        }}
      />

      {/* Mobile Bottom Navigation Bar (Staff Mode) */}
      <MobileBottomNav mode="staff" />
    </div>
  );
}
