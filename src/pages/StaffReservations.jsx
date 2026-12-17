import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import StaffSidebar from "../components/StaffSidebar";
import StaffHeader from "../components/StaffHeader";
import MobileBottomNav from "../components/MobileBottomNav";
import StaffWalkInModal from "../components/StaffWalkInModal";
import SeatingConflictModal from "../components/SeatingConflictModal";
import {
  findCurrentlySeatedReservation,
  findEarlierPendingReservation,
  computeSmartTableStatus,
} from "../utils/tableReservationLogic";
import {
  getReservations,
  getTables,
  updateReservationStatus,
  updateTableStatus,
  getStaffMembers,
  sortReservationsByTime,
} from "../service/Api";

export default function StaffReservations() {
  const navigate = useNavigate();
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

  const [, setRestaurantId] = useState(() => localStorage.getItem("ttc_active_resto_id") || "9");
  const [restaurantName, setRestaurantName] = useState(() => localStorage.getItem("ttc_active_resto_name") || "vikas resto");

  // State
  const [reservations, setReservations] = useState([]);
  const [tablesList, setTablesList] = useState([]);
  const [, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState(null);
  const [isWalkInOpen, setIsWalkInOpen] = useState(false);

  // Filters & Sorting (Requirement 3: sort as per time)
  const [dateFilter, setDateFilter] = useState("Today"); // 'All' | 'Today' | 'Upcoming'
  const [searchQuery, setSearchQuery] = useState("");
  const [timeSortOrder, setTimeSortOrder] = useState("asc"); // 'asc' (Earliest First) | 'desc' (Latest First)

  // Status Modal (Requirement 6 & 7: Exact match with Admin Reservation Details Modal)
  const [selectedReservation, setSelectedReservation] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);
  const [statusMessage, setStatusMessage] = useState(null);
  const [conflictModal, setConflictModal] = useState(null);

  // Today reference string (YYYY-MM-DD)
  const todayStr = new Date().toISOString().split("T")[0];

  // Is selected reservation from a past date (< today)
  const isPastReservation = Boolean(
    selectedReservation &&
    (selectedReservation.isPast ||
      ((selectedReservation.reservation_date || selectedReservation.date) &&
        String(selectedReservation.reservation_date || selectedReservation.date).trim() < todayStr))
  );

  // Status Badge Colors (Exact match with Admin Reservation)
  const getStatusBadge = (status) => {
    switch (status) {
      case "Confirmed":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "Arrived":
        return "bg-teal-50 text-teal-700 border-teal-200";
      case "Seated":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "Completed":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "Cancelled":
        return "bg-rose-50 text-rose-700 border-rose-200";
      case "No-show":
        return "bg-gray-100 text-gray-700 border-gray-300";
      default:
        return "bg-gray-50 text-gray-700 border-gray-200";
    }
  };

  // Open Details Modal with full normalized attributes (Exact match with Admin)
  const handleOpenDetails = (res) => {
    const rawId = res.id;
    const bookingRef = res.booking_ref || res.bookingRef || (rawId ? `res_${rawId}` : `#RES-${Date.now()}`);
    const normalized = {
      ...res,
      id: bookingRef,
      rawId: rawId,
      bookingRef: bookingRef,
      customer: res.guest_name || res.customer || "Guest",
      phone: res.phone || "-",
      date: res.reservation_date || res.date || todayStr,
      time: res.reservation_time || res.time || "12:00 PM",
      timeSlot: res.reservation_time || res.time || "12:00 PM",
      guests: Number(res.guests || 2),
      table: res.table_number || res.table || "Table 1",
      room: res.room_name || res.room || "Main Hall",
      specialRequest: res.special_requests || res.specialRequest || res.notes || "None",
      status: res.status || "Confirmed",
    };
    setSelectedReservation(normalized);
    setStatusMessage(null);
  };

  // Update Status Action Handler with Double-Seating & Early Seating Checks
  const handleUpdateStatus = (newStatus) => {
    if (!selectedReservation || updatingId) return;

    // 🔒 मागील दिवसाचे बुकिंग डिसेबल आहे (No changes allowed on past bookings)
    if (isPastReservation) {
      setStatusMessage("⚠️ मागील दिवसाचे बुकिंग डिसेबल आहे, यात बदल करता येत नाही.");
      return;
    }

    // Requirement 1 & 2: When attempting to Seat customer
    if (newStatus === "Seated") {
      // 1. Double-Seating Check: Is another customer already Seated on this table?
      const currentlySeated = findCurrentlySeatedReservation(selectedReservation, reservations);
      if (currentlySeated) {
        const oTime = currentlySeated.time || currentlySeated.timeSlot || "";
        const oName = currentlySeated.customer || "ग्राहक";
        setConflictModal({
          type: "OCCUPIED_BLOCK",
          title: "⚠️ टेबल सध्या भरलेले आहे! (Table Occupied)",
          message: `या टेबलवर आधीचे ${oTime} चे ग्राहक (${oName}) सध्या बसलेले आहेत.\n\nआधी त्यांचे बुकिंग 'Done' (पूर्ण) करा, टेबल मोकळा झाल्यावरच पुढील ग्राहकाला बसवता येईल.`,
        });
        return;
      }

      // 2. Early Seating Warning: Is an earlier booking for today still pending?
      const earlierPending = findEarlierPendingReservation(selectedReservation, reservations);
      if (earlierPending) {
        const eTime = earlierPending.time || earlierPending.timeSlot || "";
        const eName = earlierPending.customer || "ग्राहक";
        const curTime = selectedReservation.time || selectedReservation.timeSlot || "";
        setConflictModal({
          type: "EARLY_WARNING",
          title: "⚠️ वेळेआधी बसवत आहात!",
          message: `हे बुकिंग ${curTime} चे आहे आणि आधीचे ${eTime} चे (${eName}) बुकिंग अजून बाकी आहे.\n\nतुम्हाला खरोखर या ग्राहकाला आत्ता बसवायचे आहे का?`,
          onConfirm: () => executeUpdateStatus("Seated"),
        });
        return;
      }
    }

    executeUpdateStatus(newStatus);
  };

  const executeUpdateStatus = async (newStatus) => {
    if (!selectedReservation || updatingId) return;

    setUpdatingId(selectedReservation.id);
    setStatusMessage(null);

    // 1. Optimistic UI update
    setReservations((prev) =>
      prev.map((item) => {
        const itemKey = item.booking_ref || item.bookingRef || String(item.id);
        const selKey = selectedReservation.bookingRef || selectedReservation.id;
        return itemKey === selKey || String(item.id) === String(selectedReservation.rawId)
          ? { ...item, status: newStatus }
          : item;
      })
    );

    setSelectedReservation((prev) => ({
      ...prev,
      status: newStatus,
    }));

    // Persist status in localStorage so it remains stable across refreshes
    const refKey = selectedReservation.bookingRef || String(selectedReservation.id);
    localStorage.setItem(`ttc_res_status_${refKey}`, newStatus);
    if (selectedReservation.rawId) {
      localStorage.setItem(`ttc_res_status_${selectedReservation.rawId}`, newStatus);
    }
    if (selectedReservation.id) {
      localStorage.setItem(`ttc_res_status_${selectedReservation.id}`, newStatus);
    }

    try {
      // 2. Persist to MySQL Database
      const rawNum = selectedReservation.rawId
        ? selectedReservation.rawId
        : String(selectedReservation.id).replace(/\D/g, "");

      const backendStatus =
        newStatus === "Arrived"
          ? "Confirmed"
          : newStatus === "No-show"
          ? "Cancelled"
          : newStatus;

      const resPayload = {
        id: rawNum ? Number(rawNum) : selectedReservation.id,
        booking_ref: selectedReservation.bookingRef || selectedReservation.id,
        status: backendStatus,
      };

      await updateReservationStatus(resPayload);

      // 3. Smart Table Status Hierarchy Sync
      const tblName = selectedReservation.table || selectedReservation.table_number;
      const targetTable = tablesList.find(
        (t) =>
          (selectedReservation.tableId && String(t.id) === String(selectedReservation.tableId)) ||
          (tblName &&
            String(t.table_number || t.tableNumber || "").toLowerCase().trim() ===
              String(tblName).toLowerCase().trim())
      );

      if (targetTable && targetTable.id) {
        const smartTable = computeSmartTableStatus(
          targetTable,
          selectedReservation,
          newStatus,
          reservations
        );

        await updateTableStatus(targetTable.id, smartTable.status, smartTable.info);
        localStorage.setItem(`ttc_table_status_${targetTable.id}`, smartTable.status);

        // Update local table list so changes reflect immediately
        setTablesList((prev) =>
          prev.map((t) =>
            t.id === targetTable.id
              ? { ...t, status: smartTable.status, info: smartTable.info }
              : t
          )
        );

        if (smartTable.status === "OCCUPIED") {
          setStatusMessage(`✅ स्टेटस Seated: टेबल ${targetTable.table_number || targetTable.tableNumber || tblName} OCCUPIED केला.`);
        } else if (smartTable.status === "AVAILABLE") {
          setStatusMessage(`✅ टेबल ${targetTable.table_number || targetTable.tableNumber || tblName} AVAILABLE (मोकळा) झाला.`);
        } else if (smartTable.status === "RESERVED") {
          setStatusMessage(`✅ ग्राहक हजर (Arrived): टेबल ${targetTable.table_number || targetTable.tableNumber || tblName} RESERVED आहे.`);
        } else {
          setStatusMessage(`✅ स्टेटस अपडेट झाला: ${newStatus}`);
        }
      } else {
        setStatusMessage(`✅ बुकिंग स्टेटस यशस्वीरित्या '${newStatus}' म्हणून सेव्ह झाले.`);
      }
    } catch (err) {
      console.error("Backend update failed, using optimistic status:", err);
      setStatusMessage(`⚠️ सर्व्हरवर सेव्ह करताना अडचण आली, परंतु स्थानिक बदल सेव्ह झाले आहेत.`);
    } finally {
      setUpdatingId(null);
    }
  };

  // Load data
  const loadData = async (rId, userObj) => {
    setLoading(true);
    try {
      const [rRes, tRes] = await Promise.allSettled([
        getReservations(rId),
        getTables(rId),
      ]);

      const rawR = rRes.status === "fulfilled"
        ? (rRes.value?.data?.data || rRes.value?.data?.reservations || rRes.value?.data || [])
        : [];
      const rawT = tRes.status === "fulfilled"
        ? (tRes.value?.data?.data || tRes.value?.data?.tables || tRes.value?.data || [])
        : [];

      // Reconcile status with localStorage overrides and past date rules
      const reconciled = (Array.isArray(rawR) ? rawR : []).map((r) => {
        const refKey = r.booking_ref || String(r.id);
        const savedStatus =
          localStorage.getItem(`ttc_res_status_${refKey}`) ||
          localStorage.getItem(`ttc_res_status_${r.id}`);
        let currentStatus = savedStatus || r.status || "Confirmed";
        const resDate = String(r.reservation_date || r.date || "").trim();
        const isPast = Boolean(resDate && resDate < todayStr);

        // 🚨 Past Date Reservations: Seated -> Completed, Others -> No-show
        if (isPast) {
          if (currentStatus === "Seated" || currentStatus === "Completed" || currentStatus === "OCCUPIED") {
            currentStatus = "Completed";
          } else if (currentStatus !== "Cancelled") {
            currentStatus = "No-show";
          }
          localStorage.setItem(`ttc_res_status_${refKey}`, currentStatus);
          if (r.id) localStorage.setItem(`ttc_res_status_${r.id}`, currentStatus);
        }

        return {
          ...r,
          status: currentStatus,
          isPast: isPast,
        };
      });

      setReservations(reconciled);
      setTablesList(Array.isArray(rawT) ? rawT : []);
    } catch (err) {
      console.warn("Error fetching reservations:", err);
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

    // Refresh staff record from staff directory via MySQL API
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

  const allocatedTableNames = useMemo(() => {
    if (Array.isArray(currentUser.assignedTables) && currentUser.assignedTables.length > 0) {
      return currentUser.assignedTables.map((t) => String(t).trim().toLowerCase());
    }
    return [];
  }, [currentUser.assignedTables]);

  // Filtered & Sorted list (Requirement 3 & 6)
  const filteredReservations = useMemo(() => {
    let list = [...reservations];

    // 1. Requirement: "table don assign aahet tar reservation pan don table cha disale pahije"
    // Strictly isolate: Staff ONLY sees reservations for their allocated tables!
    if (allocatedTableNames.length > 0) {
      list = list.filter((r) => {
        const tNum = String(r.table_number || r.table || "").toLowerCase().trim();
        return allocatedTableNames.some(
          (alloc) =>
            alloc === tNum ||
            alloc === tNum.replace("table ", "t") ||
            `table ${alloc}` === tNum ||
            (tNum && alloc && (tNum.includes(alloc) || alloc.includes(tNum)))
        );
      });
    } else {
      // If no tables are allocated to this staff, show empty list
      list = [];
    }

    // 2. Date Filter
    if (dateFilter === "Today") {
      list = list.filter((r) => !r.reservation_date || String(r.reservation_date).trim() === todayStr);
    } else if (dateFilter === "Upcoming") {
      list = list.filter((r) => String(r.reservation_date).trim() >= todayStr);
    }

    // 3. Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((r) => {
        const name = (r.guest_name || r.customer || "").toLowerCase();
        const phone = String(r.phone || "").toLowerCase();
        const ref = String(r.booking_ref || r.id || "").toLowerCase();
        const tbl = String(r.table_number || "").toLowerCase();
        return name.includes(q) || phone.includes(q) || ref.includes(q) || tbl.includes(q);
      });
    }

    // 4. Requirement 3: "staff side - reservation sort as per time"
    list = sortReservationsByTime(list, timeSortOrder === "asc");

    return list;
  }, [reservations, allocatedTableNames, dateFilter, todayStr, searchQuery, timeSortOrder]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  return (
    <div className="flex h-screen bg-[#F8FAFC] font-sans antialiased overflow-hidden">
      {/* Staff Sidebar */}
      <StaffSidebar
        activeKey="reservations"
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        onWalkInClick={() => setIsWalkInOpen(true)}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        {/* Top Header matching Demo Photo Screen 5 */}
        <StaffHeader
          title="Bookings"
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

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-4 sm:space-y-5 pb-24 lg:pb-8">
          {/* Page Title - Desktop only; On mobile top bar already displays [☰] Bookings */}
          <div className="hidden sm:flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
                Reservations / टेबल बुकिंग्ज
              </h1>
              <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                All reservations sorted chronologically by time.
              </p>
            </div>
            <button
              onClick={() => setIsWalkInOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold shadow-sm transition active:scale-95 cursor-pointer self-start sm:self-auto"
            >
              <span className="text-lg font-bold leading-none">+</span>
              <span>New Walk-In</span>
            </button>
          </div>

          {/* Filters & Sorting Bar (Requirement 3: sort as per time) */}
          <div className="bg-white rounded-2xl border border-gray-200 p-3 sm:p-4 shadow-xs flex flex-col sm:flex-row items-center gap-3">
            {/* Search input */}
            <div className="relative flex-1 w-full">
              <span className="absolute inset-y-0 left-3 flex items-center text-gray-400">
                🔍
              </span>
              <input
                type="text"
                placeholder="Search guest name, phone, table..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-gray-200 rounded-xl text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute inset-y-0 right-3 flex items-center text-gray-400 hover:text-gray-600"
                >
                  ×
                </button>
              )}
            </div>

            {/* Date filter & Time sort buttons */}
            <div className="flex items-center justify-between w-full sm:w-auto gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {["Today", "Upcoming", "All"].map((d) => (
                  <button
                    key={d}
                    onClick={() => setDateFilter(d)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      dateFilter === d
                        ? "bg-slate-800 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>

              {/* Requirement 3: Time Sorting Toggle */}
              <button
                onClick={() => setTimeSortOrder(timeSortOrder === "asc" ? "desc" : "asc")}
                className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold flex items-center gap-1.5 transition hover:bg-blue-100 cursor-pointer shadow-2xs whitespace-nowrap"
                title="Sort reservations chronologically by time"
              >
                <span>⏱️</span>
                <span>{timeSortOrder === "asc" ? "Earliest ↑" : "Latest ↓"}</span>
              </button>
            </div>
          </div>

          {/* ==================================================== */}
          {/* DESKTOP TABLE VIEW                                   */}
          {/* ==================================================== */}
          <div className="hidden md:block bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-gray-200 text-xs font-bold text-gray-500 uppercase tracking-wider">
                    <th className="py-3.5 px-4">Time</th>
                    <th className="py-3.5 px-4">Customer Name</th>
                    <th className="py-3.5 px-4">Phone</th>
                    <th className="py-3.5 px-4">Table</th>
                    <th className="py-3.5 px-4">Guests</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {filteredReservations.length > 0 ? (
                    filteredReservations.map((res) => {
                      const guestName = res.guest_name || res.customer || "Guest";
                      const timeStr = res.reservation_time || res.time || "12:00 PM";
                      const status = res.status || "Confirmed";

                      let badgeClass = "bg-blue-100 text-blue-700 border-blue-200";
                      if (status === "Seated") badgeClass = "bg-emerald-100 text-emerald-700 border-emerald-200";
                      if (status === "Arrived") badgeClass = "bg-indigo-100 text-indigo-700 border-indigo-200";
                      if (status === "Completed") badgeClass = "bg-emerald-50 text-emerald-600 border-emerald-200";
                      if (status === "Cancelled" || status === "No-show")
                        badgeClass = "bg-rose-100 text-rose-700 border-rose-200";

                      return (
                        <tr key={res.booking_ref || res.id} className="hover:bg-slate-50/60 transition">
                          <td className="py-3.5 px-4 font-bold font-mono text-gray-800">
                            {timeStr}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-gray-900">
                            <div className="flex items-center gap-2">
                              <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold">
                                {guestName.charAt(0).toUpperCase()}
                              </span>
                              <span>{guestName}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-medium text-gray-600">
                            {res.phone || "-"}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="px-2.5 py-1 bg-slate-100 text-slate-800 border border-slate-200 rounded-lg text-xs font-bold">
                              {res.table_number || "Table 1"}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-medium text-gray-700">
                            {res.guests || 2} Guests
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold border ${badgeClass}`}>
                              {status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <button
                              onClick={() => handleOpenDetails(res)}
                              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                            >
                              Update Status
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan="7" className="py-12 text-center text-gray-400">
                        No reservations found for the selected view.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* ==================================================== */}
          {/* MOBILE VIEW - Requirement 7                          */}
          {/* "reservation page in mobile view, add update status   */}
          {/* button in front of all customers name"               */}
          {/* ==================================================== */}
          <div className="md:hidden space-y-3.5">
            {filteredReservations.length > 0 ? (
              filteredReservations.map((res) => {
                const guestName = res.guest_name || res.customer || "Guest";
                const timeStr = res.reservation_time || res.time || "12:00 PM";
                const status = res.status || "Confirmed";

                let badgeClass = "bg-blue-100 text-blue-700 border-blue-200";
                if (status === "Seated") badgeClass = "bg-emerald-100 text-emerald-700 border-emerald-200";
                if (status === "Arrived") badgeClass = "bg-indigo-100 text-indigo-700 border-indigo-200";
                if (status === "Completed") badgeClass = "bg-emerald-50 text-emerald-600 border-emerald-200";
                if (status === "Cancelled" || status === "No-show")
                  badgeClass = "bg-rose-100 text-rose-700 border-rose-200";

                return (
                  <div
                    key={res.booking_ref || res.id}
                    className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs space-y-3"
                  >
                    {/* Header Row: Customer Name WITH "Update Status" button right in front of it! (Requirement 7) */}
                    <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-2.5">
                      <div className="flex items-center gap-2.5 overflow-hidden">
                        <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-sm flex-shrink-0">
                          {guestName.charAt(0).toUpperCase()}
                        </div>
                        <div className="overflow-hidden">
                          <h3 className="text-sm font-bold text-gray-900 truncate leading-tight">
                            {guestName}
                          </h3>
                          <p className="text-[11px] text-gray-400 font-medium">
                            {res.phone || "+91 98765-43210"}
                          </p>
                        </div>
                      </div>

                      {/* Requirement 7: Update Status button in front of customer name */}
                      <button
                        onClick={() => handleOpenDetails(res)}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer flex-shrink-0 flex items-center gap-1"
                      >
                        <span>⚡</span>
                        <span>Update Status</span>
                      </button>
                    </div>

                    {/* Booking Details Grid */}
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="bg-slate-50 p-2 rounded-xl text-center border border-slate-100">
                        <p className="text-[10px] text-gray-400 font-semibold uppercase">Table</p>
                        <p className="font-bold text-blue-700 mt-0.5">{res.table_number || "Table 1"}</p>
                      </div>

                      <div className="bg-slate-50 p-2 rounded-xl text-center border border-slate-100">
                        <p className="text-[10px] text-gray-400 font-semibold uppercase">Time</p>
                        <p className="font-bold text-gray-900 mt-0.5">{timeStr}</p>
                      </div>

                      <div className="bg-slate-50 p-2 rounded-xl text-center border border-slate-100">
                        <p className="text-[10px] text-gray-400 font-semibold uppercase">Guests</p>
                        <p className="font-bold text-gray-900 mt-0.5">{res.guests || 2} Guests</p>
                      </div>
                    </div>

                    {/* Status Pill & Date Footer */}
                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="text-[11px] text-gray-400">
                        📅 {res.reservation_date || todayStr}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${badgeClass}`}>
                        {status}
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-12 text-center text-gray-400 text-xs bg-white rounded-2xl border border-gray-200">
                No reservations found for your assigned tables.
              </div>
            )}
          </div>
        </main>
      </div>

      {/* ================= MODAL / DRAWER: RESERVATION DETAILS (Exact Copy of Admin Reservation Modal) ================= */}
      {selectedReservation && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-3xl shadow-2xl p-7 max-w-lg w-full border border-gray-100 max-h-[92vh] overflow-y-auto">
            {/* Header: Back Arrow & Title */}
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedReservation(null)}
                  className="text-gray-500 hover:text-gray-800 p-1 rounded-lg cursor-pointer"
                >
                  ←
                </button>
                <h2 className="text-base font-bold text-gray-900">
                  Reservation Details
                </h2>
              </div>
              <button
                onClick={() => setSelectedReservation(null)}
                className="text-gray-400 hover:text-gray-600 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Code, Status & Edit Button */}
            <div className="flex items-center justify-between mt-5">
              <div className="flex items-center gap-3">
                <h3 className="text-2xl font-bold font-mono text-gray-900 tracking-tight">
                  {selectedReservation.id}
                </h3>
                <span
                  className={`inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-xs font-bold border ${getStatusBadge(
                    selectedReservation.status
                  )}`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                  {selectedReservation.status}
                </span>
              </div>
              <button
                disabled={isPastReservation}
                onClick={() => alert("Reservation Details (View Only)")}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition ${
                  isPastReservation
                    ? "opacity-40 cursor-not-allowed text-gray-400 border border-gray-200 bg-gray-50"
                    : "text-blue-600 border border-blue-200 bg-blue-50/50 hover:bg-blue-100 cursor-pointer"
                }`}
              >
                Edit
              </button>
            </div>

            {/* Customer Avatar & Contact */}
            <div className="mt-5 p-4 bg-slate-50/80 rounded-2xl border border-slate-100 flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-xl font-bold">
                👤
              </div>
              <div>
                <p className="text-sm font-bold text-gray-900">
                  {selectedReservation.customer}
                </p>
                <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1.5">
                  <span>📞</span>
                  <span>{selectedReservation.phone}</span>
                </p>
              </div>
            </div>

            {/* Date, Time, Guests & Table Info Grid */}
            <div className="mt-4 p-4 bg-white rounded-2xl border border-gray-200/80 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-gray-400">Date</span>
                  <p className="font-semibold text-gray-800 mt-0.5">
                    {selectedReservation.date}
                  </p>
                </div>
                <div>
                  <span className="text-gray-400">Time Slot</span>
                  <p className="font-semibold text-gray-800 mt-0.5">
                    {selectedReservation.timeSlot}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-2 border-t border-gray-100">
                <div>
                  <span className="text-gray-400">Guests</span>
                  <p className="font-semibold text-gray-800 mt-0.5">
                    {selectedReservation.guests}
                  </p>
                </div>
                <div>
                  <span className="text-gray-400">Table</span>
                  <p className="font-semibold text-gray-800 mt-0.5">
                    {selectedReservation.table}
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-gray-100">
                <span className="text-gray-400">Special Request</span>
                <p className="font-medium text-gray-700 mt-0.5 italic">
                  {selectedReservation.specialRequest}
                </p>
              </div>
            </div>

            {/* Status Message Notification */}
            {statusMessage && (
              <div className="mt-4 p-3 rounded-2xl bg-blue-50 border border-blue-200 text-xs text-blue-900 font-medium flex items-center justify-between shadow-2xs">
                <div className="flex items-center gap-2">
                  <span>🔔</span>
                  <span>{statusMessage}</span>
                </div>
                <button
                  onClick={() => setStatusMessage(null)}
                  className="text-blue-500 hover:text-blue-700 font-bold ml-2 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Smart Action Buttons based on Current Status (Same as Admin) */}
            <div className="mt-6 pt-4 border-t border-gray-100">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  पुढील क्रिया / Next Actions:
                </span>
                {updatingId && (
                  <span className="text-xs text-blue-600 font-semibold flex items-center gap-1.5 animate-pulse">
                    <span className="inline-block w-2 h-2 rounded-full bg-blue-600"></span>
                    डेटाबेसमध्ये सेव्ह करत आहे...
                  </span>
                )}
              </div>

              {isPastReservation ? (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs space-y-2.5">
                  <div className="flex items-center gap-2 text-slate-800 font-bold">
                    <span>🔒</span>
                    <span>मागील दिवसाचे बुकिंग (Closed / Disabled)</span>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    हे बुकिंग कालचे किंवा आधीच्या तारखेचे ({selectedReservation.reservation_date || selectedReservation.date}) असल्यामुळे सिस्टिमने बंद (Disabled) केले आहे. यामधील ॲक्शन्स आता बदलता येणार नाहीत.
                  </p>
                  <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between">
                    <span className="text-[11px] text-slate-500 font-medium">अंतिम स्थिती (Final Status):</span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getStatusBadge(
                        selectedReservation.status
                      )}`}
                    >
                      {selectedReservation.status === "Completed"
                        ? "✅ Completed (हजर व पूर्ण)"
                        : selectedReservation.status === "Cancelled"
                        ? "❌ Cancelled (रद्द)"
                        : "❓ No-show (गैरहजर)"}
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  {/* Status: Confirmed or Pending */}
                  {(selectedReservation.status === "Confirmed" || selectedReservation.status === "Pending") && (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          disabled={!!updatingId}
                          onClick={() => handleUpdateStatus("Seated")}
                          className="py-3 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          <span>🪑</span>
                          <span>Seat Customer / टेबलवर बसवा</span>
                        </button>
                        <button
                          disabled={!!updatingId}
                          onClick={() => handleUpdateStatus("Arrived")}
                          className="py-3 px-3 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          <span>👋</span>
                          <span>Mark Arrived / हजर</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          disabled={!!updatingId}
                          onClick={() => handleUpdateStatus("No-show")}
                          className="py-2.5 px-3 bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 text-xs font-semibold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <span>❓</span>
                          <span>Mark No-show / गैरहजर</span>
                        </button>
                        <button
                          disabled={!!updatingId}
                          onClick={() => handleUpdateStatus("Cancelled")}
                          className="py-2.5 px-3 bg-white hover:bg-rose-50 border border-rose-300 text-rose-600 text-xs font-semibold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <span>❌</span>
                          <span>Cancel / रद्द करा</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Status: Arrived */}
                  {selectedReservation.status === "Arrived" && (
                    <div className="space-y-2.5">
                      <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl text-xs text-teal-800 flex items-center gap-2">
                        <span>👋</span>
                        <span>ग्राहक रेस्टॉरंटमध्ये पोहोचले आहेत. कृपया टेबल <b>{selectedReservation.table}</b> वर बसवा किंवा पूर्ण करा.</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          disabled={!!updatingId}
                          onClick={() => handleUpdateStatus("Seated")}
                          className="py-3 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <span>🪑</span>
                          <span>Seat / टेबलवर बसवा</span>
                        </button>
                        <button
                          disabled={!!updatingId}
                          onClick={() => handleUpdateStatus("Completed")}
                          className="py-3 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <span>✅</span>
                          <span>Done / पूर्ण झाले</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          disabled={!!updatingId}
                          onClick={() => handleUpdateStatus("No-show")}
                          className="py-2.5 px-3 bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 text-xs font-semibold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <span>❓</span>
                          <span>Mark No-show</span>
                        </button>
                        <button
                          disabled={!!updatingId}
                          onClick={() => handleUpdateStatus("Cancelled")}
                          className="py-2.5 px-3 bg-white hover:bg-rose-50 border border-rose-300 text-rose-600 text-xs font-semibold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <span>❌</span>
                          <span>Cancel Booking</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Status: Seated */}
                  {selectedReservation.status === "Seated" && (
                    <div className="space-y-2.5">
                      <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-center gap-2">
                        <span>🍽️</span>
                        <span>ग्राहक सध्या टेबल <b>{selectedReservation.table}</b> वर जेवत आहेत (Table OCCUPIED).</span>
                      </div>
                      <button
                        disabled={!!updatingId}
                        onClick={() => handleUpdateStatus("Completed")}
                        className="w-full py-3 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <span>✅</span>
                        <span>Done / Complete Booking (पूर्ण झाले - टेबल मोकळा करा)</span>
                      </button>
                      <button
                        disabled={!!updatingId}
                        onClick={() => handleUpdateStatus("Cancelled")}
                        className="w-full py-2.5 px-3 bg-white hover:bg-rose-50 border border-rose-300 text-rose-600 text-xs font-semibold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <span>❌</span>
                        <span>Cancel / रद्द करा</span>
                      </button>
                    </div>
                  )}

                  {/* Status: Completed, Cancelled, or No-show */}
                  {(selectedReservation.status === "Completed" ||
                    selectedReservation.status === "Cancelled" ||
                    selectedReservation.status === "No-show") && (
                    <div className="space-y-2.5">
                      <div
                        className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                          selectedReservation.status === "Completed"
                            ? "bg-slate-50 border-slate-200 text-slate-800"
                            : "bg-rose-50 border-rose-200 text-rose-800"
                        }`}
                      >
                        <span>{selectedReservation.status === "Completed" ? "🏁" : "⚠️"}</span>
                        <span>
                          {selectedReservation.status === "Completed"
                            ? "हे बुकिंग यशस्वीरित्या पूर्ण झाले आहे. टेबल नवीन ग्राहकांसाठी मोकळा (AVAILABLE) करण्यात आला आहे."
                            : `हे बुकिंग ${selectedReservation.status} करण्यात आले आहे. टेबल उपलब्ध (AVAILABLE) आहे.`}
                        </span>
                      </div>
                      <button
                        disabled={!!updatingId}
                        onClick={() => handleUpdateStatus("Confirmed")}
                        className="w-full py-2.5 px-3 bg-white hover:bg-blue-50 border border-blue-300 text-blue-700 text-xs font-semibold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <span>🔄</span>
                        <span>Re-open Booking / पुन्हा सुरू करा (Confirmed)</span>
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* Manual Override Dropdown */}
              <div className="pt-3 mt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                <span>इतर स्टेटस निवडा (Manual Override):</span>
                <select
                  disabled={!!updatingId || isPastReservation}
                  value={selectedReservation.status}
                  onChange={(e) => handleUpdateStatus(e.target.value)}
                  className="bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1 text-xs text-gray-700 font-medium focus:ring-1 focus:ring-blue-500 outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="Confirmed">Confirmed</option>
                  <option value="Arrived">Arrived</option>
                  <option value="Seated">Seated</option>
                  <option value="Completed">Completed</option>
                  <option value="Cancelled">Cancelled</option>
                  <option value="No-show">No-show</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Staff Walk-In Modal */}
      <StaffWalkInModal
        isOpen={isWalkInOpen}
        onClose={() => setIsWalkInOpen(false)}
        restaurantId={currentUser.restaurant_id || "9"}
        staffUser={currentUser}
        onSuccess={(msg) => {
          showToast(msg);
          loadData(currentUser.restaurant_id || "9", currentUser);
        }}
      />

      {/* Mobile Bottom Navigation Bar (Staff Mode) */}
      <MobileBottomNav mode="staff" />

      {/* Double-Seating & Early Seating Warning Modal */}
      <SeatingConflictModal
        isOpen={!!conflictModal}
        modalData={conflictModal}
        onClose={() => setConflictModal(null)}
      />
    </div>
  );
}
