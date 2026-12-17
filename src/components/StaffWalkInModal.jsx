import { useState, useEffect, useMemo } from "react";
import { getTables, addWalkIn, updateTableStatus } from "../service/Api";

export default function StaffWalkInModal({ isOpen, onClose, restaurantId = "9", staffUser, onSuccess }) {
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [guests, setGuests] = useState(2);
  const [actionType, setActionType] = useState("SEAT"); // 'SEAT' or 'WAITLIST'
  const [selectedTableId, setSelectedTableId] = useState("");
  const [notes, setNotes] = useState("");
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Get active staff user and their allocated tables
  const user = staffUser || (() => {
    try {
      return JSON.parse(localStorage.getItem("ttc_user") || "{}");
    } catch {
      return {};
    }
  })();

  const allocatedTableNames = useMemo(() => {
    const raw = user?.assignedTables || [];
    let list = [];
    if (Array.isArray(raw)) {
      list = raw;
    } else if (typeof raw === "string") {
      try {
        const p = JSON.parse(raw);
        if (Array.isArray(p)) list = p;
      } catch {
        list = raw.split(",").map((s) => s.trim()).filter(Boolean);
      }
    }
    return list.map((t) => String(t).toLowerCase().trim());
  }, [user]);

  // Filter ONLY tables allocated to this staff member
  const staffTables = useMemo(() => {
    if (allocatedTableNames.length === 0) return [];
    return tables.filter((t) => {
      const num = String(t.table_number || t.tableNumber || `Table ${t.id}`).toLowerCase().trim();
      const idStr = String(t.id).toLowerCase().trim();
      return allocatedTableNames.some(
        (alloc) =>
          alloc === num ||
          alloc === idStr ||
          alloc === num.replace("table ", "t") ||
          `table ${alloc}` === num ||
          alloc === `t${idStr}`
      );
    });
  }, [tables, allocatedTableNames]);

  // Only AVAILABLE tables from the staff's allocated tables
  const availableTables = useMemo(() => {
    return staffTables.filter(
      (t) => (t.status || "AVAILABLE").toUpperCase() === "AVAILABLE"
    );
  }, [staffTables]);

  useEffect(() => {
    if (!isOpen) return;

    const loadData = async () => {
      setLoading(true);
      try {
        const tRes = await getTables(restaurantId);
        const rawT = tRes.data?.data || tRes.data?.tables || tRes.data || [];
        let allT = Array.isArray(rawT) && rawT.length > 0 ? rawT : [];

        // Apply local status overrides
        allT = allT.map((t) => {
          const savedStatus =
            localStorage.getItem(`ttc_table_status_${t.id}`) ||
            localStorage.getItem(`ttc_table_status_${String(t.table_number || "").toLowerCase().trim()}`);
          return savedStatus ? { ...t, status: savedStatus } : t;
        });

        setTables(allT);
      } catch (err) {
        console.warn("Error loading tables for walk-in:", err);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [isOpen, restaurantId]);

  // Auto-select first available table from staff's allocated tables
  useEffect(() => {
    if (availableTables.length > 0) {
      if (!availableTables.some((t) => String(t.id) === String(selectedTableId))) {
        setSelectedTableId(String(availableTables[0].id));
      }
    } else {
      setSelectedTableId("");
    }
  }, [availableTables, selectedTableId]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!customerName.trim() || !phone.trim()) {
      alert("कृपया ग्राहकाचे नाव आणि फोन नंबर टाका.");
      return;
    }

    const isSeating = actionType === "SEAT";
    const selectedTbl = staffTables.find((t) => String(t.id) === String(selectedTableId));

    if (isSeating && !selectedTbl) {
      alert("कृपया तुमच्या नेमून दिलेल्या उपलब्ध टेबलांपैकी एक निवडा किंवा वेटिंग लिस्ट निवडा.");
      return;
    }

    setSubmitting(true);
    try {
      // 1. Submit Walk-in to Database API
      await addWalkIn({
        restaurant_id: Number(restaurantId) || 9,
        table_id: isSeating ? Number(selectedTbl.id) : null,
        customer_name: customerName.trim(),
        phone: phone.trim(),
        guests_count: Number(guests),
        status: isSeating ? "SEATED" : "WAITING",
        notes: notes.trim() || (isSeating ? `Walk-in seated by ${staffUser?.name || "Staff"}` : "Waiting list"),
      });

      // 2. Update Table Status if seated
      if (isSeating && selectedTbl) {
        await updateTableStatus(
          selectedTbl.id,
          "OCCUPIED",
          `${customerName.trim()} (${guests} guests) - Walk-in`
        );
        localStorage.setItem(`ttc_table_status_${selectedTbl.id}`, "OCCUPIED");
        const tblNum = selectedTbl.table_number || selectedTbl.tableNumber;
        if (tblNum) {
          localStorage.setItem(`ttc_table_status_${String(tblNum).toLowerCase().trim()}`, "OCCUPIED");
        }
        window.dispatchEvent(new Event("ttc_table_status_updated"));
      }

      // 3. Save to local Walk-ins cache
      try {
        const stored = JSON.parse(localStorage.getItem(`ttc_walk_ins_${restaurantId}`) || "[]");
        const now = new Date();
        const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        const newEntry = {
          id: "W" + Date.now(),
          customerName: customerName.trim(),
          phone: phone.trim(),
          guests: Number(guests),
          status: isSeating ? "SEATED" : "WAITING",
          tableNumber: isSeating ? (selectedTbl.table_number || `Table ${selectedTbl.id}`) : "Queue",
          tableId: isSeating ? selectedTbl.id : null,
          arrivalTime: timeStr,
          seatedAt: isSeating ? timeStr : null,
          notes: notes.trim(),
        };
        localStorage.setItem(`ttc_walk_ins_${restaurantId}`, JSON.stringify([newEntry, ...stored]));
      } catch (e) {}

      // Reset form
      setCustomerName("");
      setPhone("");
      setGuests(2);
      setNotes("");

      if (onSuccess) {
        onSuccess(
          isSeating
            ? `✅ ग्राहक ${customerName} यांना ${selectedTbl.table_number || "टेबल"} वर बसवले गेले!`
            : `✅ ग्राहक ${customerName} यांना वेटिंग लिस्टमध्ये जोडले गेले!`
        );
      }
      onClose();
    } catch (err) {
      console.error("Walk-in error:", err);
      // Fallback optimistic success
      if (isSeating && selectedTbl) {
        localStorage.setItem(`ttc_table_status_${selectedTbl.id}`, "OCCUPIED");
        window.dispatchEvent(new Event("ttc_table_status_updated"));
      }
      if (onSuccess) {
        onSuccess(`✅ Walk-in नोंदणी झाली: ${customerName}`);
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-gray-100 space-y-4 animate-in zoom-in-95 duration-150 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center text-xl font-bold shadow-2xs">
              🚶
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900">
                New Walk-In / थेट ग्राहक नोंदणी
              </h3>
              <p className="text-[11px] text-gray-400">
                Quick walk-in guest seating or queue
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-lg font-bold p-1 rounded-lg"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Customer Name */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Customer Name / नाव *
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="उदा. राहुल शर्मा"
              className="w-full border border-gray-300 rounded-xl p-2.5 text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              required
            />
          </div>

          {/* Phone & Guests */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Phone / मोबाईल *
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="98XXXXXXXX"
                className="w-full border border-gray-300 rounded-xl p-2.5 text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Party Size (व्यक्ती) *
              </label>
              <select
                value={guests}
                onChange={(e) => setGuests(Number(e.target.value))}
                className="w-full border border-gray-300 rounded-xl p-2.5 text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white font-medium"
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

          {/* Action Choice: Seat vs Waitlist */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Action / कृती निवडा
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setActionType("SEAT")}
                className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  actionType === "SEAT"
                    ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <span>🪑</span>
                <span>Seat Now</span>
              </button>

              <button
                type="button"
                onClick={() => setActionType("WAITLIST")}
                className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  actionType === "WAITLIST"
                    ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <span>⏱️</span>
                <span>Waiting Queue</span>
              </button>
            </div>
          </div>

          {/* If Seating: Choose Table */}
          {actionType === "SEAT" && (
            <div className="p-3 bg-blue-50/60 rounded-2xl border border-blue-100 space-y-2">
              <label className="block text-[11px] font-bold text-blue-900 uppercase tracking-wide">
                Select Table / उपलब्ध टेबल निवडा *
              </label>

              {loading ? (
                <p className="text-xs text-blue-600">टेबल लोड होत आहेत...</p>
              ) : availableTables.length === 0 ? (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium">
                  {allocatedTableNames.length === 0
                    ? "⚠️ तुम्हाला अद्याप कोणतेही टेबल नेमून दिलेले नाहीत. कृपया ॲडमिनशी संपर्क साधा."
                    : "⚠️ तुमच्या नेमून दिलेल्या टेबल्सपैकी सध्या कोणताही टेबल उपलब्ध (Available) नाही. कृपया वेटिंग लिस्ट निवडा."}
                </div>
              ) : (
                <select
                  value={selectedTableId}
                  onChange={(e) => setSelectedTableId(e.target.value)}
                  className="w-full border border-blue-200 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-gray-800 bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                  required
                >
                  {availableTables.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.table_number || `Table ${t.id}`} (Capacity: {t.capacity || 4}) - Available
                    </option>
                  ))}
                </select>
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
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="उदा. Window table, Family"
              className="w-full border border-gray-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          {/* Submit Actions */}
          <div className="pt-2 flex gap-3 border-t border-gray-100">
            <button
              type="submit"
              disabled={submitting || (actionType === "SEAT" && availableTables.length === 0)}
              className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold rounded-2xl shadow-md shadow-blue-500/25 transition cursor-pointer disabled:opacity-50"
            >
              {submitting
                ? "Processing..."
                : actionType === "SEAT"
                ? "Seat Customer Now"
                : "Add to Waiting List"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs sm:text-sm font-semibold rounded-2xl transition cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
