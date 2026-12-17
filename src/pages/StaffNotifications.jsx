import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import StaffSidebar from "../components/StaffSidebar";
import StaffHeader from "../components/StaffHeader";
import MobileBottomNav from "../components/MobileBottomNav";
import StaffWalkInModal from "../components/StaffWalkInModal";

export default function StaffNotifications() {
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [restaurantName] = useState(() => localStorage.getItem("ttc_active_resto_name") || "vikas resto");
  const [isWalkInOpen, setIsWalkInOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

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
    } catch {
      navigate("/login", { replace: true });
    }
  }, [navigate]);

  const [notifications, setNotifications] = useState([
    {
      id: 1,
      title: "New Booking for Table 1",
      desc: "Rahul Sawant booked Table 1 for 6 guests at 12:30 PM.",
      time: "10 mins ago",
      type: "booking",
      icon: "📅",
      unread: true,
    },
    {
      id: 2,
      title: "Table 5 Ready for Cleaning",
      desc: "Customer has finished their meal. Table 5 needs cleaning.",
      time: "25 mins ago",
      type: "table",
      icon: "🧹",
      unread: true,
    },
    {
      id: 3,
      title: "Customer Arrived: Table 2",
      desc: "Priya Sharma has arrived for 7:00 PM booking at Table 2.",
      time: "1 hour ago",
      type: "arrived",
      icon: "✅",
      unread: false,
    },
    {
      id: 4,
      title: "Upcoming Reservation: Table 6",
      desc: "Amit More reserved Table 6 for 2 guests at 8:00 PM.",
      time: "2 hours ago",
      type: "booking",
      icon: "🪑",
      unread: false,
    },
  ]);

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  return (
    <div className="flex h-screen bg-[#F8FAFC] font-sans antialiased overflow-hidden">
      {/* Staff Sidebar */}
      <StaffSidebar
        activeKey="notifications"
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        onWalkInClick={() => setIsWalkInOpen(true)}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <StaffHeader
          title="Notifications"
          onToggleMobileMenu={() => setIsMobileMenuOpen(true)}
          restaurantName={restaurantName}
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
        <main className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-6 pb-24 lg:pb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
                Notifications / सूचना
              </h1>
              <p className="text-xs sm:text-sm text-gray-500 mt-1">
                Real-time alerts for table bookings and customer seating.
              </p>
            </div>

            <button
              onClick={markAllRead}
              className="px-3.5 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-xl text-xs font-bold transition"
            >
              Mark all read
            </button>
          </div>

          <div className="max-w-2xl mx-auto space-y-3">
            {notifications.map((item) => (
              <div
                key={item.id}
                className={`p-4 rounded-2xl border transition flex items-start gap-3.5 ${
                  item.unread
                    ? "bg-white border-blue-200 shadow-xs"
                    : "bg-slate-50/70 border-gray-200 opacity-80"
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center text-xl flex-shrink-0">
                  {item.icon}
                </div>
                <div className="flex-1 overflow-hidden">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-gray-900 truncate">
                      {item.title}
                    </h3>
                    <span className="text-[10px] text-gray-400 whitespace-nowrap">
                      {item.time}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 mt-1">{item.desc}</p>
                </div>
                {item.unread && (
                  <span className="w-2 h-2 rounded-full bg-blue-600 mt-2 flex-shrink-0" />
                )}
              </div>
            ))}
          </div>
        </main>
      </div>

      {/* Staff Walk-In Modal */}
      <StaffWalkInModal
        isOpen={isWalkInOpen}
        onClose={() => setIsWalkInOpen(false)}
        restaurantId={localStorage.getItem("ttc_active_resto_id") || "9"}
        onSuccess={(msg) => {
          setToastMessage(msg);
          setTimeout(() => setToastMessage(null), 3500);
        }}
      />

      {/* Mobile Bottom Navigation Bar (Staff Mode) */}
      <MobileBottomNav mode="staff" />
    </div>
  );
}
