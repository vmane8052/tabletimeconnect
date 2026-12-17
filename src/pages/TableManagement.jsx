import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import RestaurantSidebar from "../components/RestaurantSidebar";
import { findCandidateReservationToSeat } from "../utils/tableReservationLogic";
import {
  getAllRestaurants,
  resolveUserRestaurant,
  getRooms,
  addRoom,
  deleteRoom,
  getTables,
  addTable,
  updateTableStatus,
  deleteTable,
  updateWalkInStatus,
  updateReservationStatus,
  getReservations,
} from "../service/Api";

function TableManagement() {
  const navigate = useNavigate();

  // Current Logged In User & Restaurant State
  const [restaurantId, setRestaurantId] = useState(() => localStorage.getItem("ttc_active_resto_id") || "default");
  const [restaurantName, setRestaurantName] = useState(() => localStorage.getItem("ttc_active_resto_name") || "");
  const [, setCurrentUser] = useState(null);

  // Dynamic Rooms & Tables strictly from Database / API
  const [rooms, setRooms] = useState([]);
  const [tables, setTables] = useState([]);
  const [reservations, setReservations] = useState([]);

  // Active Room Filter Tab ("ALL" or room.id)
  const [selectedRoomId, setSelectedRoomId] = useState("ALL");

  // Search & Status Filter
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Fetch rooms & tables from Backend API dynamically
  const loadDataFromApi = async (rId) => {
    if (!rId || rId === "default") return;
    try {
      const [roomsRes, tablesRes, resRes] = await Promise.allSettled([
        getRooms(rId),
        getTables(rId),
        getReservations(rId),
      ]);

      if (resRes.status === "fulfilled") {
        const rawRes = resRes.value?.data?.data || resRes.value?.data?.reservations || resRes.value?.data || [];
        setReservations(Array.isArray(rawRes) ? rawRes : []);
      }

      if (roomsRes.status === "fulfilled") {
        const rawRooms = roomsRes.value?.data?.data || roomsRes.value?.data?.rooms || roomsRes.value?.data;
        if (Array.isArray(rawRooms) && rawRooms.length > 0) {
          const formattedRooms = rawRooms.map((r) => ({
            id: r.id,
            restaurant_id: r.restaurant_id,
            name: r.name,
            floor: r.floor || "Ground Floor",
            icon: r.icon || "🏛️",
          }));
          setRooms(formattedRooms);
        } else {
          setRooms([]);
        }
      } else {
        setRooms([]);
      }

      if (tablesRes.status === "fulfilled") {
        const rawTables = tablesRes.value?.data?.data || tablesRes.value?.data?.tables || tablesRes.value?.data;
        if (Array.isArray(rawTables) && rawTables.length > 0) {
          const formattedTables = rawTables.map((t) => ({
            id: t.id,
            restaurant_id: t.restaurant_id,
            tableNumber: t.table_number || t.tableNumber,
            table_number: t.table_number || t.tableNumber,
            capacity: Number(t.capacity),
            roomId: t.room_id || t.roomId,
            room_id: t.room_id || t.roomId,
            roomName: t.roomName || t.room_name || "Main Hall",
            roomIcon: t.roomIcon || t.room_icon || "🏛️",
            status: t.status || "AVAILABLE",
            info: t.info || "No current booking",
          }));
          setTables(formattedTables);
        } else {
          setTables([]);
        }
      } else {
        setTables([]);
      }
    } catch (err) {
      console.error("Error loading live rooms and tables:", err);
      setRooms([]);
      setTables([]);
    }
  };

  // Authentication check & Valid Restaurant ID Resolution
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
      setCurrentUser(parsed);

      const resolveRestaurant = async () => {
        try {
          const res = await getAllRestaurants();
          const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
          const resolved = resolveUserRestaurant(parsed, list);
          const rId = resolved?.id || "9";
          const rName = resolved?.name || "vikas resto";

          setRestaurantName(rName);
          localStorage.setItem("ttc_active_resto_name", rName);
          setRestaurantId(String(rId));
          localStorage.setItem("ttc_active_resto_id", String(rId));
          loadDataFromApi(String(rId));
        } catch (e) {
          console.error("Could not fetch restaurants list:", e);
          setRestaurantId("9");
          loadDataFromApi("9");
        }
      };

      resolveRestaurant();
    } catch {
      navigate("/login", { replace: true });
    }
  }, [navigate]);

  // Quick 1-click Auto Create "Main Hall" room for new restaurants
  const handleQuickCreateMainHall = async () => {
    if (!restaurantId || restaurantId === "default") return;
    try {
      const res = await addRoom({
        restaurant_id: Number(restaurantId),
        name: "Main Hall",
        floor: "Ground Floor",
        icon: "🏛️",
      });
      const newRoomObj = res.data?.room || res.data?.data || {
        id: Date.now(),
        restaurant_id: Number(restaurantId),
        name: "Main Hall",
        floor: "Ground Floor",
        icon: "🏛️",
      };
      setRooms([newRoomObj]);
      setSelectedRoomId("ALL");
      alert("✅ 'Main Hall' खोली यशस्वीरित्या तयार केली! आता तुम्ही टेबल जोडू शकता.");
    } catch (err) {
      console.error("Failed to auto-create room:", err);
      alert("रूम तयार करताना त्रुटी आली. कृपया पुन्हा प्रयत्न करा.");
    }
  };

  // Update rooms state
  const saveRooms = (newRooms) => {
    setRooms(newRooms);
  };

  // Update tables state
  const saveTables = (newTables) => {
    setTables(newTables);
  };

  // Modals state
  const [showAddRoomModal, setShowAddRoomModal] = useState(false);
  const [showAddTableModal, setShowAddTableModal] = useState(false);
  const [selectedTable, setSelectedTable] = useState(null);

  // New Room Form state
  const [newRoom, setNewRoom] = useState({
    name: "",
    floor: "Ground Floor",
    icon: "🏛️",
  });

  // New Table Form state
  const [newTable, setNewTable] = useState({
    tableNumber: "",
    capacity: 4,
    roomId: rooms[0]?.id || "",
    status: "AVAILABLE",
    info: "No current booking",
  });

  // Handle Add Room Submit
  const handleAddRoom = async (e) => {
    e.preventDefault();
    if (!newRoom.name.trim()) {
      alert("कृपया रूम / हॉलचे नाव प्रविष्ट करा (Please enter Room name)");
      return;
    }

    try {
      // 1. Call Backend API
      const res = await addRoom({
        restaurant_id: Number(restaurantId),
        name: newRoom.name.trim(),
        floor: newRoom.floor,
        icon: newRoom.icon || "🏛️",
        description: "",
      });

      const serverRoom = res.data?.room || res.data?.data || res.data;
      const realRoomId = serverRoom?.id;

      if (!realRoomId) {
        throw new Error(res.data?.message || "Room creation returned no ID from server");
      }

      const createdRoom = {
        id: realRoomId,
        restaurant_id: Number(restaurantId),
        name: newRoom.name.trim(),
        floor: newRoom.floor,
        icon: newRoom.icon || "🏛️",
      };

      const updated = [...rooms, createdRoom];
      saveRooms(updated);
      setNewRoom({ name: "", floor: "Ground Floor", icon: "🏛️" });
      setShowAddRoomModal(false);
      setSelectedRoomId(createdRoom.id);
      alert("खोली यशस्वीरित्या डेटाबेसमध्ये जोडली गेली! (Room added to database!)");
    } catch (err) {
      console.error("Add Room Error:", err);
      const errMsg =
        err.response?.data?.message || err.message || "Failed to save room to database.";
      alert("डेटाबेस त्रुटी (Database Error): " + errMsg);
    }
  };

  // Handle Add Table Submit
  const handleAddTable = async (e) => {
    e.preventDefault();
    if (!newTable.tableNumber.trim()) {
      alert("कृपया टेबल नंबर प्रविष्ट करा (Please enter table number)");
      return;
    }

    const assignedRoom =
      rooms.find((r) => String(r.id) === String(newTable.roomId)) || rooms[0];

    try {
      // 1. Call Backend API
      const res = await addTable({
        restaurant_id: Number(restaurantId),
        room_id: Number(assignedRoom?.id),
        table_number: newTable.tableNumber.trim(),
        capacity: Number(newTable.capacity),
        status: newTable.status,
        info:
          newTable.status === "AVAILABLE"
            ? "No current booking"
            : newTable.status === "CLEANING"
            ? "Being cleaned"
            : newTable.status === "OUT_OF_SERVICE"
            ? "Maintenance"
            : "Active Session",
      });

      const serverTable = res.data?.table || res.data?.data || res.data;
      const realTableId = serverTable?.id;

      if (!realTableId) {
        throw new Error(res.data?.message || "Table creation returned no ID from server");
      }

      const createdTable = {
        id: realTableId,
        restaurant_id: Number(restaurantId),
        tableNumber: newTable.tableNumber.trim(),
        table_number: newTable.tableNumber.trim(),
        capacity: Number(newTable.capacity),
        roomId: assignedRoom?.id,
        room_id: assignedRoom?.id,
        roomName: assignedRoom?.name || "Main Dining Hall",
        roomIcon: assignedRoom?.icon || "🏛️",
        status: newTable.status,
        info:
          newTable.status === "AVAILABLE"
            ? "No current booking"
            : newTable.status === "CLEANING"
            ? "Being cleaned"
            : newTable.status === "OUT_OF_SERVICE"
            ? "Maintenance"
            : "Active Session",
      };

      const updated = [...tables, createdTable];
      saveTables(updated);
      setShowAddTableModal(false);
      setNewTable({
        tableNumber: "",
        capacity: 4,
        roomId: rooms[0]?.id || "",
        status: "AVAILABLE",
        info: "No current booking",
      });
      alert("टेबल यशस्वीरित्या डेटाबेसमध्ये जोडला गेला! (Table added to database!)");
    } catch (err) {
      console.error("Add Table Error:", err);
      const errMsg =
        err.response?.data?.message || err.message || "Failed to save table to database.";
      alert("डेटाबेस त्रुटी (Database Error): " + errMsg);
    }
  };

  // Quick Change Table Status
  const handleStatusChange = async (newStatus) => {
    if (!selectedTable) return;

    let candidateRes = null;
    if (newStatus === "OCCUPIED") {
      candidateRes = findCandidateReservationToSeat(reservations, selectedTable);
    }

    const newInfo =
      newStatus === "AVAILABLE"
        ? "No current booking"
        : newStatus === "CLEANING"
        ? "Being cleaned"
        : newStatus === "OUT_OF_SERVICE"
        ? "Maintenance"
        : candidateRes
        ? `${candidateRes.customer || candidateRes.guest_name || "Guest"} (${candidateRes.guests || 2} guests)`
        : selectedTable.info === "No current booking"
        ? "Occupied / In Use"
        : selectedTable.info;

    try {
      await updateTableStatus(selectedTable.id, newStatus, newInfo);
    } catch (err) {
      console.log("Status updated locally:", err);
    }

    // If candidate found when marking OCCUPIED, also mark that reservation as Seated
    if (candidateRes && newStatus === "OCCUPIED") {
      const rawNum = candidateRes.rawId || String(candidateRes.id).replace(/\D/g, "");
      const refKey = candidateRes.bookingRef || candidateRes.booking_ref || candidateRes.id;
      localStorage.setItem(`ttc_res_status_${refKey}`, "Seated");
      if (rawNum) localStorage.setItem(`ttc_res_status_${rawNum}`, "Seated");

      updateReservationStatus({
        id: rawNum ? Number(rawNum) : candidateRes.id,
        booking_ref: refKey,
        status: "Confirmed",
      }).catch(() => {});

      setReservations((prev) =>
        prev.map((r) =>
          String(r.id) === String(candidateRes.id) || (rawNum && String(r.rawId) === String(rawNum))
            ? { ...r, status: "Seated" }
            : r
        )
      );
    }

    const updated = tables.map((t) =>
      t.id === selectedTable.id
        ? {
            ...t,
            status: newStatus,
            info: newInfo,
          }
        : t
    );
    saveTables(updated);
    setSelectedTable((prev) => (prev ? { ...prev, status: newStatus, info: newInfo } : null));

    // ========================================================
    // 🔄 AUTO-SYNC WITH WALK-INS & RESERVATIONS
    // जर टेबल 'AVAILABLE', 'CLEANING' किंवा 'OUT_OF_SERVICE' केले,
    // तर या टेबलवर आधी बसलेल्या (SEATED) वॉक-इन किंवा आरक्षणाचा स्टेटस
    // आपोआप 'COMPLETED' (जेवण पूर्ण / टेबल रिकामे) झाला पाहिजे!
    // ========================================================
    if (newStatus === "AVAILABLE" || newStatus === "CLEANING" || newStatus === "OUT_OF_SERVICE") {
      const tableIdStr = String(selectedTable.id);
      const tableNumStr = String(selectedTable.table_number || selectedTable.tableNumber || "").toLowerCase().trim();

      // 1. Walk-ins Sync (वॉक-इन स्टेटस अपडेट)
      try {
        const walkInKey = `ttc_walkins_${restaurantId}`;
        const storedWalkIns = JSON.parse(localStorage.getItem(walkInKey) || "[]");
        let walkInChanged = false;

        const updatedWalkIns = storedWalkIns.map((w) => {
          const matchId = w.tableId && String(w.tableId) === tableIdStr;
          const matchNum =
            w.tableNumber &&
            String(w.tableNumber).toLowerCase().trim() === tableNumStr;

          if ((matchId || matchNum) && w.status === "SEATED") {
            walkInChanged = true;
            const rawId = w.rawId || String(w.id).replace(/\D/g, "");
            if (rawId) {
              updateWalkInStatus(Number(rawId), "COMPLETED", selectedTable.id).catch(() => {});
            }
            return { ...w, status: "COMPLETED" };
          }
          return w;
        });

        if (walkInChanged) {
          localStorage.setItem(walkInKey, JSON.stringify(updatedWalkIns));
        }
      } catch (e) {
        console.warn("Walk-in auto-sync error:", e);
      }

      // 2. Reservations Sync (आरक्षण स्टेटस अपडेट - Arrived किंवा Seated असलेले आरक्षण Completed करणे)
      try {
        const resKey = `ttc_reservations_${restaurantId}`;
        const storedRes = JSON.parse(localStorage.getItem(resKey) || "[]");
        let resChanged = false;

        const updatedRes = storedRes.map((r) => {
          const matchId = r.tableId && String(r.tableId) === tableIdStr;
          const matchNum =
            (r.table || r.table_number) &&
            String(r.table || r.table_number).toLowerCase().trim() === tableNumStr;
          const isSeatedOrArrived =
            r.status === "Seated" || r.status === "Arrived" || r.status === "OCCUPIED" ||
            localStorage.getItem(`ttc_res_status_${r.bookingRef || r.booking_ref || r.id}`) === "Arrived" ||
            localStorage.getItem(`ttc_res_status_${r.bookingRef || r.booking_ref || r.id}`) === "Seated";

          if ((matchId || matchNum) && isSeatedOrArrived) {
            resChanged = true;
            const rawNum = String(r.id || "").replace(/\D/g, "");
            const refKey = r.bookingRef || r.booking_ref || r.id;
            localStorage.setItem(`ttc_res_status_${refKey}`, "Completed");
            if (rawNum) {
              localStorage.setItem(`ttc_res_status_${rawNum}`, "Completed");
            }
            updateReservationStatus({
              id: rawNum ? Number(rawNum) : r.id,
              booking_ref: refKey,
              status: "Completed",
            }).catch(() => {});
            return { ...r, status: "Completed" };
          }
          return r;
        });

        if (resChanged) {
          localStorage.setItem(resKey, JSON.stringify(updatedRes));
        }

        // Also sync live backend reservations for this table
        getReservations(restaurantId)
          .then((apiRes) => {
            const list = Array.isArray(apiRes?.data?.data)
              ? apiRes.data.data
              : Array.isArray(apiRes?.data)
              ? apiRes.data
              : [];
            list.forEach((r) => {
              const rTableNum = String(r.table_number || r.table || "").toLowerCase().trim();
              const rTableId = String(r.table_id || "");
              const isMatch = rTableId === tableIdStr || rTableNum === tableNumStr;

              const localSt =
                localStorage.getItem(`ttc_res_status_${r.booking_ref || r.id}`) || r.status;
              const shouldComplete =
                isMatch &&
                (localSt === "Arrived" ||
                  localSt === "Seated" ||
                  r.status === "Seated" ||
                  r.status === "Arrived");

              if (shouldComplete) {
                const refKey = r.booking_ref || String(r.id);
                localStorage.setItem(`ttc_res_status_${refKey}`, "Completed");
                localStorage.setItem(`ttc_res_status_${r.id}`, "Completed");
                updateReservationStatus({
                  id: r.id,
                  booking_ref: r.booking_ref,
                  status: "Completed",
                }).catch(() => {});
              }
            });
          })
          .catch((e) => console.warn("Live reservations sync error:", e));
      } catch (e) {
        console.warn("Reservation auto-sync error:", e);
      }
    }
  };

  // Delete Table
  const handleDeleteTable = async (id) => {
    if (window.confirm("Are you sure you want to delete this table?")) {
      try {
        await deleteTable(id);
      } catch (err) {
        console.log("Table deleted locally:", err);
      }
      const updated = tables.filter((t) => t.id !== id);
      saveTables(updated);
      setSelectedTable(null);
    }
  };

  // Delete Room
  const handleDeleteRoom = async (roomId) => {
    const targetRoom = rooms.find((r) => String(r.id) === String(roomId));
    if (!targetRoom) return;

    const count = tables.filter((t) => String(t.roomId) === String(roomId)).length;
    const confirmMsg =
      count > 0
        ? `या खोलीमध्ये (${targetRoom.name}) ${count} टेबल्स आहेत. खोली डिलीट केल्यास हे सर्व टेबल्सही डिलीट होतील. खात्री आहे का?`
        : `Are you sure you want to delete room "${targetRoom.name}"?`;

    if (window.confirm(confirmMsg)) {
      try {
        await deleteRoom(roomId);
      } catch (err) {
        console.log("Room deleted locally:", err);
      }

      const updatedRooms = rooms.filter((r) => String(r.id) !== String(roomId));
      saveRooms(updatedRooms);

      // Also remove tables of this room
      const updatedTables = tables.filter((t) => String(t.roomId) !== String(roomId));
      saveTables(updatedTables);

      setSelectedRoomId("ALL");
    }
  };

  // Filter tables by search, status, and room
  const filteredTables = tables.filter((table) => {
    const tNum = String(table.tableNumber || table.table_number || table.id || "");
    const matchesSearch =
      !searchQuery || tNum.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus =
      statusFilter === "ALL" || table.status === statusFilter;
    const matchesRoom =
      selectedRoomId === "ALL" ||
      String(table.roomId || table.room_id || "") === String(selectedRoomId);
    return matchesSearch && matchesStatus && matchesRoom;
  });

  // Status Badge Styling matching reference image
  const getStatusBadge = (status) => {
    switch (status) {
      case "AVAILABLE":
        return {
          label: "Available",
          dotColor: "bg-emerald-500",
          badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
        };
      case "OCCUPIED":
        return {
          label: "Occupied",
          dotColor: "bg-rose-500",
          badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
        };
      case "RESERVED":
        return {
          label: "Reserved",
          dotColor: "bg-blue-500",
          badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
        };
      case "CLEANING":
        return {
          label: "Cleaning",
          dotColor: "bg-amber-500",
          badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
        };
      case "OUT_OF_SERVICE":
        return {
          label: "Out of Service",
          dotColor: "bg-slate-400",
          badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
        };
      default:
        return {
          label: status,
          dotColor: "bg-gray-400",
          badgeClass: "bg-gray-50 text-gray-700 border-gray-200",
        };
    }
  };

  // Top Summary Metrics
  const totalTablesCount = tables.length;
  const availableCount = tables.filter((t) => t.status === "AVAILABLE").length;
  const occupiedCount = tables.filter((t) => t.status === "OCCUPIED").length;
  const reservedCount = tables.filter((t) => t.status === "RESERVED").length;

  return (
    <div className="flex h-screen bg-[#F8FAFC] font-sans overflow-hidden">
      {/* ================= LEFT SIDEBAR (Dark Navy) ================= */}
      <RestaurantSidebar activeKey="tables" />

      {/* ================= MAIN CONTENT AREA ================= */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header / Table Management Title & Controls */}
        <header className="bg-white border-b border-gray-200/80 px-8 py-4 shadow-2xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
                  Table Management
                </h1>
                <span className="text-xs bg-blue-50 text-blue-700 font-bold px-2.5 py-0.5 rounded-full border border-blue-200">
                  {totalTablesCount} Tables
                </span>
                {restaurantName && (
                  <span className="text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-full ml-1">
                    🏨 {restaurantName}
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                खोल्यानुसार टेबल व्यवस्थापन करा (View & manage all restaurant rooms and tables)
              </p>
            </div>

            {/* Action Buttons & Filters */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Search Bar */}
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">
                  🔍
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search table number..."
                  className="pl-8 pr-4 py-2 text-xs border border-gray-300 rounded-xl bg-gray-50/60 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none w-44 md:w-52 transition"
                />
              </div>

              {/* Status Filter Dropdown */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="py-2 px-3 text-xs border border-gray-300 rounded-xl bg-gray-50/60 focus:bg-white text-gray-700 font-medium outline-none cursor-pointer transition"
              >
                <option value="ALL">All Status</option>
                <option value="AVAILABLE">🟢 Available ({availableCount})</option>
                <option value="OCCUPIED">🔴 Occupied ({occupiedCount})</option>
                <option value="RESERVED">🔵 Reserved ({reservedCount})</option>
                <option value="CLEANING">🟠 Cleaning</option>
                <option value="OUT_OF_SERVICE">⚫ Out of Service</option>
              </select>

              {/* ➕ Add Room Button */}
              <button
                onClick={() => setShowAddRoomModal(true)}
                className="flex items-center gap-1.5 py-2 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-xl border border-slate-300 shadow-2xs transition cursor-pointer"
              >
                <span>➕</span>
                <span>Add Room / खोली</span>
              </button>

              {/* ➕ Add Table Button */}
              <button
                onClick={() => {
                  setNewTable((prev) => ({
                    ...prev,
                    roomId: selectedRoomId !== "ALL" ? selectedRoomId : rooms[0]?.id || "",
                  }));
                  setShowAddTableModal(true);
                }}
                className="flex items-center gap-1.5 py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-sm transition cursor-pointer"
              >
                <span>🪑</span>
                <span>Add Table</span>
              </button>
            </div>
          </div>

          {/* ================= ROOM SELECTOR TABS (खोल्यांच्या टॅब्स) ================= */}
          <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between overflow-x-auto no-scrollbar gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mr-1 flex items-center gap-1">
                <span>🚪</span> Rooms:
              </span>

              {/* All Rooms Tab */}
              <button
                onClick={() => setSelectedRoomId("ALL")}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  selectedRoomId === "ALL"
                    ? "bg-slate-900 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                <span>🌐</span>
                <span>All Rooms</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  selectedRoomId === "ALL" ? "bg-slate-800 text-slate-300" : "bg-slate-200 text-slate-700"
                }`}>
                  {tables.length}
                </span>
              </button>

              {/* Individual Room Tabs */}
              {rooms.map((room) => {
                const roomTablesCount = tables.filter((t) => String(t.roomId || t.room_id) === String(room.id)).length;
                const isSelected = String(selectedRoomId) === String(room.id);
                return (
                  <button
                    key={room.id}
                    onClick={() => setSelectedRoomId(room.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                      isSelected
                        ? "bg-blue-600 text-white shadow-xs shadow-blue-500/30"
                        : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200/90"
                    }`}
                  >
                    <span>{room.icon}</span>
                    <span>{room.name}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                        isSelected
                          ? "bg-blue-700 text-blue-100"
                          : "bg-slate-100 text-slate-600 font-bold"
                      }`}
                    >
                      {roomTablesCount}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Room Actions / Delete Selected Room */}
            <div className="flex items-center gap-2 text-xs text-gray-500 whitespace-nowrap">
              {selectedRoomId !== "ALL" && (
                <button
                  onClick={() => handleDeleteRoom(selectedRoomId)}
                  title="ही खोली डिलीट करा"
                  className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg text-xs font-semibold border border-rose-200 transition flex items-center gap-1 cursor-pointer"
                >
                  <span>🗑️</span>
                  <span>Delete This Room</span>
                </button>
              )}
              <span className="hidden lg:inline">{rooms.length} Rooms</span>
            </div>
          </div>
        </header>

        {/* ================= TABLE CARDS GRID (Exact Image Grade Styling) ================= */}
        <main className="flex-1 overflow-y-auto p-8">
          {rooms.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-blue-200 max-w-lg mx-auto shadow-xs">
              <span className="text-5xl block mb-3">🏛️</span>
              <p className="text-base font-bold text-gray-800">
                कोणतीही खोली (Room) सापडली नाही
              </p>
              <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
                {restaurantName ? `"${restaurantName}" या रेस्टॉरंटसाठी ` : "या रेस्टॉरंटसाठी "}
                टेबल जोडण्यापूर्वी किमान एक रूम (उदा. Main Hall, AC Lounge) असणे आवश्यक आहे.
              </p>
              <div className="mt-5 flex justify-center gap-3">
                <button
                  onClick={handleQuickCreateMainHall}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer flex items-center gap-1.5"
                >
                  <span>🏛️</span>
                  <span>Auto-Create "Main Hall" Room</span>
                </button>
                <button
                  onClick={() => setShowAddRoomModal(true)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition cursor-pointer"
                >
                  ➕ Custom Room तयार करा
                </button>
              </div>
            </div>
          ) : filteredTables.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-gray-300 max-w-lg mx-auto">
              <span className="text-5xl block mb-3">🪑</span>
              <p className="text-base font-bold text-gray-800">
                या रूममध्ये कोणतेही टेबल सापडले नाही
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {selectedRoomId !== "ALL"
                  ? `निवडलेल्या रूममध्ये टेबल जोडण्यासाठी खालील बटणावर क्लिक करा.`
                  : `सध्या कोणतेही टेबल कॉन्फिगर केलेले नाही.`}
              </p>
              <div className="mt-4 flex justify-center gap-3">
                <button
                  onClick={() => {
                    setNewTable((prev) => ({
                      ...prev,
                      roomId: selectedRoomId !== "ALL" ? selectedRoomId : rooms[0]?.id || "",
                    }));
                    setShowAddTableModal(true);
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
                >
                  ➕ Add Table to this Room
                </button>
                {(searchQuery || statusFilter !== "ALL" || selectedRoomId !== "ALL") && (
                  <button
                    onClick={() => {
                      setSearchQuery("");
                      setStatusFilter("ALL");
                      setSelectedRoomId("ALL");
                    }}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredTables.map((table) => {
                const badge = getStatusBadge(table.status);
                const assignedRoom = rooms.find((r) => String(r.id) === String(table.roomId || table.room_id));

                return (
                  <div
                    key={table.id}
                    className="bg-white rounded-2xl border border-gray-200/90 p-6 shadow-xs hover:shadow-lg transition-all duration-200 flex flex-col justify-between group"
                  >
                    <div>
                      {/* Top Row: Table Name & Capacity */}
                      <div className="flex justify-between items-start">
                        <div>
                          <h2 className="text-lg font-bold text-gray-900 leading-tight">
                            {table.tableNumber}
                          </h2>
                          <p className="text-xs text-gray-500 mt-1 font-medium">
                            Capacity: {table.capacity}
                          </p>
                        </div>

                        {/* Room Badge with Icon */}
                        <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200 flex items-center gap-1.5">
                          <span>{assignedRoom?.icon || "🏛️"}</span>
                          <span>{assignedRoom?.name || table.roomName || "Main Hall"}</span>
                        </span>
                      </div>

                      {/* Status Badge (Matching Reference Mockup Exactly) */}
                      <div className="mt-5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${badge.badgeClass}`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${badge.dotColor}`}
                          ></span>
                          {badge.label}
                        </span>
                      </div>

                      {/* Current Booking / Status Note */}
                      <p className="text-xs text-gray-500 mt-3 font-medium min-h-[1.5rem] flex items-center">
                        {table.info}
                      </p>
                    </div>

                    {/* Bottom Action: View Details */}
                    <div className="mt-6 pt-4 border-t border-gray-100 flex items-center gap-2">
                      <button
                        onClick={() => setSelectedTable(table)}
                        className="flex-1 py-2.5 bg-slate-50 hover:bg-blue-50 hover:text-blue-600 border border-slate-200 hover:border-blue-200 text-slate-700 text-xs font-bold rounded-xl transition duration-150 cursor-pointer text-center"
                      >
                        View Details
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {/* ================= MODAL 1: ADD NEW ROOM / SECTION (खोली जोडणे) ================= */}
      {showAddRoomModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-md w-full border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <span className="text-xl">🚪</span>
                <div>
                  <h2 className="text-base font-bold text-gray-900">
                    Add New Room / खोली जोडा
                  </h2>
                  <p className="text-[11px] text-gray-500">
                    उदा. AC हॉल, फॅमिली सेक्शन, रूफटॉप गच्ची, VIP केबिन
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowAddRoomModal(false)}
                className="text-gray-400 hover:text-gray-600 text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddRoom} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Room / Section Name *
                </label>
                <input
                  type="text"
                  value={newRoom.name}
                  onChange={(e) =>
                    setNewRoom({ ...newRoom, name: e.target.value })
                  }
                  placeholder="उदा. AC Family Hall, Rooftop Garden, VIP Cabin"
                  className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Floor / Location
                  </label>
                  <select
                    value={newRoom.floor}
                    onChange={(e) =>
                      setNewRoom({ ...newRoom, floor: e.target.value })
                    }
                    className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="Ground Floor">Ground Floor</option>
                    <option value="1st Floor">1st Floor</option>
                    <option value="2nd Floor">2nd Floor</option>
                    <option value="3rd Floor">3rd Floor</option>
                    <option value="Rooftop">Rooftop</option>
                    <option value="Outdoor">Outdoor / Garden</option>
                    <option value="Basement">Basement</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Choose Icon
                  </label>
                  <select
                    value={newRoom.icon}
                    onChange={(e) =>
                      setNewRoom({ ...newRoom, icon: e.target.value })
                    }
                    className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="🏛️">🏛️ Dining Hall</option>
                    <option value="❄️">❄️ AC Room</option>
                    <option value="🌿">🌿 Rooftop / Terrace</option>
                    <option value="🍷">🍷 VIP / Bar</option>
                    <option value="🌳">🌳 Garden / Lawn</option>
                    <option value="☕">☕ Cafe / Lounge</option>
                    <option value="🎪">🎪 Party / Banquet</option>
                    <option value="⭐">⭐ Premium</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 flex gap-3">
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
                >
                  Save Room (खोली सेव्ह करा)
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddRoomModal(false)}
                  className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL 2: ADD NEW TABLE (टेबल जोडणे + रूम निवडणे) ================= */}
      {showAddTableModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-md w-full border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <span className="text-xl">🪑</span>
                <div>
                  <h2 className="text-base font-bold text-gray-900">
                    Add New Table
                  </h2>
                  <p className="text-[11px] text-gray-500">
                    नवीन टेबल जोडा आणि त्याची खोली निवडा
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowAddTableModal(false)}
                className="text-gray-400 hover:text-gray-600 text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddTable} className="mt-4 space-y-4">
              {/* Table Number */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Table Number / Name *
                </label>
                <input
                  type="text"
                  value={newTable.tableNumber}
                  onChange={(e) =>
                    setNewTable({ ...newTable, tableNumber: e.target.value })
                  }
                  placeholder="उदा. Table 7 किंवा T-12 किंवा AC-1"
                  className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                  required
                />
              </div>

              {/* Room Selection Dropdown (खोली निवडणे) */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-xs font-semibold text-gray-700">
                    Select Room / खोली निवडा *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddTableModal(false);
                      setShowAddRoomModal(true);
                    }}
                    className="text-[11px] text-blue-600 font-semibold hover:underline"
                  >
                    + नवीन खोली जोडा
                  </button>
                </div>
                <select
                  value={newTable.roomId}
                  onChange={(e) =>
                    setNewTable({ ...newTable, roomId: e.target.value })
                  }
                  className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-white font-medium"
                  required
                >
                  {rooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.icon} {room.name} ({room.floor})
                    </option>
                  ))}
                </select>
              </div>

              {/* Capacity & Initial Status */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Capacity (Seats) *
                  </label>
                  <select
                    value={newTable.capacity}
                    onChange={(e) =>
                      setNewTable({ ...newTable, capacity: Number(e.target.value) })
                    }
                    className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value={2}>2 Guests (2 सीट्स)</option>
                    <option value={4}>4 Guests (4 सीट्स)</option>
                    <option value={6}>6 Guests (6 सीट्स)</option>
                    <option value={8}>8 Guests (8 सीट्स)</option>
                    <option value={10}>10+ Guests (मोठा टेबल)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Initial Status
                  </label>
                  <select
                    value={newTable.status}
                    onChange={(e) =>
                      setNewTable({ ...newTable, status: e.target.value })
                    }
                    className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="AVAILABLE">🟢 Available</option>
                    <option value="OCCUPIED">🔴 Occupied</option>
                    <option value="RESERVED">🔵 Reserved</option>
                    <option value="CLEANING">🟠 Cleaning</option>
                    <option value="OUT_OF_SERVICE">⚫ Out of Service</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 flex gap-3">
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
                >
                  Save Table
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddTableModal(false)}
                  className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL 3: VIEW DETAILS & QUICK STATUS CHANGE ================= */}
      {selectedTable && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div>
                <h2 className="text-base font-bold text-gray-900">
                  {selectedTable.tableNumber} Details
                </h2>
                <p className="text-xs text-gray-500">
                  Capacity: {selectedTable.capacity} Guests | Room:{" "}
                  {rooms.find((r) => r.id === selectedTable.roomId)?.name ||
                    selectedTable.roomName ||
                    "Main Hall"}
                </p>
              </div>
              <button
                onClick={() => setSelectedTable(null)}
                className="text-gray-400 hover:text-gray-600 text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Current Status Box */}
            <div className="my-4 p-3.5 bg-slate-50 rounded-xl border border-slate-100 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-gray-500">Current Status:</span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    getStatusBadge(selectedTable.status).badgeClass
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      getStatusBadge(selectedTable.status).dotColor
                    }`}
                  ></span>
                  {getStatusBadge(selectedTable.status).label}
                </span>
              </div>
              <p className="text-gray-600 mt-2 font-medium italic">
                {selectedTable.info}
              </p>
            </div>

            {/* 1-Click Status Change */}
            <p className="text-xs font-bold text-gray-700 mb-2">
              Update Status (स्टेटस बदला):
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => handleStatusChange("AVAILABLE")}
                className={`py-2 px-3 text-xs font-semibold rounded-xl border transition cursor-pointer text-left flex items-center gap-1.5 ${
                  selectedTable.status === "AVAILABLE"
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                    : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200"
                }`}
              >
                <span>🟢</span>
                <span>Available</span>
              </button>

              <button
                onClick={() => handleStatusChange("OCCUPIED")}
                className={`py-2 px-3 text-xs font-semibold rounded-xl border transition cursor-pointer text-left flex items-center gap-1.5 ${
                  selectedTable.status === "OCCUPIED"
                    ? "bg-rose-600 text-white border-rose-600 shadow-xs"
                    : "bg-rose-50 text-rose-700 hover:bg-rose-100 border-rose-200"
                }`}
              >
                <span>🔴</span>
                <span>Occupied</span>
              </button>

              <button
                onClick={() => handleStatusChange("RESERVED")}
                className={`py-2 px-3 text-xs font-semibold rounded-xl border transition cursor-pointer text-left flex items-center gap-1.5 ${
                  selectedTable.status === "RESERVED"
                    ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                    : "bg-blue-50 text-blue-700 hover:bg-blue-100 border-blue-200"
                }`}
              >
                <span>🔵</span>
                <span>Reserved</span>
              </button>

              <button
                onClick={() => handleStatusChange("CLEANING")}
                className={`py-2 px-3 text-xs font-semibold rounded-xl border transition cursor-pointer text-left flex items-center gap-1.5 ${
                  selectedTable.status === "CLEANING"
                    ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                    : "bg-amber-50 text-amber-700 hover:bg-amber-100 border-amber-200"
                }`}
              >
                <span>🟠</span>
                <span>Cleaning</span>
              </button>
            </div>

            <button
              onClick={() => handleStatusChange("OUT_OF_SERVICE")}
              className={`w-full mt-2 py-2 px-3 text-xs font-semibold rounded-xl border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                selectedTable.status === "OUT_OF_SERVICE"
                  ? "bg-slate-700 text-white border-slate-700"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-300"
              }`}
            >
              <span>⚫</span>
              <span>Mark Out of Service</span>
            </button>

            {/* Delete & Close Actions */}
            <div className="mt-5 pt-3 border-t border-gray-100 flex justify-between items-center">
              <button
                onClick={() => handleDeleteTable(selectedTable.id)}
                className="text-xs font-semibold text-red-600 hover:text-red-700 hover:underline cursor-pointer"
              >
                Delete Table
              </button>
              <button
                onClick={() => setSelectedTable(null)}
                className="py-1.5 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default TableManagement;
