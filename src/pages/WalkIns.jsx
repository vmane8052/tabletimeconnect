import { useState, useEffect, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import RestaurantSidebar from "../components/RestaurantSidebar";
import WaitlistQRModal from "../components/WaitlistQRModal";
import {
  getAllRestaurants,
  resolveUserRestaurant,
  getRooms,
  getTables,
  updateTableStatus,
  getWalkIns,
  addWalkIn,
  updateWalkInStatus,
  updateWalkIn,
  getReservations,
  getWaitlistByRestaurant,
  updateWaitlistStatus,
} from "../service/Api";

function WalkIns() {
  const navigate = useNavigate();
  const location = useLocation();

  // Authentication & Restaurant state
  const [, setCurrentUser] = useState(null);
  const [restaurantId, setRestaurantId] = useState("default");

  // Filter & Search states
  const [activeTab, setActiveTab] = useState("SEATED"); // 'ALL', 'SEATED', 'COMPLETED', 'WAITING'
  const [searchQuery, setSearchQuery] = useState("");

  // Sync tab with navigation state if redirected with specific tab (e.g., waiting list)
  useEffect(() => {
    if (location.state?.tab) {
      setActiveTab(location.state.tab);
    }
  }, [location.state]);

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedWalkIn, setSelectedWalkIn] = useState(null);
  const [editingWalkIn, setEditingWalkIn] = useState(null);
  const [showQRModal, setShowQRModal] = useState(false);
  const [restaurantName, setRestaurantName] = useState("Restaurant");

  // Digital QR Waitlist State (Step 3)
  const [digitalWaitlist, setDigitalWaitlist] = useState([]);
  const [seatingWaitlistItem, setSeatingWaitlistItem] = useState(null);
  const [selectedWaitlistTableId, setSelectedWaitlistTableId] = useState("");

  // Available Rooms and Tables for Live Seating
  const [rooms, setRooms] = useState([]);
  const [tables, setTables] = useState([]);

  // Walk-ins List
  const [walkIns, setWalkIns] = useState([]);

  // Live Reservations List (to detect upcoming reservation conflicts e.g. booked in 10 mins!)
  const [reservations, setReservations] = useState([]);

  // Helper to convert time string (e.g. "14:00", "02:00 PM") to total minutes from midnight
  const parseTimeToMinutes = (timeStr) => {
    if (!timeStr) return null;
    const str = String(timeStr).trim().toUpperCase();
    const isPM = str.includes("PM");
    const isAM = str.includes("AM");
    const clean = str.replace(/[^\d:]/g, "");
    const parts = clean.split(":");
    let hours = parseInt(parts[0], 10) || 0;
    const minutes = parseInt(parts[1], 10) || 0;
    if (isPM && hours < 12) hours += 12;
    if (isAM && hours === 12) hours = 0;
    return hours * 60 + minutes;
  };

  // Helper to detect if a table has an upcoming reservation within buffer window (e.g. next 75 mins)
  const getTableUpcomingBooking = (table, allReservations, bufferMinutes = 75) => {
    if (!table || !allReservations || allReservations.length === 0) {
      return { hasUpcomingBooking: false };
    }

    const now = new Date();
    const todayDateStr = now.toISOString().split("T")[0]; // YYYY-MM-DD
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    const targetTableNum = String(table.table_number || table.tableNumber || table.id).toLowerCase();
    const targetTableId = String(table.id);

    // Look for today's confirmed reservations on this table
    for (const res of allReservations) {
      const resDate = res.reservation_date || res.date;
      if (resDate && resDate !== todayDateStr) continue;

      const resStatus = (res.status || "Confirmed").toLowerCase();
      if (resStatus === "cancelled" || resStatus === "completed") continue;

      const resTableNum = String(res.table_number || res.table || "").toLowerCase();
      const resTableId = String(res.table_id || "");

      const isMatch =
        (resTableNum && resTableNum === targetTableNum) ||
        (resTableId && resTableId === targetTableId) ||
        (targetTableNum && resTableNum.includes(targetTableNum));

      if (isMatch) {
        const bookingTime = res.reservation_time || res.time;
        const bMinutes = parseTimeToMinutes(bookingTime);
        if (bMinutes !== null) {
          const diffMinutes = bMinutes - currentMinutes;
          // If the reservation is in the next buffer window (e.g. from -15 mins to +75 mins)
          if (diffMinutes >= -15 && diffMinutes <= bufferMinutes) {
            return {
              hasUpcomingBooking: true,
              minutesUntil: Math.max(0, diffMinutes),
              bookingTime,
              guestName: res.guest_name || res.customer || res.name || "Reserved Guest",
              guests: res.guests || 2,
            };
          }
        }
      }
    }

    return { hasUpcomingBooking: false };
  };

  // New Walk-in Form State
  const [newWalkIn, setNewWalkIn] = useState({
    customerName: "",
    phone: "",
    guests: 2,
    roomId: "ALL",
    actionType: "SEAT", // 'SEAT' or 'WAITLIST'
    assignedTableId: "",
    notes: "",
  });

  // 1. Authentication & Load Initial User / Restaurant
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
      const userRole = (parsed?.role || "").toUpperCase();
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
          setRestaurantId(String(rId));
          setRestaurantName(resolved?.name || parsed?.restaurantName || "Restaurant");
        } catch {
          setRestaurantId("9");
        }
      };
      resolveRestaurant();
    } catch {
      navigate("/login", { replace: true });
    }
  }, [navigate]);

  // 2. Load Rooms, Tables & Walk-in Records
  useEffect(() => {
    if (!restaurantId || restaurantId === "default") return;

    // Load Walk-ins from localStorage
    const savedWalkIns = localStorage.getItem(`ttc_walkins_${restaurantId}`);
    if (savedWalkIns) {
      try {
        setWalkIns(JSON.parse(savedWalkIns));
      } catch (e) {
        console.error("Error reading saved walk-ins:", e);
      }
    } else {
      setWalkIns([]);
    }

    // Load Live Rooms, Tables, Walk-in Records & Confirmed Reservations
    const fetchRoomsAndTables = async () => {
      try {
        const [roomsRes, tablesRes, walkInsRes, resRes] = await Promise.allSettled([
          getRooms(restaurantId),
          getTables(restaurantId),
          getWalkIns(restaurantId),
          getReservations(restaurantId),
        ]);

        if (roomsRes.status === "fulfilled") {
          const raw = roomsRes.value?.data?.data || roomsRes.value?.data;
          setRooms(Array.isArray(raw) ? raw : []);
        } else {
          setRooms([]);
        }

        let activeTables = [];
        if (tablesRes.status === "fulfilled") {
          const raw = tablesRes.value?.data?.data || tablesRes.value?.data;
          activeTables = Array.isArray(raw) ? raw : [];
          setTables(activeTables);
        } else {
          setTables([]);
        }

        // Process Reservations from API & LocalStorage to detect conflicts
        let combinedReservations = [];
        try {
          const localRes = JSON.parse(
            localStorage.getItem(`ttc_reservations_${restaurantId}`) || "[]"
          );
          if (Array.isArray(localRes)) combinedReservations.push(...localRes);
        } catch (_) {}

        if (resRes.status === "fulfilled") {
          const raw = resRes.value?.data?.data || resRes.value?.data;
          if (Array.isArray(raw)) {
            combinedReservations.push(...raw);
          }
        }
        setReservations(combinedReservations);

        if (walkInsRes.status === "fulfilled") {
          const raw = walkInsRes.value?.data?.data || walkInsRes.value?.data;
          if (Array.isArray(raw)) {
            const formatted = raw.map((w) => {
              let wStatus = w.status;
              // Check table status: If the table was marked AVAILABLE, CLEANING or OUT_OF_SERVICE from Table Management,
              // then this customer's dining is COMPLETED!
              if (wStatus === "SEATED" && (w.table_id || w.table_number)) {
                const targetT = activeTables.find(
                  (t) =>
                    (w.table_id && String(t.id) === String(w.table_id)) ||
                    (w.table_number &&
                      String(t.table_number || t.tableNumber || "").toLowerCase().trim() ===
                        String(w.table_number).toLowerCase().trim())
                );
                if (
                  targetT &&
                  (targetT.status === "AVAILABLE" ||
                    targetT.status === "CLEANING" ||
                    targetT.status === "OUT_OF_SERVICE")
                ) {
                  wStatus = "COMPLETED";
                }
              }

              return {
                id: "W" + w.id,
                rawId: w.id,
                customerName: w.customer_name,
                phone: w.phone,
                guests: Number(w.guests_count),
                tableId: w.table_id,
                tableNumber: w.table_number || (w.table_id ? `Table ${w.table_id}` : "Queue"),
                roomId: w.room_id,
                roomName: w.room_name || "Main Dining Hall",
                status: wStatus,
                arrivalTime: w.arrival_time
                  ? new Date(w.arrival_time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                  : "Recently",
                seatedAt: w.seated_at
                  ? new Date(w.seated_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                  : null,
                notes: w.notes || "Walk-in dining",
              };
            });
            setWalkIns(formatted);
            localStorage.setItem(`ttc_walkins_${restaurantId}`, JSON.stringify(formatted));
          }
        }
      } catch (err) {
        console.error("Error loading live floor data:", err);
      }
    };

    fetchRoomsAndTables();
  }, [restaurantId]);

  // Fetch Digital QR Waitlist entries from API (Step 3)
  const fetchDigitalWaitlist = useCallback(async (rId = restaurantId) => {
    if (!rId || rId === "default") return;
    try {
      const res = await getWaitlistByRestaurant(rId);
      const data = res?.data || res;
      if (Array.isArray(data?.active_queue)) {
        setDigitalWaitlist(data.active_queue);
      }
    } catch (e) {
      console.error("Error fetching digital waitlist:", e);
    }
  }, [restaurantId]);

  useEffect(() => {
    if (restaurantId && restaurantId !== "default") {
      fetchDigitalWaitlist(restaurantId);
      const interval = setInterval(() => fetchDigitalWaitlist(restaurantId), 10000);
      return () => clearInterval(interval);
    }
  }, [restaurantId, fetchDigitalWaitlist]);

  // Digital Waitlist Action Handlers
  const handleNotifyWaitlistGuest = async (item) => {
    try {
      await updateWaitlistStatus({ waitlist_id: item.id, status: "NOTIFIED" });
      fetchDigitalWaitlist(restaurantId);
    } catch (err) {
      alert("Error notifying customer: " + (err?.message || "Failed"));
    }
  };

  const handleCancelWaitlistGuest = async (item, status = "CANCELLED") => {
    const promptMsg = status === "NO_SHOW" ? "No-Show म्हणून मार्क करायचे आहे का?" : "वेटिंग नोंद रद्द करायची आहे का?";
    if (!window.confirm(`${item.token_number} (${item.guest_name}) यांची ${promptMsg}`)) return;
    try {
      await updateWaitlistStatus({ waitlist_id: item.id, status });
      fetchDigitalWaitlist(restaurantId);
    } catch (err) {
      alert("Error: " + (err?.message || "Failed"));
    }
  };

  const handleConfirmSeatWaitlist = async (e) => {
    e.preventDefault();
    if (!seatingWaitlistItem || !selectedWaitlistTableId) return;

    const targetTbl = tables.find((t) => String(t.id) === String(selectedWaitlistTableId));
    const tableNum = targetTbl?.table_number || targetTbl?.tableNumber || `Table ${selectedWaitlistTableId}`;

    try {
      await updateWaitlistStatus({
        waitlist_id: seatingWaitlistItem.id,
        status: "SEATED",
        assigned_table_id: selectedWaitlistTableId,
        assigned_table_number: tableNum,
      });

      try {
        await updateTableStatus(selectedWaitlistTableId, "OCCUPIED");
      } catch (_) {}

      setTables((prev) =>
        prev.map((t) =>
          String(t.id) === String(selectedWaitlistTableId) ? { ...t, status: "OCCUPIED" } : t
        )
      );

      setSeatingWaitlistItem(null);
      setSelectedWaitlistTableId("");
      fetchDigitalWaitlist(restaurantId);
    } catch (err) {
      alert("Error seating customer: " + (err?.message || "Failed"));
    }
  };

  // Persist walk-ins helper
  const saveWalkIns = (updated) => {
    setWalkIns(updated);
    localStorage.setItem(`ttc_walkins_${restaurantId}`, JSON.stringify(updated));
  };

  // Filter Tables matching room & analyze upcoming reservation conflicts (turnaround buffer 75 mins)
  const roomTables = tables.filter((t) => {
    return (
      newWalkIn.roomId === "ALL" ||
      String(t.roomId || t.room_id) === String(newWalkIn.roomId)
    );
  });

  const analyzedTables = roomTables.map((t) => {
    const isPhysicallyAvail = t.status === "AVAILABLE";
    const conflict = isPhysicallyAvail
      ? getTableUpcomingBooking(t, reservations, 75)
      : { hasUpcomingBooking: false };
    return {
      ...t,
      isPhysicallyAvail,
      hasUpcomingBooking: conflict.hasUpcomingBooking,
      conflictInfo: conflict,
      isSafeForWalkIn: isPhysicallyAvail && !conflict.hasUpcomingBooking,
    };
  });

  // Safe tables with no upcoming reservation in the next 75 minutes
  const safeTables = analyzedTables.filter((t) => t.isSafeForWalkIn);

  // Tables that are physically free right now, BUT have an upcoming booking (e.g. at 2:00 PM when it's 1:50 PM!)
  const reservedSoonTables = analyzedTables.filter(
    (t) => t.isPhysicallyAvail && t.hasUpcomingBooking
  );

  // All physically available tables
  const availableTables = analyzedTables.filter((t) => t.isPhysicallyAvail);

  // Conflict warning for currently selected table
  const selectedTableWarning = analyzedTables.find(
    (t) => String(t.id) === String(newWalkIn.assignedTableId) && t.hasUpcomingBooking
  );

  // Automatically select first SAFE available table when roomId or modal changes
  useEffect(() => {
    if (safeTables.length > 0) {
      setNewWalkIn((prev) => ({
        ...prev,
        assignedTableId: String(safeTables[0].id),
      }));
    } else if (availableTables.length > 0 && !newWalkIn.assignedTableId) {
      setNewWalkIn((prev) => ({
        ...prev,
        assignedTableId: String(availableTables[0].id),
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newWalkIn.roomId, tables, reservations]);

  // Handle New Walk-in Submission
  const handleAddWalkIn = async (e) => {
    e.preventDefault();
    if (!newWalkIn.customerName.trim()) {
      alert("कृपया ग्राहकाचे नाव प्रविष्ट करा (Please enter customer name)");
      return;
    }

    const isSeating = newWalkIn.actionType === "SEAT";
    let selectedTbl = null;
    if (isSeating) {
      selectedTbl = tables.find(
        (t) => String(t.id) === String(newWalkIn.assignedTableId)
      );

      if (!selectedTbl) {
        alert("कृपया उपलब्ध टेबल निवडा (Please select an available table)");
        return;
      }

      // Check upcoming booking conflict on this table (e.g. booked at 2:00 PM and it's 1:50 PM!)
      const conflict = getTableUpcomingBooking(selectedTbl, reservations, 75);
      if (conflict.hasUpcomingBooking) {
        const proceed = window.confirm(
          `⚠️ चेतावणी (Conflict Warning)!\n\nहे टेबल (${selectedTbl.table_number || selectedTbl.tableNumber}) दुपारी ${conflict.bookingTime} वाजता (केवळ ${conflict.minutesUntil} मिनिटांत) ${conflict.guestName} यांच्या नावावर आरक्षित (Booked) आहे!\n\nवॉक-इन ग्राहक जेवायला किमान ४५ ते ६० मिनिटे घेतात. जर आपण आता यांना बसवले, तर २:०० वाजताच्या ग्राहकाला टेबल मिळणार नाही.\n\nतरीही हेच टेबल द्यायचे आहे का?`
        );
        if (!proceed) return;
      }
    }

    try {
      // 1. Call Backend API
      const res = await addWalkIn({
        restaurant_id: Number(restaurantId),
        table_id: isSeating ? Number(selectedTbl.id) : null,
        customer_name: newWalkIn.customerName.trim(),
        phone: newWalkIn.phone.trim(),
        guests_count: Number(newWalkIn.guests),
        status: isSeating ? "SEATED" : "WAITING",
        notes: newWalkIn.notes.trim() || (isSeating ? "Walk-in dining" : "Waiting for table"),
      });

      const serverEntry = res.data?.walkin || res.data?.data;
      const walkInId = serverEntry?.id ? "W" + serverEntry.id : "W" + (walkIns.length + 101);

      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

      const newEntry = {
        id: walkInId,
        rawId: serverEntry?.id || Date.now(),
        customerName: newWalkIn.customerName.trim(),
        phone: newWalkIn.phone.trim(),
        guests: Number(newWalkIn.guests),
        roomId: isSeating ? (selectedTbl.room_id || selectedTbl.roomId) : newWalkIn.roomId,
        roomName: isSeating
          ? (selectedTbl.roomName || "Main Hall")
          : rooms.find((r) => String(r.id) === String(newWalkIn.roomId))?.name || "Any Room",
        tableNumber: isSeating
          ? (selectedTbl.table_number || selectedTbl.tableNumber)
          : "Queue",
        tableId: isSeating ? selectedTbl.id : null,
        status: isSeating ? "SEATED" : "WAITING",
        arrivalTime: timeStr,
        seatedAt: isSeating ? timeStr : null,
        notes: newWalkIn.notes.trim() || (isSeating ? "Walk-in dining" : "Waiting for table"),
      };

      if (isSeating) {
        // Update Table status in database & local state
        try {
          await updateTableStatus(
            selectedTbl.id,
            "OCCUPIED",
            `${newWalkIn.customerName} (${newWalkIn.guests} guests)`
          );
        } catch (err) {
          console.log("Table status update in API:", err);
        }

        setTables((prev) =>
          prev.map((t) =>
            t.id === selectedTbl.id
              ? {
                  ...t,
                  status: "OCCUPIED",
                  info: `${newWalkIn.customerName} (${newWalkIn.guests} guests)`,
                }
              : t
          )
        );
      }

      // 3. Save Walk-in Customer into Customer Directory (CRM Profile)
      try {
        const custDir = JSON.parse(localStorage.getItem("ttc_registered_customers") || "[]");
        const cleanDigits = (p) => String(p || "").replace(/[^0-9]/g, "").slice(-10);
        const walkInPhone = cleanDigits(newWalkIn.phone);
        const existingIdx = custDir.findIndex(
          (c) => cleanDigits(c.phone) === walkInPhone
        );
        const nowIso = new Date().toISOString();

        if (existingIdx >= 0) {
          custDir[existingIdx] = {
            ...custDir[existingIdx],
            name: newWalkIn.customerName.trim() || custDir[existingIdx].name,
            last_visit_at: nowIso,
            total_visits: (Number(custDir[existingIdx].total_visits) || 1) + 1,
            notes: newWalkIn.notes.trim() || custDir[existingIdx].notes,
            last_table: isSeating ? (selectedTbl.table_number || selectedTbl.tableNumber) : "Queue",
          };
        } else {
          custDir.unshift({
            id: "cust_" + Date.now(),
            name: newWalkIn.customerName.trim(),
            phone: newWalkIn.phone.trim(),
            email: "",
            first_visit_at: nowIso,
            last_visit_at: nowIso,
            total_visits: 1,
            notes: newWalkIn.notes.trim(),
            customer_type: "Walk-in",
            last_table: isSeating ? (selectedTbl.table_number || selectedTbl.tableNumber) : "Queue",
          });
        }
        localStorage.setItem("ttc_registered_customers", JSON.stringify(custDir));
      } catch (custErr) {
        console.error("Error saving walk-in to customer directory:", custErr);
      }

      const updated = [newEntry, ...walkIns];
      saveWalkIns(updated);
      setShowAddModal(false);
      resetForm();
      alert(
        isSeating
          ? `ग्राहक ${newWalkIn.customerName} यांना ${selectedTbl.table_number || selectedTbl.tableNumber} वर बसवले गेले!`
          : `ग्राहक ${newWalkIn.customerName} यांना वेटिंग लिस्टमध्ये जोडले गेले!`
      );
    } catch (err) {
      console.error("Add Walk-in Error:", err);
      const errMsg = err.response?.data?.message || err.message || "Failed to save walk-in to database.";
      alert("डेटाबेस त्रुटी: " + errMsg);
    }
  };

  const resetForm = () => {
    setNewWalkIn({
      customerName: "",
      phone: "",
      guests: 2,
      roomId: "ALL",
      actionType: "SEAT",
      assignedTableId: "",
      notes: "",
    });
  };

  // Complete Dining / Vacate Table
  const handleVacateTable = async (walkInItem) => {
    if (
      window.confirm(
        `टेबल रिकामे करायचे आहे का? (Vacate and clear ${walkInItem.tableNumber} for ${walkInItem.customerName}?)`
      )
    ) {
      try {
        const rawId = walkInItem.rawId || String(walkInItem.id).replace(/\D/g, "");
        if (rawId) {
          await updateWalkInStatus(Number(rawId), "COMPLETED", walkInItem.tableId);
        }
      } catch (err) {
        console.log("Update walk-in API error:", err);
      }

      if (walkInItem.tableId) {
        try {
          await updateTableStatus(walkInItem.tableId, "CLEANING", "Being cleaned");
        } catch (err) {
          console.log("Table status API:", err);
        }

        setTables((prev) =>
          prev.map((t) =>
            t.id === walkInItem.tableId
              ? { ...t, status: "CLEANING", info: "Being cleaned" }
              : t
          )
        );
      }

      // Mark walk-in as COMPLETED
      const updated = walkIns.map((w) =>
        w.id === walkInItem.id ? { ...w, status: "COMPLETED" } : w
      );
      saveWalkIns(updated);
      setSelectedWalkIn(null);
      alert(`${walkInItem.tableNumber} आता रिकामे झाले आहे (Marked for Cleaning)!`);
    }
  };

  // Seat a customer who was on Waiting List
  const handleSeatWaitingCustomer = async (walkInItem, targetTable) => {
    // Check upcoming reservation conflict
    const conflict = getTableUpcomingBooking(targetTable, reservations, 75);
    if (conflict.hasUpcomingBooking) {
      const proceed = window.confirm(
        `⚠️ चेतावणी (Conflict Warning)!\n\nहे टेबल (${targetTable.table_number || targetTable.tableNumber}) दुपारी ${conflict.bookingTime} वाजता (केवळ ${conflict.minutesUntil} मिनिटांत) ${conflict.guestName} यांच्या नावावर आरक्षित (Booked) आहे!\n\nवॉक-इन ग्राहकाला बसवल्यास आरक्षित ग्राहकाला टेबल मिळणार नाही.\n\nतरीही हेच टेबल द्यायचे आहे का?`
      );
      if (!proceed) return;
    }

    try {
      const rawId = walkInItem.rawId || String(walkInItem.id).replace(/\D/g, "");
      if (rawId) {
        await updateWalkInStatus(Number(rawId), "SEATED", targetTable.id);
      }
      await updateTableStatus(
        targetTable.id,
        "OCCUPIED",
        `${walkInItem.customerName} (${walkInItem.guests} guests)`
      );
    } catch (err) {
      console.log("API error:", err);
    }

    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    // Update Walk-in record
    const updated = walkIns.map((w) =>
      w.id === walkInItem.id
        ? {
            ...w,
            status: "SEATED",
            tableId: targetTable.id,
            tableNumber: targetTable.table_number || targetTable.tableNumber,
            roomName: targetTable.roomName || "Main Hall",
            seatedAt: timeStr,
          }
        : w
    );

    // Update tables state
    setTables((prev) =>
      prev.map((t) =>
        t.id === targetTable.id
          ? {
              ...t,
              status: "OCCUPIED",
              info: `${walkInItem.customerName} (${walkInItem.guests} guests)`,
            }
          : t
      )
    );

    saveWalkIns(updated);
    setSelectedWalkIn(null);
    alert(`ग्राहक ${walkInItem.customerName} यांना ${targetTable.table_number || targetTable.tableNumber} वर बसवले!`);
  };

  // Handle Edit / Update Walk-in Submit
  const handleUpdateWalkInSubmit = async (e) => {
    e.preventDefault();
    if (!editingWalkIn) return;

    const rawId = editingWalkIn.rawId || String(editingWalkIn.id).replace(/\D/g, "");
    const oldTableId = editingWalkIn.tableId;
    const newTableId = editingWalkIn.status === "SEATED" ? Number(editingWalkIn.tableId) : null;

    try {
      if (rawId) {
        await updateWalkIn({
          id: Number(rawId),
          customer_name: editingWalkIn.customerName,
          phone: editingWalkIn.phone,
          guests_count: Number(editingWalkIn.guests),
          status: editingWalkIn.status,
          table_id: newTableId,
          notes: editingWalkIn.notes,
        });
      }

      // If table changed
      if (oldTableId && oldTableId !== newTableId) {
        // Free old table
        try {
          await updateTableStatus(oldTableId, "AVAILABLE", "No current booking");
        } catch (e) {
          console.error(e);
        }
        setTables((prev) =>
          prev.map((t) =>
            t.id === oldTableId
              ? { ...t, status: "AVAILABLE", info: "No current booking" }
              : t
          )
        );
      }

      if (newTableId && newTableId !== oldTableId) {
        // Occupy new table
        try {
          await updateTableStatus(
            newTableId,
            "OCCUPIED",
            `${editingWalkIn.customerName} (${editingWalkIn.guests} guests)`
          );
        } catch (e) {
          console.error(e);
        }
        setTables((prev) =>
          prev.map((t) =>
            t.id === newTableId
              ? {
                  ...t,
                  status: "OCCUPIED",
                  info: `${editingWalkIn.customerName} (${editingWalkIn.guests} guests)`,
                }
              : t
          )
        );
      }

      // Update in state
      const targetTable = tables.find((t) => Number(t.id) === Number(newTableId));
      const updated = walkIns.map((w) =>
        w.id === editingWalkIn.id
          ? {
              ...editingWalkIn,
              tableId: newTableId,
              tableNumber: targetTable
                ? targetTable.table_number || targetTable.tableNumber
                : newTableId
                ? `Table ${newTableId}`
                : "Queue",
              roomName: targetTable?.roomName || w.roomName,
            }
          : w
      );

      saveWalkIns(updated);
      setEditingWalkIn(null);
      alert("ग्राहकाची माहिती यशस्वीरित्या अपडेट झाली! (Walk-in updated successfully!)");
    } catch (err) {
      console.error("Update walk-in error:", err);
      alert("अपडेट करताना त्रुटी आली: " + (err.response?.data?.message || err.message));
    }
  };

  // Filtered Walk-ins List
  const filteredWalkIns = walkIns.filter((item) => {
    const matchesTab =
      activeTab === "ALL" || item.status === activeTab;
    const matchesSearch =
      item.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.phone && item.phone.includes(searchQuery)) ||
      (item.tableNumber && item.tableNumber.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesTab && matchesSearch;
  });

  // Calculate Metrics
  const totalWalkInsToday = walkIns.length;
  const currentlySeatedCount = walkIns.filter((w) => w.status === "SEATED").length;
  const waitingQueueCount = walkIns.filter((w) => w.status === "WAITING").length + digitalWaitlist.length;
  const freeTablesCount = tables.filter((t) => t.status === "AVAILABLE").length;

  return (
    <div className="flex h-screen bg-[#F8FAFC] font-sans overflow-hidden">
      {/* ================= LEFT SIDEBAR (Dark Navy) ================= */}
      <RestaurantSidebar
        activeKey={activeTab === "WAITING" ? "waiting-list" : "walk-ins"}
        onTabChange={(tab) => setActiveTab(tab)}
      />

      {/* ================= MAIN CONTENT AREA ================= */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="bg-white border-b border-gray-200/80 px-8 py-4 shadow-2xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
                  Walk-in Management
                </h1>
                <span className="text-xs bg-blue-50 text-blue-700 font-bold px-2.5 py-0.5 rounded-full border border-blue-200">
                  {currentlySeatedCount} Active Dining
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                थेट आलेल्या ग्राहकांना त्वरित टेबल द्या किंवा वेटिंग लिस्टमध्ये जोडा (Seat arriving customers directly)
              </p>
            </div>

            {/* Search, Filter & New Walk-in Button */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">
                  🔍
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, phone, table..."
                  className="pl-8 pr-4 py-2 text-xs border border-gray-300 rounded-xl bg-gray-50/60 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none w-48 md:w-56 transition"
                />
              </div>

              {/* 📱 Waitlist QR Code Button (Step 3) */}
              <button
                type="button"
                onClick={() => setShowQRModal(true)}
                className="flex items-center gap-1.5 py-2 px-3.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold rounded-xl transition cursor-pointer shadow-2xs"
                title="प्रवेशद्वारासाठी QR कोड स्टँडी आणि वेब लिंक"
              >
                <span>📱</span>
                <span>वेटलिस्ट QR कोड (QR Standee)</span>
              </button>

              {/* ➕ New Walk-in Button */}
              <button
                onClick={() => setShowAddModal(true)}
                className="flex items-center gap-1.5 py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-sm transition cursor-pointer"
              >
                <span>➕</span>
                <span>New Walk-in / ग्राहक नोंदणी</span>
              </button>
            </div>
          </div>

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-5">
            {/* 1. Today's Walk-ins */}
            <div className="bg-[#EFF6FF] border border-blue-100 rounded-2xl p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-600 flex items-center justify-center text-lg">
                🚶
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Today&apos;s Walk-ins</p>
                <p className="text-xl font-bold text-gray-900 leading-tight">
                  {totalWalkInsToday}
                </p>
              </div>
            </div>

            {/* 2. Currently Seated */}
            <div className="bg-[#F0FDF4] border border-emerald-100 rounded-2xl p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center text-lg">
                🍽️
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Currently Seated</p>
                <p className="text-xl font-bold text-gray-900 leading-tight">
                  {currentlySeatedCount}
                </p>
              </div>
            </div>

            {/* 3. In Waiting Queue */}
            <div className="bg-[#FFFBEB] border border-amber-100 rounded-2xl p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center text-lg">
                ⏱️
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Waiting Queue</p>
                <p className="text-xl font-bold text-gray-900 leading-tight">
                  {waitingQueueCount}
                </p>
              </div>
            </div>

            {/* 4. Available Tables */}
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-2xl p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center text-lg">
                🪑
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Available Tables</p>
                <p className="text-xl font-bold text-gray-900 leading-tight">
                  {freeTablesCount}
                </p>
              </div>
            </div>
          </div>

          {/* Filter Navigation Tabs */}
          <div className="mt-5 border-t border-gray-100 pt-3 flex items-center gap-2">
            <button
              onClick={() => setActiveTab("SEATED")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === "SEATED"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <span>🍽️</span>
              <span>Currently Seated ({currentlySeatedCount})</span>
            </button>

            <button
              onClick={() => setActiveTab("WAITING")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === "WAITING"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <span>⏱️</span>
              <span>Waiting List ({waitingQueueCount})</span>
            </button>

            <button
              onClick={() => setActiveTab("COMPLETED")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === "COMPLETED"
                  ? "bg-slate-800 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <span>✓</span>
              <span>Completed / Vacated</span>
            </button>

            <button
              onClick={() => setActiveTab("ALL")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === "ALL"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <span>🌐</span>
              <span>All Walk-ins ({walkIns.length})</span>
            </button>
          </div>
        </header>

        {/* ================= MAIN CONTENT LIST / CARDS ================= */}
        <main className="flex-1 overflow-y-auto p-8">
          {/* 📱 DIGITAL QR WAITLIST LIVE QUEUE SECTION (Step 3) */}
          {activeTab === "WAITING" && (
            <div className="mb-8">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="text-xl">📱</span>
                  <div>
                    <h2 className="text-base font-bold text-gray-900 leading-tight">
                      थेट QR स्कॅन केलेले ग्राहक (Live Digital Waitlist)
                    </h2>
                    <p className="text-xs text-gray-500">
                      प्रवेशद्वारावरील QR स्कॅन करून रांगेत सामील झालेले डिजिटल टोकन्स
                    </p>
                  </div>
                  <span className="text-xs bg-indigo-50 text-indigo-700 font-bold px-2 py-0.5 rounded-full border border-indigo-200">
                    {digitalWaitlist.length} टोकन्स
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fetchDigitalWaitlist(restaurantId)}
                    className="text-xs px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg transition flex items-center gap-1 cursor-pointer"
                  >
                    <span>🔄</span>
                    <span>रिफ्रेश</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowQRModal(true)}
                    className="text-xs px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold rounded-lg transition border border-indigo-200 flex items-center gap-1 cursor-pointer"
                  >
                    <span>📱</span>
                    <span>QR कोड पहा</span>
                  </button>
                </div>
              </div>

              {digitalWaitlist.length === 0 ? (
                <div className="p-6 bg-indigo-50/40 rounded-2xl border border-dashed border-indigo-200 text-center">
                  <span className="text-3xl block mb-1">📱</span>
                  <p className="text-xs font-bold text-slate-700">सध्या QR कोड स्कॅन करून आलेला कोणताही ग्राहक रांगेत नाही</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    प्रवेशद्वारावर QR स्टँडी लावा; ग्राहक स्कॅन करताच त्यांचे टोकन येथे आपोआप दिसेल.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {digitalWaitlist.map((dw) => {
                    const isNotified = dw.status === "NOTIFIED";
                    return (
                      <div
                        key={dw.id}
                        className={`bg-white rounded-2xl border p-5 shadow-xs transition-all flex flex-col justify-between ${
                          isNotified
                            ? "border-emerald-300 ring-2 ring-emerald-100 bg-emerald-50/20"
                            : "border-slate-200 hover:shadow-md"
                        }`}
                      >
                        <div>
                          {/* Top Row: Token & Status */}
                          <div className="flex justify-between items-start mb-3">
                            <div className="flex items-center gap-2">
                              <span className="text-lg font-black font-mono text-indigo-600 bg-indigo-50 px-3 py-1 rounded-xl border border-indigo-200">
                                {dw.token_number}
                              </span>
                              <div>
                                <h3 className="text-sm font-bold text-slate-900 leading-tight">
                                  {dw.guest_name}
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  📞 <a href={`tel:${dw.phone}`} className="hover:underline text-blue-600 font-medium">{dw.phone}</a>
                                </p>
                              </div>
                            </div>

                            <span
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                                isNotified
                                  ? "bg-emerald-100 text-emerald-800 border-emerald-300 animate-pulse"
                                  : "bg-amber-100 text-amber-800 border-amber-300"
                              }`}
                            >
                              {isNotified ? "🔔 Notified" : "⏳ Waiting"}
                            </span>
                          </div>

                          {/* Details */}
                          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 space-y-1.5 text-xs text-slate-600 mb-3">
                            <div className="flex justify-between">
                              <span className="text-slate-500">व्यक्ती / Guests:</span>
                              <span className="font-bold text-slate-900">👥 {dw.party_size} व्यक्ती</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">पसंतीची जागा:</span>
                              <span className="font-semibold text-slate-800">📍 {dw.preferred_section || "Any"}</span>
                            </div>
                            {dw.notes && (
                              <div className="text-[11px] text-slate-500 italic pt-1 border-t border-slate-200/60">
                                📝 {dw.notes}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                          {dw.status === "WAITING" && (
                            <button
                              type="button"
                              onClick={() => handleNotifyWaitlistGuest(dw)}
                              className="flex-1 py-1.5 px-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition shadow-xs flex items-center justify-center gap-1 cursor-pointer"
                              title="ग्राहकाला टेबल तयार असल्याचा अलर्ट पाठवा"
                            >
                              <span>🔔</span>
                              <span>कॉल / Notify</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setSeatingWaitlistItem(dw);
                              setSelectedWaitlistTableId("");
                            }}
                            className="flex-1 py-1.5 px-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition shadow-xs flex items-center justify-center gap-1 cursor-pointer"
                            title="टेबल वाटप करा आणि Seated करा"
                          >
                            <span>🪑</span>
                            <span>टेबल द्या</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCancelWaitlistGuest(dw)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition cursor-pointer"
                            title="नोंदणी रद्द करा"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="my-6 border-b border-gray-200"></div>
              <h2 className="text-sm font-bold text-gray-700 mb-3">
                📋 मॅन्युअल वॉक-इन वेटिंग लिस्ट ({filteredWalkIns.length})
              </h2>
            </div>
          )}

          {filteredWalkIns.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-gray-300 max-w-lg mx-auto">
              <span className="text-5xl block mb-3">🚶</span>
              <p className="text-base font-bold text-gray-800">
                या श्रेणीत कोणतेही वॉक-इन ग्राहक नाहीत
              </p>
              <p className="text-xs text-gray-500 mt-1">
                थेट आलेल्या नवीन ग्राहकाची नोंदणी करण्यासाठी खालील बटण दाबा.
              </p>
              <button
                onClick={() => setShowAddModal(true)}
                className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
              >
                ➕ New Walk-in / ग्राहक नोंदणी
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredWalkIns.map((item) => {
                const isSeated = item.status === "SEATED";
                const isWaiting = item.status === "WAITING";
                const isCompleted = item.status === "COMPLETED";

                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-gray-200/90 p-6 shadow-xs hover:shadow-lg transition-all duration-200 flex flex-col justify-between"
                  >
                    <div>
                      {/* Top Row: Customer Name & Status Badge */}
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="text-base font-bold text-gray-900 leading-tight">
                              {item.customerName}
                            </h2>
                            <span className="text-[10px] font-mono font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                              {item.id}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500 mt-0.5">
                            📞 {item.phone || "No phone provided"}
                          </p>
                        </div>

                        {/* Status Badge */}
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                            isSeated
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : isWaiting
                              ? "bg-amber-50 text-amber-700 border-amber-200"
                              : "bg-slate-100 text-slate-600 border-slate-200"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isSeated
                                ? "bg-emerald-500"
                                : isWaiting
                                ? "bg-amber-500"
                                : "bg-slate-400"
                            }`}
                          ></span>
                          {isSeated ? "Seated / Dining" : isWaiting ? "Waiting Queue" : isCompleted ? "Completed" : "Cancelled"}
                        </span>
                      </div>

                      {/* Details Box */}
                      <div className="mt-4 p-3 bg-slate-50/80 rounded-xl border border-slate-100 space-y-2 text-xs">
                        <div className="flex justify-between items-center text-gray-600">
                          <span className="flex items-center gap-1.5 font-medium">
                            <span>👥 Party Size:</span>
                          </span>
                          <span className="font-bold text-gray-900">
                            {item.guests} Guests
                          </span>
                        </div>

                        <div className="flex justify-between items-center text-gray-600">
                          <span className="flex items-center gap-1.5 font-medium">
                            <span>🪑 Assigned Table:</span>
                          </span>
                          <span className="font-bold text-blue-600">
                            {item.tableNumber} {item.roomName ? `(${item.roomName})` : ""}
                          </span>
                        </div>

                        <div className="flex justify-between items-center text-gray-600">
                          <span className="flex items-center gap-1.5 font-medium">
                            <span>⏱️ Arrived:</span>
                          </span>
                          <span className="font-medium text-gray-800">
                            {item.arrivalTime} {item.seatedAt ? `• Seated: ${item.seatedAt}` : ""}
                          </span>
                        </div>
                      </div>

                      {/* Notes / Requests */}
                      {item.notes && (
                        <p className="text-xs text-gray-500 mt-3 italic line-clamp-1">
                          📝 {item.notes}
                        </p>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="mt-5 pt-3 border-t border-gray-100 flex items-center gap-2">
                      {isSeated && (
                        <button
                          onClick={() => handleVacateTable(item)}
                          className="flex-1 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-xl border border-rose-200 transition cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <span>✓</span>
                          <span>Vacate Table / बिल पूर्ण</span>
                        </button>
                      )}

                      {isWaiting && (
                        <button
                          onClick={() => setSelectedWalkIn(item)}
                          className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                        >
                          <span>🪑</span>
                          <span>Seat Now / टेबल द्या</span>
                        </button>
                      )}

                      {/* ✏️ Edit / Update Button */}
                      <button
                        onClick={() => setEditingWalkIn({ ...item })}
                        className="py-2 px-3 bg-slate-100 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 transition cursor-pointer flex items-center justify-center gap-1"
                        title="माहिती एडिट करा (Edit Details)"
                      >
                        <span>✏️</span>
                        <span>Edit</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {/* ================= MODAL 1: NEW WALK-IN REGISTRATION ================= */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-md w-full border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <span className="text-xl">🚶</span>
                <div>
                  <h2 className="text-base font-bold text-gray-900">
                    New Walk-in Entry / थेट ग्राहक नोंदणी
                  </h2>
                  <p className="text-[11px] text-gray-500">
                    ग्राहकाची माहिती भरा आणि त्वरित टेबल द्या किंवा वेटिंग लिस्टमध्ये टाका
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-gray-400 hover:text-gray-600 text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddWalkIn} className="mt-4 space-y-3.5">
              {/* Customer Name */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Customer Name / नाव *
                </label>
                <input
                  type="text"
                  value={newWalkIn.customerName}
                  onChange={(e) =>
                    setNewWalkIn({ ...newWalkIn, customerName: e.target.value })
                  }
                  placeholder="उदा. राहुल शर्मा"
                  className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                  required
                />
              </div>

              {/* Phone & Party Size */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Phone / मोबाईल *
                  </label>
                  <input
                    type="tel"
                    value={newWalkIn.phone}
                    onChange={(e) =>
                      setNewWalkIn({ ...newWalkIn, phone: e.target.value })
                    }
                    placeholder="98XXXXXXXX"
                    className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Party Size (व्यक्ती) *
                  </label>
                  <select
                    value={newWalkIn.guests}
                    onChange={(e) =>
                      setNewWalkIn({ ...newWalkIn, guests: Number(e.target.value) })
                    }
                    className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-white font-medium"
                  >
                    <option value={1}>1 Person</option>
                    <option value={2}>2 Guests</option>
                    <option value={3}>3 Guests</option>
                    <option value={4}>4 Guests</option>
                    <option value={5}>5 Guests</option>
                    <option value={6}>6 Guests</option>
                    <option value={8}>8 Guests</option>
                    <option value={10}>10+ Guests</option>
                  </select>
                </div>
              </div>

              {/* Seating Choice (Seat vs Waitlist) */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Action / कृती निवडा
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewWalkIn({ ...newWalkIn, actionType: "SEAT" })}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                      newWalkIn.actionType === "SEAT"
                        ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <span>🪑</span>
                    <span>Seat Immediately</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewWalkIn({ ...newWalkIn, actionType: "WAITLIST" })}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                      newWalkIn.actionType === "WAITLIST"
                        ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <span>⏱️</span>
                    <span>Add to Waiting List</span>
                  </button>
                </div>
              </div>

              {/* If Seating Immediately: Pick Room & Available Table */}
              {newWalkIn.actionType === "SEAT" && (
                <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-100 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-blue-900 mb-1">
                        Preferred Room
                      </label>
                      <select
                        value={newWalkIn.roomId}
                        onChange={(e) =>
                          setNewWalkIn({ ...newWalkIn, roomId: e.target.value })
                        }
                        className="w-full border border-blue-200 rounded-lg p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                      >
                        <option value="ALL">All Rooms</option>
                        {rooms.map((room) => (
                          <option key={room.id} value={room.id}>
                            {room.icon} {room.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-blue-900 mb-1">
                        Available Table *
                      </label>
                      <select
                        value={newWalkIn.assignedTableId}
                        onChange={(e) =>
                          setNewWalkIn({ ...newWalkIn, assignedTableId: e.target.value })
                        }
                        className="w-full border border-blue-200 rounded-lg p-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-white font-bold text-gray-800"
                        required={newWalkIn.actionType === "SEAT"}
                      >
                        {availableTables.length === 0 ? (
                          <option value="">No tables available</option>
                        ) : (
                          <>
                            {safeTables.length > 0 && (
                              <optgroup label="✅ सुरक्षित उपलब्ध टेबल्स (Safe - No Upcoming Bookings)">
                                {safeTables.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.table_number || t.tableNumber} (Cap: {t.capacity}) - Safe
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {reservedSoonTables.length > 0 && (
                              <optgroup label="⚠️ लवकरच आरक्षित असणारे टेबल्स (Reserved Soon - Conflict)">
                                {reservedSoonTables.map((t) => (
                                  <option key={t.id} value={t.id} className="text-rose-600 font-bold">
                                    ⚠️ {t.table_number || t.tableNumber} ({t.conflictInfo.bookingTime} वाजता {t.conflictInfo.minutesUntil} मि. बुक)
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </>
                        )}
                      </select>
                    </div>
                  </div>

                  {/* Warning banner when a table with upcoming reservation in < 75 mins is selected */}
                  {selectedTableWarning && (
                    <div className="p-2.5 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-950 flex items-start gap-2 animate-in fade-in">
                      <span className="text-base shrink-0">⚠️</span>
                      <div>
                        <p className="font-extrabold text-rose-900 leading-tight">
                          आरक्षण चेतावणी: {selectedTableWarning.table_number || selectedTableWarning.tableNumber} हे टेबल {selectedTableWarning.conflictInfo.bookingTime} वाजता (केवळ {selectedTableWarning.conflictInfo.minutesUntil} मिनिटांत) बुक आहे!
                        </p>
                        <p className="text-[11px] text-rose-800 mt-0.5 leading-normal">
                          आरक्षित ग्राहक: <strong>{selectedTableWarning.conflictInfo.guestName}</strong> ({selectedTableWarning.conflictInfo.guests} व्यक्ती). वॉक-इन ग्राहकाला जेवायला किमान ४५-६० मिनिटे लागतात, त्यामुळे आरक्षित ग्राहकाला अडचण येईल.
                        </p>
                      </div>
                    </div>
                  )}

                  {availableTables.length === 0 && (
                    <p className="text-[11px] text-rose-600 font-medium">
                      ⚠️ सध्या कोणताही टेबल उपलब्ध नाही. कृपया ग्राहकाला वेटिंग लिस्टमध्ये टाका.
                    </p>
                  )}
                </div>
              )}

              {/* Notes */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Notes / विशेष सूचना (ऐच्छिक)
                </label>
                <input
                  type="text"
                  value={newWalkIn.notes}
                  onChange={(e) =>
                    setNewWalkIn({ ...newWalkIn, notes: e.target.value })
                  }
                  placeholder="उदा. Window seat, Birthday, Kids high chair"
                  className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
                >
                  {newWalkIn.actionType === "SEAT" ? "Confirm & Seat Customer" : "Add to Waiting Queue"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL 2: SEAT WAITING CUSTOMER ================= */}
      {selectedWalkIn && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div>
                <h2 className="text-base font-bold text-gray-900">
                  Seat {selectedWalkIn.customerName}
                </h2>
                <p className="text-xs text-gray-500">
                  {selectedWalkIn.guests} Guests • Arrived at {selectedWalkIn.arrivalTime}
                </p>
              </div>
              <button
                onClick={() => setSelectedWalkIn(null)}
                className="text-gray-400 hover:text-gray-600 text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-xs font-bold text-gray-700 my-3">
              उपलब्ध टेबल निवडा (Select an Available Table):
            </p>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {tables
                .filter((t) => t.status === "AVAILABLE")
                .map((tbl) => {
                  const conflict = getTableUpcomingBooking(tbl, reservations, 75);
                  return (
                    <button
                      key={tbl.id}
                      onClick={() => handleSeatWaitingCustomer(selectedWalkIn, tbl)}
                      className={`w-full p-3 rounded-xl border transition cursor-pointer flex items-center justify-between text-left ${
                        conflict.hasUpcomingBooking
                          ? "border-rose-300 bg-rose-50/80 hover:bg-rose-100"
                          : "border-slate-200 hover:border-blue-500 bg-slate-50/60 hover:bg-blue-50"
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-bold text-gray-800">
                            {tbl.table_number || tbl.tableNumber}
                          </p>
                          {conflict.hasUpcomingBooking && (
                            <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded">
                              ⚠️ {conflict.bookingTime} वाजता बुक
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-500">
                          {tbl.roomName || "Main Hall"}
                        </p>
                      </div>
                      <span className="text-xs font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full shrink-0">
                        Cap: {tbl.capacity}
                      </span>
                    </button>
                  );
                })}

              {tables.filter((t) => t.status === "AVAILABLE").length === 0 && (
                <div className="text-center py-6 text-xs text-rose-600 font-medium bg-rose-50 rounded-xl border border-rose-100">
                  सध्या कोणताही टेबल रिकामा नाही.
                </div>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-gray-100 flex justify-end">
              <button
                onClick={() => setSelectedWalkIn(null)}
                className="py-1.5 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL 3: EDIT / UPDATE WALK-IN CUSTOMER ================= */}
      {editingWalkIn && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-md w-full border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <span className="text-xl">✏️</span>
                <div>
                  <h2 className="text-base font-bold text-gray-900">
                    Edit Walk-in / माहिती अपडेट करा
                  </h2>
                  <p className="text-[11px] text-gray-500">
                    ग्राहकाचे नाव, फोन, टेबल किंवा स्थिती बदला
                  </p>
                </div>
              </div>
              <button
                onClick={() => setEditingWalkIn(null)}
                className="text-gray-400 hover:text-gray-600 text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdateWalkInSubmit} className="mt-4 space-y-3.5">
              {/* Customer Name */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Customer Name / नाव *
                </label>
                <input
                  type="text"
                  value={editingWalkIn.customerName}
                  onChange={(e) =>
                    setEditingWalkIn({ ...editingWalkIn, customerName: e.target.value })
                  }
                  className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                  required
                />
              </div>

              {/* Phone & Party Size */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Phone / मोबाईल *
                  </label>
                  <input
                    type="tel"
                    value={editingWalkIn.phone}
                    onChange={(e) =>
                      setEditingWalkIn({ ...editingWalkIn, phone: e.target.value })
                    }
                    className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Party Size (व्यक्ती)
                  </label>
                  <select
                    value={editingWalkIn.guests}
                    onChange={(e) =>
                      setEditingWalkIn({ ...editingWalkIn, guests: Number(e.target.value) })
                    }
                    className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-white font-medium"
                  >
                    <option value={1}>1 Person</option>
                    <option value={2}>2 Guests</option>
                    <option value={3}>3 Guests</option>
                    <option value={4}>4 Guests</option>
                    <option value={5}>5 Guests</option>
                    <option value={6}>6 Guests</option>
                    <option value={8}>8 Guests</option>
                    <option value={10}>10+ Guests</option>
                  </select>
                </div>
              </div>

              {/* Status Dropdown */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Status / स्थिती
                  </label>
                  <select
                    value={editingWalkIn.status}
                    onChange={(e) =>
                      setEditingWalkIn({ ...editingWalkIn, status: e.target.value })
                    }
                    className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-white font-bold"
                  >
                    <option value="SEATED">🟢 Seated / Dining</option>
                    <option value="WAITING">⏱️ Waiting Queue</option>
                    <option value="COMPLETED">✓ Completed</option>
                    <option value="CANCELLED">✕ Cancelled</option>
                  </select>
                </div>

                {/* Switch Table Dropdown (if Seated) */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Table / टेबल निवडा
                  </label>
                  <select
                    value={editingWalkIn.tableId || ""}
                    onChange={(e) =>
                      setEditingWalkIn({
                        ...editingWalkIn,
                        tableId: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    disabled={editingWalkIn.status !== "SEATED"}
                    className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-white disabled:bg-gray-100 font-medium"
                  >
                    <option value="">-- No Table (Waiting) --</option>
                    {tables
                      .filter(
                        (t) =>
                          t.status === "AVAILABLE" ||
                          Number(t.id) === Number(editingWalkIn.tableId)
                      )
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.table_number || t.tableNumber} ({t.roomName || "Hall"}){" "}
                          {Number(t.id) === Number(editingWalkIn.tableId)
                            ? "(Current)"
                            : ""}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Notes / विशेष सूचना
                </label>
                <input
                  type="text"
                  value={editingWalkIn.notes || ""}
                  onChange={(e) =>
                    setEditingWalkIn({ ...editingWalkIn, notes: e.target.value })
                  }
                  placeholder="उदा. Window seat, Birthday"
                  className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
                >
                  Save Changes / अपडेट करा
                </button>
                <button
                  type="button"
                  onClick={() => setEditingWalkIn(null)}
                  className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: DIGITAL WAITLIST SEAT TABLE PICKER (Step 3) ================= */}
      {seatingWaitlistItem && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100 mb-4">
              <div>
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                  <span>🪑</span>
                  <span>टेबल वाटप करा (Seat Guest)</span>
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  टोकन: <strong>{seatingWaitlistItem.token_number}</strong> • {seatingWaitlistItem.guest_name} ({seatingWaitlistItem.party_size} व्यक्ती)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSeatingWaitlistItem(null)}
                className="text-gray-400 hover:text-gray-600 text-base cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmSeatWaitlist} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  उपलब्ध टेबल निवडा (Select Available Table) *
                </label>
                <select
                  required
                  value={selectedWaitlistTableId}
                  onChange={(e) => setSelectedWaitlistTableId(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl p-2.5 text-xs font-semibold focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                >
                  <option value="">-- उपलब्ध टेबल निवडा --</option>
                  {tables
                    .filter((t) => t.status === "AVAILABLE")
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.table_number || t.tableNumber} ({t.roomName || "Hall"} • {t.capacity || t.seats || 4} सीट्स)
                      </option>
                    ))}
                </select>
                {tables.filter((t) => t.status === "AVAILABLE").length === 0 && (
                  <p className="text-[11px] text-red-500 mt-1">
                    ⚠️ सध्या कोणतेही टेबल रिकामे (Available) नाही.
                  </p>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={!selectedWaitlistTableId}
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
                >
                  टेबलवर बसवा (Seat Now)
                </button>
                <button
                  type="button"
                  onClick={() => setSeatingWaitlistItem(null)}
                  className="py-2.5 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-xl transition cursor-pointer"
                >
                  रद्द
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: RESTAURANT WAITLIST QR CODE (Step 3) ================= */}
      <WaitlistQRModal
        isOpen={showQRModal}
        onClose={() => setShowQRModal(false)}
        restaurantId={restaurantId}
        restaurantName={restaurantName}
      />
    </div>
  );
}

export default WalkIns;
