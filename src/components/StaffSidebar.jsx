import { useNavigate, useLocation } from "react-router-dom";

export default function StaffSidebar({ activeKey, isMobileOpen, onCloseMobile, onWalkInClick }) {
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    localStorage.removeItem("ttc_token");
    localStorage.removeItem("ttc_user");
    localStorage.removeItem("ttc_active_resto_id");
    localStorage.removeItem("ttc_active_resto_name");
    navigate("/login");
  };

  const currentPath = location.pathname;
  let active = activeKey;
  if (!active) {
    if (currentPath.includes("/staff/my-tables")) {
      active = "my-tables";
    } else if (currentPath.includes("/staff/reservations")) {
      active = "reservations";
    } else if (currentPath.includes("/staff/notifications")) {
      active = "notifications";
    } else if (currentPath.includes("/staff/profile")) {
      active = "profile";
    } else if (currentPath.includes("/staff/dashboard") || currentPath.includes("/dashboard")) {
      active = "dashboard";
    } else {
      active = "dashboard";
    }
  }

  const handleItemClick = (item) => {
    if (onCloseMobile) onCloseMobile();
    if (item.path) {
      navigate(item.path);
    }
  };

  const menuItems = [
    { key: "dashboard", label: "Dashboard", icon: "🏠", path: "/staff/dashboard" },
    { key: "my-tables", label: "My Tables", icon: "📋", path: "/staff/my-tables" },
    { key: "reservations", label: "Reservations", icon: "📅", path: "/staff/reservations" },
    { key: "notifications", label: "Notifications", icon: "🔔", path: "/staff/notifications" },
    { key: "profile", label: "Profile", icon: "👤", path: "/staff/profile" },
  ];

  const activeRestoName =
    localStorage.getItem("ttc_active_resto_name") || "vikas resto";

  const renderButton = (item) => {
    const isActive = active === item.key;
    return (
      <button
        key={item.key}
        onClick={() => handleItemClick(item)}
        className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm transition cursor-pointer ${
          isActive
            ? "bg-blue-600 text-white shadow-md shadow-blue-600/30 font-semibold"
            : "font-medium text-slate-300 hover:bg-slate-800/70 hover:text-white"
        }`}
      >
        <span className="text-base">{item.icon}</span>
        <span>{item.label}</span>
      </button>
    );
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-slate-900/60 z-40 lg:hidden backdrop-blur-xs transition-opacity"
        />
      )}

      <aside
        className={`fixed lg:static top-0 bottom-0 left-0 z-50 w-64 bg-[#0F172A] text-slate-300 flex flex-col justify-between shadow-2xl flex-shrink-0 transition-transform duration-300 ease-in-out ${
          isMobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div>
          {/* Logo & Brand Title */}
          <div className="p-6 border-b border-slate-800/80 flex items-center justify-between">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-white shadow-md shadow-blue-500/20 flex-shrink-0">
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                  <path d="M8.5 3a.75.75 0 00-.75.75v4.5a1.75 1.75 0 01-1.75 1.75A.75.75 0 005.25 10v.5a3.25 3.25 0 002.5 3.16V20.25a.75.75 0 001.5 0V13.66A3.25 3.25 0 0011.75 10.5V10a.75.75 0 00-.75-.75A1.75 1.75 0 019.25 7.5V3.75A.75.75 0 008.5 3zm6.5 0a3.25 3.25 0 00-3.25 3.25c0 1.5.95 2.77 2.25 3.16V20.25a.75.75 0 001.5 0V9.41c1.3-.39 2.25-1.66 2.25-3.16A3.25 3.25 0 0015 3z" />
                </svg>
              </div>
              <div className="overflow-hidden">
                <h1 className="text-base font-bold text-white tracking-tight leading-none truncate">
                  TableTime Connect
                </h1>
                <p className="text-[11px] text-blue-400 mt-1 font-semibold truncate flex items-center gap-1" title={activeRestoName}>
                  <span>🏨</span>
                  <span className="truncate">{activeRestoName}</span>
                </p>
              </div>
            </div>

            {/* Close button for mobile */}
            <button
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              ✕
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="p-4 space-y-1">
            {menuItems.map(renderButton)}
          </nav>

          {/* Quick Walk-In Button on Website Sidebar */}
          {onWalkInClick && (
            <div className="px-4 pt-1 pb-3">
              <button
                type="button"
                onClick={() => {
                  if (onCloseMobile) onCloseMobile();
                  onWalkInClick();
                }}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-bold shadow-md shadow-blue-600/30 transition cursor-pointer active:scale-95"
                title="Register Walk-in Guest"
              >
                <span className="text-lg leading-none font-black">+</span>
                <span>Walk In / थेट नोंदणी</span>
              </button>
            </div>
          )}
        </div>

        {/* Sidebar Footer - Logout */}
        <div className="p-4 border-t border-slate-800/80">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium text-slate-400 hover:text-red-400 hover:bg-slate-800/60 transition cursor-pointer"
          >
            <span>🚪</span>
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}
