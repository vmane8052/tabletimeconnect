import { useState } from "react";
import { useNavigate } from "react-router-dom";

export default function StaffHeader({
  onToggleMobileMenu,
  restaurantName = "vikas resto",
  staffUser,
  title,
  onWalkInClick,
}) {
  const navigate = useNavigate();
  const [showDropdown, setShowDropdown] = useState(false);

  const currentUser = staffUser || (() => {
    try {
      return JSON.parse(localStorage.getItem("ttc_user") || "{}");
    } catch {
      return {};
    }
  })();

  const staffName = currentUser.name || "Rahul Sawant";
  const staffRole = currentUser.subRole || currentUser.role || "Staff";
  const initial = staffName.charAt(0).toUpperCase() || "R";

  return (
    <header className="h-14 sm:h-16 bg-white border-b border-gray-200 px-4 sm:px-6 flex items-center justify-between shadow-2xs sticky top-0 z-30 flex-shrink-0">
      {/* Left side: Hamburger button + Page Title on Mobile (matching Demo Photo), Restaurant Tag on Desktop */}
      <div className="flex items-center gap-2.5 sm:gap-3">
        <button
          onClick={onToggleMobileMenu}
          className="lg:hidden p-1.5 sm:p-2 rounded-xl text-gray-700 hover:bg-gray-100 transition cursor-pointer"
          aria-label="Open navigation menu"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        {/* Mobile Page Title - exactly matching Demo Photo */}
        <h1 className="text-base font-bold text-gray-900 sm:hidden">
          {title || "My Tables"}
        </h1>

        {/* Desktop Restaurant Badge */}
        <div className="hidden sm:flex items-center gap-2 bg-blue-50/70 text-blue-700 px-3 py-1.5 rounded-xl border border-blue-100">
          <span className="text-base">🏨</span>
          <span className="text-xs sm:text-sm font-bold truncate max-w-[140px] sm:max-w-xs">
            {restaurantName}
          </span>
        </div>
      </div>

      {/* Right side: Walk In Button (Website & Mobile) + Desktop Notifications bell & Staff Profile */}
      <div className="flex items-center gap-2 sm:gap-3">
        {onWalkInClick && (
          <button
            onClick={onWalkInClick}
            className="flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-xs cursor-pointer transition active:scale-95"
            title="Walk In"
          >
            <span className="text-base sm:text-lg font-black leading-none">+</span>
            <span>Walk In</span>
          </button>
        )}

        <div className="hidden sm:flex items-center gap-3 sm:gap-4">
        {/* Notifications */}
        <button
          onClick={() => navigate("/staff/notifications")}
          className="relative p-2 rounded-xl text-gray-600 hover:bg-gray-100 transition cursor-pointer"
          title="Notifications"
        >
          <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
          </svg>
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-amber-500 rounded-full ring-2 ring-white"></span>
        </button>

        {/* Staff Profile pill */}
        <div className="relative">
          <div
            onClick={() => setShowDropdown(!showDropdown)}
            className="flex items-center gap-2.5 cursor-pointer hover:bg-slate-50 p-1 rounded-xl transition"
          >
            <div className="hidden sm:block text-right">
              <p className="text-sm font-bold text-gray-800 leading-tight">
                {staffName}
              </p>
              <p className="text-[11px] text-gray-500 font-medium">
                {staffRole}
              </p>
            </div>
            <div className="w-9 h-9 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 flex items-center justify-center font-bold text-sm shadow-2xs">
              {initial}
            </div>
          </div>

          {/* Quick Profile Dropdown */}
          {showDropdown && (
            <div
              className="absolute right-0 mt-2 w-48 bg-white rounded-2xl shadow-xl border border-gray-100 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100"
              onMouseLeave={() => setShowDropdown(false)}
            >
              <div className="px-4 py-2 border-b border-gray-100">
                <p className="text-xs font-bold text-gray-800 truncate">{staffName}</p>
                <p className="text-[11px] text-gray-500">{staffRole}</p>
              </div>
              <button
                onClick={() => {
                  setShowDropdown(false);
                  navigate("/staff/profile");
                }}
                className="w-full text-left px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-blue-50 hover:text-blue-600 transition flex items-center gap-2"
              >
                <span>👤</span> My Profile
              </button>
              <button
                onClick={() => {
                  setShowDropdown(false);
                  navigate("/staff/my-tables");
                }}
                className="w-full text-left px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-blue-50 hover:text-blue-600 transition flex items-center gap-2"
              >
                <span>📋</span> My Tables
              </button>
              <div className="border-t border-gray-100 my-1"></div>
              <button
                onClick={() => {
                  localStorage.removeItem("ttc_user");
                  localStorage.removeItem("ttc_token");
                  navigate("/login");
                }}
                className="w-full text-left px-4 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 transition flex items-center gap-2"
              >
                <span>🚪</span> Logout
              </button>
            </div>
          )}
        </div>
        </div>
      </div>
    </header>
  );
}
