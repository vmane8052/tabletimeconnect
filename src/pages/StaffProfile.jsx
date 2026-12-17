import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import StaffSidebar from "../components/StaffSidebar";
import StaffHeader from "../components/StaffHeader";
import MobileBottomNav from "../components/MobileBottomNav";
import StaffWalkInModal from "../components/StaffWalkInModal";
import { updateStaffMember } from "../service/Api";

export default function StaffProfile() {
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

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
        phone: "",
        email: "",
        restaurant_id: "9",
        restaurant_name: "vikas resto",
        assignedTables: [],
      };
    }
  });

  const [restaurantName, setRestaurantName] = useState(() => localStorage.getItem("ttc_active_resto_name") || "vikas resto");
  const [toastMessage, setToastMessage] = useState(null);

  // Profile form state
  const [phone, setPhone] = useState(currentUser.phone || "");
  const [email, setEmail] = useState(currentUser.email || "");
  const [password, setPassword] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [isWalkInOpen, setIsWalkInOpen] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("ttc_user");
    if (!stored) {
      navigate("/login", { replace: true });
      return;
    }
    try {
      const u = JSON.parse(stored);
      if (!u || !u.id) {
        navigate("/login", { replace: true });
        return;
      }
      const role = (u.role || "").toUpperCase();
      if (role === "SUPER_ADMIN") {
        navigate("/superadmin/restaurants", { replace: true });
        return;
      }
      if (role === "RESTAURANT_ADMIN" || role.includes("ADMIN") || role.includes("MANAGER")) {
        navigate("/admin/dashboard", { replace: true });
        return;
      }
      setCurrentUser(u);
      setPhone(u.phone || "");
      setEmail(u.email || "");
      if (u.restaurant_name) setRestaurantName(u.restaurant_name);
    } catch (e) {
      navigate("/login", { replace: true });
    }
  }, [navigate]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    const updated = {
      ...currentUser,
      phone,
      email,
    };
    if (password) {
      updated.password = password;
    }

    setCurrentUser(updated);
    localStorage.setItem("ttc_user", JSON.stringify(updated));

    // Update in staff directory
    const rId = updated.restaurant_id || "9";
    updateStaffMember(rId, updated.id, {
      phone,
      email,
    });

    setIsEditing(false);
    showToast("✅ Profile updated successfully!");
  };

  const assignedTables = Array.isArray(currentUser.assignedTables) ? currentUser.assignedTables : [];

  return (
    <div className="flex h-screen bg-[#F8FAFC] font-sans antialiased overflow-hidden">
      {/* Staff Sidebar */}
      <StaffSidebar
        activeKey="profile"
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        onWalkInClick={() => setIsWalkInOpen(true)}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <StaffHeader
          title="Profile"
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
          <div className="hidden sm:block">
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
              My Profile / माझी माहिती
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-1">
              View your staff shift profile and table assignments.
            </p>
          </div>

          <div className="max-w-2xl mx-auto space-y-6">
            {/* Identity Card */}
            <div className="bg-white rounded-3xl border border-gray-200 p-6 sm:p-8 shadow-xs flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
              <div className="w-20 h-20 rounded-full bg-emerald-100 border-2 border-emerald-300 text-emerald-800 flex items-center justify-center font-bold text-3xl shadow-md">
                {(currentUser.name || "R").charAt(0).toUpperCase()}
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-center sm:justify-start gap-2">
                  <h2 className="text-xl font-bold text-gray-900">
                    {currentUser.name || "Rahul Sawant"}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Active
                  </span>
                </div>
                <p className="text-sm font-bold text-blue-600">
                  {currentUser.subRole || currentUser.role || "Captain"} • {restaurantName}
                </p>
                <p className="text-xs text-gray-400">
                  Shift: General Shift (10:00 AM - 11:00 PM)
                </p>
              </div>
            </div>

            {/* Allocated Tables Badges Card */}
            <div className="bg-white rounded-3xl border border-gray-200 p-6 shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                <h3 className="text-sm font-bold text-gray-800">
                  Allocated Tables / नेमलेले टेबल्स ({assignedTables.length})
                </h3>
                <button
                  onClick={() => navigate("/staff/my-tables")}
                  className="text-xs text-blue-600 font-bold hover:underline"
                >
                  View My Tables →
                </button>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {assignedTables.length === 0 ? (
                  <p className="text-xs text-gray-400 py-2">अद्याप कोणतेही टेबल्स नेमून दिलेले नाहीत.</p>
                ) : (
                  assignedTables.map((t, i) => (
                    <span
                      key={i}
                      className="px-3.5 py-1.5 rounded-xl bg-blue-50 text-blue-800 border border-blue-200 text-xs font-bold flex items-center gap-1.5"
                    >
                      <span>🪑</span>
                      <span>{t}</span>
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* Profile Information / Edit Form */}
            <div className="bg-white rounded-3xl border border-gray-200 p-6 sm:p-8 shadow-xs space-y-5">
              <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                <h3 className="text-sm font-bold text-gray-800">
                  Contact Information
                </h3>
                {!isEditing && (
                  <button
                    onClick={() => setIsEditing(true)}
                    className="text-xs text-blue-600 font-bold hover:underline"
                  >
                    ✏️ Edit
                  </button>
                )}
              </div>

              {isEditing ? (
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Phone Number
                    </label>
                    <input
                      type="text"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-4 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-4 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      New Password (leave blank to keep current)
                    </label>
                    <input
                      type="password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-4 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-sm"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
                    >
                      Save Profile
                    </button>
                  </div>
                </form>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
                  <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                    <p className="text-[11px] font-semibold text-gray-400">Phone</p>
                    <p className="font-bold text-gray-800 mt-0.5">{phone}</p>
                  </div>

                  <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                    <p className="text-[11px] font-semibold text-gray-400">Email</p>
                    <p className="font-bold text-gray-800 mt-0.5">{email || "Not specified"}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>

      {/* Staff Walk-In Modal */}
      <StaffWalkInModal
        isOpen={isWalkInOpen}
        onClose={() => setIsWalkInOpen(false)}
        restaurantId={currentUser.restaurant_id || "9"}
        staffUser={currentUser}
        onSuccess={(msg) => {
          showToast(msg);
        }}
      />

      {/* Mobile Bottom Navigation Bar (Staff Mode) */}
      <MobileBottomNav mode="staff" />
    </div>
  );
}
