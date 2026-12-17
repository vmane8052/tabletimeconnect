import { useNavigate, useLocation } from "react-router-dom";

export default function MobileBottomNav({ mode = "staff" }) {
  const navigate = useNavigate();
  const location = useLocation();
  const pathname = location.pathname;

  const adminTabs = [
    { key: "home", label: "Home", icon: "🏠", path: "/admin/dashboard", active: pathname.includes("/admin/dashboard") },
    { key: "tables", label: "Tables", icon: "🪑", path: "/admin/tables", active: pathname.includes("/admin/tables") },
    { key: "staff", label: "Staff", icon: "👥", path: "/admin/staff", active: pathname.includes("/admin/staff") },
    { key: "reports", label: "Reports", icon: "📊", path: "/admin/staff?tab=report", active: pathname.includes("report") },
  ];

  const staffTabs = [
    { key: "home", label: "Home", icon: "🏠", path: "/staff/dashboard", active: pathname === "/staff/dashboard" },
    { key: "mytables", label: "My Tables", icon: "📋", path: "/staff/my-tables", active: pathname.includes("/staff/my-tables") },
    { key: "reservations", label: "Bookings", icon: "📅", path: "/staff/reservations", active: pathname.includes("/staff/reservations") },
    { key: "profile", label: "Profile", icon: "👤", path: "/staff/profile", active: pathname.includes("/staff/profile") },
  ];

  const tabs = mode === "admin" ? adminTabs : staffTabs;

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-2 py-2 flex items-center justify-around z-30 shadow-lg">
      {tabs.map((tab) => {
        return (
          <button
            key={tab.key}
            onClick={() => navigate(tab.path)}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition ${
              tab.active
                ? "text-blue-600 font-bold bg-blue-50/70"
                : "text-gray-500 font-medium hover:text-gray-800"
            }`}
          >
            <span className="text-xl leading-none">{tab.icon}</span>
            <span className="text-[10px] mt-1 tracking-tight">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
