import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import RestaurantSidebar from "../components/RestaurantSidebar";
import { getSlotSettings, saveSlotSettings } from "../service/Api";

export default function SlotShiftSettings() {
  const navigate = useNavigate();

  // Authentication & Restaurant ID
  const [restaurantId, setRestaurantId] = useState(
    () => localStorage.getItem("ttc_active_resto_id") || "9"
  );
  const [restaurantName, setRestaurantName] = useState(
    () => localStorage.getItem("ttc_active_resto_name") || "vikas resto"
  );

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // 1. Shifts State (Breakfast, Lunch, Dinner, etc.)
  const [shifts, setShifts] = useState([
    {
      id: "shift_1",
      shift_name: "Lunch",
      day_of_week: "ALL",
      start_time: "12:00",
      end_time: "15:30",
      is_active: 1,
    },
    {
      id: "shift_2",
      shift_name: "Dinner",
      day_of_week: "ALL",
      start_time: "19:00",
      end_time: "23:00",
      is_active: 1,
    },
  ]);

  // 2. Slot Rules State
  const [settings, setSettings] = useState({
    slot_interval: 30, // in minutes (15, 30, 45, 60)
    dining_duration: 75, // in minutes (60, 75, 90, 120)
    min_advance_minutes: 30, // in minutes (0, 15, 30, 60, 120)
    max_advance_days: 15, // in days (7, 15, 30, 60)
    max_tables_per_slot: 0, // 0 = unlimited
    buffer_minutes: 10, // cleaning buffer in minutes
  });

  // 3. Blackout / Holiday Dates
  const [blackoutDates, setBlackoutDates] = useState([]);
  const [newBlackoutDate, setNewBlackoutDate] = useState("");
  const [newBlackoutReason, setNewBlackoutReason] = useState("");

  const showToast = (msg, isError = false) => {
    setToastMessage({ text: msg, isError });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Load Data on Mount
  useEffect(() => {
    const userStr = localStorage.getItem("ttc_user");
    if (!userStr) {
      navigate("/login", { replace: true });
      return;
    }

    const rId = localStorage.getItem("ttc_active_resto_id") || "9";
    setRestaurantId(rId);
    setRestaurantName(localStorage.getItem("ttc_active_resto_name") || "vikas resto");

    loadSettings(rId);
  }, [navigate]);

  const loadSettings = async (rId) => {
    setLoading(true);

    // 1. First check LocalStorage cache for immediate display
    const cached = localStorage.getItem(`ttc_slot_config_${rId}`);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (parsed.settings) setSettings(parsed.settings);
        if (Array.isArray(parsed.shifts) && parsed.shifts.length > 0) {
          setShifts(parsed.shifts);
        }
        if (Array.isArray(parsed.blackout_dates)) {
          setBlackoutDates(parsed.blackout_dates);
        }
      } catch (e) {}
    }

    // 2. Fetch live settings from Backend API
    try {
      const res = await getSlotSettings(rId);
      if (res.data && res.data.status === "success" && res.data.data) {
        const d = res.data.data;
        if (d.settings) {
          setSettings({
            slot_interval: Number(d.settings.slot_interval) || 30,
            dining_duration: Number(d.settings.dining_duration) || 75,
            min_advance_minutes: Number(d.settings.min_advance_minutes) || 30,
            max_advance_days: Number(d.settings.max_advance_days) || 15,
            max_tables_per_slot: Number(d.settings.max_tables_per_slot) || 0,
            buffer_minutes: Number(d.settings.buffer_minutes) || 10,
          });
        }
        if (Array.isArray(d.shifts) && d.shifts.length > 0) {
          setShifts(
            d.shifts.map((s, idx) => ({
              ...s,
              id: s.id || `shift_${idx + 1}`,
              is_active: Number(s.is_active) === 1 ? 1 : 0,
            }))
          );
        }
        if (Array.isArray(d.blackout_dates)) {
          setBlackoutDates(d.blackout_dates);
        }

        // Cache live data
        localStorage.setItem(
          `ttc_slot_config_${rId}`,
          JSON.stringify({
            settings: d.settings,
            shifts: d.shifts,
            blackout_dates: d.blackout_dates,
          })
        );
      }
    } catch (err) {
      console.log("Using cached/default slot settings:", err);
    } finally {
      setLoading(false);
    }
  };

  // Save Settings Handler
  const handleSaveAll = async () => {
    setSaving(true);
    const payload = {
      restaurant_id: Number(restaurantId) || 9,
      settings: settings,
      shifts: shifts,
      blackout_dates: blackoutDates,
    };

    // 1. Instant optimistic LocalStorage save
    localStorage.setItem(`ttc_slot_config_${restaurantId}`, JSON.stringify(payload));
    localStorage.setItem(`ttc_shifts_${restaurantId}`, JSON.stringify(shifts));
    localStorage.setItem(`ttc_slot_rules_${restaurantId}`, JSON.stringify(settings));

    // 2. Post to MySQL Database Backend API
    try {
      await saveSlotSettings(payload);
      showToast("✅ स्लॉट आणि शिफ्ट्स सेटिंग्स यशस्वीरीत्या सेव्ह झाल्या!");
    } catch (err) {
      console.warn("Backend save error, saved locally:", err);
      showToast("✅ सेटिंग्स स्थानिक पातळीवर सेव्ह झाल्या आहेत!");
    } finally {
      setSaving(false);
    }
  };

  // Toggle Shift Active
  const handleToggleShift = (index) => {
    setShifts((prev) =>
      prev.map((s, i) => (i === index ? { ...s, is_active: s.is_active ? 0 : 1 } : s))
    );
  };

  // Update Shift Field
  const handleUpdateShift = (index, field, value) => {
    setShifts((prev) =>
      prev.map((s, i) => (i === index ? { ...s, [field]: value } : s))
    );
  };

  // Add Custom Shift
  const handleAddShift = () => {
    const shiftCount = shifts.length + 1;
    const uniqueId = `shift_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    // Sensible defaults based on count
    let defaultName = `शिफ्ट ${shiftCount}`;
    let defaultStart = "16:00";
    let defaultEnd = "18:30";

    if (shiftCount === 3) {
      defaultName = "High-Tea / संध्याकाळचा नाश्ता";
      defaultStart = "16:00";
      defaultEnd = "18:30";
    } else if (shiftCount === 4) {
      defaultName = "Midnight / नाईट शिफ्ट";
      defaultStart = "23:00";
      defaultEnd = "01:30";
    } else if (shiftCount > 4) {
      defaultName = `कस्टम शिफ्ट ${shiftCount}`;
      defaultStart = "08:00";
      defaultEnd = "11:30";
    }

    const newShift = {
      id: uniqueId,
      shift_name: defaultName,
      day_of_week: "ALL",
      start_time: defaultStart,
      end_time: defaultEnd,
      is_active: 1,
    };
    setShifts((prev) => [...prev, newShift]);
    showToast(`➕ नवीन शिफ्ट (${defaultName}) जोडली गेली!`);
  };

  // Delete Custom Shift
  const handleDeleteShift = (index) => {
    if (shifts.length <= 1) {
      showToast("किमान एक शिफ्ट असणे आवश्यक आहे.", true);
      return;
    }
    setShifts((prev) => prev.filter((_, i) => i !== index));
  };

  // Add Blackout Date
  const handleAddBlackoutDate = () => {
    if (!newBlackoutDate) {
      showToast("कृपया तारीख निवडा.", true);
      return;
    }
    if (blackoutDates.some((b) => b.blackout_date === newBlackoutDate)) {
      showToast("ही तारीख आधीच जोडलेली आहे.", true);
      return;
    }
    const newEntry = {
      id: Date.now(),
      blackout_date: newBlackoutDate,
      reason: newBlackoutReason.trim() || "हॉटेल बंद / खाजगी कार्यक्रम",
      is_full_day: 1,
    };
    setBlackoutDates((prev) => [...prev, newEntry]);
    setNewBlackoutDate("");
    setNewBlackoutReason("");
  };

  // Remove Blackout Date
  const handleRemoveBlackoutDate = (id) => {
    setBlackoutDates((prev) => prev.filter((b) => b.id !== id));
  };

  // Helper to calculate preview slots
  const previewSlots = useMemo(() => {
    const generated = {};
    const interval = Number(settings.slot_interval) || 30;

    shifts.forEach((shift) => {
      if (!shift.is_active) return;
      const [startH, startM] = (shift.start_time || "12:00").split(":").map(Number);
      const [endH, endM] = (shift.end_time || "15:30").split(":").map(Number);

      let currentMin = startH * 60 + startM;
      const endMin = endH * 60 + endM;

      const slotList = [];
      while (currentMin <= endMin) {
        const h = Math.floor(currentMin / 60);
        const m = currentMin % 60;
        const timeStr = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
        slotList.push(timeStr);
        currentMin += interval;
      }

      generated[shift.shift_name] = slotList;
    });

    return generated;
  }, [shifts, settings.slot_interval]);

  return (
    <div className="flex h-screen bg-[#F8FAFC] font-sans antialiased overflow-hidden">
      {/* Resto Admin Sidebar */}
      <RestaurantSidebar activeKey="slot-settings" />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full overflow-y-auto">
        {/* Top Header */}
        <header className="bg-white border-b border-gray-200 px-6 sm:px-8 py-5 sticky top-0 z-20 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 mb-1">
              <span>⚙️ Restaurant Admin</span>
              <span>•</span>
              <span className="text-gray-500">{restaurantName} (#{restaurantId})</span>
              {loading && <span className="text-blue-500 animate-pulse text-[11px]">⏳ लोड होत आहे...</span>}
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900 flex items-center gap-2">
              <span>⏱️ Slot & Shift Settings</span>
              <span className="text-sm font-normal text-gray-500">(स्लॉट आणि शिफ्ट्स व्यवस्थापन)</span>
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">
              कस्टमर पोर्टलवरील बुकिंगचे स्लॉट्स, कामाच्या वेळा (Shifts), जेवणाचा अवधी आणि नियम व्यवस्थापित करा
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleSaveAll}
              disabled={saving}
              className="py-2.5 px-5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-md shadow-blue-600/20 transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <span>{saving ? "⏳" : "💾"}</span>
              <span>{saving ? "सेव्ह होत आहे..." : "Save All Settings (बदल सेव्ह करा)"}</span>
            </button>
          </div>
        </header>

        {/* Toast Alert */}
        {toastMessage && (
          <div
            className={`mx-6 sm:mx-8 mt-4 p-3.5 rounded-xl text-xs font-bold border transition animate-fadeIn flex items-center justify-between ${
              toastMessage.isError
                ? "bg-rose-50 border-rose-200 text-rose-700"
                : "bg-emerald-50 border-emerald-200 text-emerald-800"
            }`}
          >
            <span>{toastMessage.text}</span>
            <button
              onClick={() => setToastMessage(null)}
              className="text-gray-400 hover:text-gray-600 font-bold ml-4"
            >
              ✕
            </button>
          </div>
        )}

        {/* Main Body */}
        <div className="p-6 sm:p-8 space-y-8 max-w-7xl">
          {/* ================= SECTION 1: OPERATING SHIFTS ================= */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-gray-100">
              <div>
                <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <span>🍽️ 1. Operating Meal Shifts (कामाच्या वेळा व जेवणाच्या शिफ्ट्स)</span>
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  हॉटेल दुपारी आणि रात्री कोणत्या वेळेत चालू राहील हे ठरवा. नको असलेली शिफ्ट बंद (OFF) करता येईल.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddShift}
                className="py-2 px-3.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold rounded-xl transition flex items-center gap-1.5 self-start cursor-pointer"
              >
                <span>➕ Add Shift / नवीन शिफ्ट</span>
              </button>
            </div>

            <div className="mt-5 space-y-4">
              {shifts.map((shift, idx) => (
                <div
                  key={shift.id || idx}
                  className={`p-4 rounded-xl border transition flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                    shift.is_active
                      ? "bg-gray-50/70 border-gray-200"
                      : "bg-gray-100/60 border-gray-200 opacity-60"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {/* Active Switch Toggle */}
                    <button
                      type="button"
                      onClick={() => handleToggleShift(idx)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        shift.is_active ? "bg-emerald-600" : "bg-gray-300"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          shift.is_active ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>

                    <div>
                      <input
                        type="text"
                        value={shift.shift_name}
                        onChange={(e) => handleUpdateShift(idx, "shift_name", e.target.value)}
                        placeholder="उदा. Lunch / Dinner"
                        className="text-sm font-bold text-gray-900 bg-transparent border-b border-transparent hover:border-gray-300 focus:border-blue-500 outline-none px-1 py-0.5"
                      />
                      <span className="block text-[11px] text-gray-500 px-1">
                        {shift.is_active ? "🟢 चालू (Active)" : "⚪ बंद (Inactive)"}
                      </span>
                    </div>
                  </div>

                  {/* Day Selection */}
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-gray-500 font-medium">दिवस:</span>
                      <select
                        value={shift.day_of_week || "ALL"}
                        onChange={(e) => handleUpdateShift(idx, "day_of_week", e.target.value)}
                        className="bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-gray-700 outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        <option value="ALL">दररोज (All Days)</option>
                        <option value="WEEKDAYS">सोमवार - शुक्रवार (Mon - Fri)</option>
                        <option value="WEEKENDS">शनिवार - रविवार (Sat - Sun)</option>
                      </select>
                    </div>

                    {/* Start Time */}
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-gray-500 font-medium">सुरू:</span>
                      <input
                        type="time"
                        value={shift.start_time}
                        onChange={(e) => handleUpdateShift(idx, "start_time", e.target.value)}
                        className="bg-white border border-gray-200 rounded-lg px-2 py-1.5 text-xs font-bold text-gray-900 outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>

                    {/* End Time */}
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-gray-500 font-medium">समाप्त:</span>
                      <input
                        type="time"
                        value={shift.end_time}
                        onChange={(e) => handleUpdateShift(idx, "end_time", e.target.value)}
                        className="bg-white border border-gray-200 rounded-lg px-2 py-1.5 text-xs font-bold text-gray-900 outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>

                    {/* Delete button */}
                    {shifts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteShift(idx)}
                        className="p-1.5 text-gray-400 hover:text-rose-600 transition"
                        title="काढून टाका"
                      >
                        🗑️
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ================= SECTION 2: TIMING & SLOT RULES ================= */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6">
            <div className="pb-5 border-b border-gray-100">
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span>⚙️ 2. Timing Rules & Dining Duration (स्लॉट नियम व जेवणाचा अवधी)</span>
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                स्लॉटमधील अंतर, टेबल व्यस्त राहण्याचा वेळ आणि बुकिंगचे आगाऊ नियम नियंत्रित करा.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* 1. Slot Interval */}
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/80">
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  ⏱️ Slot Interval (स्लॉटमधील फरक)
                </label>
                <p className="text-[11px] text-gray-500 mb-3">
                  कस्टमर पोर्टलवर दर किती मिनिटांनी स्लॉट तयार व्हावा.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[15, 30, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setSettings({ ...settings, slot_interval: mins })}
                      className={`py-2 px-3 text-xs font-bold rounded-lg border transition ${
                        settings.slot_interval === mins
                          ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                          : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      {mins} मिनिटे {mins === 30 && "(डिफॉल्ट)"}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Dining Duration */}
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/80">
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  ⏳ Average Dining Duration (टेबल अवधी)
                </label>
                <p className="text-[11px] text-gray-500 mb-3">
                  ग्राहक बसल्यावर पुढील स्लॉटसाठी टेबल किती वेळ व्यस्त मानले जाईल.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[45, 60, 75, 90, 120].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setSettings({ ...settings, dining_duration: mins })}
                      className={`py-2 px-3 text-xs font-bold rounded-lg border transition ${
                        settings.dining_duration === mins
                          ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                          : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      {mins} मिनिटे {mins === 75 && "(स्टँडर्ड)"}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Minimum Advance Notice */}
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/80">
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  🚨 Minimum Advance Notice (किमान पूर्वसूचना)
                </label>
                <p className="text-[11px] text-gray-500 mb-3">
                  जेवणाच्या वेळेच्या किमान किती वेळ आधी ग्राहकाने बुक केले पाहिजे.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { val: 0, label: "तातडीने (0 Min)" },
                    { val: 15, label: "15 मिनिटे" },
                    { val: 30, label: "30 मिनिटे (योग्य)" },
                    { val: 60, label: "1 तास आधी" },
                  ].map((item) => (
                    <button
                      key={item.val}
                      type="button"
                      onClick={() => setSettings({ ...settings, min_advance_minutes: item.val })}
                      className={`py-2 px-3 text-xs font-bold rounded-lg border transition ${
                        settings.min_advance_minutes === item.val
                          ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                          : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4. Max Advance Booking Days */}
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/80">
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  📅 Max Advance Days (कमाल दिवस पुढे)
                </label>
                <p className="text-[11px] text-gray-500 mb-3">
                  ग्राहक आजपासून किती दिवस पुढचे आरक्षण करू शकतात.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[7, 15, 30, 60].map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => setSettings({ ...settings, max_advance_days: days })}
                      className={`py-2 px-3 text-xs font-bold rounded-lg border transition ${
                        settings.max_advance_days === days
                          ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                          : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      {days} दिवस
                    </button>
                  ))}
                </div>
              </div>

              {/* 5. Buffer / Cleaning Time */}
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/80">
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  🧹 Buffer Time (स्वच्छता वेळ)
                </label>
                <p className="text-[11px] text-gray-500 mb-3">
                  एक ग्राहक उठल्यावर पुढील ग्राहकासाठी टेबल स्वच्छ करण्यास वेळ.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[0, 5, 10, 15].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setSettings({ ...settings, buffer_minutes: mins })}
                      className={`py-2 px-3 text-xs font-bold rounded-lg border transition ${
                        settings.buffer_minutes === mins
                          ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                          : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      {mins === 0 ? "नाही" : `${mins} मिनिटे`}
                    </button>
                  ))}
                </div>
              </div>

              {/* 6. Max Bookings Per Slot */}
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/80">
                <label className="block text-xs font-bold text-gray-800 mb-1">
                  👥 Max Tables Per Slot (कमाल टेबल्स)
                </label>
                <p className="text-[11px] text-gray-500 mb-3">
                  एकाच स्लॉटमध्ये किचनवर अचानक ताण येऊ नये म्हणून मर्यादा.
                </p>
                <select
                  value={settings.max_tables_per_slot}
                  onChange={(e) =>
                    setSettings({ ...settings, max_tables_per_slot: Number(e.target.value) })
                  }
                  className="w-full bg-white border border-gray-200 rounded-lg p-2.5 text-xs font-bold text-gray-800 outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value={0}>अमर्याद (हॉटेलच्या सर्व टेबल्सपर्यंत)</option>
                  <option value={2}>कमाल २ टेबल्स प्रति स्लॉट</option>
                  <option value={3}>कमाल ३ टेबल्स प्रति स्लॉट</option>
                  <option value={4}>कमाल ४ टेबल्स प्रति स्लॉट</option>
                  <option value={5}>कमाल ५ टेबल्स प्रति स्लॉट</option>
                </select>
              </div>
            </div>
          </div>

          {/* ================= SECTION 3: BLACKOUT / HOLIDAY DATES ================= */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6">
            <div className="pb-5 border-b border-gray-100">
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span>🚫 3. Holidays & Blackout Dates (सुट्ट्या व ब्लॉक तारखा)</span>
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                ज्या दिवशी हॉटेल पूर्ण बंद ठेवायचे आहे किंवा खाजगी पार्टीमुळे बुकिंग थांबवायचे आहे.
              </p>
            </div>

            {/* Add Date Row */}
            <div className="mt-5 flex flex-col sm:flex-row items-center gap-3">
              <input
                type="date"
                min={new Date().toISOString().split("T")[0]}
                value={newBlackoutDate}
                onChange={(e) => setNewBlackoutDate(e.target.value)}
                className="bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2 text-xs font-semibold text-gray-800 outline-none focus:ring-1 focus:ring-blue-500 w-full sm:w-auto"
              />
              <input
                type="text"
                placeholder="कारण (उदा. खाजगी पार्टी, दिवाळी सुट्टी, मेंटेनन्स)"
                value={newBlackoutReason}
                onChange={(e) => setNewBlackoutReason(e.target.value)}
                className="bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2 text-xs font-medium text-gray-800 outline-none focus:ring-1 focus:ring-blue-500 flex-1 w-full"
              />
              <button
                type="button"
                onClick={handleAddBlackoutDate}
                className="py-2 px-4 bg-gray-900 hover:bg-black text-white text-xs font-bold rounded-xl transition cursor-pointer shrink-0 w-full sm:w-auto"
              >
                + ब्लॉक करा
              </button>
            </div>

            {/* List of Blackout Dates */}
            <div className="mt-4 flex flex-wrap gap-2.5">
              {blackoutDates.length === 0 ? (
                <span className="text-xs text-gray-400 italic">
                  सध्या कोणतीही तारीख ब्लॉक केलेली नाही.
                </span>
              ) : (
                blackoutDates.map((b) => (
                  <div
                    key={b.id || b.blackout_date}
                    className="bg-rose-50 border border-rose-200 text-rose-800 px-3 py-1.5 rounded-xl text-xs flex items-center gap-2 font-medium"
                  >
                    <span>📅 {b.blackout_date}</span>
                    <span className="text-[11px] text-rose-600">({b.reason})</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveBlackoutDate(b.id)}
                      className="text-rose-400 hover:text-rose-700 font-bold ml-1"
                    >
                      ✕
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* ================= SECTION 4: LIVE CUSTOMER PORTAL PREVIEW ================= */}
          <div className="bg-gradient-to-br from-blue-50/70 to-indigo-50/50 rounded-2xl border border-blue-200/80 p-6 shadow-xs">
            <div className="pb-4 border-b border-blue-200/60">
              <span className="px-2.5 py-0.5 bg-blue-600 text-white text-[10px] font-extrabold rounded-full uppercase tracking-wider">
                Live Preview
              </span>
              <h3 className="text-sm font-extrabold text-gray-900 mt-2 flex items-center gap-2">
                <span>📱 Customer Portal वर स्लॉट्स कसे दिसतील (पूर्वावलोकन)</span>
              </h3>
              <p className="text-xs text-gray-600 mt-0.5">
                वरील शिफ्ट्स व {settings.slot_interval} मिनिटांच्या अंतरानुसार ग्राहकांना खालील स्लॉट्स आपोआप दिसतील:
              </p>
            </div>

            <div className="mt-5 space-y-4">
              {Object.keys(previewSlots).length === 0 ? (
                <p className="text-xs text-gray-500 italic">कोणतीही शिफ्ट चालू नाही.</p>
              ) : (
                Object.entries(previewSlots).map(([shiftName, slots]) => (
                  <div key={shiftName} className="bg-white/80 backdrop-blur-xs p-4 rounded-xl border border-blue-100">
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                        {shiftName.toLowerCase().includes("lunch")
                          ? "☀️"
                          : shiftName.toLowerCase().includes("dinner")
                          ? "🌙"
                          : "🍳"}{" "}
                        {shiftName} Slots
                      </span>
                      <span className="text-[11px] font-semibold text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded-md">
                        {slots.length} स्लॉट्स जनरेट झाले
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {slots.map((slot) => (
                        <span
                          key={slot}
                          className="px-2.5 py-1 bg-white border border-gray-300 text-gray-700 text-xs font-bold rounded-lg shadow-2xs"
                        >
                          {slot}
                        </span>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
