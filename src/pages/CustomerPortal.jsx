import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  getAllRestaurants,
  getRooms,
  getTables,
  createReservation,
  getReservations,
  getSlotSettings,
} from "../service/Api";

function CustomerPortal() {
  const navigate = useNavigate();

  // All restaurants fetched from database / API
  const [restaurants, setRestaurants] = useState([]);
  const [loading, setLoading] = useState(true);

  // Helper for local YYYY-MM-DD
  const getTodayDateStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const todayDateStr = getTodayDateStr();

  // Search Filters
  const [selectedCity, setSelectedCity] = useState("All");
  const [searchKeyword, setSearchKeyword] = useState("");
  const [selectedDate, setSelectedDate] = useState(todayDateStr);
  const [selectedTime, setSelectedTime] = useState("08:00 PM");
  const [selectedGuests, setSelectedGuests] = useState(4);
  const [selectedCuisine, setSelectedCuisine] = useState("All");
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [showMobileSearchDropdown, setShowMobileSearchDropdown] = useState(false);

  // Reservation Modal & Booking Flow State
  const [bookingRestaurant, setBookingRestaurant] = useState(null);
  const [bookingSuccess, setBookingSuccess] = useState(null);
  const [bookingLoading, setBookingLoading] = useState(false);

  // Restaurant Tables & Rooms State (Loaded for active booking modal)
  const [restaurantTables, setRestaurantTables] = useState([]);
  const [restaurantRooms, setRestaurantRooms] = useState([]);
  const [existingReservations, setExistingReservations] = useState([]);

  // Customer Authentication & Profile State
  const [loggedCustomer, setLoggedCustomer] = useState(() => {
    try {
      const saved = localStorage.getItem("ttc_logged_customer");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // Auth / Sign Up Modal Triggered on "Confirm Reservation"
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState("signup"); // "signup" or "login"
  const [authForm, setAuthForm] = useState({
    name: "",
    phone: "",
    email: "",
  });

  // My Bookings History Modal State
  const [showMyBookingsModal, setShowMyBookingsModal] = useState(false);
  const [myBookingsList, setMyBookingsList] = useState([]);

  // Booking Form State (Only Date, Guests, Time & Room Preference - No contact fields initially)
  const [bookingForm, setBookingForm] = useState({
    date: todayDateStr,
    guests: 4,
    timeSlot: "20:00",
    mealType: "Dinner",
    roomPreference: "ALL", // "ALL", "AC Family Hall", etc.
    notes: "",
  });

  // Preloaded fallback restaurants in case database has only 1 restaurant initially
  const defaultFallbackRestaurants = [
    {
      id: 9,
      name: "Vikas Resto & Family Dining",
      city: "Sangli",
      state: "Maharashtra",
      address: "Balewadi High Street, Sangli - 415306",
      cuisine_type: "North Indian, Maharashtrian & Mughlai",
      description: "Authentic multi-cuisine dining with premium AC family hall and rooftop garden.",
      opening_time: "11:00 AM",
      closing_time: "11:00 PM",
      capacity: 80,
      status: "ACTIVE",
      rating: "4.8",
      reviewsCount: 142,
      priceRange: "₹₹",
      image: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800&auto=format&fit=crop&q=80",
    },
    {
      id: 101,
      name: "The Royal Heritage Kitchen",
      city: "Pune",
      state: "Maharashtra",
      address: "Koregaon Park, Lane 7, Pune - 411001",
      cuisine_type: "Fine Dining, North Indian & Continental",
      description: "Elegant fine-dining ambiance with vintage chandeliers and curated wine pairings.",
      opening_time: "12:00 PM",
      closing_time: "11:30 PM",
      capacity: 120,
      status: "ACTIVE",
      rating: "4.9",
      reviewsCount: 328,
      priceRange: "₹₹₹",
      image: "https://images.unsplash.com/photo-1550966871-3ed3cdb5ed0c?w=800&auto=format&fit=crop&q=80",
    },
    {
      id: 102,
      name: "Saffron Terrace & Sky Bar",
      city: "Pune",
      state: "Maharashtra",
      address: "Baner Pashan Link Road, Pune - 411045",
      cuisine_type: "Tandoori, Mughlai & Cocktails",
      description: "Sunset rooftop views with live acoustic music and chef's signature kebabs.",
      opening_time: "06:00 PM",
      closing_time: "01:00 AM",
      capacity: 65,
      status: "ACTIVE",
      rating: "4.7",
      reviewsCount: 215,
      priceRange: "₹₹₹",
      image: "https://images.unsplash.com/photo-1544025162-d76694265947?w=800&auto=format&fit=crop&q=80",
    },
    {
      id: 103,
      name: "Dakshin Delight & Cafe",
      city: "Bengaluru",
      state: "Karnataka",
      address: "Indiranagar 100ft Road, Bengaluru - 560038",
      cuisine_type: "South Indian, Coastal & Filter Coffee",
      description: "Traditional banana leaf dining, coastal curries, and iconic filter coffee.",
      opening_time: "07:30 AM",
      closing_time: "10:30 PM",
      capacity: 90,
      status: "ACTIVE",
      rating: "4.8",
      reviewsCount: 489,
      priceRange: "₹₹",
      image: "https://images.unsplash.com/photo-1552566626-52f8b828add9?w=800&auto=format&fit=crop&q=80",
    },
    {
      id: 104,
      name: "Breeze Bay Bistro",
      city: "Mumbai",
      state: "Maharashtra",
      address: "Marine Drive, Churchgate, Mumbai - 400020",
      cuisine_type: "Seafood, Italian & Cafe",
      description: "Sea-facing dining experience featuring wood-fired pizzas and fresh bay catch.",
      opening_time: "11:30 AM",
      closing_time: "12:00 AM",
      capacity: 110,
      status: "ACTIVE",
      rating: "4.9",
      reviewsCount: 512,
      priceRange: "₹₹₹₹",
      image: "https://images.unsplash.com/photo-1559339352-11d035aa65de?w=800&auto=format&fit=crop&q=80",
    },
  ];

  // 1. Fetch Live Restaurants from API
  useEffect(() => {
    const loadRestaurants = async () => {
      setLoading(true);
      try {
        const response = await getAllRestaurants();
        const apiData = Array.isArray(response.data)
          ? response.data
          : response.data?.data || [];

        if (apiData.length > 0) {
          const formatted = apiData.map((item, index) => ({
            ...item,
            rating: item.rating || "4.8",
            reviewsCount: item.reviewsCount || 100 + index * 35,
            priceRange: item.priceRange || "₹₹",
            image:
              item.image && item.image.length > 20
                ? item.image
                : defaultFallbackRestaurants[index % defaultFallbackRestaurants.length].image,
            cuisine_type:
              item.cuisine_type || item.description || "Multi-cuisine Dining",
          }));
          setRestaurants(formatted);
        } else {
          setRestaurants(defaultFallbackRestaurants);
        }
      } catch (err) {
        console.log("Using fallback restaurants:", err);
        setRestaurants(defaultFallbackRestaurants);
      } finally {
        setLoading(false);
      }
    };

    loadRestaurants();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Helper to extract clean 10 digits from any phone format
  const cleanPhoneDigits = (val) => String(val || "").replace(/[^0-9]/g, "").slice(-10);

  // Sync customer bookings from localStorage & live MySQL API
  const loadCustomerBookings = async (overridePhone = "") => {
    try {
      // 1. Read from customer's own saved bookings
      const rawCustomerBookings = JSON.parse(
        localStorage.getItem("ttc_customer_bookings") || "[]"
      );

      // 2. Scan all restaurant reservations stored in localStorage
      const localRestoBookings = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("ttc_reservations_")) {
          try {
            const items = JSON.parse(localStorage.getItem(key) || "[]");
            if (Array.isArray(items)) {
              localRestoBookings.push(...items);
            }
          } catch (_) {}
        }
      }

      // 3. Fetch live reservations from MySQL DB API for active restaurants
      const apiBookings = [];
      try {
        const targetIds = [9]; // Default primary restaurant
        if (restaurants && restaurants.length > 0) {
          restaurants.forEach((r) => {
            if (r.id && !targetIds.includes(r.id)) targetIds.push(r.id);
          });
        }
        const apiResults = await Promise.allSettled(
          targetIds.slice(0, 5).map((id) => getReservations(id))
        );
        apiResults.forEach((res, idx) => {
          if (res.status === "fulfilled") {
            const raw = Array.isArray(res.value?.data?.data)
              ? res.value.data.data
              : Array.isArray(res.value?.data)
              ? res.value.data
              : [];
            const rId = targetIds[idx];
            const rObj = restaurants.find((r) => r.id === rId);
            raw.forEach((item) => {
              apiBookings.push({
                bookingRef: item.booking_ref || `RES-${item.id}`,
                restaurantId: item.restaurant_id || rId,
                restaurantName: rObj?.name || item.restaurant_name || `Restaurant #${rId}`,
                restaurantCity: rObj?.city || item.city || "Pune",
                restaurantAddress: rObj?.address || "",
                date: item.reservation_date || item.date,
                time: item.reservation_time ? item.reservation_time.substring(0, 5) : item.time,
                guests: Number(item.guests || 2),
                table: item.table_number || item.table,
                table_number: item.table_number || item.table,
                allocatedTable: item.table_number || item.table,
                allocatedRoom: item.room_name || item.room || "Main Dining",
                room: item.room_name || item.room || "Main Dining",
                tableCapacity: 4,
                guestName: item.guest_name || item.customer || item.name || "",
                phone: item.phone || "",
                email: item.email || "",
                notes: item.special_requests || item.notes || "",
                status: item.status || "Confirmed",
                createdAt: item.created_at || new Date().toISOString(),
              });
            });
          }
        });
      } catch (apiErr) {
        console.warn("Could not fetch API reservations for customer history:", apiErr);
      }

      // 4. Combine and deduplicate
      const combined = [...rawCustomerBookings, ...localRestoBookings, ...apiBookings];
      const seen = new Set();
      const uniqueBookings = [];
      for (const b of combined) {
        if (!b) continue;
        const ref = b.bookingRef || `${b.date}_${b.time}_${b.table_number || b.table}_${b.phone}`;
        if (!seen.has(ref)) {
          seen.add(ref);
          uniqueBookings.push(b);
        }
      }

      // 5. Match strictly by customer's 10-digit phone number
      const targetPhone = overridePhone || loggedCustomer?.phone || "";
      const targetDigits = cleanPhoneDigits(targetPhone);

      // STRICT PRIVACY: If customer is NOT logged in and no phone is supplied, NEVER show any bookings!
      if (!targetDigits) {
        setMyBookingsList([]);
        return;
      }

      // Filter strictly by the customer's exact 10-digit phone number (NEVER by name substrings!)
      const matched = uniqueBookings.filter((b) => {
        const bDigits = cleanPhoneDigits(b.phone);
        return Boolean(targetDigits && bDigits && bDigits === targetDigits);
      });

      setMyBookingsList(matched);
    } catch (e) {
      console.error("Error reading customer bookings:", e);
    }
  };

  useEffect(() => {
    loadCustomerBookings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedCustomer]);

  // Extract Unique Cities for dropdown
  const uniqueCities = [
    "All",
    ...Array.from(
      new Set(restaurants.map((r) => r.city?.trim()).filter(Boolean))
    ),
  ];

  // Helper when user selects a city / location
  const handleCitySelect = (city) => {
    setSelectedCity(city);
    setSearchKeyword("");
    setShowSearchDropdown(false);
    setShowMobileSearchDropdown(false);
  };

  // Restaurants belonging strictly to the selected location
  const locationRestaurants = useMemo(() => {
    if (!selectedCity || selectedCity === "All") {
      return restaurants;
    }
    const target = selectedCity.trim().toLowerCase();
    return restaurants.filter(
      (r) =>
        r.city?.trim().toLowerCase() === target ||
        r.address?.toLowerCase().includes(target)
    );
  }, [restaurants, selectedCity]);

  // Search dropdown suggestions: from locationRestaurants, filtered by searchKeyword if typed
  const searchSuggestions = useMemo(() => {
    if (!searchKeyword) {
      return locationRestaurants;
    }
    const q = searchKeyword.toLowerCase().trim();
    return locationRestaurants.filter(
      (r) =>
        r.name?.toLowerCase().includes(q) ||
        r.cuisine_type?.toLowerCase().includes(q) ||
        r.address?.toLowerCase().includes(q)
    );
  }, [locationRestaurants, searchKeyword]);

  // Filter restaurants by city, search keyword, and cuisine for card display
  const filteredRestaurants = restaurants.filter((r) => {
    const targetCity = selectedCity?.trim().toLowerCase();
    const matchesCity =
      selectedCity === "All" ||
      r.city?.trim().toLowerCase() === targetCity ||
      r.address?.toLowerCase().includes(targetCity);

    const matchesKeyword =
      !searchKeyword ||
      r.name?.toLowerCase().includes(searchKeyword.toLowerCase()) ||
      r.cuisine_type?.toLowerCase().includes(searchKeyword.toLowerCase()) ||
      r.address?.toLowerCase().includes(searchKeyword.toLowerCase());

    const matchesCuisine =
      selectedCuisine === "All" ||
      r.cuisine_type?.toLowerCase().includes(selectedCuisine.toLowerCase());

    return matchesCity && matchesKeyword && matchesCuisine;
  });

  // Dynamic Restaurant Slot Settings & Shifts State
  const [restaurantSlotConfig, setRestaurantSlotConfig] = useState({
    settings: {
      slot_interval: 30,
      dining_duration: 75,
      min_advance_minutes: 30,
      max_advance_days: 15,
      max_tables_per_slot: 0,
      buffer_minutes: 10,
    },
    shifts: [
      { shift_name: "Lunch", start_time: "12:00", end_time: "15:30", is_active: 1, day_of_week: "ALL" },
      { shift_name: "Dinner", start_time: "19:00", end_time: "23:00", is_active: 1, day_of_week: "ALL" },
    ],
    blackout_dates: [],
  });

  // Calculate dynamic shifts and generated slots based on selected date & restaurant settings
  const dynamicShifts = useMemo(() => {
    if (!bookingRestaurant) return { isBlackout: false, blackoutReason: "", shifts: [] };

    const targetDate = bookingForm.date || todayDateStr;

    // 1. Blackout date check
    const blackoutMatch = (restaurantSlotConfig.blackout_dates || []).find(
      (b) => b.blackout_date === targetDate && (Number(b.is_full_day) === 1 || b.is_full_day === true)
    );
    if (blackoutMatch) {
      return {
        isBlackout: true,
        blackoutReason: blackoutMatch.reason || "हॉटेल आज बंद आहे (Holiday / Closed)",
        shifts: [],
      };
    }

    // 2. Determine Day of Week
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const targetDateObj = new Date(targetDate + "T00:00:00");
    const dayOfWeek = dayNames[targetDateObj.getDay()] || "ALL";
    const isWeekend = dayOfWeek === "Saturday" || dayOfWeek === "Sunday";

    // 3. Past-time check for today
    const isToday = targetDate === todayDateStr;
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const minAdvance = Number(restaurantSlotConfig.settings?.min_advance_minutes) || 0;
    const interval = Number(restaurantSlotConfig.settings?.slot_interval) || 30;

    const resultShifts = [];

    (restaurantSlotConfig.shifts || []).forEach((shift) => {
      if (Number(shift.is_active) === 0) return;

      const shiftDay = shift.day_of_week || "ALL";
      if (shiftDay !== "ALL") {
        if (shiftDay === "WEEKDAYS" && isWeekend) return;
        if (shiftDay === "WEEKENDS" && !isWeekend) return;
        if (shiftDay !== "WEEKDAYS" && shiftDay !== "WEEKENDS" && shiftDay.toLowerCase() !== dayOfWeek.toLowerCase()) return;
      }

      const [startH, startM] = (shift.start_time || "12:00").split(":").map(Number);
      const [endH, endM] = (shift.end_time || "15:30").split(":").map(Number);

      let slotMin = startH * 60 + (startM || 0);
      const endMin = endH * 60 + (endM || 0);

      const slotItems = [];
      while (slotMin <= endMin) {
        const h = Math.floor(slotMin / 60);
        const m = slotMin % 60;
        const timeStr = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;

        const isPast = isToday && slotMin < currentMinutes + minAdvance;

        slotItems.push({
          time: timeStr,
          isPast: isPast,
        });

        slotMin += interval;
      }

      if (slotItems.length > 0) {
        const icon =
          shift.shift_name.toLowerCase().includes("lunch")
            ? "☀️"
            : shift.shift_name.toLowerCase().includes("dinner")
            ? "🌙"
            : shift.shift_name.toLowerCase().includes("break")
            ? "🍳"
            : "☕";

        resultShifts.push({
          shift_name: shift.shift_name,
          icon: icon,
          slots: slotItems,
        });
      }
    });

    return {
      isBlackout: false,
      blackoutReason: "",
      shifts: resultShifts,
    };
  }, [bookingRestaurant, bookingForm.date, todayDateStr, restaurantSlotConfig]);

  // Auto-select first available slot if current selected slot is not in the generated list or is past
  useEffect(() => {
    if (!bookingRestaurant || dynamicShifts.isBlackout || dynamicShifts.shifts.length === 0) return;

    const allSlots = dynamicShifts.shifts.flatMap((s) => s.slots);
    const validSlots = allSlots.filter((s) => !s.isPast);

    if (validSlots.length > 0) {
      const isCurrentValid = validSlots.some((s) => s.time === bookingForm.timeSlot);
      if (!isCurrentValid) {
        const firstSlot = validSlots[0].time;
        const matchingShift = dynamicShifts.shifts.find((s) =>
          s.slots.some((sl) => sl.time === firstSlot)
        );
        setBookingForm((prev) => ({
          ...prev,
          timeSlot: firstSlot,
          mealType: matchingShift ? matchingShift.shift_name : prev.mealType,
        }));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dynamicShifts, bookingRestaurant]);

  // Max booking date calculated from settings
  const maxBookingDate = useMemo(() => {
    const maxDays = Number(restaurantSlotConfig.settings?.max_advance_days) || 30;
    const d = new Date();
    d.setDate(d.getDate() + maxDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }, [restaurantSlotConfig.settings?.max_advance_days]);

  // Open Reservation Modal & Load Tables/Rooms for that Restaurant strictly from Database API
  const handleOpenBooking = async (restaurant, preferredSlot = null) => {
    setBookingRestaurant(restaurant);
    setBookingSuccess(null);

    // Initial slot config from cache or default
    const rId = String(restaurant.id);
    let initialConfig = {
      settings: {
        slot_interval: 30,
        dining_duration: 75,
        min_advance_minutes: 30,
        max_advance_days: 15,
        max_tables_per_slot: 0,
        buffer_minutes: 10,
      },
      shifts: [
        { shift_name: "Lunch", start_time: "12:00", end_time: "15:30", is_active: 1, day_of_week: "ALL" },
        { shift_name: "Dinner", start_time: "19:00", end_time: "23:00", is_active: 1, day_of_week: "ALL" },
      ],
      blackout_dates: [],
    };

    const cachedConfig = localStorage.getItem(`ttc_slot_config_${rId}`);
    if (cachedConfig) {
      try {
        const p = JSON.parse(cachedConfig);
        if (p.settings) initialConfig.settings = { ...initialConfig.settings, ...p.settings };
        if (Array.isArray(p.shifts) && p.shifts.length > 0) initialConfig.shifts = p.shifts;
        if (Array.isArray(p.blackout_dates)) initialConfig.blackout_dates = p.blackout_dates;
      } catch (e) {}
    }

    setRestaurantSlotConfig(initialConfig);

    // Initial form state
    setBookingForm({
      date: selectedDate,
      guests: selectedGuests,
      timeSlot: preferredSlot || "20:00",
      mealType: "Dinner",
      roomPreference: "ALL",
      notes: "",
    });

    // Fetch Rooms, Tables, Live Reservations & Slot Settings strictly from Database API
    try {
      const [roomsRes, tablesRes, resRes, slotRes] = await Promise.allSettled([
        getRooms(restaurant.id),
        getTables(restaurant.id),
        getReservations(restaurant.id),
        getSlotSettings(restaurant.id),
      ]);

      // 1. Process Rooms strictly from Database API
      let uniqueRooms = [];
      const roomMap = {};
      if (roomsRes.status === "fulfilled") {
        const rawRooms = Array.isArray(roomsRes.value?.data?.data)
          ? roomsRes.value.data.data
          : Array.isArray(roomsRes.value?.data?.rooms)
          ? roomsRes.value.data.rooms
          : Array.isArray(roomsRes.value?.data)
          ? roomsRes.value.data
          : [];
        rawRooms.forEach((r) => {
          if (r.id) roomMap[String(r.id)] = r.name || r.room_name;
        });
        uniqueRooms = rawRooms.map((r) => r.name || r.room_name).filter(Boolean);
      }

      // 2. Process Tables strictly from Database API
      let tablesList = [];
      if (tablesRes.status === "fulfilled") {
        const rawTables = Array.isArray(tablesRes.value?.data?.data)
          ? tablesRes.value.data.data
          : Array.isArray(tablesRes.value?.data?.tables)
          ? tablesRes.value.data.tables
          : Array.isArray(tablesRes.value?.data)
          ? tablesRes.value.data
          : [];

        if (rawTables.length > 0) {
          tablesList = rawTables.map((t) => {
            const rName =
              t.roomName ||
              t.room_name ||
              roomMap[String(t.room_id || t.roomId)] ||
              t.room ||
              uniqueRooms[0] ||
              "Main Hall";
            return {
              id: t.id || t.table_id,
              table_number: t.table_number || t.tableNumber || t.name || `Table ${t.id}`,
              room: rName,
              capacity: Number(t.capacity || t.seats || 4),
            };
          });
        }
      }

      setRestaurantTables(tablesList);
      setRestaurantRooms(uniqueRooms);

      // 3. Process Live Reservations from Database API
      let existing = [];
      if (resRes.status === "fulfilled" && resRes.value?.data?.status === "success") {
        const dbReservations = Array.isArray(resRes.value.data.data) ? resRes.value.data.data : [];
        if (dbReservations.length > 0) {
          existing = dbReservations.map((r) => ({
            id: r.booking_ref || `#${r.id}`,
            date: r.reservation_date,
            time: r.reservation_time,
            guests: Number(r.guests),
            table: r.table_number,
            room: r.room_name,
            customer: r.guest_name,
            phone: r.phone,
            status: r.status,
          }));
        }
      }
      setExistingReservations(existing);

      // 4. Process Slot Settings from API
      if (slotRes.status === "fulfilled" && slotRes.value?.data?.status === "success") {
        const d = slotRes.value.data.data;
        if (d) {
          const loadedConfig = {
            settings: { ...initialConfig.settings, ...(d.settings || {}) },
            shifts: Array.isArray(d.shifts) && d.shifts.length > 0 ? d.shifts : initialConfig.shifts,
            blackout_dates: Array.isArray(d.blackout_dates) ? d.blackout_dates : [],
          };
          setRestaurantSlotConfig(loadedConfig);
          localStorage.setItem(`ttc_slot_config_${rId}`, JSON.stringify(loadedConfig));
        }
      }
    } catch (e) {
      console.error("Error loading live database tables:", e);
      setRestaurantTables([]);
      setRestaurantRooms([]);
      setExistingReservations([]);
    }
  };

  // Helper to normalize time format (e.g. "20:00:00", "08:00 PM", "20:00" -> "20:00")
  const normalizeTimeSlot = (tStr) => {
    if (!tStr) return "";
    let s = String(tStr).trim().toLowerCase();
    if (s.includes(":")) {
      const parts = s.split(":");
      let h = parseInt(parts[0], 10);
      let m = parts[1].replace(/[^0-9]/g, "");
      if (s.includes("pm") && h < 12) h += 12;
      if (s.includes("am") && h === 12) h = 0;
      return `${String(h).padStart(2, "0")}:${m.substring(0, 2).padStart(2, "0")}`;
    }
    return s;
  };

  // ========================================================
  // 🧠 AVAILABILITY & AUTO-ALLOCATION LOGIC (बुकिंग उपलब्धता इंजिन)
  // ========================================================
  const checkAvailabilityForSlot = (slot, guestsCount, roomPref = "ALL") => {
    if (!restaurantTables || restaurantTables.length === 0) {
      return {
        isAvailable: false,
        tablesLeft: 0,
        allocatedTable: null,
      };
    }

    const requestedNormTime = normalizeTimeSlot(slot);

    // Identify which tables are already occupied/reserved for this date & slot
    const bookedTableSet = new Set();
    existingReservations.forEach((res) => {
      // Ignore cancelled bookings
      if (res.status === "Cancelled" || res.status === "CANCELLED") return;

      const resDate = String(res.date || res.reservation_date || "").trim();
      const targetDate = String(bookingForm.date).trim();

      if (resDate === targetDate) {
        const resNormTime = normalizeTimeSlot(res.time || res.reservation_time || res.timeSlot);

        // If time matches requested slot
        if (resNormTime === requestedNormTime) {
          const tableIdentifiers = [
            res.table,
            res.table_number,
            res.allocatedTable,
            res.tableNumber,
            res.tableId,
            res.table_id,
          ].filter(Boolean);

          tableIdentifiers.forEach((ident) => {
            bookedTableSet.add(String(ident).toLowerCase().trim());
          });
        }
      }
    });

    // 1. Filter tables that have enough capacity for the party size
    let eligibleTables = restaurantTables.filter((t) => t.capacity >= guestsCount);

    // 2. If room preference is specified, filter by room
    if (roomPref !== "ALL") {
      eligibleTables = eligibleTables.filter((t) => t.room === roomPref);
    }

    // 3. Remove booked tables so the exact same table CANNOT be booked twice!
    const freeTables = eligibleTables.filter((t) => {
      const tNum = String(t.table_number || t.tableNumber || t.name || "").toLowerCase().trim();
      const tId = String(t.id || "").toLowerCase().trim();
      return !bookedTableSet.has(tNum) && !bookedTableSet.has(tId);
    });

    // 4. Optimal Table Allocation: Sort by capacity ascending
    freeTables.sort((a, b) => a.capacity - b.capacity);
    const bestTable = freeTables.length > 0 ? freeTables[0] : null;

    const maxTables = Number(restaurantSlotConfig.settings?.max_tables_per_slot) || 0;
    const isSlotCapped = maxTables > 0 && bookedTableSet.size >= maxTables;

    return {
      isAvailable: freeTables.length > 0 && !isSlotCapped,
      tablesLeft: maxTables > 0 ? Math.max(0, Math.min(freeTables.length, maxTables - bookedTableSet.size)) : freeTables.length,
      allocatedTable: bestTable,
    };
  };

  // Current selected slot's live availability status
  const currentSlotAvailability = useMemo(() => {
    return checkAvailabilityForSlot(
      bookingForm.timeSlot,
      Number(bookingForm.guests),
      bookingForm.roomPreference
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    bookingForm.timeSlot,
    bookingForm.guests,
    bookingForm.roomPreference,
    bookingForm.date,
    restaurantTables,
    existingReservations,
  ]);

  // ========================================================
  // ⚡ PROCEED TO BOOK (When customer clicks "Confirm Reservation / पुढे चला")
  // ========================================================
  const handleProceedToBook = (e) => {
    e.preventDefault();

    if (bookingForm.date < todayDateStr) {
      alert("मागील तारखेसाठी टेबल बुक करता येत नाही. कृपया आजची किंवा पुढील तारीख निवडा.");
      return;
    }

    if (!restaurantTables || restaurantTables.length === 0) {
      alert("क्षमस्व! या रेस्टॉरंटमध्ये सध्या कोणतीही टेबल्स उपलब्ध नाहीत. कृपया रेस्टॉरंट ॲडमिनशी संपर्क साधा.");
      return;
    }

    if (!currentSlotAvailability.isAvailable || !currentSlotAvailability.allocatedTable) {
      alert("क्षमस्व! या वेळेसाठी सर्व टेबल्स बुक आहेत. कृपया पर्यायी वेळ किंवा दुसरी रूम निवडा.");
      return;
    }

    // If customer is ALREADY logged in / signed up -> directly execute reservation!
    if (loggedCustomer && loggedCustomer.name && loggedCustomer.phone) {
      executeReservation(loggedCustomer);
    } else {
      // If customer is NOT logged in -> Open Sign Up / Quick Login Popup Modal!
      setShowAuthModal(true);
    }
  };

  // ========================================================
  // 🚀 EXECUTE FINAL RESERVATION & SAVE TO DATABASE + LOCAL STORAGE
  // ========================================================
  const executeReservation = async (customer) => {
    // Ensure assigned table is available (use currentSlotAvailability or re-evaluate slot)
    const assigned =
      currentSlotAvailability?.allocatedTable ||
      checkAvailabilityForSlot(
        bookingForm.timeSlot,
        Number(bookingForm.guests),
        bookingForm.roomPreference
      )?.allocatedTable;

    if (!bookingRestaurant || !assigned) {
      console.warn("No restaurant or table selected for reservation.");
      alert("क्षमस्व! टेबल निवडले गेले नाही किंवा उपलब्ध नाही. कृपया वेळ बदलून पुन्हा प्रयत्न करा.");
      return;
    }

    setBookingLoading(true);

    const bookingRef = "res_" + Date.now().toString(36) + "_" + Math.random().toString(36).substring(2, 6);

    const newReservation = {
      bookingRef,
      restaurantId: bookingRestaurant.id,
      restaurantName: bookingRestaurant.name,
      restaurantCity: bookingRestaurant.city,
      restaurantAddress: bookingRestaurant.address,
      date: bookingForm.date,
      time: bookingForm.timeSlot,
      guests: Number(bookingForm.guests),
      table: assigned.table_number,
      table_number: assigned.table_number,
      allocatedTable: assigned.table_number,
      allocatedRoom: assigned.room,
      room: assigned.room,
      tableCapacity: assigned.capacity,
      guestName: customer.name.trim(),
      phone: customer.phone.trim(),
      email: customer.email?.trim() || "",
      notes: bookingForm.notes?.trim() || "",
      status: "Confirmed",
      createdAt: new Date().toISOString(),
    };

    // 1. Call Backend MySQL API (add_reservation.php)
    try {
      const res = await createReservation({
        booking_ref: bookingRef,
        restaurant_id: bookingRestaurant.id,
        table_number: assigned.table_number,
        room_name: assigned.room,
        reservation_date: bookingForm.date,
        reservation_time: bookingForm.timeSlot,
        guests: Number(bookingForm.guests),
        guest_name: customer.name.trim(),
        phone: customer.phone.trim(),
        email: customer.email?.trim() || "",
        special_requests: bookingForm.notes?.trim() || "",
        status: "Confirmed",
      });
      console.log("Reservation created on live MySQL DB:", res);
    } catch (apiErr) {
      console.error("Backend API reservation error:", apiErr);
      alert("⚠️ डेटाबेसवर बुकिंग सेव्ह करताना अडचण आली: " + (apiErr?.response?.data?.message || apiErr?.message || "सर्व्हर एरर"));
    }

    // 2. Save into Customer's Booking History for customer portal
    try {
      const savedCustomerBookings = JSON.parse(
        localStorage.getItem("ttc_customer_bookings") || "[]"
      );
      savedCustomerBookings.unshift(newReservation);
      localStorage.setItem("ttc_customer_bookings", JSON.stringify(savedCustomerBookings));

      // Also save into restaurant-specific localStorage for instant sync with Admin Panel
      if (bookingRestaurant?.id) {
        const restoStorageKey = `ttc_reservations_${bookingRestaurant.id}`;
        const existingRestoReservations = JSON.parse(
          localStorage.getItem(restoStorageKey) || "[]"
        );
        existingRestoReservations.unshift(newReservation);
        localStorage.setItem(restoStorageKey, JSON.stringify(existingRestoReservations));
      }

      // Update state
      setExistingReservations((prev) => [newReservation, ...prev]);
      loadCustomerBookings(customer.phone.trim());
    } catch (e) {
      console.error("Storage error:", e);
    }

    setShowAuthModal(false);
    setTimeout(() => {
      setBookingLoading(false);
      setBookingSuccess(newReservation);
    }, 400);
  };

  // ========================================================
  // 📝 HANDLE CUSTOMER SIGN UP / LOGIN SUBMIT
  // ========================================================
  const handleAuthSubmit = (e) => {
    e.preventDefault();
    const phoneInput = authForm.phone.trim();
    if (!phoneInput) {
      alert("कृपया मोबाईल नंबर प्रविष्ट करा.");
      return;
    }

    let customerName = authForm.name.trim();
    let customerEmail = authForm.email?.trim() || "";

    // 1. Check if customer already exists in registered directory or previous reservations
    let existing = null;
    try {
      const custDir = JSON.parse(localStorage.getItem("ttc_registered_customers") || "[]");
      existing = custDir.find(
        (c) => cleanPhoneDigits(c.phone) === cleanPhoneDigits(phoneInput)
      );
    } catch (_) {}

    if (!existing) {
      try {
        const prevRes = existingReservations.find(
          (r) => cleanPhoneDigits(r.phone) === cleanPhoneDigits(phoneInput)
        );
        if (prevRes && (prevRes.customer || prevRes.guestName || prevRes.name)) {
          existing = {
            id: "cust_" + Date.now(),
            name: prevRes.customer || prevRes.guestName || prevRes.name,
            phone: phoneInput,
            email: prevRes.email || "",
          };
        }
      } catch (_) {}
    }

    // 2. Strict Check for "Sign In (लॉगिन)":
    // If user chose "Login", they MUST have an existing account!
    if (authMode === "login") {
      if (!existing) {
        alert("⚠️ हा मोबाईल नंबर आधी नोंदणीकृत नाही. कृपया 'नवीन ग्राहक (Sign Up)' निवडून आपले नाव प्रविष्ट करा.");
        setAuthMode("signup");
        return;
      }
      customerName = existing.name || customerName;
      customerEmail = existing.email || customerEmail;
    } else {
      // For "Sign Up (नवीन ग्राहक)", Full Name is strictly required
      if (!customerName) {
        alert("कृपया आपले पूर्ण नाव प्रविष्ट करा.");
        return;
      }
    }

    const customerObj = {
      id: existing?.id || "cust_" + Date.now(),
      name: customerName,
      phone: phoneInput,
      email: customerEmail,
      created_at: existing?.created_at || new Date().toISOString(),
    };

    // Save active customer in localStorage
    localStorage.setItem("ttc_logged_customer", JSON.stringify(customerObj));
    setLoggedCustomer(customerObj);

    // Also maintain registered customers directory
    try {
      const custDir = JSON.parse(localStorage.getItem("ttc_registered_customers") || "[]");
      const existsIndex = custDir.findIndex(
        (c) => cleanPhoneDigits(c.phone) === cleanPhoneDigits(customerObj.phone)
      );
      if (existsIndex >= 0) {
        custDir[existsIndex] = { ...custDir[existsIndex], ...customerObj };
      } else {
        custDir.unshift(customerObj);
      }
      localStorage.setItem("ttc_registered_customers", JSON.stringify(custDir));
    } catch (err) {
      console.error(err);
    }

    setShowAuthModal(false);
    loadCustomerBookings(customerObj.phone);

    // If a restaurant booking was in progress, execute reservation.
    // Otherwise, simply show the customer dashboard with their bookings!
    if (bookingRestaurant) {
      executeReservation(customerObj);
    } else {
      setShowMyBookingsModal(true);
    }
  };

  // Handle Logout
  const handleCustomerLogout = () => {
    localStorage.removeItem("ttc_logged_customer");
    setLoggedCustomer(null);
    setMyBookingsList([]);
    setShowMyBookingsModal(false);
  };

  return (
    <div className="min-h-screen bg-white text-gray-900 font-sans selection:bg-orange-100 selection:text-orange-900 pb-28 sm:pb-0">
      {/* ================= TOP NAVIGATION BAR ================= */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-gray-100 px-3.5 sm:px-6 lg:px-12 py-3 sm:py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          {/* Brand Logo (Enlarged & Prominent) */}
          <div
            onClick={() => {
              setSelectedCity("All");
              setSearchKeyword("");
            }}
            className="flex items-center gap-2.5 sm:gap-3 cursor-pointer group shrink-0"
          >
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-tr from-[#FF5200] to-[#E23744] text-white flex items-center justify-center font-black text-2xl sm:text-3xl shadow-md shadow-orange-500/30 group-hover:scale-105 transition-transform">
              T
            </div>
            <div>
              <div className="flex items-center">
                <span className="text-2xl sm:text-3xl font-black text-gray-950 tracking-tight leading-none">
                  Table
                </span>
                <span className="text-2xl sm:text-3xl font-black text-[#FF5200] tracking-tight leading-none">
                  Connect
                </span>
              </div>
              <span className="text-[10px] uppercase font-extrabold tracking-wider text-[#FF5200] block mt-0.5">
                Table Booking & Dining
              </span>
            </div>
          </div>

          {/* Quick City Selector Pill in Nav */}
          <div className="hidden md:flex items-center gap-2 bg-[#F8F9FA] hover:bg-orange-50/40 px-3.5 py-1.5 rounded-full border border-gray-200 transition">
            <span className="text-xs text-[#FF5200]">📍</span>
            <span className="text-xs font-bold text-gray-500">City:</span>
            <select
              value={selectedCity}
              onChange={(e) => handleCitySelect(e.target.value)}
              className="text-xs font-bold text-gray-900 bg-transparent outline-none cursor-pointer"
            >
              {uniqueCities.map((city) => (
                <option key={city} value={city}>
                  {city === "All" ? "All Locations" : city}
                </option>
              ))}
            </select>
          </div>

          {/* Right Action Links: Customer Profile, My Bookings & Partner Login */}
          <div className="flex items-center gap-1.5 sm:gap-3">
            {/* My Bookings History Button */}
            <button
              onClick={() => {
                if (!loggedCustomer) {
                  setAuthMode("login");
                  setShowAuthModal(true);
                  return;
                }
                loadCustomerBookings();
                setShowMyBookingsModal(true);
              }}
              className="px-3 sm:px-3.5 py-1.5 bg-[#F8F9FA] hover:bg-orange-50 border border-gray-200 hover:border-orange-300 text-gray-900 text-xs font-bold rounded-full shadow-2xs transition cursor-pointer flex items-center gap-1.5"
            >
              <span>📋</span>
              <span className="hidden sm:inline">My Bookings</span>
              {loggedCustomer && myBookingsList.length > 0 && (
                <span className="w-4 h-4 rounded-full bg-[#FF5200] text-white text-[10px] flex items-center justify-center font-bold">
                  {myBookingsList.length}
                </span>
              )}
            </button>

            {/* Customer Login / User Profile Pill (Click opens Profile & Bookings modal; no accidental cross removal) */}
            {loggedCustomer ? (
              <button
                onClick={() => {
                  loadCustomerBookings();
                  setShowMyBookingsModal(true);
                }}
                title="माझे प्रोफाइल व बुकिंग्ज (My Profile & Bookings)"
                className="hidden md:flex items-center gap-2 bg-orange-50 hover:bg-orange-100 border border-orange-200 px-3 py-1.5 rounded-full text-xs font-bold text-gray-900 transition-all cursor-pointer shadow-2xs hover:shadow-xs active:scale-95"
              >
                <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#FF5200] text-white flex items-center justify-center text-[10px] sm:text-[11px] font-bold shadow-2xs">
                  {loggedCustomer.name.charAt(0).toUpperCase()}
                </span>
                <span className="max-w-[90px] truncate sm:max-w-none">
                  {loggedCustomer.name.split(" ")[0]}
                </span>
                <span className="text-[10px] text-gray-500 font-normal">▼</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  setAuthMode("signup");
                  setShowAuthModal(true);
                }}
                className="hidden sm:inline-flex px-3.5 py-1.5 text-xs font-bold text-gray-700 hover:text-[#FF5200] transition cursor-pointer"
              >
                Sign In
              </button>
            )}

            {/* Partner Login */}
            <button
              onClick={() => navigate("/login")}
              className="px-3 sm:px-4 py-1.5 sm:py-2 bg-gray-950 hover:bg-black text-white text-xs font-bold rounded-full shadow-xs transition-all duration-200 cursor-pointer flex items-center gap-1"
            >
              <span className="hidden xs:inline">Partner</span>
              <span>Login</span>
              <span className="text-[#FF5200]">→</span>
            </button>
          </div>
        </div>
      </header>

      {/* ================= SUB-NAVBAR FULL-WIDTH SEARCH BAR ================= */}
      <div className="bg-white border-b border-gray-100 px-3.5 sm:px-6 lg:px-12 py-2.5 sticky top-[57px] sm:top-[65px] z-30 backdrop-blur-md bg-white/95 shadow-2xs">
        <div className="max-w-7xl mx-auto">
          {/* Full-Width Rounded Search Bar */}
          <div className="w-full relative flex items-center bg-[#F8F9FA] hover:bg-[#F2F3F5] rounded-full border border-gray-200 px-4 py-2.5 shadow-2xs hover:border-gray-300 focus-within:border-[#FF5200] focus-within:bg-white focus-within:ring-2 focus-within:ring-orange-500/20 transition">
            <svg
              className="w-5 h-5 text-gray-400 shrink-0 mr-2.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <input
              type="text"
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              placeholder="Search restaurant, cuisine, or dish..."
              className="w-full bg-transparent text-sm sm:text-base text-gray-900 placeholder-gray-400 outline-none font-medium"
            />
            {searchKeyword && (
              <button
                type="button"
                onClick={() => setSearchKeyword("")}
                className="text-gray-400 hover:text-gray-600 p-1 text-sm cursor-pointer ml-1"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ================= HERO SEARCH SECTION ================= */}
      <section className="relative px-3.5 sm:px-6 lg:px-12 pt-4 sm:pt-8 pb-6 sm:pb-10 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          <div className="lg:col-span-6 space-y-4 sm:space-y-5">
            {/* Header, Title & Subtitle */}
            <div className="inline-flex items-center gap-1.5 bg-orange-50 border border-orange-200 px-3.5 py-1.5 rounded-full text-xs font-extrabold text-[#FF5200] uppercase tracking-wider">
              <span>✨</span>
              <span>Reserve Best Tables in Seconds</span>
            </div>

            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-gray-950 leading-[1.15] tracking-tight">
              Reserve your table <br className="hidden sm:inline" />
              <span className="text-[#FF5200]">at top dining venues.</span>
            </h1>

            <p className="text-sm text-gray-600 leading-relaxed max-w-lg font-normal">
              स्थान निवडा, तारीख आणि वेळ ठरवा, आणि एका क्लिकवर हमखास टेबल आरक्षित करा. झटपट उपलब्धता आणि ऑटोमॅटिक टेबल वाटप.
            </p>

            {/* Desktop Form Card (Large, prominent, spacious, exactly matching screenshot) */}
            <div className="hidden sm:block bg-white rounded-[28px] p-6 lg:p-8 border border-gray-200 shadow-xl shadow-gray-200/50 space-y-4">
              {/* 1. Location */}
              <div>
                <label className="block text-sm font-bold text-gray-900 mb-2">
                  Location
                </label>
                <div className="relative">
                  <select
                    value={selectedCity}
                    onChange={(e) => handleCitySelect(e.target.value)}
                    className="w-full appearance-none bg-[#F6F4EF] hover:bg-[#EFECE5] border border-transparent focus:border-gray-300 rounded-2xl px-4 py-3.5 text-sm font-bold text-gray-800 outline-none focus:ring-2 focus:ring-[#FF5200]/20 transition cursor-pointer pr-10"
                  >
                    {uniqueCities.map((c) => (
                      <option key={c} value={c}>
                        {c === "All" ? "All Locations (सर्व शहरे)" : c}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-gray-600">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </div>
              </div>

              {/* 2. Search */}
              <div className="relative">
                <div className="flex justify-between items-center mb-2">
                  <label className="block text-sm font-bold text-gray-900">
                    Search Restaurant
                  </label>
                  {selectedCity !== "All" && (
                    <span className="text-xs font-semibold text-[#FF5200] bg-orange-50 px-2 py-0.5 rounded-full border border-orange-200">
                      📍 {locationRestaurants.length} in {selectedCity}
                    </span>
                  )}
                </div>

                <div className="relative flex items-center">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-gray-500">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                  <input
                    type="text"
                    value={searchKeyword}
                    onFocus={() => setShowSearchDropdown(true)}
                    onChange={(e) => {
                      setSearchKeyword(e.target.value);
                      setShowSearchDropdown(true);
                    }}
                    placeholder={
                      selectedCity === "All"
                        ? "Restaurant, cuisine, or area..."
                        : `${selectedCity} मधील रेस्टॉरंट शोधा किंवा निवडा...`
                    }
                    className="w-full bg-[#F6F4EF] hover:bg-[#EFECE5] focus:bg-white border border-transparent focus:border-[#FF5200] rounded-2xl pl-11 pr-10 py-3.5 text-sm font-medium text-gray-900 placeholder-gray-500 outline-none focus:ring-2 focus:ring-[#FF5200]/20 transition"
                  />
                  {searchKeyword && (
                    <button
                      type="button"
                      onClick={() => setSearchKeyword("")}
                      className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Dropdown list of restaurants for selected location */}
                {showSearchDropdown && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setShowSearchDropdown(false)}
                    />
                    <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-2xl border border-gray-200 shadow-2xl z-30 max-h-64 overflow-y-auto divide-y divide-gray-100 animate-in fade-in zoom-in-95 duration-150">
                      <div className="p-2.5 bg-gray-50 flex items-center justify-between text-xs font-bold text-gray-600 sticky top-0 z-10 border-b border-gray-100">
                        <span>
                          {selectedCity === "All"
                            ? `सर्व उपलब्ध रेस्टॉरंट्स (${searchSuggestions.length})`
                            : `📍 ${selectedCity} मधील रेस्टॉरंट्स (${searchSuggestions.length})`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowSearchDropdown(false)}
                          className="text-gray-400 hover:text-gray-600 text-xs px-1.5 py-0.5 rounded cursor-pointer"
                        >
                          ✕ बंद करा
                        </button>
                      </div>

                      {searchSuggestions.length === 0 ? (
                        <div className="p-4 text-center text-xs text-gray-500">
                          {selectedCity === "All"
                            ? "कोणतेही रेस्टॉरंट सापडले नाही."
                            : `या सर्चसाठी ${selectedCity} मध्ये रेस्टॉरंट उपलब्ध नाही.`}
                        </div>
                      ) : (
                        searchSuggestions.map((resto) => (
                          <div
                            key={resto.id}
                            onClick={() => {
                              setSearchKeyword(resto.name);
                              setShowSearchDropdown(false);
                              const el = document.getElementById("restaurants-section");
                              el?.scrollIntoView({ behavior: "smooth" });
                            }}
                            className="p-3 hover:bg-orange-50/80 transition cursor-pointer flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-gray-100 overflow-hidden shrink-0 border border-gray-200 flex items-center justify-center font-bold text-orange-600">
                                {resto.image && resto.image.length > 20 ? (
                                  <img
                                    src={resto.image}
                                    alt={resto.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  "🍽️"
                                )}
                              </div>
                              <div>
                                <p className="text-xs font-bold text-gray-900">{resto.name}</p>
                                <p className="text-[11px] text-gray-500">
                                  📍 {resto.address || resto.city} • {resto.cuisine_type || "Dining"}
                                </p>
                              </div>
                            </div>
                            <span className="text-[11px] font-bold text-[#FF5200] bg-orange-100/60 px-2.5 py-1 rounded-lg shrink-0">
                              निवडा →
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}

                {/* Quick click pills of restaurants in this location */}
                {locationRestaurants.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-2 pt-1">
                    <span className="text-[11px] font-semibold text-gray-500">
                      {selectedCity === "All" ? "Quick Pick:" : `${selectedCity}:`}
                    </span>
                    {locationRestaurants.slice(0, 4).map((resto) => (
                      <button
                        type="button"
                        key={resto.id}
                        onClick={() => {
                          setSearchKeyword(resto.name);
                          setShowSearchDropdown(false);
                        }}
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border transition cursor-pointer ${
                          searchKeyword === resto.name
                            ? "bg-[#FF5200] text-white border-[#FF5200]"
                            : "bg-orange-50/70 text-[#FF5200] hover:bg-orange-100 border-orange-200"
                        }`}
                      >
                        🍽️ {resto.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. Date & Time Row */}
              <div className="grid grid-cols-2 gap-4">
                {/* Date */}
                <div>
                  <label className="block text-sm font-bold text-gray-900 mb-2">
                    Date
                  </label>
                  <div className="relative">
                    <input
                      type="date"
                      min={todayDateStr}
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="w-full bg-[#F6F4EF] hover:bg-[#EFECE5] border border-transparent focus:border-gray-300 rounded-2xl px-4 py-3.5 text-sm font-semibold text-gray-800 outline-none focus:ring-2 focus:ring-[#FF5200]/20 transition cursor-pointer"
                    />
                  </div>
                </div>

                {/* Time */}
                <div>
                  <label className="block text-sm font-bold text-gray-900 mb-2">
                    Time
                  </label>
                  <div className="relative">
                    <select
                      value={selectedTime}
                      onChange={(e) => setSelectedTime(e.target.value)}
                      className="w-full appearance-none bg-[#F6F4EF] hover:bg-[#EFECE5] border border-transparent focus:border-gray-300 rounded-2xl px-4 py-3.5 text-sm font-bold text-gray-800 outline-none focus:ring-2 focus:ring-[#FF5200]/20 transition cursor-pointer pr-10"
                    >
                      <option value="12:30 PM">12:30 PM</option>
                      <option value="01:00 PM">01:00 PM</option>
                      <option value="01:30 PM">01:30 PM</option>
                      <option value="07:30 PM">07:30 PM</option>
                      <option value="08:00 PM">08:00 PM</option>
                      <option value="08:30 PM">08:30 PM</option>
                      <option value="09:00 PM">09:00 PM</option>
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-gray-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. Guests */}
              <div>
                <label className="block text-sm font-bold text-gray-900 mb-2">
                  Guests
                </label>
                <div className="relative">
                  <select
                    value={selectedGuests}
                    onChange={(e) => setSelectedGuests(Number(e.target.value))}
                    className="w-full appearance-none bg-[#F6F4EF] hover:bg-[#EFECE5] border border-transparent focus:border-gray-300 rounded-2xl px-4 py-3.5 text-sm font-bold text-gray-800 outline-none focus:ring-2 focus:ring-[#FF5200]/20 transition cursor-pointer pr-10"
                  >
                    <option value={1}>1</option>
                    <option value={2}>2</option>
                    <option value={3}>3</option>
                    <option value={4}>4</option>
                    <option value={5}>5</option>
                    <option value={6}>6</option>
                    <option value={8}>8</option>
                    <option value={10}>10+</option>
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-gray-600">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </div>
              </div>

              {/* 5. Button */}
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById("restaurants-grid");
                  el?.scrollIntoView({ behavior: "smooth" });
                }}
                className="w-full py-4 mt-2 bg-gradient-to-r from-[#FF5200] to-[#E23744] hover:from-[#E04800] hover:to-[#C92C39] active:scale-[0.99] text-white font-bold text-base rounded-2xl shadow-lg shadow-orange-500/25 transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Find Restaurants</span>
                <span className="text-lg">→</span>
              </button>
            </div>

            {/* Mobile Form Card (App-Style Zoomed-In, Bold & Touch-Friendly) */}
            <div className="sm:hidden bg-white rounded-2xl p-4 sm:p-5 border border-gray-200/90 shadow-xl shadow-gray-200/60 space-y-3.5">
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-gray-700 mb-1.5">
                    📍 Location (शहर)
                  </label>
                  <div className="relative">
                    <select
                      value={selectedCity}
                      onChange={(e) => handleCitySelect(e.target.value)}
                      className="w-full appearance-none bg-[#F8F9FA] hover:bg-[#F2F3F5] border border-gray-200 rounded-xl px-3.5 py-3 text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-[#FF5200] focus:border-[#FF5200] transition cursor-pointer pr-9"
                    >
                      {uniqueCities.map((c) => (
                        <option key={c} value={c}>
                          {c === "All" ? "All Locations (सर्व शहरे)" : `${c}`}
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-gray-500">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                </div>

                <div className="relative">
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="block text-xs font-extrabold uppercase tracking-wider text-gray-700">
                      🔍 Search Restaurant
                    </label>
                    {selectedCity !== "All" && (
                      <span className="text-[11px] font-bold text-[#FF5200]">
                        📍 {locationRestaurants.length} in {selectedCity}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={searchKeyword}
                    onFocus={() => setShowMobileSearchDropdown(true)}
                    onChange={(e) => {
                      setSearchKeyword(e.target.value);
                      setShowMobileSearchDropdown(true);
                    }}
                    placeholder={
                      selectedCity === "All"
                        ? "Restaurant, cuisine, or area..."
                        : `${selectedCity} मधील रेस्टॉरंट शोधा किंवा निवडा...`
                    }
                    className="w-full bg-[#F8F9FA] hover:bg-[#F2F3F5] focus:bg-white border border-gray-200 rounded-xl px-3.5 py-3 text-sm font-medium text-gray-900 placeholder-gray-400 outline-none focus:ring-2 focus:ring-[#FF5200] focus:border-[#FF5200] transition"
                  />

                  {/* Mobile Search Dropdown */}
                  {showMobileSearchDropdown && (
                    <>
                      <div
                        className="fixed inset-0 z-20"
                        onClick={() => setShowMobileSearchDropdown(false)}
                      />
                      <div className="absolute left-0 right-0 top-full mt-1.5 bg-white rounded-xl border border-gray-200 shadow-2xl z-30 max-h-56 overflow-y-auto divide-y divide-gray-100 animate-in fade-in zoom-in-95 duration-150">
                        <div className="p-2 bg-gray-50 flex items-center justify-between text-[11px] font-bold text-gray-600 sticky top-0 z-10 border-b border-gray-100">
                          <span>
                            {selectedCity === "All"
                              ? `सर्व रेस्टॉरंट्स (${searchSuggestions.length})`
                              : `📍 ${selectedCity} मधील रेस्टॉरंट्स (${searchSuggestions.length})`}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowMobileSearchDropdown(false)}
                            className="text-gray-400 hover:text-gray-600 p-1"
                          >
                            ✕ बंद करा
                          </button>
                        </div>

                        {searchSuggestions.length === 0 ? (
                          <div className="p-3 text-center text-xs text-gray-500">
                            {selectedCity === "All"
                              ? "कोणतेही रेस्टॉरंट सापडले नाही."
                              : `${selectedCity} मध्ये रेस्टॉरंट उपलब्ध नाही.`}
                          </div>
                        ) : (
                          searchSuggestions.map((resto) => (
                            <div
                              key={resto.id}
                              onClick={() => {
                                setSearchKeyword(resto.name);
                                setShowMobileSearchDropdown(false);
                                const el = document.getElementById("restaurants-grid");
                                el?.scrollIntoView({ behavior: "smooth" });
                              }}
                              className="p-2.5 hover:bg-orange-50 transition cursor-pointer flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2.5 truncate">
                                <span className="text-base shrink-0">🍽️</span>
                                <div className="truncate">
                                  <p className="text-xs font-bold text-gray-900 truncate">
                                    {resto.name}
                                  </p>
                                  <p className="text-[10px] text-gray-500 truncate">
                                    {resto.address || resto.city}
                                  </p>
                                </div>
                              </div>
                              <span className="text-[10px] font-bold text-[#FF5200] bg-orange-100 px-2 py-0.5 rounded shrink-0">
                                निवडा
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </>
                  )}

                  {/* Quick pills on mobile */}
                  {locationRestaurants.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      {locationRestaurants.slice(0, 3).map((resto) => (
                        <button
                          type="button"
                          key={resto.id}
                          onClick={() => {
                            setSearchKeyword(resto.name);
                            setShowMobileSearchDropdown(false);
                          }}
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition ${
                            searchKeyword === resto.name
                              ? "bg-[#FF5200] text-white border-[#FF5200]"
                              : "bg-orange-50 text-[#FF5200] border-orange-200"
                          }`}
                        >
                          🍽️ {resto.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Date, Time, Guests: fully responsive and touch-friendly */}
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-gray-700 mb-1.5">
                    📅 Date / तारीख
                  </label>
                  <input
                    type="date"
                    min={todayDateStr}
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="w-full bg-[#F8F9FA] hover:bg-[#F2F3F5] border border-gray-200 rounded-xl px-3.5 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#FF5200] focus:border-[#FF5200] transition cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-extrabold uppercase tracking-wider text-gray-700 mb-1.5">
                      🕒 Time / वेळ
                    </label>
                    <div className="relative">
                      <select
                        value={selectedTime}
                        onChange={(e) => setSelectedTime(e.target.value)}
                        className="w-full appearance-none bg-[#F8F9FA] hover:bg-[#F2F3F5] border border-gray-200 rounded-xl px-3 py-3 text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-[#FF5200] focus:border-[#FF5200] transition cursor-pointer pr-8"
                      >
                        <option value="12:30 PM">12:30 PM</option>
                        <option value="01:00 PM">01:00 PM</option>
                        <option value="01:30 PM">01:30 PM</option>
                        <option value="07:30 PM">07:30 PM</option>
                        <option value="08:00 PM">08:00 PM</option>
                        <option value="08:30 PM">08:30 PM</option>
                        <option value="09:00 PM">09:00 PM</option>
                      </select>
                      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-gray-500">
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                        </svg>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold uppercase tracking-wider text-gray-700 mb-1.5">
                      👥 Guests / व्यक्ती
                    </label>
                    <div className="relative">
                      <select
                        value={selectedGuests}
                        onChange={(e) => setSelectedGuests(Number(e.target.value))}
                        className="w-full appearance-none bg-[#F8F9FA] hover:bg-[#F2F3F5] border border-gray-200 rounded-xl px-3 py-3 text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-[#FF5200] focus:border-[#FF5200] transition cursor-pointer pr-8"
                      >
                        <option value={1}>1 Guest</option>
                        <option value={2}>2 Guests</option>
                        <option value={3}>3 Guests</option>
                        <option value={4}>4 Guests</option>
                        <option value={5}>5 Guests</option>
                        <option value={6}>6 Guests</option>
                        <option value={8}>8 Guests</option>
                        <option value={10}>10+ Guests</option>
                      </select>
                      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-gray-500">
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                        </svg>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById("restaurants-grid");
                  el?.scrollIntoView({ behavior: "smooth" });
                }}
                className="w-full py-3.5 sm:py-4 mt-1 bg-gradient-to-r from-[#FF5200] to-[#E23744] hover:from-[#E04800] hover:to-[#C92C39] active:scale-[0.99] text-white font-extrabold text-sm sm:text-base rounded-xl shadow-lg shadow-orange-500/25 transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Find Available Tables / रेस्टॉरंट्स शोधा</span>
                <span className="text-base">→</span>
              </button>
            </div>

            {/* CURATED DINING MOODS (APP-STYLE CLEAN ICONS) - SHOWN ONLY ON MOBILE RIGHT BELOW FORM */}
            <div className="pt-4 sm:hidden">
              <div className="flex items-center justify-between mb-3 px-0.5">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#FF5200] block">
                    DINE ANYTIME • डायनिंग मूड
                  </span>
                  <h3 className="text-sm font-extrabold text-gray-950">
                    What are you craving today?
                  </h3>
                </div>
              </div>

              {/* 4 Visible Icons + Horizontally Scrollable Next Icons */}
              <div className="flex items-center gap-3 overflow-x-auto no-scrollbar scroll-smooth py-1.5 px-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                {/* 1. Lunch */}
                <div
                  onClick={() => {
                    setSelectedTime("01:00 PM");
                    const el = document.getElementById("restaurants-grid");
                    el?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="flex flex-col items-center justify-start shrink-0 cursor-pointer select-none text-center"
                  style={{ width: "calc((100% - 36px) / 4)" }}
                >
                  <div className="w-14 h-14 rounded-full overflow-hidden shadow-xs border-2 border-orange-100 active:border-[#FF5200] bg-white shrink-0 aspect-square p-0.5 transition">
                    <img
                      src="https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=200&auto=format&fit=crop&q=80"
                      alt="Lunch"
                      className="w-full h-full object-cover rounded-full"
                    />
                  </div>
                  <span className="text-xs font-bold text-gray-900 mt-1.5 leading-tight">
                    Lunch
                  </span>
                </div>

                {/* 2. Dinner */}
                <div
                  onClick={() => {
                    setSelectedTime("08:00 PM");
                    const el = document.getElementById("restaurants-grid");
                    el?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="flex flex-col items-center justify-start shrink-0 cursor-pointer select-none text-center"
                  style={{ width: "calc((100% - 36px) / 4)" }}
                >
                  <div className="w-14 h-14 rounded-full overflow-hidden shadow-xs border-2 border-orange-100 active:border-[#FF5200] bg-white shrink-0 aspect-square p-0.5 transition">
                    <img
                      src="https://images.unsplash.com/photo-1544025162-d76694265947?w=200&auto=format&fit=crop&q=80"
                      alt="Dinner"
                      className="w-full h-full object-cover rounded-full"
                    />
                  </div>
                  <span className="text-xs font-bold text-gray-900 mt-1.5 leading-tight">
                    Dinner
                  </span>
                </div>

                {/* 3. Cafe */}
                <div
                  onClick={() => {
                    setSearchKeyword("Cafe");
                    setSelectedCuisine("All");
                    const el = document.getElementById("restaurants-grid");
                    el?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="flex flex-col items-center justify-start shrink-0 cursor-pointer select-none text-center"
                  style={{ width: "calc((100% - 36px) / 4)" }}
                >
                  <div className="w-14 h-14 rounded-full overflow-hidden shadow-xs border-2 border-orange-100 active:border-[#FF5200] bg-white shrink-0 aspect-square p-0.5 transition">
                    <img
                      src="https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=200&auto=format&fit=crop&q=80"
                      alt="Cafe"
                      className="w-full h-full object-cover rounded-full"
                    />
                  </div>
                  <span className="text-xs font-bold text-gray-900 mt-1.5 leading-tight">
                    Cafe
                  </span>
                </div>

                {/* 4. Fine Dine */}
                <div
                  onClick={() => {
                    setSelectedCuisine("Fine Dining");
                    setSearchKeyword("");
                    const el = document.getElementById("restaurants-grid");
                    el?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="flex flex-col items-center justify-start shrink-0 cursor-pointer select-none text-center"
                  style={{ width: "calc((100% - 36px) / 4)" }}
                >
                  <div className="w-14 h-14 rounded-full overflow-hidden shadow-xs border-2 border-orange-100 active:border-[#FF5200] bg-white shrink-0 aspect-square p-0.5 transition">
                    <img
                      src="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=200&auto=format&fit=crop&q=80"
                      alt="Fine Dine"
                      className="w-full h-full object-cover rounded-full"
                    />
                  </div>
                  <span className="text-xs font-bold text-gray-900 mt-1.5 leading-tight whitespace-nowrap">
                    Fine Dine
                  </span>
                </div>

                {/* 5. Near Me (Horizontally scrollable next item) */}
                <div
                  onClick={() => {
                    setSearchKeyword("");
                    setSelectedCuisine("All");
                    const el = document.getElementById("restaurants-grid");
                    el?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="flex flex-col items-center justify-start shrink-0 cursor-pointer select-none text-center"
                  style={{ width: "calc((100% - 36px) / 4)" }}
                >
                  <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-[#FF5200] to-[#E23744] text-white flex items-center justify-center shadow-xs shrink-0 aspect-square">
                    <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  </div>
                  <span className="text-xs font-bold text-gray-900 mt-1.5 leading-tight whitespace-nowrap">
                    Near Me
                  </span>
                </div>

                {/* 6. Pure Veg (Horizontally scrollable next item) */}
                <div
                  onClick={() => {
                    setSelectedCuisine("Pure Veg");
                    const el = document.getElementById("restaurants-grid");
                    el?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="flex flex-col items-center justify-start shrink-0 cursor-pointer select-none text-center"
                  style={{ width: "calc((100% - 36px) / 4)" }}
                >
                  <div className="w-14 h-14 rounded-full overflow-hidden shadow-xs border-2 border-emerald-200 active:border-emerald-500 bg-white shrink-0 aspect-square p-0.5 transition">
                    <img
                      src="https://images.unsplash.com/photo-1540420773420-3366772f4999?w=200&auto=format&fit=crop&q=80"
                      alt="Pure Veg"
                      className="w-full h-full object-cover rounded-full"
                    />
                  </div>
                  <span className="text-xs font-bold text-gray-900 mt-1.5 leading-tight whitespace-nowrap">
                    Pure Veg
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Visual Collage */}
          <div className="lg:col-span-6 grid grid-cols-2 gap-3 sm:gap-4">
            <div className="col-span-2 relative h-48 sm:h-72 rounded-2xl sm:rounded-3xl overflow-hidden shadow-lg border border-gray-200 group">
              <img
                src="https://images.unsplash.com/photo-1550966871-3ed3cdb5ed0c?w=1000&auto=format&fit=crop&q=80"
                alt="The Grand Spice"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
              <div className="absolute bottom-3 sm:bottom-4 left-4 sm:left-5 right-4 sm:right-5 text-white flex justify-between items-end">
                <div>
                  <span className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider bg-[#FFB800] text-gray-950 px-2 py-0.5 rounded-md mb-1 inline-block">
                    Top Rated • 4.9 ★
                  </span>
                  <h3 className="text-base sm:text-xl font-extrabold leading-tight">The Grand Spice</h3>
                  <p className="text-[11px] sm:text-xs text-white/80">Koregaon Park • Pune</p>
                </div>
                <span className="text-[11px] sm:text-xs font-bold bg-[#24963F] text-white px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl shadow-md flex items-center gap-1.5">
                  <span className="w-1.5 sm:w-2 h-1.5 sm:h-2 rounded-full bg-white animate-ping"></span>
                  <span>Tables Free</span>
                </span>
              </div>
            </div>

            <div className="hidden sm:block relative h-44 sm:h-52 rounded-3xl overflow-hidden shadow-md border border-gray-200 group">
              <img
                src="https://images.unsplash.com/photo-1544025162-d76694265947?w=600&auto=format&fit=crop&q=80"
                alt="Saffron Terrace"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent"></div>
              <div className="absolute bottom-3 left-4 right-4 text-white">
                <h4 className="text-sm font-bold">Saffron Terrace</h4>
                <p className="text-[11px] text-white/80">Baner • Pune</p>
              </div>
            </div>

            <div className="hidden sm:block relative h-44 sm:h-52 rounded-3xl overflow-hidden shadow-md border border-gray-200 group">
              <img
                src="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600&auto=format&fit=crop&q=80"
                alt="Vikas Resto"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent"></div>
              <div className="absolute bottom-3 left-4 right-4 text-white">
                <h4 className="text-sm font-bold">Vikas Resto</h4>
                <p className="text-[11px] text-white/80">Balewadi • Sangli</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= CURATED DINING MOODS (APP-STYLE CLEAN ICONS FOR DESKTOP) ================= */}
      <section className="hidden sm:block max-w-7xl mx-auto px-3 sm:px-6 lg:px-12 py-3 sm:py-6">
        <div className="flex items-center justify-between mb-3 sm:mb-4 px-1">
          <div>
            <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-widest text-[#FF5200] block">
              DINE ANYTIME • डायनिंग मूड
            </span>
            <h3 className="text-base sm:text-xl font-extrabold text-gray-950">
              What are you craving today?
            </h3>
          </div>
          <span className="text-xs text-[#FF5200] font-bold hidden sm:inline">
            सर्वोत्तम टेबल निवडी
          </span>
        </div>

        {/* 5 Clean App-Style Icons */}
        <div className="grid grid-cols-5 gap-2 sm:gap-6 max-w-4xl mx-auto py-1">
          {/* 1. Lunch */}
          <div
            onClick={() => {
              setSelectedTime("01:00 PM");
              const el = document.getElementById("restaurants-grid");
              el?.scrollIntoView({ behavior: "smooth" });
            }}
            className="group flex flex-col items-center cursor-pointer transition select-none"
          >
            <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-2xl sm:rounded-3xl overflow-hidden shadow-sm group-hover:shadow-md border-2 border-orange-100 group-hover:border-[#FF5200] p-0.5 bg-white transition-all duration-300 transform group-hover:-translate-y-1 group-active:scale-95">
              <img
                src="https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=300&auto=format&fit=crop&q=80"
                alt="Lunch"
                className="w-full h-full object-cover rounded-[14px] sm:rounded-[22px] group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <span className="text-xs sm:text-sm font-bold text-gray-900 mt-1.5 sm:mt-2 group-hover:text-[#FF5200] transition text-center">
              Lunch
            </span>
            <span className="text-[10px] text-gray-400 font-medium hidden sm:block">12 - 3 PM</span>
          </div>

          {/* 2. Dinner */}
          <div
            onClick={() => {
              setSelectedTime("08:00 PM");
              const el = document.getElementById("restaurants-grid");
              el?.scrollIntoView({ behavior: "smooth" });
            }}
            className="group flex flex-col items-center cursor-pointer transition select-none"
          >
            <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-2xl sm:rounded-3xl overflow-hidden shadow-sm group-hover:shadow-md border-2 border-orange-100 group-hover:border-[#FF5200] p-0.5 bg-white transition-all duration-300 transform group-hover:-translate-y-1 group-active:scale-95">
              <img
                src="https://images.unsplash.com/photo-1544025162-d76694265947?w=300&auto=format&fit=crop&q=80"
                alt="Dinner"
                className="w-full h-full object-cover rounded-[14px] sm:rounded-[22px] group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <span className="text-xs sm:text-sm font-bold text-gray-900 mt-1.5 sm:mt-2 group-hover:text-[#FF5200] transition text-center">
              Dinner
            </span>
            <span className="text-[10px] text-gray-400 font-medium hidden sm:block">7 - 11 PM</span>
          </div>

          {/* 3. Cafe */}
          <div
            onClick={() => {
              setSearchKeyword("Cafe");
              setSelectedCuisine("All");
              const el = document.getElementById("restaurants-grid");
              el?.scrollIntoView({ behavior: "smooth" });
            }}
            className="group flex flex-col items-center cursor-pointer transition select-none"
          >
            <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-2xl sm:rounded-3xl overflow-hidden shadow-sm group-hover:shadow-md border-2 border-orange-100 group-hover:border-[#FF5200] p-0.5 bg-white transition-all duration-300 transform group-hover:-translate-y-1 group-active:scale-95">
              <img
                src="https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=300&auto=format&fit=crop&q=80"
                alt="Cafe"
                className="w-full h-full object-cover rounded-[14px] sm:rounded-[22px] group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <span className="text-xs sm:text-sm font-bold text-gray-900 mt-1.5 sm:mt-2 group-hover:text-[#FF5200] transition text-center">
              Cafe
            </span>
            <span className="text-[10px] text-gray-400 font-medium hidden sm:block">Bistros & Tea</span>
          </div>

          {/* 4. Fine Dine */}
          <div
            onClick={() => {
              setSelectedCuisine("Fine Dining");
              setSearchKeyword("");
              const el = document.getElementById("restaurants-grid");
              el?.scrollIntoView({ behavior: "smooth" });
            }}
            className="group flex flex-col items-center cursor-pointer transition select-none"
          >
            <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-2xl sm:rounded-3xl overflow-hidden shadow-sm group-hover:shadow-md border-2 border-orange-100 group-hover:border-[#FF5200] p-0.5 bg-white transition-all duration-300 transform group-hover:-translate-y-1 group-active:scale-95">
              <img
                src="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=300&auto=format&fit=crop&q=80"
                alt="Fine Dine"
                className="w-full h-full object-cover rounded-[14px] sm:rounded-[22px] group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <span className="text-xs sm:text-sm font-bold text-gray-900 mt-1.5 sm:mt-2 group-hover:text-[#FF5200] transition text-center">
              Fine Dine
            </span>
            <span className="text-[10px] text-gray-400 font-medium hidden sm:block">Luxury Dining</span>
          </div>

          {/* 5. Near Me */}
          <div
            onClick={() => {
              setSearchKeyword("");
              setSelectedCuisine("All");
              const el = document.getElementById("restaurants-grid");
              el?.scrollIntoView({ behavior: "smooth" });
            }}
            className="group flex flex-col items-center cursor-pointer transition select-none"
          >
            <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-2xl sm:rounded-3xl bg-gradient-to-tr from-[#FF5200] to-[#E23744] text-white flex items-center justify-center shadow-sm group-hover:shadow-md p-0.5 transition-all duration-300 transform group-hover:-translate-y-1 group-active:scale-95">
              <svg className="w-7 h-7 sm:w-9 sm:h-9" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </div>
            <span className="text-xs sm:text-sm font-bold text-gray-900 mt-1.5 sm:mt-2 group-hover:text-[#FF5200] transition text-center">
              Near Me
            </span>
            <span className="text-[10px] text-gray-400 font-medium hidden sm:block">In Your City</span>
          </div>
        </div>
      </section>

      {/* ================= RESTAURANT LISTING SECTION ================= */}
      <section id="restaurants-grid" className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-12 py-8 sm:py-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4 pb-4 sm:pb-6 border-b border-gray-200">
          <div>
            <div className="flex items-center gap-2 sm:gap-3">
              <h2 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-gray-950">
                {selectedCity === "All" ? "Featured Restaurants" : `Dining in ${selectedCity}`}
              </h2>
              <span className="text-[11px] sm:text-xs bg-orange-50 text-[#FF5200] font-bold px-2.5 py-1 rounded-full border border-orange-200">
                {filteredRestaurants.length} Available
              </span>
            </div>
            <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
              {selectedCity === "All"
                ? "Browse handpicked dining venues across all cities"
                : `${selectedCity} मधील सर्व ॲक्टिव्ह रेस्टॉरंट्स आणि थेट टेबल बुकिंग`}
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1.5 md:pb-0 no-scrollbar">
            {["All", "North Indian", "Fine Dining", "Rooftop", "Family", "South Indian"].map(
              (cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCuisine(cat)}
                  className={`px-3 sm:px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    selectedCuisine === cat
                      ? "bg-[#FF5200] text-white shadow-sm shadow-orange-500/20"
                      : "bg-[#F8F9FA] text-gray-700 hover:bg-gray-200 border border-gray-200"
                  }`}
                >
                  {cat}
                </button>
              )
            )}
          </div>
        </div>

        {/* Loading Spinner */}
        {loading ? (
          <div className="py-24 text-center">
            <div className="w-10 h-10 border-4 border-[#FF5200] border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
            <p className="text-xs font-semibold text-gray-500">Loading restaurants...</p>
          </div>
        ) : filteredRestaurants.length === 0 ? (
          <div className="text-center py-16 sm:py-20 bg-white rounded-2xl sm:rounded-3xl border border-dashed border-gray-300 my-6 sm:my-8 max-w-lg mx-auto p-4">
            <span className="text-4xl sm:text-5xl block mb-2 sm:mb-3">🍽️</span>
            <h3 className="text-base sm:text-lg font-bold text-gray-800">
              No restaurants found in {selectedCity}
            </h3>
            <p className="text-xs text-gray-500 mt-1">
              या शहरात सध्या कोणतेही रेस्टॉरंट सापडले नाही. कृपया दुसरे शहर निवडा.
            </p>
            <button
              onClick={() => {
                setSelectedCity("All");
                setSearchKeyword("");
                setSelectedCuisine("All");
              }}
              className="mt-4 px-4 py-2 bg-[#FF5200] hover:bg-[#E04800] text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              Reset Filters / सर्व शहरे दाखवा
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-7 mt-6 sm:mt-8">
            {filteredRestaurants.map((resto) => (
              <div
                key={resto.id}
                className="bg-white rounded-2xl sm:rounded-3xl overflow-hidden border border-gray-200 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between group"
              >
                <div>
                  <div className="relative h-44 sm:h-52 overflow-hidden bg-gray-100">
                    <img
                      src={resto.image}
                      alt={resto.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      onError={(e) => {
                        e.target.src =
                          "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800&auto=format&fit=crop&q=80";
                      }}
                    />
                    <span className="absolute top-2.5 left-2.5 bg-white/95 backdrop-blur-md text-gray-900 text-[10px] sm:text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-2xs border border-white/40">
                      📍 {resto.city}
                    </span>
                    <span className="absolute top-2.5 right-2.5 bg-[#24963F] text-white text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-full shadow-2xs flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
                      <span>Booking Open</span>
                    </span>
                  </div>

                  <div className="p-4 sm:p-5">
                    <div className="flex justify-between items-start gap-2">
                      <h3 className="text-base sm:text-lg font-bold text-gray-950 group-hover:text-[#FF5200] transition">
                        {resto.name}
                      </h3>
                      <span className="text-xs font-bold text-white bg-[#24963F] px-2 py-0.5 rounded-md shrink-0 shadow-2xs">
                        ★ {resto.rating}
                      </span>
                    </div>

                    <p className="text-xs font-bold text-[#FF5200] mt-1">
                      {resto.cuisine_type}
                    </p>

                    <p className="text-xs text-gray-500 mt-1 line-clamp-2 leading-relaxed">
                      {resto.address || resto.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-3 pt-3 border-t border-gray-100 text-[11px] text-gray-500 font-medium">
                      <span>🕒 {resto.opening_time || "11:00 AM"} - {resto.closing_time || "11:00 PM"}</span>
                      <span>•</span>
                      <span>👥 {resto.capacity || 50} Cap</span>
                      <span>•</span>
                      <span>{resto.priceRange || "₹₹"}</span>
                    </div>

                    <div className="mt-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                        Select a time slot:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {["12:30", "13:00", "19:30", "20:00"].map((slot) => (
                          <button
                            key={slot}
                            onClick={() => handleOpenBooking(resto, slot)}
                            className="px-2.5 py-1 text-xs font-bold bg-orange-50/70 hover:bg-[#FF5200] text-[#FF5200] hover:text-white border border-orange-200 rounded-lg transition cursor-pointer flex items-center gap-1"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            <span>{slot}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-1">
                  <button
                    onClick={() => handleOpenBooking(resto)}
                    className="w-full py-2.5 sm:py-3 bg-gradient-to-r from-[#FF5200] to-[#E23744] hover:from-[#E04800] hover:to-[#C92C39] text-white font-bold text-xs sm:text-sm rounded-xl shadow-md shadow-orange-500/20 transition cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <span>Reserve a Table (टेबल बुक करा)</span>
                    <span>→</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ================= STEP 1: RESERVE TABLE SELECTION MODAL ================= */}
      {bookingRestaurant && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl p-4 sm:p-7 max-w-xl w-full border border-gray-200 my-auto max-h-[95vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
            {/* If Booking is Confirmed -> Show Receipt Screen */}
            {bookingSuccess ? (
              <div className="text-center py-2 sm:py-4 space-y-4 sm:space-y-6">
                <div className="w-14 h-14 sm:w-16 sm:h-16 bg-emerald-100 border-2 border-emerald-500 text-emerald-600 rounded-full flex items-center justify-center text-2xl sm:text-3xl mx-auto shadow-sm">
                  ✓
                </div>

                <div>
                  <h2 className="text-xl sm:text-3xl font-extrabold text-gray-950">
                    Your table is reserved!
                  </h2>
                  <p className="text-xs sm:text-sm text-gray-600 mt-1">
                    तुमचे टेबल यशस्वीरित्या बुक झाले आहे at{" "}
                    <span className="font-bold text-[#FF5200]">
                      {bookingSuccess.restaurantName}
                    </span>.
                  </p>
                </div>

                {/* Booking Receipt Box */}
                <div className="bg-[#F8F9FA] rounded-2xl p-4 sm:p-5 border border-gray-200 text-left shadow-xs space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                        BOOKING REFERENCE
                      </span>
                      <span className="text-sm sm:text-base font-mono font-bold text-gray-950 select-all">
                        {bookingSuccess.bookingRef}
                      </span>
                    </div>
                    <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-full border border-emerald-200">
                      CONFIRMED
                    </span>
                  </div>

                  {/* Allocated Table & Area Highlight */}
                  <div className="bg-orange-50 border border-orange-200 rounded-xl p-3 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#FF5200] block">
                        🎯 ASSIGNED TABLE & SECTION
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-gray-950">
                        {bookingSuccess.allocatedTable} ({bookingSuccess.allocatedRoom})
                      </span>
                    </div>
                    <span className="text-[11px] sm:text-xs font-bold text-[#FF5200] bg-white px-2 py-1 rounded-lg border border-orange-200">
                      Cap: {bookingSuccess.tableCapacity} Seater
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-gray-200 text-xs">
                    <div>
                      <span className="text-gray-400 block">Date</span>
                      <span className="font-bold text-gray-800 text-xs sm:text-sm">
                        {bookingSuccess.date}
                      </span>
                    </div>

                    <div>
                      <span className="text-gray-400 block">Time Slot</span>
                      <span className="font-bold text-gray-800 text-xs sm:text-sm">
                        {bookingSuccess.time}
                      </span>
                    </div>

                    <div>
                      <span className="text-gray-400 block">Guests</span>
                      <span className="font-bold text-gray-800 text-xs sm:text-sm">
                        {bookingSuccess.guests} Guests
                      </span>
                    </div>

                    <div>
                      <span className="text-gray-400 block">Booked For</span>
                      <span className="font-bold text-gray-800 text-xs sm:text-sm truncate block">
                        {bookingSuccess.guestName}
                      </span>
                    </div>
                  </div>

                  {bookingSuccess.notes && (
                    <p className="text-xs text-gray-500 pt-2 border-t border-gray-100 italic">
                      Special Request: {bookingSuccess.notes}
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2 sm:gap-3 pt-2">
                  <button
                    onClick={() => {
                      loadCustomerBookings(bookingSuccess.phone);
                      setBookingRestaurant(null);
                      setBookingSuccess(null);
                      setShowMyBookingsModal(true);
                    }}
                    className="w-full sm:w-auto px-4 py-2.5 bg-gray-950 hover:bg-black text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <span>📋</span>
                    <span>View in My Bookings</span>
                  </button>

                  <button
                    onClick={() => {
                      setBookingSuccess(null);
                      setBookingForm({
                        date: new Date().toISOString().split("T")[0],
                        guests: 4,
                        timeSlot: "20:00",
                        mealType: "Dinner",
                        roomPreference: "ALL",
                        notes: "",
                      });
                    }}
                    className="w-full sm:w-auto px-4 py-2.5 bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 text-xs font-bold rounded-xl shadow-2xs transition cursor-pointer"
                  >
                    Book Another Table
                  </button>

                  <button
                    onClick={() => {
                      setBookingRestaurant(null);
                      setBookingSuccess(null);
                    }}
                    className="w-full sm:w-auto px-5 py-2.5 bg-[#24963F] hover:bg-[#1E7E34] text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              /* Clean Table Selection Form */
              <div>
                <div className="flex justify-between items-start pb-3 sm:pb-4 border-b border-gray-100">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#FF5200]">
                      STEP 1 OF 2 • SELECT TABLE
                    </span>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-gray-950 mt-0.5">
                      Reserve Your Table
                    </h2>
                    <p className="text-xs text-gray-500">
                      {bookingRestaurant.name} • {bookingRestaurant.city}
                    </p>
                  </div>
                  <button
                    onClick={() => setBookingRestaurant(null)}
                    className="text-gray-400 hover:text-gray-600 text-xl cursor-pointer p-1"
                  >
                    ✕
                  </button>
                </div>

                <form onSubmit={handleProceedToBook} className="mt-4 sm:mt-5 space-y-3.5 sm:space-y-4">
                  {/* 1. Date */}
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      1. Select Date / तारीख निवडा
                    </label>
                    <input
                      type="date"
                      min={todayDateStr}
                      max={maxBookingDate}
                      value={bookingForm.date}
                      onChange={(e) => {
                        const newD = e.target.value;
                        if (newD && newD < todayDateStr) {
                          alert("मागील तारीख निवडता येत नाही. कृपया आजची किंवा पुढील तारीख निवडा.");
                          return;
                        }
                        if (newD && maxBookingDate && newD > maxBookingDate) {
                          alert(`या रेस्टॉरंटमध्ये कमाल ${restaurantSlotConfig.settings?.max_advance_days || 15} दिवस आधीपर्यंतच बुकिंग करता येते.`);
                          return;
                        }
                        setBookingForm({ ...bookingForm, date: newD });
                      }}
                      className="w-full bg-[#F8F9FA] border border-gray-200 rounded-xl p-2.5 text-xs font-bold text-gray-900 outline-none focus:ring-2 focus:ring-[#FF5200] focus:border-[#FF5200] cursor-pointer shadow-2xs"
                      required
                    />
                  </div>

                  {/* 2. Party Size */}
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="block text-xs font-bold text-gray-700">
                        2. Party Size / व्यक्तींची संख्या
                      </label>
                      <span className="text-[10px] text-gray-400">
                        (ऑटोमॅटिक टेबल वाटप)
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto py-1 no-scrollbar">
                      {[1, 2, 3, 4, 5, 6, 8, 10].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setBookingForm({ ...bookingForm, guests: num })}
                          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full text-xs font-bold transition cursor-pointer flex items-center justify-center shrink-0 border ${
                            bookingForm.guests === num
                              ? "bg-[#FF5200] text-white border-[#FF5200] shadow-sm scale-105"
                              : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                          }`}
                        >
                          {num}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 3. Seating Area */}
                  {restaurantRooms.length > 0 && (
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-xs font-bold text-gray-700">
                          3. Seating Area / हॉल प्राधान्य
                        </label>
                        <span className="text-[10px] text-[#FF5200] bg-orange-50 px-2 py-0.5 rounded-md font-bold border border-orange-200">
                          Live Rooms
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => setBookingForm({ ...bookingForm, roomPreference: "ALL" })}
                          className={`p-2 rounded-xl text-left border text-xs font-medium transition cursor-pointer ${
                            bookingForm.roomPreference === "ALL"
                              ? "bg-[#FF5200] text-white border-[#FF5200] shadow-2xs"
                              : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                          }`}
                        >
                          <span className="block font-bold">🌟 Best Available</span>
                          <span className="text-[10px] opacity-80 block">सर्वोत्तम जागा</span>
                        </button>

                        {restaurantRooms.map((room) => (
                          <button
                            key={room}
                            type="button"
                            onClick={() => setBookingForm({ ...bookingForm, roomPreference: room })}
                            className={`p-2 rounded-xl text-left border text-xs font-medium transition cursor-pointer truncate ${
                              bookingForm.roomPreference === room
                                ? "bg-[#FF5200] text-white border-[#FF5200] shadow-2xs"
                                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                            }`}
                          >
                            <span className="block font-bold truncate">📍 {room}</span>
                            <span className="text-[10px] opacity-80 block">निवडा</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 4. Live Time Slots */}
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="block text-xs font-bold text-gray-700">
                        {restaurantRooms.length > 0 ? "4." : "3."} Select Time Slot / वेळ निवडा
                      </label>
                      <div className="flex items-center gap-2 text-[10px] font-semibold text-gray-500">
                        <span className="flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-emerald-500"></span> उपलब्ध
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-rose-500"></span> फुल
                        </span>
                      </div>
                    </div>

                    {/* Dynamic Shifts & Time Slots */}
                    {dynamicShifts.isBlackout ? (
                      <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold text-center">
                        ⚠️ या तारखेला रेस्टॉरंट बंद आहे ({dynamicShifts.blackoutReason})
                      </div>
                    ) : dynamicShifts.shifts.length === 0 ? (
                      <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-500 text-xs text-center">
                        या तारखेसाठी कोणतेही बुकिंग स्लॉट्स उपलब्ध नाहीत.
                      </div>
                    ) : (
                      dynamicShifts.shifts.map((shiftGroup) => (
                        <div key={shiftGroup.shift_name} className="mb-2.5">
                          <span className="text-[10px] font-bold text-gray-400 block mb-1">
                            {shiftGroup.icon} {shiftGroup.shift_name} Slots
                          </span>
                          <div className="flex flex-wrap gap-1.5 sm:gap-2">
                            {shiftGroup.slots.map((slotItem) => {
                              const slot = typeof slotItem === "string" ? slotItem : slotItem.time;
                              const isPast = typeof slotItem === "object" ? slotItem.isPast : false;

                              const slotStatus = isPast
                                ? { isAvailable: false, tablesLeft: 0 }
                                : checkAvailabilityForSlot(
                                    slot,
                                    Number(bookingForm.guests),
                                    bookingForm.roomPreference
                                  );
                              const isSelected = bookingForm.timeSlot === slot;

                              return (
                                <button
                                  key={slot}
                                  type="button"
                                  disabled={!slotStatus.isAvailable}
                                  onClick={() =>
                                    setBookingForm({
                                      ...bookingForm,
                                      timeSlot: slot,
                                      mealType: shiftGroup.shift_name,
                                    })
                                  }
                                  className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 sm:gap-1.5 border ${
                                    !slotStatus.isAvailable
                                      ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed opacity-60 line-through"
                                      : isSelected
                                      ? "bg-[#FF5200] text-white border-[#FF5200] shadow-xs scale-105"
                                      : "bg-white text-gray-700 border-gray-300 hover:border-[#FF5200] cursor-pointer"
                                  }`}
                                >
                                  <span>{slot}</span>
                                  {slotStatus.isAvailable ? (
                                    <span
                                      className={`text-[9px] px-1 rounded ${
                                        isSelected
                                          ? "bg-white/20 text-white"
                                          : slotStatus.tablesLeft <= 2
                                          ? "bg-amber-100 text-amber-800"
                                          : "bg-emerald-100 text-emerald-800"
                                      }`}
                                    >
                                      {slotStatus.tablesLeft <= 2
                                        ? `${slotStatus.tablesLeft} left`
                                        : "Open"}
                                    </span>
                                  ) : (
                                    <span className="text-[9px] bg-rose-100 text-rose-700 px-1 rounded">
                                      {isPast ? "Closed" : "Full"}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Warning banner */}
                  {!currentSlotAvailability.isAvailable && (
                    <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3 flex items-center gap-2.5">
                      <span className="text-lg">⚠️</span>
                      <div>
                        <p className="text-xs font-bold text-rose-950">
                          {restaurantTables.length === 0
                            ? "या रेस्टॉरंटमध्ये सध्या टेबल्स कॉन्फिगर केलेले नाहीत"
                            : "निवडलेल्या वेळेसाठी टेबल उपलब्ध नाही (Slot Fully Booked)"}
                        </p>
                        <p className="text-[10px] text-rose-700">
                          {restaurantTables.length === 0
                            ? "रेस्टॉरंट ॲडमिनने अद्याप टेबल्स ॲड केलेले नाहीत. कृपया नंतर प्रयत्न करा."
                            : "कृपया दुसरी वेळ किंवा तारीख निवडून पहा."}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Special Requests */}
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                      Special Requests / विशेष सूचना (Optional)
                    </label>
                    <input
                      type="text"
                      value={bookingForm.notes}
                      onChange={(e) =>
                        setBookingForm({ ...bookingForm, notes: e.target.value })
                      }
                      placeholder="उदा. वाढदिवस / खिडकीजवळील टेबल..."
                      className="w-full bg-[#F8F9FA] border border-gray-200 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-[#FF5200] focus:border-[#FF5200] outline-none"
                    />
                  </div>

                  {/* Proceed to Book Button */}
                  <button
                    type="submit"
                    disabled={!currentSlotAvailability.isAvailable}
                    className={`w-full py-3 sm:py-3.5 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition cursor-pointer flex items-center justify-center gap-2 ${
                      !currentSlotAvailability.isAvailable
                        ? "bg-gray-400 cursor-not-allowed"
                        : "bg-gradient-to-r from-[#FF5200] to-[#E23744] hover:from-[#E04800] hover:to-[#C92C39] shadow-orange-500/25"
                    }`}
                  >
                    {!currentSlotAvailability.isAvailable ? (
                      <span>
                        {restaurantTables.length === 0
                          ? "टेबल्स उपलब्ध नाहीत (No Tables Added)"
                          : "हे स्लॉट भरले आहे - दुसरी वेळ निवडा"}
                      </span>
                    ) : loggedCustomer ? (
                      <span>Confirm Reservation as {loggedCustomer.name} (पक्के करा) →</span>
                    ) : (
                      <span>Confirm Reservation (पुढे चला) →</span>
                    )}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= STEP 2: QUICK SIGN UP / LOGIN POPUP MODAL ================= */}
      {showAuthModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl p-5 sm:p-8 max-w-md w-full border border-gray-200 my-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#FF5200]">
                  CUSTOMER PROFILE • ग्राहक माहिती
                </span>
                <h2 className="text-lg sm:text-2xl font-extrabold text-gray-950 mt-0.5">
                  {authMode === "signup" ? "Quick Sign Up" : "Customer Sign In"}
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  {bookingRestaurant
                    ? authMode === "signup"
                      ? "नवीन प्रोफाईल तयार करण्यासाठी नाव व नंबर प्रविष्ट करा"
                      : "आधीच्या नोंदणीकृत प्रोफाईलवरून लॉगिन करून बुकिंग पक्के करा"
                    : authMode === "signup"
                    ? "नवीन प्रोफाईल तयार करण्यासाठी माहिती भरा"
                    : "आपला बुकिंग इतिहास पाहण्यासाठी लॉगिन करा"}
                </p>
              </div>
              <button
                onClick={() => setShowAuthModal(false)}
                className="text-gray-400 hover:text-gray-600 text-xl cursor-pointer p-1"
              >
                ✕
              </button>
            </div>

            {/* Toggle Mode: Sign Up vs Sign In */}
            <div className="flex bg-[#F8F9FA] rounded-xl p-1 border border-gray-200 mt-4 text-xs font-bold">
              <button
                type="button"
                onClick={() => setAuthMode("signup")}
                className={`flex-1 py-1.5 rounded-lg transition cursor-pointer ${
                  authMode === "signup"
                    ? "bg-[#FF5200] text-white shadow-2xs"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                नवीन ग्राहक (Sign Up)
              </button>
              <button
                type="button"
                onClick={() => setAuthMode("login")}
                className={`flex-1 py-1.5 rounded-lg transition cursor-pointer ${
                  authMode === "login"
                    ? "bg-[#FF5200] text-white shadow-2xs"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                लॉगिन (Sign In)
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="mt-4 space-y-3.5">
              {authMode === "signup" && (
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Full Name / पूर्ण नाव *
                  </label>
                  <input
                    type="text"
                    value={authForm.name}
                    onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    placeholder="उदा. राहुल सावंत"
                    className="w-full bg-[#F8F9FA] border border-gray-200 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-[#FF5200] focus:border-[#FF5200] outline-none"
                    required={authMode === "signup"}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Mobile Number / मोबाईल नंबर *
                </label>
                <input
                  type="tel"
                  value={authForm.phone}
                  onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })}
                  placeholder="+91 98765-43210"
                  className="w-full bg-[#F8F9FA] border border-gray-200 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-[#FF5200] focus:border-[#FF5200] outline-none"
                  required
                />
                <span className="text-[10px] text-gray-400 mt-1 block">
                  {authMode === "login"
                    ? "तुमच्या नोंदणीकृत मोबाईल नंबरने लॉगिन होईल."
                    : "या नंबरवर बुकिंगची माहिती आणि इतिहास सेव्ह राहील."}
                </span>
              </div>

              {authMode === "signup" && (
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Email Address (Optional)
                  </label>
                  <input
                    type="email"
                    value={authForm.email}
                    onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                    placeholder="your.email@example.com"
                    className="w-full bg-[#F8F9FA] border border-gray-200 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-[#FF5200] focus:border-[#FF5200] outline-none"
                  />
                </div>
              )}

              {authMode === "login" ? (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-[11px] text-blue-900">
                  👋 आधी नोंदणी केलेल्या मोबाईल नंबरने थेट लॉगिन करा. (नवीन असल्यास 'नवीन ग्राहक (Sign Up)' निवडा).
                </div>
              ) : (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-[11px] text-emerald-900">
                  🔒 तुमचे नवीन प्रोफाईल तयार होईल आणि भविष्यात कधीही तुम्ही तुमचा बुकिंग इतिहास पाहू शकाल.
                </div>
              )}

              <button
                type="submit"
                disabled={bookingLoading}
                className="w-full py-3 bg-gradient-to-r from-[#FF5200] to-[#E23744] hover:from-[#E04800] hover:to-[#C92C39] text-white font-bold text-xs rounded-xl shadow-md shadow-orange-500/25 transition cursor-pointer flex items-center justify-center gap-2"
              >
                {bookingLoading ? (
                  <span className="flex items-center gap-2">
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>Confirming...</span>
                  </span>
                ) : (
                  <span>
                    {bookingRestaurant
                      ? authMode === "login"
                        ? "Sign In & Confirm Table (लॉगिन करून बुकिंग करा)"
                        : "Sign Up & Confirm Table (साइन अप करून बुकिंग करा)"
                      : authMode === "login"
                      ? "Sign In (लॉगिन करा)"
                      : "Create Account (खाते तयार करा)"}
                  </span>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ================= MY BOOKINGS HISTORY MODAL ================= */}
      {showMyBookingsModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl p-4 sm:p-7 max-w-2xl w-full border border-gray-200 my-auto animate-in fade-in zoom-in-95 duration-200 max-h-[92vh] flex flex-col">
            <div className="flex justify-between items-start pb-3 sm:pb-4 border-b border-gray-100">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#FF5200]">
                  CUSTOMER DASHBOARD • ग्राहक डॅशबोर्ड
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-gray-950 mt-0.5">
                  My Bookings / माझी बुकिंग्ज
                </h2>
                <p className="text-xs text-gray-500">
                  {loggedCustomer
                    ? `लॉगिन: ${loggedCustomer.name} (${loggedCustomer.phone})`
                    : "आपण केलेल्या सर्व टेबल बुकिंगचा इतिहास"}
                </p>
              </div>
              <button
                onClick={() => setShowMyBookingsModal(false)}
                className="text-gray-400 hover:text-gray-600 text-xl cursor-pointer p-1"
              >
                ✕
              </button>
            </div>

            {/* Bookings List Body */}
            <div className="overflow-y-auto py-3 sm:py-4 flex-1 space-y-3">
              {/* Customer Account & Profile Card */}
              {loggedCustomer ? (
                <div className="p-3.5 sm:p-4 bg-gradient-to-r from-orange-50/90 via-amber-50/50 to-white rounded-2xl border border-orange-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#FF5200] to-[#E23744] text-white flex items-center justify-center font-black text-lg shadow-md shadow-orange-500/25 shrink-0">
                      {loggedCustomer.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-extrabold text-sm sm:text-base text-gray-950">
                          {loggedCustomer.name}
                        </h4>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                          सक्रिय प्रोफाइल
                        </span>
                      </div>
                      <p className="text-xs text-gray-600 mt-0.5 flex flex-wrap items-center gap-2">
                        <span>📱 {loggedCustomer.phone}</span>
                        {loggedCustomer.email && (
                          <span>• ✉️ {loggedCustomer.email}</span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <button
                      onClick={() => loadCustomerBookings()}
                      className="px-2.5 py-1.5 bg-white hover:bg-orange-50 border border-gray-200 text-gray-700 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1 shadow-2xs"
                      title="नवीन बुकिंग्ज रिफ्रेश करा"
                    >
                      <span>🔄</span>
                      <span>रिफ्रेश</span>
                    </button>
                    <button
                      onClick={handleCustomerLogout}
                      className="px-3 py-1.5 bg-white hover:bg-rose-50 border border-rose-200 text-rose-600 rounded-xl text-xs font-bold transition cursor-pointer shadow-2xs"
                    >
                      लॉगआउट
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-center py-10 sm:py-12 bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
                  <div className="w-16 h-16 rounded-full bg-orange-100 text-[#FF5200] flex items-center justify-center text-2xl mx-auto shadow-inner">
                    🔒
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-extrabold text-gray-900">
                      बुकिंग्ज पाहण्यासाठी कृपया लॉगिन करा
                    </h3>
                    <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
                      फक्त तुमच्या स्वतःच्या मोबाईल नंबरने केलेल्या टेबल बुकिंग्ज सुरक्षितपणे पाहण्यासाठी साइन इन किंवा लॉगिन करा.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setShowMyBookingsModal(false);
                      setAuthMode("login");
                      setShowAuthModal(true);
                    }}
                    className="px-6 py-2.5 bg-[#FF5200] hover:bg-[#E04800] text-white text-xs font-bold rounded-xl shadow-md transition cursor-pointer"
                  >
                    साइन इन / लॉगिन करा →
                  </button>
                </div>
              )}

              {loggedCustomer && (myBookingsList.length === 0 ? (
                <div className="text-center py-10 sm:py-12 bg-[#F8F9FA] rounded-2xl border border-dashed border-gray-300 px-4">
                  <span className="text-4xl block mb-2">🍽️</span>
                  <h4 className="text-sm font-bold text-gray-800">अद्याप कोणतीही बुकिंग आढळली नाही</h4>
                  <p className="text-xs text-gray-500 mt-1">
                    तुम्ही केलेले टेबल बुकिंग येथे आपोआप दिसेल.
                  </p>
                  <button
                    onClick={() => {
                      setShowMyBookingsModal(false);
                      const el = document.getElementById("restaurants-grid");
                      el?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="mt-3 px-4 py-2 bg-[#FF5200] hover:bg-[#E04800] text-white text-xs font-bold rounded-xl cursor-pointer"
                  >
                    Explore Restaurants / टेबल बुक करा
                  </button>
                </div>
              ) : (
                myBookingsList.map((item, idx) => (
                  <div
                    key={item.bookingRef || idx}
                    className="bg-[#F8F9FA] rounded-2xl p-3.5 sm:p-4 border border-gray-200 shadow-2xs hover:shadow-sm transition space-y-2.5"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <span className="text-[10px] font-mono text-gray-400 block">
                          REF: {item.bookingRef}
                        </span>
                        <h4 className="text-sm sm:text-base font-bold text-gray-950">
                          {item.restaurantName}
                        </h4>
                        <p className="text-[11px] text-gray-500">📍 {item.restaurantCity}</p>
                      </div>

                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                        {item.status || "Confirmed"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-gray-200 text-xs">
                      <div>
                        <span className="text-[10px] text-gray-400 block">📅 Date</span>
                        <span className="font-bold text-gray-800">{item.date}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-gray-400 block">🕒 Time</span>
                        <span className="font-bold text-gray-800">{item.time}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-gray-400 block">👥 Guests</span>
                        <span className="font-bold text-gray-800">{item.guests} Pax</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#FF5200] block">🎯 Allocated</span>
                        <span className="font-bold text-[#FF5200] truncate block">
                          {item.allocatedTable || item.table || "Table Assigned"}
                        </span>
                      </div>
                    </div>

                    {item.allocatedRoom && (
                      <div className="bg-orange-50 rounded-lg px-2.5 py-1 text-[11px] text-[#FF5200] font-semibold flex justify-between">
                        <span>Room: {item.allocatedRoom}</span>
                        <span>Capacity: {item.tableCapacity || 4} Seater</span>
                      </div>
                    )}
                  </div>
                ))
              ))}
            </div>

            {/* Modal Footer */}
            <div className="pt-3 border-t border-gray-100 flex justify-between items-center text-xs">
              {loggedCustomer ? (
                <button
                  onClick={handleCustomerLogout}
                  className="text-rose-600 hover:text-rose-800 font-bold cursor-pointer"
                >
                  Logout ({loggedCustomer.name})
                </button>
              ) : (
                <button
                  onClick={() => {
                    setShowMyBookingsModal(false);
                    setShowAuthModal(true);
                  }}
                  className="text-[#FF5200] hover:underline font-bold cursor-pointer text-[11px] sm:text-xs"
                >
                  Sign In with another number →
                </button>
              )}

              <button
                onClick={() => setShowMyBookingsModal(false)}
                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-xl font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= FOOTER ================= */}
      <footer className="border-t border-gray-200 bg-[#F8F9FA] py-8 sm:py-10 px-4 sm:px-6 lg:px-12 mt-12 sm:mt-16 text-center text-xs text-gray-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>© 2026 TableConnect. All rights reserved. High-Speed Restaurant Table Booking Engine.</p>
          <div className="flex flex-wrap justify-center gap-3 sm:gap-4 font-semibold text-gray-800">
            <span className="cursor-pointer hover:text-[#FF5200]" onClick={() => navigate("/login")}>
              Restaurant Login
            </span>
            <span>•</span>
            <span className="cursor-pointer hover:text-[#FF5200]">Privacy Policy</span>
            <span>•</span>
            <span className="cursor-pointer hover:text-[#FF5200]">Terms of Service</span>
          </div>
        </div>
      </footer>

      {/* ================= MOBILE BOTTOM NAVIGATION DOCK (VISIBLE ONLY ON MOBILE) ================= */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-gray-200 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] px-3 py-2 sm:hidden flex items-center justify-around"
      >
        {/* 1. Home */}
        <button
          type="button"
          onClick={() => {
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className="flex flex-col items-center justify-center flex-1 py-1 text-gray-500 hover:text-[#FF5200] active:scale-95 transition cursor-pointer"
        >
          <svg className="w-5 h-5 mb-0.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
          </svg>
          <span className="text-[11px] font-bold">Home</span>
        </button>

        {/* 2. Quick Book / Explore (Center Floating Action Icon) */}
        <button
          type="button"
          onClick={() => {
            const el = document.getElementById("restaurants-grid");
            el?.scrollIntoView({ behavior: "smooth" });
          }}
          className="flex flex-col items-center justify-center flex-1 py-1 text-gray-500 hover:text-[#FF5200] active:scale-95 transition cursor-pointer"
        >
          <div className="w-11 h-11 -mt-6 bg-gradient-to-tr from-[#FF5200] to-[#E23744] text-white rounded-full flex items-center justify-center shadow-lg shadow-orange-500/35 border-2 border-white">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <span className="text-[11px] font-bold text-[#FF5200] mt-0.5">Explore</span>
        </button>

        {/* 3. My Bookings */}
        <button
          type="button"
          onClick={() => {
            if (!loggedCustomer) {
              setAuthMode("login");
              setShowAuthModal(true);
              return;
            }
            loadCustomerBookings();
            setShowMyBookingsModal(true);
          }}
          className="flex flex-col items-center justify-center flex-1 py-1 text-gray-500 hover:text-[#FF5200] active:scale-95 transition cursor-pointer relative"
        >
          <div className="relative">
            <svg className="w-5 h-5 mb-0.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            {loggedCustomer && myBookingsList.length > 0 && (
              <span className="absolute -top-1 -right-2 bg-[#FF5200] text-white text-[9px] font-bold w-4 h-4 rounded-full flex items-center justify-center shadow-xs">
                {myBookingsList.length}
              </span>
            )}
          </div>
          <span className="text-[11px] font-bold">Bookings</span>
        </button>

        {/* 4. Profile / Sign In */}
        <button
          type="button"
          onClick={() => {
            if (loggedCustomer) {
              loadCustomerBookings();
              setShowMyBookingsModal(true);
            } else {
              setAuthMode("login");
              setShowAuthModal(true);
            }
          }}
          className="flex flex-col items-center justify-center flex-1 py-1 text-gray-500 hover:text-[#FF5200] active:scale-95 transition cursor-pointer"
        >
          {loggedCustomer ? (
            <span className="w-5 h-5 mb-0.5 rounded-full bg-[#FF5200] text-white flex items-center justify-center text-[10px] font-bold">
              {loggedCustomer.name.charAt(0).toUpperCase()}
            </span>
          ) : (
            <svg className="w-5 h-5 mb-0.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          )}
          <span className="text-[11px] font-bold truncate max-w-[60px]">
            {loggedCustomer ? loggedCustomer.name.split(" ")[0] : "Profile"}
          </span>
        </button>
      </nav>
    </div>
  );
}

export default CustomerPortal;
