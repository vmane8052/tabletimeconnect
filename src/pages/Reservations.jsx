import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import RestaurantSidebar from "../components/RestaurantSidebar";
import SeatingConflictModal from "../components/SeatingConflictModal";
import {
  findCurrentlySeatedReservation,
  findEarlierPendingReservation,
  computeSmartTableStatus,
} from "../utils/tableReservationLogic";
import {
  getAllRestaurants,
  resolveUserRestaurant,
  getReservations,
  getTables,
  getRooms,
  updateReservationStatus,
  updateTableStatus,
} from "../service/Api";

function Reservations() {
  const navigate = useNavigate();

  // Authentication check & restaurant ID
  const [restaurantId, setRestaurantId] = useState(null);
  const [restaurantName, setRestaurantName] = useState(() => localStorage.getItem("ttc_active_resto_name") || "");
  const [loading, setLoading] = useState(false);
  const [tablesList, setTablesList] = useState([]);
  const [updatingId, setUpdatingId] = useState(null);
  const [statusMessage, setStatusMessage] = useState(null);

  // Active Tab: All, Today, Tomorrow, Upcoming
  const [activeTab, setActiveTab] = useState("All");

  // Search query & Date filter
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split("T")[0]);

  // Today reference string (YYYY-MM-DD)
  const todayStr = new Date().toISOString().split("T")[0];

  // Selected reservation for the Details Modal (Image 2)
  const [selectedReservation, setSelectedReservation] = useState(null);
  const [conflictModal, setConflictModal] = useState(null);

  // Is selected reservation from a past date (< today)
  const isPastReservation = Boolean(
    selectedReservation &&
    (selectedReservation.isPast ||
      (selectedReservation.date && String(selectedReservation.date).trim() < todayStr))
  );

  // Reservation list state
  const [reservations, setReservations] = useState([]);

  // Load reservations from API & LocalStorage
  const loadReservations = async (rId) => {
    setLoading(true);
    let combined = [];

    // 0. Fetch real rooms & tables for this restaurant strictly from Database API
    let realTables = [];
    let realRooms = [];
    try {
      const [tRes, roRes] = await Promise.allSettled([
        getTables(rId),
        getRooms(rId),
      ]);
      const rawT = tRes.status === "fulfilled" ? (tRes.value?.data?.data || tRes.value?.data?.tables || tRes.value?.data || []) : [];
      const rawR = roRes.status === "fulfilled" ? (roRes.value?.data?.data || roRes.value?.data?.rooms || roRes.value?.data || []) : [];
      if (Array.isArray(rawT) && rawT.length > 0) realTables = rawT;
      if (Array.isArray(rawR) && rawR.length > 0) realRooms = rawR;
    } catch (e) {
      console.warn("Could not fetch tables/rooms:", e);
    }

    const primaryRoom = realRooms[0]?.name || realTables[0]?.roomName || realTables[0]?.room_name || "Main Hall";
    const validTableNames = realTables.map((t) =>
      String(t.table_number || t.tableNumber || "").toLowerCase().trim()
    ).filter(Boolean);

    // Helper to detect duplicate bookings between API and LocalStorage
    const isSameBooking = (a, b) => {
      if (!a || !b) return false;
      const idA = String(a.id || "").trim();
      const idB = String(b.id || "").trim();
      if (idA && idB && idA.toLowerCase() === idB.toLowerCase()) return true;

      // Clean alphanumeric comparison (e.g. "#RES_MVPJ" vs "res_mvpjyad7_i3cz")
      const cleanA = idA.toLowerCase().replace(/[^a-z0-9]/g, "");
      const cleanB = idB.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (cleanA && cleanB) {
        if (cleanA === cleanB || cleanA.startsWith(cleanB) || cleanB.startsWith(cleanA)) {
          return true;
        }
      }

      // Same phone and exact same date + time
      const pA = String(a.phone || "").replace(/\D/g, "");
      const pB = String(b.phone || "").replace(/\D/g, "");
      const dA = String(a.date || "").trim();
      const dB = String(b.date || "").trim();
      const tA = String(a.time || a.timeSlot || "").trim();
      const tB = String(b.time || b.timeSlot || "").trim();

      if (pA && pB && pA === pB && dA && dB && dA === dB && tA && tB && tA === tB) {
        return true;
      }
      return false;
    };

    // 1. Fetch live reservations strictly from MySQL API
    let dbItems = [];
    try {
      const res = await getReservations(rId);
      const dbData = Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data)
        ? res.data
        : [];

      if (dbData.length > 0) {
        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

        dbData.forEach((r) => {
          // Strictly isolate reservations: only include records belonging to THIS restaurant
          if (r.restaurant_id && String(r.restaurant_id) !== String(rId)) {
            return;
          }

          const refKey = r.booking_ref || String(r.id);
          const savedStatus =
            localStorage.getItem(`ttc_res_status_${refKey}`) ||
            localStorage.getItem(`ttc_res_status_${r.id}`);

          let currentStatus = savedStatus || r.status || "Confirmed";
          const resDate = String(r.reservation_date || "").trim();
          const isPastDate = Boolean(resDate && resDate < todayStr);

          // 🚨 Past Date Reservations (< today):
          // जर ग्राहक बसले असतील (Seated) तर Completed, आणि आले नसतील (Pending/Confirmed/Arrived) तर No-show
          if (isPastDate) {
            if (currentStatus === "Seated" || currentStatus === "Completed" || currentStatus === "OCCUPIED") {
              currentStatus = "Completed";
            } else if (currentStatus !== "Cancelled") {
              currentStatus = "No-show";
            }
            localStorage.setItem(`ttc_res_status_${refKey}`, currentStatus);
            if (r.id) localStorage.setItem(`ttc_res_status_${r.id}`, currentStatus);
            updateReservationStatus({
              id: r.id,
              booking_ref: r.booking_ref,
              status: currentStatus === "Completed" ? "Completed" : "Cancelled",
            }).catch(() => {});
          }

          let tabType = "All";
          if (resDate === todayStr) {
            tabType = "Today";
          } else if (resDate > todayStr) {
            const tom = new Date(now);
            tom.setDate(tom.getDate() + 1);
            const tomStr = `${tom.getFullYear()}-${String(tom.getMonth() + 1).padStart(2, "0")}-${String(tom.getDate()).padStart(2, "0")}`;
            tabType = resDate === tomStr ? "Tomorrow" : "Upcoming";
          } else {
            tabType = "Past";
          }

          const item = {
            id: r.booking_ref || `#R${r.id}`,
            rawId: r.id,
            bookingRef: r.booking_ref,
            restaurant_id: r.restaurant_id,
            customer: r.guest_name,
            phone: r.phone,
            time: r.reservation_time,
            timeSlot: r.reservation_time,
            date: r.reservation_date,
            guests: Number(r.guests),
            table: r.table_number,
            tableId: r.table_id,
            room: r.room_name,
            status: currentStatus,
            specialRequest: r.special_requests || "Online Booking",
            tab: tabType,
            isPast: isPastDate,
          };
          if (!dbItems.some((ex) => isSameBooking(ex, item))) {
            dbItems.push(item);
          }
        });
      }
    } catch (err) {
      console.warn("Could not fetch API reservations:", err);
    }

    // 2. Assign non-overlapping tables for same-slot reservations
    const slotOccupancy = {};
    combined = dbItems.map((b) => {
      const timeVal = b.time || b.timeSlot || "12:00";
      const slotKey = `${String(b.date).trim()}_${String(timeVal).trim()}`;
      if (!slotOccupancy[slotKey]) {
        slotOccupancy[slotKey] = new Set();
      }
      const occupiedInSlot = slotOccupancy[slotKey];

      const rawT = String(b.table || "").trim();
      const rawR = String(b.room || "").trim();
      const isValid = rawT && validTableNames.includes(rawT.toLowerCase());

      let assignedTable = "";
      let assignedTableId = b.tableId || null;
      let assignedRoom = primaryRoom;

      // If already has a valid table that is NOT yet occupied in this slot:
      if (isValid && !occupiedInSlot.has(rawT.toLowerCase())) {
        assignedTable = rawT;
        const matchedT = realTables.find(
          (t) => String(t.table_number || t.tableNumber || "").toLowerCase() === rawT.toLowerCase()
        );
        if (matchedT?.id) assignedTableId = matchedT.id;
        assignedRoom = realRooms.some((r) => r.name?.toLowerCase() === rawR.toLowerCase())
          ? rawR
          : primaryRoom;
      } else {
        // Find next free table in realTables for this slot
        const freeTableObj = realTables.find(
          (t) => !occupiedInSlot.has(String(t.table_number || t.tableNumber || "").toLowerCase())
        );

        if (freeTableObj) {
          assignedTable = freeTableObj.table_number || freeTableObj.tableNumber;
          assignedTableId = freeTableObj.id;
          assignedRoom = freeTableObj.roomName || freeTableObj.room_name || primaryRoom;
        } else {
          const fallbackObj = realTables[occupiedInSlot.size % realTables.length] || { table_number: "Table 1" };
          assignedTable = fallbackObj.table_number || fallbackObj.tableNumber || "Table 1";
          assignedTableId = fallbackObj.id;
          assignedRoom = fallbackObj.roomName || fallbackObj.room_name || primaryRoom;
        }
      }

      occupiedInSlot.add(assignedTable.toLowerCase());

      let resStatus = b.status || "Confirmed";
      const isPast = Boolean(b.isPast || (b.date && String(b.date).trim() < todayStr));

      if (isPast) {
        if (resStatus === "Seated" || resStatus === "Completed" || resStatus === "OCCUPIED") {
          resStatus = "Completed";
        } else if (resStatus !== "Cancelled") {
          resStatus = "No-show";
        }
      } else {
        // Auto-reconciliation: If reservation was Seated OR Arrived, but its table is now AVAILABLE or CLEANING in Table Management, mark Completed
        if (resStatus === "Seated" || resStatus === "Arrived" || resStatus === "OCCUPIED") {
          const assignedTbl = realTables.find(
            (t) =>
              (assignedTableId && String(t.id) === String(assignedTableId)) ||
              (assignedTable &&
                String(t.table_number || t.tableNumber || "").toLowerCase().trim() ===
                  String(assignedTable).toLowerCase().trim())
          );
          if (
            assignedTbl &&
            (assignedTbl.status === "AVAILABLE" ||
              assignedTbl.status === "CLEANING" ||
              assignedTbl.status === "OUT_OF_SERVICE")
          ) {
            resStatus = "Completed";
            const refKey = b.bookingRef || String(b.id);
            localStorage.setItem(`ttc_res_status_${refKey}`, "Completed");
            if (b.rawId) {
              localStorage.setItem(`ttc_res_status_${b.rawId}`, "Completed");
            }
            updateReservationStatus({
              id: b.rawId || b.id,
              booking_ref: b.bookingRef || b.id,
              status: "Completed",
            }).catch(() => {});
          }
        }
      }

      return {
        ...b,
        status: resStatus,
        table: assignedTable,
        tableId: assignedTableId,
        room: assignedRoom,
        isPast: isPast,
      };
    });

    setTablesList(realTables);
    setReservations(combined);
    setLoading(false);
  };

  useEffect(() => {
    const storedUser = localStorage.getItem("ttc_user");
    if (!storedUser) {
      navigate("/login", { replace: true });
      return;
    }
    try {
      const parsed = JSON.parse(storedUser);
      const userRole = (parsed?.role || "").toUpperCase();
      if (userRole === "STAFF" || userRole.includes("WAITER") || userRole.includes("CAPTAIN")) {
        navigate("/staff/dashboard", { replace: true });
        return;
      }
      if (userRole === "SUPER_ADMIN") {
        navigate("/superadmin/restaurants", { replace: true });
        return;
      }

      getAllRestaurants()
        .then((res) => {
          const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
          const resolved = resolveUserRestaurant(parsed, list);
          const rId = resolved?.id || "9";
          const rName = resolved?.name || "vikas resto";

          setRestaurantName(rName);
          localStorage.setItem("ttc_active_resto_name", rName);
          setRestaurantId(String(rId));
          localStorage.setItem("ttc_active_resto_id", String(rId));
          loadReservations(String(rId));
        })
        .catch((e) => {
          console.warn("Could not fetch restaurants list:", e);
          const fallbackId = parsed?.restaurant_id || "9";
          setRestaurantId(String(fallbackId));
          loadReservations(String(fallbackId));
        });
    } catch {
      navigate("/login", { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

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
      prev.map((item) =>
        item.id === selectedReservation.id
          ? { ...item, status: newStatus }
          : item
      )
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
      console.log("Sending status update to backend:", resPayload);
      const apiRes = await updateReservationStatus(resPayload);
      console.log("Backend status update response:", apiRes?.data);

      // 3. Smart Table Status Hierarchy Sync
      const targetTable = tablesList.find(
        (t) =>
          (selectedReservation.tableId && String(t.id) === String(selectedReservation.tableId)) ||
          (selectedReservation.table &&
            String(t.table_number || t.tableNumber || "").toLowerCase().trim() ===
              String(selectedReservation.table).toLowerCase().trim())
      );

      if (targetTable && targetTable.id) {
        const smartTable = computeSmartTableStatus(
          targetTable,
          selectedReservation,
          newStatus,
          reservations
        );

        await updateTableStatus(
          targetTable.id,
          smartTable.status,
          smartTable.info
        );
        localStorage.setItem(`ttc_table_status_${targetTable.id}`, smartTable.status);

        // Update local table list so table status reflects immediately
        setTablesList((prev) =>
          prev.map((t) =>
            t.id === targetTable.id
              ? { ...t, status: smartTable.status, info: smartTable.info }
              : t
          )
        );

        if (smartTable.status === "OCCUPIED") {
          setStatusMessage(`✅ स्टेटस Seated: टेबल ${targetTable.table_number || targetTable.tableNumber || selectedReservation.table} OCCUPIED केला.`);
        } else if (smartTable.status === "AVAILABLE") {
          setStatusMessage(`✅ टेबल ${targetTable.table_number || targetTable.tableNumber || selectedReservation.table} मोकळा (AVAILABLE) केला.`);
        } else if (smartTable.status === "RESERVED") {
          setStatusMessage(`✅ स्टेटस ${newStatus}: टेबल RESERVED ठेवला.`);
        } else {
          setStatusMessage(`✅ स्टेटस अपडेट झाला: ${newStatus}`);
        }
      } else {
        setStatusMessage(`✅ स्टेटस डेटाबेसमध्ये सेव्ह झाला: ${newStatus}`);
      }
    } catch (err) {
      console.warn("Backend update error:", err);
      setStatusMessage(`ℹ️ स्टेटस स्थानिक पातळीवर अपडेट झाला: ${newStatus}`);
    } finally {
      setUpdatingId(null);
      setTimeout(() => setStatusMessage(null), 4500);
    }
  };

  // Filter reservations by Tab and Search
  const filteredReservations = reservations.filter((item) => {
    const matchesTab =
      activeTab === "All"
        ? true
        : activeTab === "Today"
        ? item.tab === "Today"
        : activeTab === "Tomorrow"
        ? item.tab === "Tomorrow"
        : activeTab === "Upcoming"
        ? item.tab === "Today" || item.tab === "Tomorrow" || item.tab === "Upcoming"
        : item.tab === activeTab;
    const matchesSearch =
      item.customer?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.phone?.includes(searchQuery);
    return matchesTab && matchesSearch;
  });

  // Status Badge Helper
  const getStatusBadge = (status) => {
    switch (status) {
      case "Confirmed":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "Pending":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "Arrived":
        return "bg-teal-50 text-teal-700 border-teal-200";
      case "Seated":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "Completed":
        return "bg-slate-100 text-slate-700 border-slate-300";
      case "Cancelled":
        return "bg-rose-50 text-rose-700 border-rose-200";
      case "No-show":
        return "bg-gray-100 text-gray-600 border-gray-300";
      default:
        return "bg-gray-50 text-gray-700 border-gray-200";
    }
  };

  return (
    <div className="flex h-screen bg-[#F8FAFC] font-sans overflow-hidden">
      {/* ================= LEFT SIDEBAR (Dark Navy) ================= */}
      <RestaurantSidebar activeKey="reservations" />

      {/* ================= MAIN CONTENT AREA ================= */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header (Matching Image 1) */}
        <header className="bg-white border-b border-gray-200/80 px-8 py-5 shadow-xs">
          <div className="flex justify-between items-start">
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
                  Reservations
                </h1>
                {restaurantName && (
                  <span className="text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-3 py-1 rounded-xl">
                    🏨 {restaurantName}
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Manage all restaurant reservations
              </p>
            </div>
            <button className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg text-lg">
              ⋮
            </button>
          </div>

          {/* Filters Row: Tabs, Date, Search (Matching Image 1) */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mt-6">
            {/* Tabs: All, Today, Tomorrow, Upcoming */}
            <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-xl">
              {["All", "Today", "Tomorrow", "Upcoming"].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                    activeTab === tab
                      ? "bg-blue-600 text-white shadow-xs"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  {tab === "All" ? "All Bookings" : tab}
                </button>
              ))}
            </div>

            {/* Date Picker, Refresh & Search Input */}
            <div className="flex flex-wrap items-center gap-3">
              {/* Refresh Button */}
              <button
                onClick={() => loadReservations(restaurantId)}
                className="flex items-center gap-1.5 px-3 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-xl text-xs font-bold transition cursor-pointer shadow-2xs"
                title="Refresh Live Reservations"
              >
                <span className={loading ? "animate-spin" : ""}>🔄</span>
                <span>Refresh / रिफ्रेश करा</span>
              </button>

              {/* Date Selector */}
              <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-50 border border-gray-300 rounded-xl text-xs text-gray-700 font-medium">
                <span>📅</span>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="bg-transparent outline-none cursor-pointer text-xs font-medium text-gray-700"
                />
              </div>

              {/* Search Bar */}
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">
                  🔍
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, phone, id..."
                  className="pl-8 pr-4 py-2 text-xs border border-gray-300 rounded-xl bg-gray-50/60 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none w-48 md:w-56 transition"
                />
              </div>
            </div>
          </div>
        </header>

        {/* ================= RESERVATIONS TABLE ================= */}
        <main className="flex-1 overflow-y-auto p-8">
          <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50/70 text-gray-500 font-semibold uppercase text-[11px] tracking-wider">
                    <th className="py-4 px-6">ID / Customer</th>
                    <th className="py-4 px-6">Date & Time</th>
                    <th className="py-4 px-6">Guests</th>
                    <th className="py-4 px-6">Table & Section</th>
                    <th className="py-4 px-6">Status</th>
                    <th className="py-4 px-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredReservations.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="text-center py-12 text-gray-400">
                        {loading ? "Loading live reservations..." : "No reservations found."}
                      </td>
                    </tr>
                  ) : (
                    filteredReservations.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50/80 transition"
                      >
                        {/* ID / Customer */}
                        <td className="py-4 px-6">
                          <p className="font-mono font-bold text-gray-900 text-xs">
                            {item.id}
                          </p>
                          <p className="text-gray-900 font-semibold text-xs mt-0.5">
                            {item.customer}
                          </p>
                          {item.phone && (
                            <p className="text-gray-400 text-[11px]">
                              📞 {item.phone}
                            </p>
                          )}
                        </td>

                        {/* Date & Time */}
                        <td className="py-4 px-6">
                          <p className="font-semibold text-gray-800">{item.time}</p>
                          <p className="text-[11px] text-gray-400">{item.date}</p>
                        </td>

                        {/* Guests */}
                        <td className="py-4 px-6 font-semibold text-gray-800">
                          {item.guests} Pax
                        </td>

                        {/* Table & Section */}
                        <td className="py-4 px-6">
                          <p className="font-bold text-gray-900">{item.table}</p>
                          {item.room && (
                            <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium">
                              {item.room}
                            </span>
                          )}
                        </td>

                        {/* Status */}
                        <td className="py-4 px-6">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full font-semibold text-[11px] border ${getStatusBadge(
                              item.status
                            )}`}
                          >
                            {item.status}
                          </span>
                        </td>

                        {/* Action - View */}
                        <td className="py-4 px-6 text-right">
                          <button
                            onClick={() => setSelectedReservation(item)}
                            className="px-3.5 py-1.5 text-xs font-semibold text-blue-600 bg-blue-50/60 hover:bg-blue-100 border border-blue-200 rounded-lg transition cursor-pointer"
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>

      {/* ================= MODAL / DRAWER: RESERVATION DETAILS (Image 2) ================= */}
      {selectedReservation && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-3xl shadow-2xl p-7 max-w-lg w-full border border-gray-100">
            {/* Header: Back Arrow & Title */}
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedReservation(null)}
                  className="text-gray-500 hover:text-gray-800 p-1 rounded-lg"
                >
                  ←
                </button>
                <h2 className="text-base font-bold text-gray-900">
                  Reservation Details
                </h2>
              </div>
              <button
                onClick={() => setSelectedReservation(null)}
                className="text-gray-400 hover:text-gray-600 text-sm font-bold"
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
                onClick={() => alert("Edit reservation details")}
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

            {/* Smart Action Buttons based on Current Status */}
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
                    हे बुकिंग कालचे किंवा आधीच्या तारखेचे ({selectedReservation.date}) असल्यामुळे सिस्टिमने बंद (Disabled) केले आहे. यामधील ॲक्शन्स आता बदलता येणार नाहीत.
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

      {/* Double-Seating & Early Seating Warning Modal */}
      <SeatingConflictModal
        isOpen={!!conflictModal}
        modalData={conflictModal}
        onClose={() => setConflictModal(null)}
      />
    </div>
  );
}

export default Reservations;
