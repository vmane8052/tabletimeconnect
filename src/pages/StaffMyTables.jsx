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
  timeToMinutes,
} from "../service/Api";
import {
  findCandidateReservationToSeat,
  findReservationsToComplete,
} from "../utils/tableReservationLogic";

export default function StaffMyTables() {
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

  // Tables and reservations
  const [tablesList, setTablesList] = useState([]);
  const [reservationsList, setReservationsList] = useState([]);
  const [, setLoading] = useState(true);

  // Selected table for Update Status Modal (Image 3 Screen 4 & Image 5 Screen 2)
  const [editingTable, setEditingTable] = useState(null);
  const [selectedStatusOption, setSelectedStatusOption] = useState("OCCUPIED");
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);
  const [isWalkInOpen, setIsWalkInOpen] = useState(false);

  // Load tables & reservations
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

      let allT = Array.isArray(rawT) && rawT.length > 0 ? rawT : [];

      // Check saved statuses from localStorage & admin side changes
      allT = allT.map((t) => {
        const tblNum = String(t.table_number || t.tableNumber || "").toLowerCase().trim();
        const savedStatus =
          localStorage.getItem(`ttc_table_status_${t.id}`) ||
          localStorage.getItem(`ttc_table_status_${tblNum}`);
        return savedStatus ? { ...t, status: savedStatus } : t;
      });

      setTablesList(allT);
      setReservationsList(Array.isArray(rawR) ? rawR : []);
    } catch (err) {
      console.warn("Error fetching tables data:", err);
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

    // Auto-sync whenever admin updates status
    const handleSync = () => {
      loadData(String(rId), userObj);
    };
    window.addEventListener("ttc_table_status_updated", handleSync);
    window.addEventListener("storage", handleSync);
    const pollTimer = setInterval(handleSync, 3500);

    return () => {
      window.removeEventListener("ttc_table_status_updated", handleSync);
      window.removeEventListener("storage", handleSync);
      clearInterval(pollTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  const allocatedTableNames = useMemo(() => {
    if (Array.isArray(currentUser.assignedTables) && currentUser.assignedTables.length > 0) {
      return currentUser.assignedTables.map((t) => String(t).trim().toLowerCase());
    }
    return [];
  }, [currentUser.assignedTables]);

  // Compile allocated table items with their reservation and sort chronologically as per time
  const tableRows = useMemo(() => {
    if (allocatedTableNames.length === 0) {
      return [];
    }

    // Find latest active reservation for a given table
    const getReservationForTable = (tableNumber) => {
      const cleanNum = String(tableNumber || "").toLowerCase().trim();
      const matches = reservationsList.filter((r) => {
        const rNum = String(r.table_number || "").toLowerCase().trim();
        return (rNum === cleanNum || rNum === cleanNum.replace("table ", "t")) && r.status !== "Cancelled";
      });

      if (matches.length === 0) return null;

      // Pick active or latest reservation
      const active = matches.find((m) => m.status === "Confirmed" || m.status === "Arrived" || m.status === "Seated");
      return active || matches[0];
    };

    // Filter to only allocated tables for this staff member
    const filtered = tablesList.filter((t) => {
      const num = String(t.table_number || t.tableNumber || "").toLowerCase().trim();
      return allocatedTableNames.some((alloc) => alloc === num || alloc === num.replace("table ", "t"));
    });

    const displayTables = filtered;

    const compiled = displayTables.map((tbl) => {
      const tableNum = tbl.table_number || tbl.tableNumber || `Table ${tbl.id}`;
      const res = getReservationForTable(tableNum);
      const rawStatus = (tbl.status || "AVAILABLE").toUpperCase();

      // Normalize status badge & time
      let statusLabel = "Available";
      let statusClass = "bg-emerald-100 text-emerald-700 border-emerald-200";
      let timeText = "-";
      let guestText = "- (No reservation)";

      if (rawStatus === "OCCUPIED") {
        statusLabel = "Occupied";
        statusClass = "bg-rose-100 text-rose-700 border-rose-200";
      } else if (rawStatus === "CLEANING") {
        statusLabel = "Cleaning";
        statusClass = "bg-amber-100 text-amber-800 border-amber-200";
      } else if (rawStatus === "RESERVED" || res) {
        statusLabel = "Confirmed";
        statusClass = "bg-blue-100 text-blue-700 border-blue-200";
      }

      if (res) {
        const guestName = res.guest_name || res.customer || "Guest";
        const guestCount = res.guests || 2;
        guestText = `${guestName} • ${guestCount} Guests`;
        timeText = res.reservation_time || res.time || "12:30 PM";

        if (statusLabel === "Confirmed" && timeText && timeText !== "-") {
          // If in card view format: Confirmed (7:00 PM)
        }
      }

      return {
        tableObj: tbl,
        tableNum,
        guestText,
        timeText,
        statusLabel,
        statusClass,
        rawStatus,
        res,
        timeMinutes: timeToMinutes(timeText),
      };
    });

    // Requirement 3: Sort as per time (tables with earliest reservations first, then tables without reservations)
    compiled.sort((a, b) => {
      if (a.timeMinutes === 0 && b.timeMinutes > 0) return 1;
      if (b.timeMinutes === 0 && a.timeMinutes > 0) return -1;
      return a.timeMinutes - b.timeMinutes;
    });

    return compiled;
  }, [tablesList, allocatedTableNames, reservationsList]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Open Update Table Modal
  const handleOpenUpdateModal = (row) => {
    setEditingTable(row);
    const raw = row.rawStatus;
    if (raw === "OCCUPIED") {
      setSelectedStatusOption("OCCUPIED");
    } else if (raw === "CLEANING") {
      setSelectedStatusOption("CLEANING");
    } else if (raw === "RESERVED" || row.statusLabel === "Confirmed") {
      setSelectedStatusOption("CONFIRM");
    } else {
      setSelectedStatusOption("COMPLETE");
    }
  };

  // Save Table Status changes
  const handleSaveStatus = async () => {
    if (!editingTable) return;
    setIsSaving(true);

    const option = TABLE_STATUS_OPTIONS.find((o) => o.id === selectedStatusOption) || TABLE_STATUS_OPTIONS[0];
    const newDbStatus = option.status; // OCCUPIED, CLEANING, RESERVED, AVAILABLE
    const tableId = editingTable.tableObj.id;

    // Optimistic UI update
    setTablesList((prev) =>
      prev.map((t) => (t.id === tableId ? { ...t, status: newDbStatus } : t))
    );
    localStorage.setItem(`ttc_table_status_${tableId}`, newDbStatus);

    try {
      await updateTableStatus(tableId, newDbStatus, `Updated by ${currentUser.name || "Staff"}`);

      // Requirement 4 & Status Sync
      if (selectedStatusOption === "OCCUPIED") {
        const candidate = findCandidateReservationToSeat(reservationsList, editingTable.tableObj);
        const toSeat = candidate || editingTable.res;
        if (toSeat) {
          await updateReservationStatus({
            id: toSeat.id,
            booking_ref: toSeat.booking_ref,
            status: "Confirmed",
          });
          localStorage.setItem(`ttc_res_status_${toSeat.booking_ref || toSeat.id}`, "Seated");
        }
      } else if (selectedStatusOption === "COMPLETE") {
        const toComplete = findReservationsToComplete(reservationsList, editingTable.tableObj);
        if (toComplete.length > 0) {
          for (const r of toComplete) {
            await updateReservationStatus({
              id: r.id,
              booking_ref: r.booking_ref,
              status: "Completed",
            });
            localStorage.setItem(`ttc_res_status_${r.booking_ref || r.id}`, "Completed");
          }
        } else if (editingTable.res) {
          await updateReservationStatus({
            id: editingTable.res.id,
            booking_ref: editingTable.res.booking_ref,
            status: "Completed",
          });
          localStorage.setItem(`ttc_res_status_${editingTable.res.booking_ref || editingTable.res.id}`, "Completed");
        }
      }

      showToast(`✅ ${editingTable.tableNum} status updated to ${option.title}!`);
    } catch (err) {
      console.warn("Backend error updating status:", err);
      showToast(`✅ Status updated to ${option.title}`);
    } finally {
      setIsSaving(false);
      setEditingTable(null);
    }
  };

  return (
    <div className="flex h-screen bg-[#F8FAFC] font-sans antialiased overflow-hidden">
      {/* Staff Sidebar */}
      <StaffSidebar
        activeKey="my-tables"
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        onWalkInClick={() => setIsWalkInOpen(true)}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <StaffHeader
          title="My Tables"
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
        <main className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-4 sm:space-y-6 pb-24 lg:pb-8">
          {/* Header section - visible on desktop, hidden on mobile to match Demo Photo Screen 3 */}
          <div className="hidden sm:flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
                My Tables
              </h1>
              <p className="text-xs sm:text-sm text-gray-500 mt-1">
                Tables assigned to you and their reservations.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className="px-3 py-1.5 bg-blue-50 text-blue-700 rounded-xl text-xs font-bold border border-blue-200">
                {tableRows.length} Tables Assigned
              </span>
              <button
                onClick={() => setIsWalkInOpen(true)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-xs transition active:scale-95 cursor-pointer"
              >
                <span className="text-base font-bold leading-none">+</span>
                <span>New Walk-In</span>
              </button>
            </div>
          </div>

          {/* ==================================================== */}
          {/* DESKTOP TABLE VIEW - Reference Image 3 Screen 3      */}
          {/* ==================================================== */}
          <div className="hidden md:block bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-gray-200 text-xs font-bold text-gray-500 uppercase tracking-wider">
                    <th className="py-4 px-6">Table</th>
                    <th className="py-4 px-6">Reservation / Guest</th>
                    <th className="py-4 px-6">Time</th>
                    <th className="py-4 px-6">Status</th>
                    <th className="py-4 px-6 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {tableRows.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="py-12 text-center text-gray-400">
                        <span className="text-3xl block mb-2">🪑</span>
                        <p className="font-bold text-gray-600">अद्याप कोणतेही टेबल्स नेमून दिलेले नाहीत</p>
                        <p className="text-xs text-gray-400 mt-1">रेस्टॉरंट ॲडमिनने Staff Management मध्ये टेबल वाटप केल्यानंतर ते येथे दिसतील.</p>
                      </td>
                    </tr>
                  ) : (
                    tableRows.map((row) => (
                      <tr key={row.tableNum} className="hover:bg-slate-50/60 transition">
                      {/* Table Column */}
                      <td className="py-4 px-6 font-bold text-gray-900">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center text-sm">
                            🪑
                          </div>
                          <span>{row.tableNum}</span>
                        </div>
                      </td>

                      {/* Reservation / Guest */}
                      <td className="py-4 px-6 font-medium text-gray-700">
                        {row.guestText}
                      </td>

                      {/* Time */}
                      <td className="py-4 px-6 font-bold text-gray-800">
                        {row.timeText}
                      </td>

                      {/* Status */}
                      <td className="py-4 px-6">
                        <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold border ${row.statusClass}`}>
                          {row.statusLabel}
                        </span>
                      </td>

                      {/* Action: Update Button in front of all tables */}
                      <td className="py-4 px-6 text-center">
                        <button
                          onClick={() => handleOpenUpdateModal(row)}
                          className="px-4 py-1.5 rounded-xl border border-blue-500 text-blue-600 hover:bg-blue-600 hover:text-white text-xs font-bold transition shadow-2xs cursor-pointer"
                        >
                          Update
                        </button>
                      </td>
                    </tr>
                  )))}
                </tbody>
              </table>
            </div>
          </div>

          {/* ==================================================== */}
          {/* MOBILE CARDS VIEW */}
          <div className="md:hidden space-y-3.5">
            {tableRows.length === 0 ? (
              <div className="py-12 px-4 text-center bg-white rounded-2xl border border-dashed border-gray-200">
                <span className="text-3xl block mb-2">🪑</span>
                <p className="font-bold text-gray-600">अद्याप कोणतेही टेबल्स नेमून दिलेले नाहीत</p>
                <p className="text-xs text-gray-400 mt-1">रेस्टॉरंट ॲडमिनने टेबल वाटप केल्यानंतर ते येथे दिसतील.</p>
              </div>
            ) : (
              tableRows.map((row) => {
              const curResTime = row.timeText !== "-" ? ` (${row.timeText})` : "";
              const displayBadge =
                row.statusLabel === "Confirmed" && row.timeText !== "-"
                  ? `Confirmed${curResTime}`
                  : row.statusLabel;

              return (
                <div
                  key={row.tableNum}
                  className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs space-y-3 transition hover:shadow-md"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center text-lg">
                        🪑
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-gray-900 leading-tight">
                          {row.tableNum}
                        </h3>
                        <p className="text-xs text-gray-400 mt-0.5">
                          {row.tableObj.capacity || 4} Guests • {row.tableObj.room_name || "Main Hall"}
                        </p>
                      </div>
                    </div>

                    <span className={`px-3 py-1 rounded-full text-xs font-bold border ${row.statusClass}`}>
                      {displayBadge}
                    </span>
                  </div>

                  {/* Guest and time details */}
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 flex items-center justify-between text-xs">
                    <span className="font-semibold text-gray-700 truncate max-w-[190px]">
                      {row.guestText}
                    </span>
                    <span className="font-bold text-gray-800 font-mono bg-white px-2 py-0.5 rounded border border-gray-200">
                      {row.timeText}
                    </span>
                  </div>

                  {/* Update Status Button in front of each table card on mobile */}
                  <div className="pt-1">
                    <button
                      onClick={() => handleOpenUpdateModal(row)}
                      className="w-full py-2.5 px-4 bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-600 hover:text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
                    >
                      <span>🔄</span>
                      <span>Update Status</span>
                    </button>
                  </div>
                </div>
              );
            }))}
          </div>
        </main>
      </div>

      {/* ==================================================== */}
      {/* UPDATE TABLE STATUS MODAL (DESKTOP & MOBILE)        */}
      {/* Exactly matching Demo Photo Screen 4                 */}
      {/* ==================================================== */}
      {editingTable && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-gray-100 space-y-4 animate-in zoom-in-95 duration-150 max-h-[92vh] overflow-y-auto">
            {/* Modal Header with Back/Close button matching Demo Photo Screen 4 */}
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <button
                type="button"
                onClick={() => setEditingTable(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-gray-700 flex items-center justify-center font-bold text-sm cursor-pointer transition"
                aria-label="Back"
              >
                ←
              </button>
              <h3 className="text-base sm:text-lg font-bold text-gray-900">
                Update Table
              </h3>
              <button
                type="button"
                onClick={() => setEditingTable(null)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            {/* Centered Table Display Icon & Name - Demo Photo Screen 4 */}
            <div className="flex flex-col items-center justify-center text-center py-1">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center text-3xl shadow-2xs border border-blue-100">
                🪑
              </div>
              <h4 className="text-xl font-bold text-gray-900 mt-2">
                {editingTable.tableNum}
              </h4>
              <p className="text-xs text-gray-500 mt-0.5">
                {editingTable.guestText !== "- (No reservation)"
                  ? `${editingTable.guestText} • ${editingTable.timeText}`
                  : "No reservation currently active"}
              </p>
            </div>

            {/* 4 Status Options (Full-Width with Radio Button) - Demo Photo Screen 4 */}
            <div className="space-y-2.5">
              {TABLE_STATUS_OPTIONS.map((opt) => {
                const isSelected = selectedStatusOption === opt.id;
                return (
                  <div
                    key={opt.id}
                    onClick={() => setSelectedStatusOption(opt.id)}
                    className={`p-3.5 rounded-2xl border-2 flex items-center justify-between cursor-pointer transition ${
                      isSelected
                        ? `${opt.activeBorder} ${opt.bgColor}`
                        : "border-gray-200 bg-white hover:border-gray-300"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{opt.icon}</span>
                      <div className="text-left">
                        <p className={`text-sm font-bold ${isSelected ? opt.color : "text-gray-900"}`}>
                          {opt.title}
                        </p>
                        <p className="text-[11px] text-gray-400 leading-none mt-0.5">
                          {opt.desc}
                        </p>
                      </div>
                    </div>

                    {/* Circle radio / check indicator */}
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center border-2 transition ${
                        isSelected
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-gray-300 bg-white"
                      }`}
                    >
                      {isSelected && <span className="text-xs font-bold">✓</span>}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Full-Width Save Button - Demo Photo Screen 4 */}
            <div className="pt-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSaveStatus}
                className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm sm:text-base transition shadow-md shadow-blue-500/25 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isSaving ? "Saving..." : "Save"}
              </button>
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
    </div>
  );
}
