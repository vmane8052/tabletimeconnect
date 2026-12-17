import { useState, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import RestaurantSidebar from "../components/RestaurantSidebar";
import MobileBottomNav from "../components/MobileBottomNav";
import {
  getStaffMembers,
  addStaffMember,
  updateStaffMember,
  deleteStaffMember,
  assignTablesToStaff,
  getTables,
  getAllRestaurants,
  resolveUserRestaurant,
} from "../service/Api";

export default function AdminStaffManagement() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Navigation tab: 'report' | 'add' | 'assign'
  const initialTab = searchParams.get("tab") || "report";
  const [activeTab, setActiveTab] = useState(initialTab);

  // Sync tab with URL
  useEffect(() => {
    const tabFromUrl = searchParams.get("tab");
    if (tabFromUrl && ["report", "add", "assign"].includes(tabFromUrl)) {
      setActiveTab(tabFromUrl);
    }
  }, [searchParams]);

  const switchTab = (tab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  // Mobile drawer state
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Current restaurant & user
  const [restaurantId, setRestaurantId] = useState(() => localStorage.getItem("ttc_active_resto_id") || "9");
  const [restaurantName, setRestaurantName] = useState(() => localStorage.getItem("ttc_active_resto_name") || "vikas resto");
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("ttc_user") || "{}");
    } catch {
      return { name: "Vishal mane", role: "Admin" };
    }
  });

  // Staff and tables state
  const [staffList, setStaffList] = useState([]);
  const [tablesList, setTablesList] = useState([]);
  const [, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState(null);

  // Filters for Staff Report
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");

  // Add Staff Form state
  const [addForm, setAddForm] = useState({
    name: "",
    phone: "",
    email: "",
    role: "Waiter",
    password: "",
    isActive: true,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isAddingStaff, setIsAddingStaff] = useState(false);
  const [isUpdatingStaff, setIsUpdatingStaff] = useState(false);

  // Edit Staff Modal state
  const [editingStaff, setEditingStaff] = useState(null);

  // Delete Staff Modal state
  const [deletingStaff, setDeletingStaff] = useState(null);

  // Assign Tables state
  const [selectedStaffId, setSelectedStaffId] = useState("");
  const [selectedTableNumbers, setSelectedTableNumbers] = useState([]);

  // Safely normalize assignedTables to an array of strings
  const normalizeStaffList = (list) => {
    return list.map((s) => {
      let assigned = [];
      const raw = s.assignedTables !== undefined ? s.assignedTables : s.assigned_tables;
      if (Array.isArray(raw)) {
        assigned = raw;
      } else if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
          try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) assigned = parsed;
          } catch (e) {}
        } else if (trimmed) {
          assigned = trimmed.split(",").map((x) => x.trim()).filter(Boolean);
        }
      }
      return {
        ...s,
        assignedTables: assigned,
      };
    });
  };

  // Helper to match a table string with a table object
  const isTableMatch = (assigned, table) => {
    if (!assigned || !table) return false;
    const a = String(assigned).trim().toLowerCase();
    const tNum = String(table.number || "").trim().toLowerCase();
    const tId = String(table.id || "").trim().toLowerCase();

    if (a === tNum || a === tId) return true;
    if (`table ${a}` === tNum || `table ${tId}` === a) return true;
    if (tNum && a === `table ${tNum}`) return true;
    return false;
  };

  // Helper: Find which OTHER staff members have this table assigned
  const getOtherStaffForTable = (table) => {
    return staffList.filter((s) => {
      if (String(s.id) === String(selectedStaffId)) return false;
      const assigned = s.assignedTables || [];
      return assigned.some((t) => isTableMatch(t, table));
    });
  };

  // Load restaurant, staff, and tables data
  const loadData = async (rId) => {
    setLoading(true);
    try {
      // 1. Fetch tables from backend API
      const tRes = await getTables(rId);
      const rawT = Array.isArray(tRes.data?.data)
        ? tRes.data.data
        : Array.isArray(tRes.data?.tables)
        ? tRes.data.tables
        : Array.isArray(tRes.data)
        ? tRes.data
        : [];
      setTablesList(rawT);

      // 2. Fetch staff members from live Database API
      const sRes = await getStaffMembers(rId);
      const rawList = Array.isArray(sRes.data?.data)
        ? sRes.data.data
        : Array.isArray(sRes.data)
        ? sRes.data
        : [];
      const list = normalizeStaffList(rawList);
      setStaffList(list);

      // Default selected staff for assign tables
      if (list.length > 0) {
        const currentStaff = selectedStaffId
          ? list.find((s) => String(s.id) === String(selectedStaffId))
          : list[0];
        if (currentStaff) {
          if (!selectedStaffId) setSelectedStaffId(String(currentStaff.id));
          setSelectedTableNumbers(currentStaff.assignedTables || []);
        }
      }
    } catch (err) {
      console.warn("Error loading staff/tables data:", err);
      setStaffList([]);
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
      setCurrentUser(parsed);
      getAllRestaurants()
        .then((res) => {
          const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
          const resolved = resolveUserRestaurant(parsed, list);
          const rId = resolved?.id || "9";
          const rName = resolved?.name || "vikas resto";
          setRestaurantId(String(rId));
          setRestaurantName(rName);
          loadData(String(rId));
        })
        .catch(() => {
          loadData(restaurantId);
        });
    } catch {
      navigate("/login", { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  // When staff selection changes in Assign Tables
  const handleAssignStaffChange = (sId) => {
    setSelectedStaffId(sId);
    const matched = staffList.find((s) => String(s.id) === String(sId));
    if (matched) {
      setSelectedTableNumbers(matched.assignedTables || []);
    } else {
      setSelectedTableNumbers([]);
    }
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Add Staff Submit
  const handleAddStaffSubmit = async (e) => {
    e.preventDefault();
    if (isAddingStaff) return;

    const nameTrim = addForm.name.trim();
    const phoneClean = addForm.phone.trim().replace(/\D/g, "");
    const emailTrim = addForm.email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    // 1. नाव आवश्यक
    if (!nameTrim) {
      alert("कृपया कर्मचाऱ्याचे पूर्ण नाव टाका.");
      return;
    }

    // 2. मोबाईल नंबर आवश्यक आणि 10 अंकी असावा
    if (!phoneClean) {
      alert("कृपया कर्मचाऱ्याचा मोबाईल नंबर टाका.");
      return;
    }
    if (phoneClean.length !== 10) {
      alert("मोबाईल नंबर नेमका 10 अंकी असावा.");
      return;
    }

    // 3. मोबाईल नंबर आधीपासून आहे का ते तपासणे (Duplicate Mobile Check)
    const phoneAlreadyExists = staffList.some((s) => {
      const existing = String(s.phone || "").replace(/\D/g, "");
      return existing === phoneClean;
    });
    if (phoneAlreadyExists) {
      alert("हा मोबाईल नंबर आधीच दुसऱ्या कर्मचाऱ्यासाठी वापरला गेला आहे. कृपया वेगळा नंबर वापरा.");
      return;
    }

    // 4. ईमेल आयडी अनिवार्य आणि योग्य फॉरमॅट तपासणे
    if (!emailTrim) {
      alert("कृपया ईमेल आयडी टाका (ईमेल भरणे अनिवार्य आहे).");
      return;
    }
    if (!emailRegex.test(emailTrim)) {
      alert("कृपया योग्य फॉरमॅटमधील ईमेल आयडी टाका (उदा. staff@example.com).");
      return;
    }

    // 5. ईमेल आयडी आधीपासून आहे का ते तपासणे (Duplicate Email Check)
    const emailAlreadyExists = staffList.some((s) => {
      const existing = String(s.email || "").trim().toLowerCase();
      return existing === emailTrim;
    });
    if (emailAlreadyExists) {
      alert("हा ईमेल आयडी आधीच नोंदणीकृत आहे. कृपया वेगळा ईमेल आयडी वापरा.");
      return;
    }

    setIsAddingStaff(true);
    try {
      await addStaffMember({
        restaurant_id: restaurantId,
        name: nameTrim,
        phone: phoneClean,
        email: emailTrim,
        role: addForm.role,
        status: addForm.isActive ? "Active" : "Inactive",
        password: addForm.password.trim() || "123456",
        assignedTables: [],
      });

      const sRes = await getStaffMembers(restaurantId);
      const list = Array.isArray(sRes.data?.data)
        ? sRes.data.data
        : Array.isArray(sRes.data)
        ? sRes.data
        : [];
      setStaffList(list);
      showToast(`✅ Staff member "${nameTrim}" added successfully!`);

      // Reset form & redirect to Report tab
      setAddForm({
        name: "",
        phone: "",
        email: "",
        role: "Waiter",
        password: "",
        isActive: true,
      });
      switchTab("report");
    } catch (err) {
      console.error("Error adding staff:", err);
      alert("कर्मचारी ॲड करताना एरर आला. कृपया सर्व्हर तपासा.");
    } finally {
      setIsAddingStaff(false);
    }
  };

  // Edit Staff Save
  const handleEditStaffSave = async () => {
    if (!editingStaff || isUpdatingStaff) return;

    const nameTrim = (editingStaff.name || "").trim();
    const phoneClean = String(editingStaff.phone || "").replace(/\D/g, "");
    const emailTrim = String(editingStaff.email || "").trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!nameTrim) {
      alert("कर्मचाऱ्याचे नाव आवश्यक आहे.");
      return;
    }
    if (!phoneClean || phoneClean.length !== 10) {
      alert("मोबाईल नंबर नेमका 10 अंकी असावा.");
      return;
    }
    // Duplicate Phone Check in edit (excluding current staff)
    const phoneDup = staffList.some(
      (s) => s.id !== editingStaff.id && String(s.phone || "").replace(/\D/g, "") === phoneClean
    );
    if (phoneDup) {
      alert("हा मोबाईल नंबर आधीच दुसऱ्या कर्मचाऱ्यासाठी वापरला गेला आहे.");
      return;
    }

    if (!emailTrim || !emailRegex.test(emailTrim)) {
      alert("कृपया योग्य फॉरमॅटमधील ईमेल आयडी टाका (उदा. staff@example.com).");
      return;
    }
    // Duplicate Email Check in edit (excluding current staff)
    const emailDup = staffList.some(
      (s) => s.id !== editingStaff.id && String(s.email || "").trim().toLowerCase() === emailTrim
    );
    if (emailDup) {
      alert("हा ईमेल आयडी आधीच नोंदणीकृत आहे. कृपया वेगळा ईमेल वापरा.");
      return;
    }

    setIsUpdatingStaff(true);
    try {
      await updateStaffMember({
        id: editingStaff.id,
        name: nameTrim,
        phone: phoneClean,
        email: emailTrim,
        role: editingStaff.role,
        status: editingStaff.status,
      });
      const sRes = await getStaffMembers(restaurantId);
      const list = Array.isArray(sRes.data?.data)
        ? sRes.data.data
        : Array.isArray(sRes.data)
        ? sRes.data
        : [];
      setStaffList(list);
      showToast(`✅ Staff "${nameTrim}" details updated.`);
      setEditingStaff(null);
    } catch (err) {
      console.error("Error updating staff:", err);
      alert("माहिती अपडेट करताना एरर आला.");
    } finally {
      setIsUpdatingStaff(false);
    }
  };

  // Delete Staff Confirm
  const handleDeleteStaffConfirm = async () => {
    if (!deletingStaff) return;
    try {
      await deleteStaffMember(deletingStaff.id);
      const sRes = await getStaffMembers(restaurantId);
      const list = Array.isArray(sRes.data?.data)
        ? sRes.data.data
        : Array.isArray(sRes.data)
        ? sRes.data
        : [];
      setStaffList(list);
      showToast(`🗑️ Staff "${deletingStaff.name}" removed.`);
      setDeletingStaff(null);
    } catch (err) {
      console.error("Error deleting staff:", err);
      alert("कर्मचारी डिलीट करताना एरर आला.");
    }
  };

  // Toggle Table in Assign Tables
  const toggleTableSelection = (tableNum) => {
    setSelectedTableNumbers((prev) => {
      const exists = prev.some((t) => String(t).trim().toLowerCase() === String(tableNum).trim().toLowerCase());
      if (exists) {
        return prev.filter((t) => String(t).trim().toLowerCase() !== String(tableNum).trim().toLowerCase());
      } else {
        return [...prev, tableNum];
      }
    });
  };

  // Save Assign Tables
  const handleSaveAssignTables = async () => {
    if (!selectedStaffId) {
      alert("Please select a staff member first.");
      return;
    }
    try {
      await assignTablesToStaff(selectedStaffId, selectedTableNumbers);
      const sRes = await getStaffMembers(restaurantId);
      const rawList = Array.isArray(sRes.data?.data)
        ? sRes.data.data
        : Array.isArray(sRes.data)
        ? sRes.data
        : [];
      const list = normalizeStaffList(rawList);
      setStaffList(list);
      const staffObj = list.find((s) => String(s.id) === String(selectedStaffId));
      showToast(`✅ Tables successfully allocated to ${staffObj?.name || "staff"}!`);
      switchTab("report");
    } catch (err) {
      console.error("Error assigning tables:", err);
      alert("टेबल वाटप करताना एरर आला.");
    }
  };

  // Export Staff Report to CSV
  const handleExportCSV = () => {
    if (staffList.length === 0) return;
    const headers = ["ID", "Name", "Phone", "Email", "Role", "Allocated Tables", "Status"];
    const rows = staffList.map((s) => [
      s.id,
      `"${s.name}"`,
      `"${s.phone}"`,
      `"${s.email || ""}"`,
      s.role,
      `"${(s.assignedTables || []).join(", ") || "-"}"`,
      s.status,
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `staff_report_${restaurantName.replace(/\s+/g, "_")}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filtered staff list
  const filteredStaff = useMemo(() => {
    return staffList.filter((s) => {
      const q = searchQuery.toLowerCase().trim();
      const nameMatch = (s.name || "").toLowerCase().includes(q);
      const phoneMatch = (s.phone || "").toLowerCase().includes(q);
      const roleMatch = (s.role || "").toLowerCase().includes(q);
      const passesQuery = !q || nameMatch || phoneMatch || roleMatch;

      const passesRole = roleFilter === "All" || s.role?.toLowerCase() === roleFilter.toLowerCase();
      return passesQuery && passesRole;
    });
  }, [staffList, searchQuery, roleFilter]);

  // Available unique roles for filter
  const allRoles = useMemo(() => {
    const roles = new Set(staffList.map((s) => s.role).filter(Boolean));
    return ["All", ...Array.from(roles)];
  }, [staffList]);

  // Normalized tables list for assignment (fallback to Table 1-6 if API tables empty)
  const allTablesForAssign = useMemo(() => {
    if (tablesList.length > 0) {
      return tablesList.map((t) => ({
        id: t.id,
        number: t.table_number || t.tableNumber || `Table ${t.id}`,
        capacity: t.capacity || 4,
        room: t.roomName || t.room_name || "Main Hall",
      }));
    }
    return [
      { id: 1, number: "Table 1", capacity: 4, room: "Main Hall" },
      { id: 2, number: "Table 2", capacity: 6, room: "Main Hall" },
      { id: 3, number: "Table 3", capacity: 4, room: "Main Hall" },
      { id: 4, number: "Table 4", capacity: 4, room: "Main Hall" },
      { id: 5, number: "Table 5", capacity: 4, room: "Main Hall" },
      { id: 6, number: "Table 6", capacity: 4, room: "Main Hall" },
    ];
  }, [tablesList]);

  return (
    <div className="flex h-screen bg-[#F8FAFC] font-sans antialiased overflow-hidden">
      {/* Admin Sidebar */}
      <RestaurantSidebar
        activeKey="staff"
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header Bar */}
        <header className="h-16 bg-white border-b border-gray-200 px-4 sm:px-8 flex items-center justify-between shadow-2xs sticky top-0 z-20 flex-shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl text-gray-600 hover:bg-gray-100 transition cursor-pointer"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            <div className="flex items-center gap-2 bg-blue-50/70 text-blue-700 px-3 py-1.5 rounded-xl border border-blue-100">
              <span className="text-base">🏨</span>
              <h2 className="text-xs sm:text-sm font-bold truncate max-w-[150px] sm:max-w-xs">
                {restaurantName}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => loadData(restaurantId)}
              className="px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
            >
              <span>🔄</span>
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <div className="text-right hidden sm:block">
              <p className="text-sm font-bold text-gray-800 leading-tight">
                {currentUser?.name || "Vishal mane"}
              </p>
              <p className="text-[11px] text-gray-400">Admin</p>
            </div>
            <div className="w-9 h-9 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 flex items-center justify-center font-bold text-sm shadow-2xs">
              {(currentUser?.name || "V").charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        {/* Sub-navigation Tabs matching Image 1: [Staff Report], [Add Staff], [Assign Tables] */}
        <div className="bg-white border-b border-gray-200 px-4 sm:px-8 py-2.5 flex items-center justify-between gap-3 overflow-x-auto flex-shrink-0">
          <div className="flex items-center gap-2">
            <button
              onClick={() => switchTab("report")}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer flex items-center gap-2 ${
                activeTab === "report"
                  ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <span>📋</span>
              <span>Staff Report</span>
            </button>

            <button
              onClick={() => switchTab("add")}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer flex items-center gap-2 ${
                activeTab === "add"
                  ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <span>➕</span>
              <span>Add Staff</span>
            </button>

            <button
              onClick={() => switchTab("assign")}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer flex items-center gap-2 ${
                activeTab === "assign"
                  ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <span>🪑</span>
              <span>Assign Tables</span>
            </button>
          </div>
        </div>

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
        <main className="flex-1 overflow-y-auto p-4 sm:p-8 pb-24 lg:pb-8">
          {/* ==================================================== */}
          {/* TAB 1: STAFF REPORT (MANAGE STAFF) - Image 1 Screen 3 */}
          {/* ==================================================== */}
          {activeTab === "report" && (
            <div className="space-y-6 max-w-6xl mx-auto">
              {/* Header section with Export button */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
                    Staff Report
                  </h1>
                  <p className="text-xs sm:text-sm text-gray-500 mt-1">
                    View, manage and monitor all staff members.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleExportCSV}
                    className="px-4 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  >
                    <span>📥</span>
                    <span>Export</span>
                  </button>
                  <button
                    onClick={() => switchTab("add")}
                    className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-1.5 shadow-md shadow-blue-500/20 cursor-pointer"
                  >
                    <span>➕</span>
                    <span>Add Staff</span>
                  </button>
                </div>
              </div>

              {/* Filters bar */}
              <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs flex flex-col sm:flex-row items-center gap-3">
                {/* Search input */}
                <div className="relative flex-1 w-full">
                  <span className="absolute inset-y-0 left-3 flex items-center text-gray-400">
                    🔍
                  </span>
                  <input
                    type="text"
                    placeholder="Search by name, phone or role..."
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

                {/* Role filter dropdown */}
                <div className="w-full sm:w-48">
                  <select
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    className="w-full py-2 px-3 bg-slate-50 border border-gray-200 rounded-xl text-xs sm:text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  >
                    {allRoles.map((role) => (
                      <option key={role} value={role}>
                        {role === "All" ? "All Roles" : role}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Staff Table Card (Desktop + Mobile Responsive) */}
              <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                        <th className="py-3.5 px-4 w-12 text-center">#</th>
                        <th className="py-3.5 px-4">Staff Name</th>
                        <th className="py-3.5 px-4">Phone Number</th>
                        <th className="py-3.5 px-4">Role</th>
                        <th className="py-3.5 px-4">Allocated Tables</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 text-xs sm:text-sm">
                      {filteredStaff.length > 0 ? (
                        filteredStaff.map((staff, idx) => {
                          const isActive = staff.status === "Active";

                          return (
                            <tr key={staff.id} className="hover:bg-slate-50/60 transition">
                              <td className="py-3.5 px-4 text-center font-bold text-gray-400">
                                {idx + 1}
                              </td>
                              <td className="py-3.5 px-4 font-bold text-gray-900">
                                <div className="flex items-center gap-2.5">
                                  <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs">
                                    {(staff.name || "S").charAt(0).toUpperCase()}
                                  </div>
                                  <div>
                                    <p className="font-bold text-gray-900 leading-tight">{staff.name}</p>
                                    {staff.email && (
                                      <p className="text-[11px] text-gray-400 font-normal">{staff.email}</p>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-medium text-gray-700">
                                {staff.phone}
                              </td>
                              <td className="py-3.5 px-4 font-medium text-gray-800">
                                {staff.role}
                              </td>
                              <td className="py-3.5 px-4">
                                {Array.isArray(staff.assignedTables) && staff.assignedTables.length > 0 ? (
                                  <div className="flex flex-wrap gap-1">
                                    {staff.assignedTables.map((t, i) => (
                                      <span
                                        key={i}
                                        className="px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-md text-[11px] font-bold"
                                      >
                                        {t.replace("Table ", "T")}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-gray-400 font-medium">-</span>
                                )}
                              </td>
                              <td className="py-3.5 px-4">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                                    isActive
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                      : "bg-slate-100 text-slate-600 border-slate-300"
                                  }`}
                                >
                                  {staff.status}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-center">
                                <div className="flex items-center justify-center gap-2">
                                  {/* Quick Assign Button */}
                                  <button
                                    onClick={() => {
                                      setSelectedStaffId(String(staff.id));
                                      setSelectedTableNumbers(staff.assignedTables || []);
                                      switchTab("assign");
                                    }}
                                    className="p-1.5 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                                    title="Assign Tables"
                                  >
                                    🪑
                                  </button>
                                  {/* Edit Button */}
                                  <button
                                    onClick={() => setEditingStaff({ ...staff })}
                                    className="p-1.5 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                                    title="Edit Staff Member"
                                  >
                                    ✏️
                                  </button>
                                  {/* Delete Button */}
                                  <button
                                    onClick={() => setDeletingStaff(staff)}
                                    className="p-1.5 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                                    title="Delete Staff Member"
                                  >
                                    🗑️
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan="7" className="py-12 text-center text-gray-400">
                            No staff members match the selected criteria.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards View (Image 1 Screen 3 on Mobile) */}
                <div className="md:hidden divide-y divide-gray-100">
                  {filteredStaff.length > 0 ? (
                    filteredStaff.map((staff, idx) => {
                      const isActive = staff.status === "Active";
                      return (
                        <div key={staff.id} className="p-4 space-y-3">
                          <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3">
                              <span className="text-xs font-bold text-gray-400">#{idx + 1}</span>
                              <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs">
                                {(staff.name || "S").charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <h3 className="text-sm font-bold text-gray-900">{staff.name}</h3>
                                <p className="text-xs text-gray-500">{staff.role}</p>
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                isActive
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-slate-100 text-slate-600 border-slate-300"
                              }`}
                            >
                              {staff.status}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                            <div>
                              <p className="text-[10px] text-gray-400 font-semibold">Phone</p>
                              <p className="font-medium text-gray-800">{staff.phone}</p>
                            </div>
                            <div>
                              <p className="text-[10px] text-gray-400 font-semibold">Tables</p>
                              <p className="font-bold text-blue-700">
                                {Array.isArray(staff.assignedTables) && staff.assignedTables.length > 0
                                  ? staff.assignedTables.map((t) => t.replace("Table ", "T")).join(", ")
                                  : "-"}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              onClick={() => {
                                setSelectedStaffId(String(staff.id));
                                setSelectedTableNumbers(staff.assignedTables || []);
                                switchTab("assign");
                              }}
                              className="px-3 py-1 bg-slate-100 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-200 transition"
                            >
                              🪑 Assign
                            </button>
                            <button
                              onClick={() => setEditingStaff({ ...staff })}
                              className="px-3 py-1 bg-blue-50 text-blue-700 text-xs font-bold rounded-lg hover:bg-blue-100 transition"
                            >
                              ✏️ Edit
                            </button>
                            <button
                              onClick={() => setDeletingStaff(staff)}
                              className="px-3 py-1 bg-rose-50 text-rose-700 text-xs font-bold rounded-lg hover:bg-rose-100 transition"
                            >
                              🗑️ Delete
                            </button>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-10 text-center text-gray-400 text-xs">
                      No staff members found.
                    </div>
                  )}
                </div>

                {/* Footer matching Image 1: Showing 1 to 4 of 4 staff */}
                <div className="p-4 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500">
                  <p>
                    Showing {filteredStaff.length > 0 ? "1" : "0"} to {filteredStaff.length} of {staffList.length} staff
                  </p>
                  <div className="flex items-center gap-1.5">
                    <button className="px-2.5 py-1 rounded-lg border border-gray-200 text-gray-400 cursor-not-allowed">
                      ‹
                    </button>
                    <button className="px-3 py-1 rounded-lg bg-blue-600 text-white font-bold">
                      1
                    </button>
                    <button className="px-2.5 py-1 rounded-lg border border-gray-200 text-gray-400 cursor-not-allowed">
                      ›
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================================================== */}
          {/* TAB 2: ADD STAFF PAGE - Reference Image 1 Screen 2  */}
          {/* ==================================================== */}
          {activeTab === "add" && (
            <div className="max-w-2xl mx-auto space-y-6">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
                  Add Staff
                </h1>
                <p className="text-xs sm:text-sm text-gray-500 mt-1">
                  Create new staff member credentials and set their role.
                </p>
              </div>

              {/* Form Container Card matching Image 1 Screen 2 */}
              <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-xs">
                <h2 className="text-base font-bold text-gray-900 border-b border-gray-100 pb-3 mb-6">
                  Staff Information
                </h2>

                <form onSubmit={handleAddStaffSubmit} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    {/* Full Name * */}
                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                        Full Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Enter full name"
                        value={addForm.name}
                        onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                        className="w-full px-4 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                      />
                    </div>

                    {/* Phone Number * */}
                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                        Phone Number (10 Digits) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        maxLength={10}
                        placeholder="10 अंकी मोबाईल नंबर (उदा. 9876543210)"
                        value={addForm.phone}
                        onChange={(e) => setAddForm({ ...addForm, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })}
                        className="w-full px-4 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                      />
                    </div>
                  </div>

                  {/* Email Address */}
                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                      Email Address <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="staff@example.com"
                      value={addForm.email}
                      onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                      className="w-full px-4 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    {/* Role * */}
                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                        Role <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={addForm.role}
                        onChange={(e) => setAddForm({ ...addForm, role: e.target.value })}
                        className="w-full px-4 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition cursor-pointer"
                      >
                        <option value="Captain">Captain</option>
                        <option value="Waiter">Waiter</option>
                        <option value="Manager">Manager</option>
                        <option value="Chef">Chef</option>
                        <option value="Cashier">Cashier</option>
                      </select>
                    </div>

                    {/* Password * with Eye Icon */}
                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                        Password <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? "text" : "password"}
                          required
                          placeholder="••••••••"
                          value={addForm.password}
                          onChange={(e) => setAddForm({ ...addForm, password: e.target.value })}
                          className="w-full pl-4 pr-10 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute inset-y-0 right-3 flex items-center text-gray-400 hover:text-gray-600 text-sm"
                        >
                          {showPassword ? "🙈" : "👁️"}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Active Staff Toggle Switch */}
                  <div className="flex items-center gap-3 pt-2">
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={addForm.isActive}
                        onChange={(e) => setAddForm({ ...addForm, isActive: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                      <span className="ml-3 text-sm font-semibold text-gray-800">
                        Active Staff
                      </span>
                    </label>
                  </div>

                  {/* Form Actions: Cancel & Add Staff */}
                  <div className="flex items-center justify-end gap-3 pt-6 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => switchTab("report")}
                      className="px-5 py-2.5 rounded-xl border border-gray-200 text-sm font-bold text-gray-700 hover:bg-slate-50 transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isAddingStaff}
                      className="px-6 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 transition shadow-md shadow-blue-500/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
                    >
                      {isAddingStaff ? (
                        <>
                          <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                          <span>Adding Staff...</span>
                        </>
                      ) : (
                        "Add Staff"
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* ==================================================== */}
          {/* TAB 3: ASSIGN TABLE TO STAFF - Image 1 Screen 4      */}
          {/* ==================================================== */}
          {activeTab === "assign" && (
            <div className="max-w-3xl mx-auto space-y-6">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
                  Assign Tables
                </h1>
                <p className="text-xs sm:text-sm text-gray-500 mt-1">
                  Allocate dining tables to your staff members.
                </p>
              </div>

              {/* Form Container Card */}
              <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-xs space-y-6">
                {/* Select Staff * Dropdown */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                    Select Staff <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={selectedStaffId}
                    onChange={(e) => handleAssignStaffChange(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition cursor-pointer"
                  >
                    {staffList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Assign Tables * - Interactive Checkbox Cards Grid */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide">
                      Assign Tables <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-xs text-blue-600 font-semibold">
                      {selectedTableNumbers.length} tables selected
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {allTablesForAssign.map((table) => {
                      const isSelected = selectedTableNumbers.some(
                        (t) => String(t).trim().toLowerCase() === String(table.number).trim().toLowerCase()
                      );
                      const otherStaff = getOtherStaffForTable(table);
                      const hasOtherStaff = otherStaff.length > 0;

                      return (
                        <div
                          key={table.id || table.number}
                          onClick={() => toggleTableSelection(table.number)}
                          className={`p-3.5 sm:p-4 rounded-xl border-2 transition cursor-pointer flex flex-col justify-between gap-2.5 ${
                            isSelected
                              ? "border-blue-600 bg-blue-50/70 shadow-xs ring-1 ring-blue-500/30"
                              : hasOtherStaff
                              ? "border-amber-300/80 bg-amber-50/30 hover:border-amber-400 hover:bg-amber-50/60"
                              : "border-gray-200 bg-white hover:border-gray-300 hover:bg-slate-50/50"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span className="text-xl shrink-0 mt-0.5">🪑</span>
                              <div className="min-w-0">
                                <p className={`text-sm font-bold truncate ${isSelected ? "text-blue-900" : "text-gray-900"}`}>
                                  {table.number}
                                </p>
                                <p className="text-[11px] text-gray-400 font-medium truncate">
                                  {table.capacity} Seats • {table.room}
                                </p>
                              </div>
                            </div>

                            <div
                              className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 transition ${
                                isSelected
                                  ? "bg-blue-600 border-blue-600 text-white"
                                  : "border-gray-300 bg-white"
                              }`}
                            >
                              {isSelected && (
                                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 20 20">
                                  <path d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" />
                                </svg>
                              )}
                            </div>
                          </div>

                          {/* Indicator when table is already assigned to another staff member */}
                          {hasOtherStaff && (
                            <div className="pt-2 border-t border-amber-200/60 flex items-center gap-1.5 text-[11px]">
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px] shrink-0">
                                Assigned to
                              </span>
                              <span
                                className="font-semibold text-gray-700 truncate"
                                title={otherStaff.map((s) => `${s.name} (${s.role})`).join(", ")}
                              >
                                {otherStaff.map((s) => s.name).join(", ")}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex items-center justify-end gap-3 pt-6 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => switchTab("report")}
                    className="px-5 py-2.5 rounded-xl border border-gray-200 text-sm font-bold text-gray-700 hover:bg-slate-50 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAssignTables}
                    className="px-6 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 transition shadow-md shadow-blue-500/20 cursor-pointer"
                  >
                    Assign Tables
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ==================================================== */}
      {/* EDIT STAFF MODAL DIALOG                             */}
      {/* ==================================================== */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-base font-bold text-gray-900">
                ✏️ Edit Staff: {editingStaff.name}
              </h3>
              <button
                onClick={() => setEditingStaff(null)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Full Name</label>
                <input
                  type="text"
                  value={editingStaff.name}
                  onChange={(e) => setEditingStaff({ ...editingStaff, name: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-gray-200 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Phone Number (10 Digits) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="tel"
                  maxLength={10}
                  required
                  placeholder="10 अंकी मोबाईल नंबर"
                  value={editingStaff.phone}
                  onChange={(e) => setEditingStaff({ ...editingStaff, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-gray-200 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Email <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  placeholder="staff@example.com"
                  value={editingStaff.email || ""}
                  onChange={(e) => setEditingStaff({ ...editingStaff, email: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-gray-200 rounded-xl text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Role</label>
                  <select
                    value={editingStaff.role}
                    onChange={(e) => setEditingStaff({ ...editingStaff, role: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-gray-200 rounded-xl text-sm font-medium"
                  >
                    <option value="Captain">Captain</option>
                    <option value="Waiter">Waiter</option>
                    <option value="Manager">Manager</option>
                    <option value="Chef">Chef</option>
                    <option value="Cashier">Cashier</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Status</label>
                  <select
                    value={editingStaff.status}
                    onChange={(e) => setEditingStaff({ ...editingStaff, status: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-gray-200 rounded-xl text-sm font-medium"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-gray-100">
              <button
                onClick={() => setEditingStaff(null)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={handleEditStaffSave}
                disabled={isUpdatingStaff}
                className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {isUpdatingStaff ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>Saving...</span>
                  </>
                ) : (
                  "Save Changes"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* DELETE CONFIRMATION MODAL                            */}
      {/* ==================================================== */}
      {deletingStaff && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-gray-100 space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 mx-auto flex items-center justify-center text-xl">
              🗑️
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900">Remove Staff Member?</h3>
              <p className="text-xs text-gray-500 mt-1">
                Are you sure you want to remove <strong>{deletingStaff.name}</strong> from your staff directory?
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setDeletingStaff(null)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteStaffConfirm}
                className="px-5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 shadow-md shadow-rose-500/20"
              >
                Yes, Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile bottom navigation bar (Admin Mode - Image 4) */}
      <MobileBottomNav mode="admin" />
    </div>
  );
}
