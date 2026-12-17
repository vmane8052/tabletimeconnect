import { timeToMinutes } from "../service/Api";

// 1. Get Today's Date String YYYY-MM-DD
export const getTodayDateStr = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

// 2. Clean table identifier for fuzzy matching (e.g. "Table 1", "table1", "T1", "1" -> "1")
export const cleanTableIdentifier = (tbl) => {
  if (!tbl) return "";
  return String(tbl).toLowerCase().replace(/table/g, "").replace(/[^a-z0-9]/g, "").trim();
};

// 3. Match two tables by number or ID
export const isTableMatch = (tableA, tableB, idA = 0, idB = 0) => {
  if (idA && idB && String(idA) === String(idB)) return true;
  const cA = cleanTableIdentifier(tableA);
  const cB = cleanTableIdentifier(tableB);
  if (cA && cB && cA === cB) return true;
  if (idA && cB && String(idA) === cB) return true;
  if (idB && cA && String(idB) === cA) return true;
  return false;
};

// 4. Requirement 1: Double-Seating Check
// If another customer is already Seated on this table today
export const findCurrentlySeatedReservation = (targetRes, allReservations, todayStr) => {
  if (!targetRes || !allReservations) return null;
  const today = todayStr || getTodayDateStr();
  const targetId = targetRes.rawId || targetRes.id;
  const targetTable = targetRes.table || targetRes.table_number;
  const targetTableId = targetRes.tableId || targetRes.table_id;

  for (const r of allReservations) {
    const rId = r.rawId || r.id;
    if (String(rId) === String(targetId)) continue;

    const rTable = r.table || r.table_number;
    const rTableId = r.tableId || r.table_id;

    if (isTableMatch(targetTable, rTable, targetTableId, rTableId)) {
      const rDate = r.date || r.reservation_date;
      const rStatus = r.status;
      if (
        (!rDate || rDate === today) &&
        (rStatus === "Seated" || rStatus === "OCCUPIED")
      ) {
        return r;
      }
    }
  }
  return null;
};

// 5. Requirement 2: Early Seating Warning
// If an earlier booking for today is still Confirmed / Arrived (not yet Seated or Completed)
export const findEarlierPendingReservation = (targetRes, allReservations, todayStr) => {
  if (!targetRes || !allReservations) return null;
  const today = todayStr || getTodayDateStr();
  const targetId = targetRes.rawId || targetRes.id;
  const targetTable = targetRes.table || targetRes.table_number;
  const targetTableId = targetRes.tableId || targetRes.table_id;
  const targetMinutes = timeToMinutes(targetRes.time || targetRes.reservation_time || targetRes.timeSlot);

  for (const r of allReservations) {
    const rId = r.rawId || r.id;
    if (String(rId) === String(targetId)) continue;

    const rTable = r.table || r.table_number;
    const rTableId = r.tableId || r.table_id;

    if (isTableMatch(targetTable, rTable, targetTableId, rTableId)) {
      const rDate = r.date || r.reservation_date;
      const rStatus = r.status;
      if (
        (!rDate || rDate === today) &&
        (rStatus === "Confirmed" || rStatus === "Arrived" || rStatus === "Pending")
      ) {
        const rMinutes = timeToMinutes(r.time || r.reservation_time || r.timeSlot);
        if (rMinutes > 0 && targetMinutes > 0 && rMinutes < targetMinutes) {
          return r;
        }
      }
    }
  }
  return null;
};

