import { useNavigate, useLocation } from "react-router-dom";

export default function RestaurantSidebar({ activeKey, onTabChange }) {
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    localStorage.removeItem("ttc_token");
    localStorage.removeItem("ttc_user");
    localStorage.removeItem("ttc_active_resto_id");
    localStorage.removeItem("ttc_active_resto_name");
    navigate("/login");
  };

  // Determine current active item based on prop or current URL path
  const currentPath = location.pathname;
  let active = activeKey;
  if (!active) {
    if (location.search.includes("tab=assign") || currentPath.includes("/admin/staff/assign")) {
      active = "assign-tables";
    } else if (location.search.includes("tab=report") || currentPath.includes("/admin/reports")) {
      active = "reports";
    } else if (currentPath.includes("/admin/staff")) {
      active = "staff";
    } else if (currentPath.includes("/admin/slot-settings") || currentPath.includes("/slot-settings")) {
      active = "slot-settings";
    } else if (currentPath.includes("/admin/reservations") || currentPath.includes("/reservations")) {
      active = "reservations";
    } else if (currentPath.includes("/admin/tables") || currentPath.includes("/tables")) {
      active = "tables";
    } else if (currentPath.includes("/admin/walk-ins") || currentPath.includes("/walk-ins")) {
      active = location.state?.tab === "WAITING" ? "waiting-list" : "walk-ins";
    } else if (currentPath.includes("/admin/customers") || currentPath.includes("/customers")) {
      active = "customers";
    } else if (currentPath.includes("/admin/dashboard") || currentPath.includes("/dashboard")) {
      active = "dashboard";
    } else {
      active = "dashboard";
    }
  }

  const handleItemClick = (item) => {
    if (item.key === "waiting-list") {
      if (currentPath.includes("walk-ins") && onTabChange) {
        onTabChange("WAITING");
      } else {
        navigate("/admin/walk-ins", { state: { tab: "WAITING" } });
      }
      return;
    }

    if (item.key === "walk-ins") {
      if (currentPath.includes("walk-ins") && onTabChange) {
        onTabChange("SEATED");
      } else {
        navigate("/admin/walk-ins");
      }
      return;
    }

    if (item.path) {
      navigate(item.path);
    }
  };

  const topMenuItems = [
    { key: "dashboard", label: "Dashboard", icon: "🏠", path: "/admin/dashboard" },
    { key: "reservations", label: "Reservations", icon: "📅", path: "/admin/reservations" },
    { key: "tables", label: "Tables", icon: "🪑", path: "/admin/tables" },
    { key: "walk-ins", label: "Walk-ins", icon: "👤", path: "/admin/walk-ins" },
    { key: "waiting-list", label: "Waiting List", icon: "⏱️", path: "/admin/walk-ins" },
    { key: "customers", label: "Customers", icon: "👥", path: "/admin/customers" },
    { key: "notifications", label: "Notifications", icon: "🔔", path: "/admin/dashboard" },
  ];

  const bottomMenuItems = [
    { key: "staff", label: "Staff", icon: "👨‍🍳", path: "/admin/staff" },
    { key: "assign-tables", label: "Assign Tables", icon: "📋", path: "/admin/staff?tab=assign" },
    { key: "reports", label: "Reports", icon: "📊", path: "/admin/staff?tab=report" },
    { key: "slot-settings", label: "Slot & Shift Settings", icon: "⏱️", path: "/admin/slot-settings" },
    { key: "settings", label: "Settings", icon: "⚙️", path: "/admin/dashboard" },
  ];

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
        <span>{item.icon}</span>
        <span>{item.label}</span>
      </button>
    );
  };

  const activeRestoName =
    localStorage.getItem("ttc_active_resto_name") ||
    (() => {
      try {
        const u = JSON.parse(localStorage.getItem("ttc_user") || "{}");
        return u.restaurant_name || u.restaurantName || "Restaurant Admin";
      } catch {
        return "Restaurant Admin";
      }
    })();

  return (
    <aside className="w-64 bg-[#0F172A] text-slate-300 flex flex-col justify-between shadow-2xl flex-shrink-0">
      <div>
        {/* Logo & Brand Title */}
        <div className="p-6 border-b border-slate-800/80 flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-white shadow-md shadow-blue-500/20">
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

        {/* Navigation Links */}
        <nav className="p-4 space-y-1">
          {topMenuItems.map(renderButton)}

          {/* Divider */}
          <div className="pt-3 pb-1">
            <hr className="border-slate-800" />
          </div>

          {bottomMenuItems.map(renderButton)}
        </nav>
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
  );
}
