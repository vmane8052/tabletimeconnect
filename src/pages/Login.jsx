import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { loginUser, getAllRestaurants, resolveUserRestaurant } from "../service/Api";

function Login() {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    identifier: "", // Email or Mobile
    password: "",
    rememberMe: false,
  });

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
    if (errorMessage) setErrorMessage("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage("");

    try {
      const response = await loginUser({
        username: formData.identifier,
        email: formData.identifier,
        password: formData.password,
      });

      const data = response.data;
      // Handle various common token formats (access, token, key)
      const token =
        data.access || data.token || data.access_token || data.key || data.jwt;
      const user = data.user || data;

      // Clear previous restaurant session to prevent cross-contamination
      localStorage.removeItem("ttc_active_resto_id");
      localStorage.removeItem("ttc_active_resto_name");

      // Save user to localStorage
      if (token) {
        localStorage.setItem("ttc_token", token);
      }

      // Pre-resolve this admin's true restaurant from backend restaurants list
      try {
        const resList = await getAllRestaurants();
        const list = Array.isArray(resList.data) ? resList.data : resList.data?.data || [];
        const resolved = resolveUserRestaurant(user, list);
        if (resolved) {
          user.restaurant_id = resolved.id;
          user.restaurant_name = resolved.name;
          localStorage.setItem("ttc_active_resto_id", String(resolved.id));
          localStorage.setItem("ttc_active_resto_name", resolved.name);
        } else {
          const directId = user?.restaurant_id || user?.restaurantId;
          if (directId) {
            localStorage.setItem("ttc_active_resto_id", String(directId));
          }
        }
      } catch (err) {
        console.warn("Could not pre-resolve restaurant during login:", err);
      }

      localStorage.setItem("ttc_user", JSON.stringify(user));

      // Role-based redirection
      const role = (user?.role || "").toUpperCase();
      const isSuperUser =
        user?.is_superuser || user?.is_staff || role.includes("SUPER");

      if (isSuperUser || role === "SUPER_ADMIN") {
        navigate("/superadmin/restaurants");
      } else if (role === "RESTAURANT_ADMIN" || role.includes("ADMIN") || role.includes("MANAGER")) {
        navigate("/admin/dashboard");
      } else if (role === "STAFF" || role.includes("WAITER") || role.includes("CAPTAIN")) {
        navigate("/staff/dashboard");
      } else {
        navigate("/admin/dashboard");
      }
    } catch (error) {
      console.error("Login failed:", error);
      // Helpful fallback message if backend is not yet running
      if (!error.response) {
        setErrorMessage(
          "Backend server is not reachable. (Check if localtunnel is active)"
        );
      } else {
        const serverError =
          error.response?.data?.message ||
          error.response?.data?.detail ||
          error.response?.data?.error ||
          (typeof error.response?.data === "string" ? error.response?.data : null);

        setErrorMessage(serverError || "Invalid Username or Password");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 md:p-8 font-sans">
      {/* ================= MAIN CONTAINER CARD ================= */}
      <div className="max-w-4xl w-full bg-white rounded-3xl shadow-2xl border border-gray-100 overflow-hidden flex flex-col md:flex-row min-h-[580px]">
        {/* ================= LEFT SIDE: BRANDING & ILLUSTRATION ================= */}
        <div className="w-full md:w-1/2 bg-gradient-to-b from-sky-50 via-blue-50/60 to-indigo-50/50 p-8 md:p-12 flex flex-col justify-between items-center text-center border-b md:border-b-0 md:border-r border-blue-100/60">
          {/* Header & Logo */}
          <div className="flex flex-col items-center">
            {/* Cutlery / Fork & Knife Icon */}
            <div className="w-16 h-16 bg-blue-600 rounded-full flex items-center justify-center shadow-lg shadow-blue-500/30 mb-4">
              <svg
                className="w-8 h-8 text-white"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"
                  className="hidden"
                />
                {/* Clean Fork and Spoon Silhouette */}
                <path
                  fill="currentColor"
                  stroke="none"
                  d="M8.5 3a.75.75 0 00-.75.75v4.5a1.75 1.75 0 01-1.75 1.75A.75.75 0 005.25 10v.5a3.25 3.25 0 002.5 3.16V20.25a.75.75 0 001.5 0V13.66A3.25 3.25 0 0011.75 10.5V10a.75.75 0 00-.75-.75A1.75 1.75 0 019.25 7.5V3.75A.75.75 0 008.5 3zm6.5 0a3.25 3.25 0 00-3.25 3.25c0 1.5.95 2.77 2.25 3.16V20.25a.75.75 0 001.5 0V9.41c1.3-.39 2.25-1.66 2.25-3.16A3.25 3.25 0 0015 3z"
                />
              </svg>
            </div>

            <h1 className="text-2xl md:text-3xl font-extrabold text-slate-800 tracking-tight">
              TableTime Connect
            </h1>
            <p className="text-xs uppercase tracking-wider font-semibold text-blue-600 mt-1">
              Restaurant Management
            </p>

            <p className="text-xs md:text-sm text-slate-500 mt-3 max-w-xs leading-relaxed">
              Manage your tables, reservations, walk-ins and more – all in one place.
            </p>
          </div>

          {/* Dining Table & Chairs Illustration */}
          <div className="w-full max-w-xs my-6 flex justify-center">
            <svg
              viewBox="0 0 300 200"
              className="w-full h-auto drop-shadow-sm"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Floor Shadow */}
              <ellipse cx="150" cy="180" rx="100" ry="8" fill="#E2E8F0" />

              {/* Left Chair */}
              <path
                d="M75 110 C75 90, 85 80, 95 80 C98 80, 100 85, 100 95 L95 135 L68 135 C68 120, 75 115, 75 110 Z"
                fill="#2563EB"
              />
              <rect x="65" y="135" width="38" height="8" rx="3" fill="#1D4ED8" />
              {/* Chair Legs */}
              <line x1="72" y1="143" x2="68" y2="180" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" />
              <line x1="96" y1="143" x2="100" y2="180" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" />

              {/* Right Chair */}
              <path
                d="M225 110 C225 90, 215 80, 205 80 C202 80, 200 85, 200 95 L205 135 L232 135 C232 120, 225 115, 225 110 Z"
                fill="#2563EB"
              />
              <rect x="197" y="135" width="38" height="8" rx="3" fill="#1D4ED8" />
              {/* Chair Legs */}
              <line x1="204" y1="143" x2="200" y2="180" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" />
              <line x1="228" y1="143" x2="232" y2="180" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" />

              {/* Table Top */}
              <ellipse cx="150" cy="120" rx="55" ry="8" fill="#1E293B" />
              {/* Table Base / Pillar */}
              <rect x="146" y="124" width="8" height="48" fill="#334155" rx="2" />
              <ellipse cx="150" cy="174" rx="28" ry="6" fill="#1E293B" />

              {/* Plant Pot on Table */}
              <path d="M144 116 L146 122 L154 122 L156 116 Z" fill="#94A3B8" />
              {/* Green Leaves */}
              <path
                d="M150 115 C146 110, 142 105, 146 98 C150 105, 150 110, 150 115 Z"
                fill="#22C55E"
              />
              <path
                d="M150 115 C154 110, 158 105, 154 98 C150 105, 150 110, 150 115 Z"
                fill="#16A34A"
              />
            </svg>
          </div>

          <div className="text-[11px] text-slate-400">
            Powered by TableTime Connect Platform
          </div>
        </div>

        {/* ================= RIGHT SIDE: LOGIN FORM ================= */}
        <div className="w-full md:w-1/2 p-8 md:p-12 flex flex-col justify-center bg-white">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">
              Welcome Back
            </h2>
            <p className="text-sm text-gray-500 mt-1 mb-8">
              Login to your restaurant account
            </p>

            {/* Error Message Alert */}
            {errorMessage && (
              <div className="mb-6 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2">
                <span>⚠️</span>
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Username or Email Input */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-2">
                  Username or Email
                </label>
                <input
                  type="text"
                  name="identifier"
                  value={formData.identifier}
                  onChange={handleChange}
                  placeholder="Enter your username or email"
                  className="w-full border border-gray-300 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition text-gray-800 placeholder-gray-400"
                  required
                />
              </div>

              {/* Password Input with Show/Hide Toggle */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-2">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="Enter your password"
                    className="w-full border border-gray-300 rounded-xl p-3 pr-11 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition text-gray-800 placeholder-gray-400"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                    title={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      // Eye Slash Icon
                      <svg
                        className="w-5 h-5"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18"
                        />
                      </svg>
                    ) : (
                      // Eye Icon
                      <svg
                        className="w-5 h-5"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                        />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              {/* Remember me & Forgot Password */}
              <div className="flex items-center justify-between text-xs pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-gray-600 hover:text-gray-800 select-none">
                  <input
                    type="checkbox"
                    name="rememberMe"
                    checked={formData.rememberMe}
                    onChange={handleChange}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300"
                  />
                  <span>Remember me</span>
                </label>

                <button
                  type="button"
                  onClick={() => alert("Please contact Super Admin to reset password.")}
                  className="text-blue-600 hover:text-blue-700 font-medium hover:underline"
                >
                  Forgot Password?
                </button>
              </div>

              {/* Login Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl font-semibold shadow-md shadow-blue-500/25 transition duration-200 flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>Logging in...</span>
                  </>
                ) : (
                  "Login"
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Login;