// 6. Requirement 3: Smart Table Status Hierarchy
// When any reservation changes status, determine what the table status should be:
// - Priority 1: Any booking Seated? -> OCCUPIED
// - Priority 2: Any booking Arrived? -> RESERVED (Arrived)
// - Priority 3: Any booking Confirmed? -> RESERVED (Confirmed)
// - Priority 4: All Completed / Cancelled -> AVAILABLE
export const computeSmartTableStatus = (
  targetTable,
  targetRes,
  newResStatus,
  allReservations,
  todayStr
) => {
  const today = todayStr || getTodayDateStr();
  const tblName = targetTable.table_number || targetTable.tableNumber || targetTable.name;
  const tblId = targetTable.id;

  let seatedRes = null;
  let arrivedRes = null;
  let confirmedRes = null;

  for (const r of allReservations || []) {
    const rTable = r.table || r.table_number;
    const rTableId = r.tableId || r.table_id;

    if (isTableMatch(tblName, rTable, tblId, rTableId)) {
      const rDate = r.date || r.reservation_date;
      if (rDate && rDate !== today) continue;

      const isCurrent = targetRes && String(r.rawId || r.id) === String(targetRes.rawId || targetRes.id);
      const st = isCurrent ? newResStatus : r.status;

      if (st === "Seated" || st === "OCCUPIED") {
        seatedRes = isCurrent ? { ...r, status: newResStatus } : r;
        break; // Highest priority
      } else if (st === "Arrived") {
        if (!arrivedRes) arrivedRes = isCurrent ? { ...r, status: newResStatus } : r;
      } else if (st === "Confirmed" || st === "Pending") {
        if (!confirmedRes) confirmedRes = isCurrent ? { ...r, status: newResStatus } : r;
      }
    }
  }

  if (seatedRes) {
    const guest = seatedRes.customer || seatedRes.guest_name || "Guest";
    const gCount = seatedRes.guests || 2;
    return {
      status: "OCCUPIED",
      info: `${guest} (${gCount} guests)`,
      activeReservation: seatedRes,
    };
  }

  if (arrivedRes) {
    const guest = arrivedRes.customer || arrivedRes.guest_name || "Guest";
    return {
      status: "RESERVED",
      info: `Reserved: ${guest} (Arrived)`,
      activeReservation: arrivedRes,
    };
  }

  if (confirmedRes) {
    const guest = confirmedRes.customer || confirmedRes.guest_name || "Guest";
    const timeVal = confirmedRes.time || confirmedRes.timeSlot || "";
    return {
      status: "RESERVED",
      info: `Reserved: ${guest} (${timeVal})`,
      activeReservation: confirmedRes,
    };
  }

  return {
    status: "AVAILABLE",
    info: "No current booking",
    activeReservation: null,
  };
};

// 7. Requirement 4: Floor direct OCCUPIED / AVAILABLE handling
// Find candidate reservation to seat when table is directly clicked OCCUPIED
export const findCandidateReservationToSeat = (allReservations, table, todayStr) => {
  if (!allReservations || !table) return null;
  const today = todayStr || getTodayDateStr();
  const tblName = table.table_number || table.tableNumber || table.name;
  const tblId = table.id;

  const matches = (allReservations || []).filter((r) => {
    const rDate = r.date || r.reservation_date;
    if (rDate && rDate !== today) return false;
    const rTable = r.table || r.table_number;
    const rTableId = r.tableId || r.table_id;
    return isTableMatch(tblName, rTable, tblId, rTableId);
  });

  // 1. Check if already an Arrived customer waiting to be seated
  const arrived = matches.find((m) => m.status === "Arrived");
  if (arrived) return arrived;

  // 2. Check closest upcoming Confirmed booking
  const confirmed = matches
    .filter((m) => m.status === "Confirmed" || m.status === "Pending")
    .sort((a, b) => {
      const tA = timeToMinutes(a.time || a.reservation_time || a.timeSlot);
      const tB = timeToMinutes(b.time || b.reservation_time || b.timeSlot);
      return tA - tB;
    });

  if (confirmed.length > 0) return confirmed[0];

  return null;
};

// Find all reservations to complete when table is directly clicked AVAILABLE
export const findReservationsToComplete = (allReservations, table, todayStr) => {
  if (!allReservations || !table) return [];
  const today = todayStr || getTodayDateStr();
  const tblName = table.table_number || table.tableNumber || table.name;
  const tblId = table.id;

  return (allReservations || []).filter((r) => {
    const rDate = r.date || r.reservation_date;
    if (rDate && rDate !== today) return false;
    const rTable = r.table || r.table_number;
    const rTableId = r.tableId || r.table_id;
    if (!isTableMatch(tblName, rTable, tblId, rTableId)) return false;
    return r.status === "Seated" || r.status === "Arrived" || r.status === "OCCUPIED";
  });
};
