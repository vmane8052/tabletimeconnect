import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import RestaurantSidebar from "../components/RestaurantSidebar";
import WaitlistQRModal from "../components/WaitlistQRModal";
import {
  getAllRestaurants,
  resolveUserRestaurant,
  getReservations,
  getTables,
  getRooms,
  getWalkIns,
  getWaitlistByRestaurant,
} from "../service/Api";

function RestaurantDashboard() {
  const navigate = useNavigate();

  // Loading state for auth check
  const [loading, setLoading] = useState(true);

  // User and Restaurant State
  const [currentUser, setCurrentUser] = useState(null);

  // Dynamic Dashboard Stats
  const [stats, setStats] = useState({
    todayReservations: 0,
    availableTables: 0,
    occupiedTables: 0,
    waitingCustomers: 0,
  });

  const [upcomingReservations, setUpcomingReservations] = useState([]);
  const [waitingList, setWaitingList] = useState([]);
  const [showQRModal, setShowQRModal] = useState(false);

  // Fetch all live dashboard data for this restaurant in a single fast parallel roundtrip
  const loadDashboardData = async (restaurantId) => {
    try {
      // 🚀 PARALLEL FETCH: Fire all 5 endpoints simultaneously instead of serial waiting
      const [tRes, roRes, resRes, walkInRes, waitlistRes] = await Promise.allSettled([
        getTables(restaurantId),
        getRooms(restaurantId),
        getReservations(restaurantId),
        getWalkIns(restaurantId),
        getWaitlistByRestaurant(restaurantId),
      ]);

      // 1. Process Tables & Rooms
      const rawT = tRes.status === "fulfilled" ? (tRes.value?.data?.data || tRes.value?.data?.tables || tRes.value?.data || []) : [];
      const rawR = roRes.status === "fulfilled" ? (roRes.value?.data?.data || roRes.value?.data?.rooms || roRes.value?.data || []) : [];
      const realTables = Array.isArray(rawT) ? rawT : [];
      const realRooms = Array.isArray(rawR) ? rawR : [];

      const primaryRoom = realRooms[0]?.name || realTables[0]?.roomName || realTables[0]?.room_name || "Main Hall";
      const validTableNames = realTables.map((t) =>
        String(t.table_number || t.tableNumber || "").toLowerCase().trim()
      ).filter(Boolean);

      const isSameBooking = (a, b) => {
        if (!a || !b) return false;
        const idA = String(a.id || "").trim();
        const idB = String(b.id || "").trim();
        if (idA && idB && idA.toLowerCase() === idB.toLowerCase()) return true;

        const cleanA = idA.toLowerCase().replace(/[^a-z0-9]/g, "");
        const cleanB = idB.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (cleanA && cleanB) {
          if (cleanA === cleanB || cleanA.startsWith(cleanB) || cleanB.startsWith(cleanA)) {
            return true;
          }
        }

        const pA = String(a.phone || "").replace(/\D/g, "");
        const pB = String(b.phone || "").replace(/\D/g, "");
        const dA = String(a.date || "").trim();
        const dB = String(b.date || "").trim();
        const tA = String(a.time || "").trim();
        const tB = String(b.time || "").trim();

        if (pA && pB && pA === pB && dA && dB && dA === dB && tA && tB && tA === tB) {
          return true;
        }
        return false;
      };

      // 2. Process Reservations
      let dbReservations = [];
      const dbData = resRes.status === "fulfilled"
        ? (Array.isArray(resRes.value?.data?.data) ? resRes.value.data.data : Array.isArray(resRes.value?.data) ? resRes.value.data : [])
        : [];

      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

      if (dbData.length > 0) {
        dbData.forEach((r) => {
          const refKey = r.booking_ref || String(r.id);
          const savedStatus =
            localStorage.getItem(`ttc_res_status_${refKey}`) ||
            localStorage.getItem(`ttc_res_status_${r.id}`);

          let currentStatus = savedStatus || r.status || "Confirmed";
          const resDate = String(r.reservation_date || "").trim();

          // Auto Mark No-Show if reservation was from past date (< today)
          if (
            resDate &&
            resDate < todayStr &&
            (currentStatus === "Confirmed" || currentStatus === "Arrived" || currentStatus === "Pending")
          ) {
            currentStatus = "No-show";
            localStorage.setItem(`ttc_res_status_${refKey}`, "No-show");
            if (r.id) localStorage.setItem(`ttc_res_status_${r.id}`, "No-show");
          }

          const item = {
            id: r.booking_ref || `#R${r.id}`,
            customer: r.guest_name,
            phone: r.phone,
            time: r.reservation_time,
            date: r.reservation_date,
            guests: `${r.guests} Guests`,
            table: r.table_number,
            room: r.room_name,
            status: currentStatus,
          };
          if (!dbReservations.some((ex) => isSameBooking(ex, item))) {
            dbReservations.push(item);
          }
        });
      }

      // Assign non-overlapping tables for same-slot reservations
      const slotOccupancy = {};
      const liveReservations = dbReservations.map((b) => {
        const slotKey = `${String(b.date).trim()}_${String(b.time).trim()}`;
        if (!slotOccupancy[slotKey]) {
          slotOccupancy[slotKey] = new Set();
        }
        const occupiedInSlot = slotOccupancy[slotKey];

        const rawT = String(b.table || "").trim();
        const rawR = String(b.room || "").trim();
        const isValid = rawT && validTableNames.includes(rawT.toLowerCase());

        let assignedTable = "";
        let assignedRoom = primaryRoom;

        if (isValid && !occupiedInSlot.has(rawT.toLowerCase())) {
          assignedTable = rawT;
          assignedRoom = realRooms.some((r) => r.name?.toLowerCase() === rawR.toLowerCase())
            ? rawR
            : primaryRoom;
        } else {
          const freeTableObj = realTables.find(
            (t) => !occupiedInSlot.has(String(t.table_number || t.tableNumber || "").toLowerCase())
          );

          if (freeTableObj) {
            assignedTable = freeTableObj.table_number || freeTableObj.tableNumber;
            assignedRoom = freeTableObj.roomName || freeTableObj.room_name || primaryRoom;
          } else {
            const fallbackObj = realTables[occupiedInSlot.size % realTables.length] || { table_number: "Table 1" };
            assignedTable = fallbackObj.table_number || fallbackObj.tableNumber || "Table 1";
            assignedRoom = fallbackObj.roomName || fallbackObj.room_name || primaryRoom;
          }
        }

        occupiedInSlot.add(assignedTable.toLowerCase());

        return {
          ...b,
          table: assignedTable,
          room: assignedRoom,
        };
      });

      // Active reservations filter (strictly excludes Cancelled, Completed, No-show, Rejected, and past dates)
      const activeReservations = liveReservations.filter((r) => {
        const s = String(r.status || "").toLowerCase().trim();
        const isInactiveStatus =
          s === "cancelled" ||
          s === "canceled" ||
          s === "completed" ||
          s === "no-show" ||
          s === "no show" ||
          s === "rejected";
        if (isInactiveStatus) return false;
        const resDate = r.reservation_date || r.date;
        if (resDate && String(resDate).trim() < todayStr) {
          return false;
        }
        return true;
      });

      // Show live active reservations on dashboard (or if none, non-cancelled)
      setUpcomingReservations(
        activeReservations.length > 0
          ? activeReservations
          : liveReservations.filter((r) => {
              const s = String(r.status || "").toLowerCase().trim();
              return s !== "cancelled" && s !== "canceled";
            })
      );

      // 3. Process Table counts directly from already-fetched tables
      let availableCount = 0;
      let occupiedCount = 0;
      if (realTables.length > 0) {
        availableCount = realTables.filter((t) => t.status === "AVAILABLE").length;
        occupiedCount = realTables.filter((t) => t.status === "OCCUPIED" || t.status === "RESERVED").length;
      }

      // 4. Process Walk-ins & Live QR Waitlist
      let waitingCount = 0;
      let waitingItems = [];
      const rawW = walkInRes.status === "fulfilled"
        ? (Array.isArray(walkInRes.value?.data?.data) ? walkInRes.value.data.data : Array.isArray(walkInRes.value?.data) ? walkInRes.value.data : [])
        : [];

      const waitingOnly = rawW.filter((w) => w.status === "WAITING");
      waitingCount = waitingOnly.length;
      waitingItems = waitingOnly.map((w, idx) => ({
        queueNo: `W-${String(idx + 1).padStart(2, "0")}`,
        name: w.customer_name || w.guest_name,
        guests: `${w.guests_count || w.guests} Guests`,
        waitTime: "10-15m",
      }));

      // Add Digital QR Waitlist items
      const rawWL = waitlistRes.status === "fulfilled"
        ? (waitlistRes.value?.data?.active_queue || [])
        : [];

      const digitalWaitingItems = rawWL.map((dw) => ({
        queueNo: dw.token_number,
        name: dw.guest_name,
        guests: `${dw.party_size} Guests`,
        waitTime: `${dw.estimated_wait_minutes || 15}m`,
        isDigital: true,
        status: dw.status,
      }));

      const allWaiting = [...digitalWaitingItems, ...waitingItems];
      setWaitingList(allWaiting);
      waitingCount += digitalWaitingItems.length;

      // Update Top KPI Stats with ONLY Active Reservations
      setStats({
        activeReservations: activeReservations.length,
        todayReservations: activeReservations.length,
        availableTables: availableCount,
        occupiedTables: occupiedCount,
        waitingCustomers: waitingCount,
      });
    } catch (error) {
      console.error("Dashboard data load error:", error);
    }
  };

  useEffect(() => {
    const storedUser = localStorage.getItem("ttc_user");
    if (!storedUser) {
      navigate("/login", { replace: true });
      return;
    }

    try {
      const parsed = JSON.parse(storedUser);
      if (!parsed || !parsed.id) {
        navigate("/login", { replace: true });
        return;
      }

      const userRole = (parsed.role || "").toUpperCase();
      if (userRole === "STAFF" || userRole.includes("WAITER") || userRole.includes("CAPTAIN")) {
        navigate("/staff/dashboard", { replace: true });
        return;
      }

      if (userRole === "SUPER_ADMIN") {
        navigate("/superadmin/restaurants", { replace: true });
        return;
      }

      // ⚡ FAST BOOT: Load immediately using known restaurant info without waiting for network!
      const initialRestId =
        parsed.restaurant_id ||
        parsed.restaurantId ||
        localStorage.getItem("ttc_active_resto_id") ||
        "9";
      const initialRestName =
        parsed.restaurant_name ||
        parsed.restaurantName ||
        localStorage.getItem("ttc_active_resto_name") ||
        "vikas resto";

      setCurrentUser({
        id: parsed.id,
        name: parsed.name || "Restaurant Admin",
        role: parsed.role === "RESTAURANT_ADMIN" ? "Admin" : parsed.role || "Admin",
        restaurantName: initialRestName,
        restaurantId: String(initialRestId),
      });

      // Immediately trigger fast parallel data fetch!
      loadDashboardData(String(initialRestId)).finally(() => {
        setLoading(false);
      });

      // Background non-blocking restaurant name verification
      getAllRestaurants()
        .then((res) => {
          const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
          const resolved = resolveUserRestaurant(parsed, list);
          const restId = resolved?.id || String(initialRestId);
          const restName = resolved?.name || initialRestName;

          if (String(restId) !== String(initialRestId)) {
            localStorage.setItem("ttc_active_resto_id", String(restId));
            loadDashboardData(String(restId));
          }
          if (restName !== initialRestName) {
            localStorage.setItem("ttc_active_resto_name", restName);
            setCurrentUser((prev) => ({ ...prev, restaurantName: restName, restaurantId: restId }));
          }
        })
        .catch(() => {});
    } catch (err) {
      console.error("Error reading stored user:", err);
      navigate("/login", { replace: true });
    }
  }, [navigate]);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good Morning";
    if (hour < 17) return "Good Afternoon";
    return "Good Evening";
  };

  if (loading || !currentUser) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-9 h-9 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs font-semibold text-gray-500">Loading Dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-[#F8FAFC] font-sans overflow-hidden">
      {/* ================= LEFT SIDEBAR ================= */}
      <RestaurantSidebar activeKey="dashboard" />

      {/* ================= MAIN CONTENT AREA ================= */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="bg-white border-b border-gray-200/80 px-8 py-3.5 flex justify-between items-center shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-800 leading-tight">
                {currentUser.restaurantName}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Live Refresh Button */}
            <button
              onClick={() => loadDashboardData(currentUser.restaurantId)}
              className="px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
            >
              <span>🔄</span>
              <span>Refresh</span>
            </button>

            {/* 📱 Waitlist QR Code Button (Step 3) */}
            <button
              onClick={() => setShowQRModal(true)}
              className="px-3 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
              title="प्रवेशद्वारासाठी QR कोड स्टँडी आणि वेब लिंक"
            >
              <span>📱</span>
              <span>QR कोड</span>
            </button>

            <div className="text-right">
              <p className="text-sm font-bold text-gray-800 leading-tight">
                {currentUser.name}
              </p>
              <p className="text-[11px] text-gray-400">{currentUser.role}</p>
            </div>
            <div className="w-9 h-9 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 flex items-center justify-center font-bold text-sm">
              {currentUser.name ? currentUser.name.charAt(0) : "R"}
            </div>
          </div>
        </header>

        {/* Dashboard Body Content */}
        <main className="flex-1 overflow-y-auto p-8 space-y-6">
          {/* Greeting Section */}
          <div>
            <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Dashboard</h1>
            <p className="text-base font-semibold text-gray-700 mt-1">
              {getGreeting()}, {currentUser.name}!
            </p>
            <p className="text-xs text-gray-500 mt-0.5">
              Live overview for {currentUser.restaurantName}
            </p>
          </div>

          {/* 4 Top KPI Cards - 100% Dynamic */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* 1. Active Reservations */}
            <div
              onClick={() => navigate("/admin/reservations")}
              className="bg-[#EFF6FF] border border-blue-100/80 rounded-2xl p-5 shadow-xs transition hover:shadow-md cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center text-lg">
                  📅
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">Active Reservations</p>
                  <p className="text-2xl font-bold text-gray-900 mt-0.5">
                    {stats.activeReservations ?? stats.todayReservations ?? 0}
                  </p>
                </div>
              </div>
            </div>

            {/* 2. Available Tables */}
            <div className="bg-[#F0FDF4] border border-emerald-100/80 rounded-2xl p-5 shadow-xs transition hover:shadow-md">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center text-lg">
                  🪑
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">Available Tables</p>
                  <p className="text-2xl font-bold text-gray-900 mt-0.5">
                    {stats.availableTables}
                  </p>
                </div>
              </div>
            </div>

            {/* 3. Occupied Tables */}
            <div className="bg-[#FFF1F2] border border-rose-100/80 rounded-2xl p-5 shadow-xs transition hover:shadow-md">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center text-lg">
                  🍽️
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">Booked / Occupied</p>
                  <p className="text-2xl font-bold text-gray-900 mt-0.5">
                    {stats.occupiedTables}
                  </p>
                </div>
              </div>
            </div>

            {/* 4. Waiting Customers */}
            <div className="bg-[#FFFBEB] border border-amber-100/80 rounded-2xl p-5 shadow-xs transition hover:shadow-md">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center text-lg">
                  ⏱️
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">Waiting Customers</p>
                  <p className="text-2xl font-bold text-gray-900 mt-0.5">
                    {stats.waitingCustomers}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Middle 2 Columns: Live Reservations & Waiting List */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left Card: Live Reservations */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-xs">
              <div className="flex justify-between items-center mb-5 pb-2 border-b border-gray-100">
                <h2 className="text-sm font-bold text-gray-800">
                  Live Reservations / टेबल बुकिंग्ज
                </h2>
                <button
                  onClick={() => navigate("/admin/reservations")}
                  className="text-xs text-blue-600 hover:underline font-medium"
                >
                  View All ({upcomingReservations.length}) →
                </button>
              </div>

              {upcomingReservations.length > 0 ? (
                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {upcomingReservations.slice(0, 6).map((item, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between p-3 rounded-xl bg-slate-50/70 hover:bg-slate-100/80 transition border border-slate-100"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-bold font-mono text-gray-700 bg-white px-2.5 py-1.5 rounded-lg border border-gray-200 shadow-2xs">
                          {item.time}
                        </span>
                        <div>
                          <p className="text-xs font-bold text-gray-800 leading-tight">
                            {item.customer}
                          </p>
                          <p className="text-[11px] text-gray-500">
                            {item.guests} • {item.date}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-gray-700 bg-white px-2 py-1 rounded-md border border-gray-200">
                          {item.table}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200">
                          {item.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-10 px-4 bg-slate-50/60 rounded-xl border border-dashed border-slate-200">
                  <span className="text-3xl block mb-2">📅</span>
                  <p className="text-sm font-semibold text-gray-700">कोणतेही रिझर्व्हेशन उपलब्ध नाही</p>
                  <p className="text-xs text-gray-500 mt-1">नवीन बुकिंग आल्यावर येथे आपोआप दिसेल.</p>
                </div>
              )}
            </div>

            {/* Right Card: Current Waiting List */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-xs">
              <div className="flex justify-between items-center mb-5 pb-2 border-b border-gray-100">
                <h2 className="text-sm font-bold text-gray-800">
                  Walk-in Waiting List ({waitingList.length})
                </h2>
                <button
                  onClick={() => navigate("/admin/walk-ins")}
                  className="text-xs text-blue-600 hover:underline font-medium"
                >
                  Manage Walk-ins →
                </button>
              </div>

              {waitingList.length > 0 ? (
                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {waitingList.map((item, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between p-3 rounded-xl bg-slate-50/70 hover:bg-slate-100/80 transition border border-slate-100"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-1.5 rounded-lg border border-blue-200 font-mono">
                          {item.queueNo}
                        </span>
                        <div>
                          <p className="text-xs font-bold text-gray-800 leading-tight">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-gray-500">{item.guests}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">
                          Waiting
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-10 px-4 bg-slate-50/60 rounded-xl border border-dashed border-slate-200">
                  <span className="text-3xl block mb-2">⏱️</span>
                  <p className="text-sm font-semibold text-gray-700">वेटिंग लिस्ट रिकामी आहे</p>
                  <p className="text-xs text-gray-500 mt-1">सध्या वेटिंग लिस्टमध्ये कोणतेही ग्राहक नाहीत.</p>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>

      {/* ================= MODAL: RESTAURANT WAITLIST QR CODE (Step 3) ================= */}
      <WaitlistQRModal
        isOpen={showQRModal}
        onClose={() => setShowQRModal(false)}
        restaurantId={currentUser.restaurantId}
        restaurantName={currentUser.restaurantName}
      />
    </div>
  );
}

export default RestaurantDashboard;
