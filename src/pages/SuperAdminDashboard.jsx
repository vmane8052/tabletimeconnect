import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import AddRestaurant from "./AddRestaurant";
import { getAllRestaurants, deleteRestaurant, toggleRestaurantStatus, updateRestaurant } from "../service/Api";

function SuperAdminDashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  const [restaurants, setRestaurants] = useState([]);
  const [loading, setLoading] = useState(false);

  // Edit / Update Modal State
  const [editRestaurant, setEditRestaurant] = useState(null);
  const [updateLoading, setUpdateLoading] = useState(false);

  // Active path check
  const isAddRestaurant = location.pathname === "/superadmin/addrestrunt";
  const isAllRestaurants = location.pathname === "/superadmin/restaurants";
  const isOverview = location.pathname === "/superadmin/overview";

  // Fetch restaurants when on restaurants list or overview
  const loadRestaurants = async () => {
    setLoading(true);
    try {
      const response = await getAllRestaurants();
      setRestaurants(response.data || []);
    } catch (error) {
      console.error("Failed to fetch restaurants:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // 🔐 Check authentication: redirect to login if not authenticated or not super admin
    const storedUser = localStorage.getItem("ttc_user");
    if (!storedUser) {
      navigate("/login", { replace: true });
      return;
    }
    try {
      const parsed = JSON.parse(storedUser);
      if (!parsed || (parsed.role !== "SUPER_ADMIN" && !parsed.is_superuser)) {
        navigate("/login", { replace: true });
        return;
      }
    } catch {
      navigate("/login", { replace: true });
      return;
    }

    if (isAllRestaurants || isOverview) {
      loadRestaurants();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // Toggle restaurant status (ACTIVE <-> INACTIVE)
  const handleToggleStatus = async (restaurant) => {
    const newStatus = restaurant.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    try {
      await toggleRestaurantStatus(restaurant.id || restaurant._id, newStatus);
      // update local state
      setRestaurants((prev) =>
        prev.map((r) =>
          (r.id === restaurant.id || r._id === restaurant._id) ? { ...r, status: newStatus } : r
        )
      );
    } catch (error) {
      console.error("Error updating status:", error);
      alert("Failed to update restaurant status.");
    }
  };

  // Delete restaurant
  const handleDelete = async (id) => {
    if (window.confirm("Are you sure you want to delete this restaurant?")) {
      try {
        await deleteRestaurant(id);
        alert("Restaurant deleted successfully!");
        loadRestaurants();
      } catch (error) {
        console.error("Error deleting restaurant:", error);
        alert("Failed to delete restaurant.");
      }
    }
  };

  // Handle Edit Submit
  const handleUpdateSubmit = async (e) => {
    e.preventDefault();
    if (!editRestaurant) return;
    setUpdateLoading(true);
    try {
      await updateRestaurant(editRestaurant);
      alert("Restaurant updated successfully!");
      setEditRestaurant(null);
      loadRestaurants();
    } catch (error) {
      console.error("Error updating restaurant:", error);
      alert("Failed to update restaurant.");
    } finally {
      setUpdateLoading(false);
    }
  };

  // Stats calculation
  const totalCount = restaurants.length;
  const activeCount = restaurants.filter((r) => r.status !== "INACTIVE").length;
  const inactiveCount = restaurants.filter((r) => r.status === "INACTIVE").length;
  const citiesCount = new Set(restaurants.map((r) => r.city).filter(Boolean)).size;

  return (
    <div className="flex h-screen bg-gray-100 font-sans">
      {/* ================= SIDEBAR ================= */}
      <aside className="w-64 bg-slate-900 text-slate-100 flex flex-col justify-between shadow-xl">
        <div>
          {/* Brand Logo & Title */}
          <div className="p-6 border-b border-slate-800">
            <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
              <span className="text-blue-500">🍽️</span> TableTime
            </h1>
            <span className="inline-block mt-1 text-xs uppercase px-2 py-0.5 font-semibold bg-blue-900/60 text-blue-300 rounded border border-blue-700/50">
              Super Admin
            </span>
          </div>

          {/* Navigation Links using React Router */}
          <nav className="p-4 space-y-1">
            <button
              onClick={() => navigate("/superadmin/addrestrunt")}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition duration-150 ${
                isAddRestaurant
                  ? "bg-blue-600 text-white shadow"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <span>➕</span>
              <span>Add Restaurant</span>
            </button>

            <button
              onClick={() => navigate("/superadmin/restaurants")}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition duration-150 ${
                isAllRestaurants
                  ? "bg-blue-600 text-white shadow"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <span>🏢</span>
              <span>All Restaurants</span>
            </button>

            <button
              onClick={() => navigate("/superadmin/overview")}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition duration-150 ${
                isOverview
                  ? "bg-blue-600 text-white shadow"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <span>📊</span>
              <span>Overview</span>
            </button>
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-slate-800 text-xs text-slate-400">
          <p className="font-semibold text-slate-300">Admin Portal v1.0</p>
          <p>TableTime Connect</p>
        </div>
      </aside>

      {/* ================= MAIN CONTENT ================= */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="bg-white shadow-sm border-b px-8 py-4 flex justify-between items-center">
          <h2 className="text-xl font-bold text-gray-800">
            {isAddRestaurant && "Add New Restaurant"}
            {isAllRestaurants && "Registered Restaurants & Status"}
            {isOverview && "Platform Overview"}
          </h2>
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-500">Route:</span>
            <code className="text-xs bg-gray-100 text-gray-700 px-2.5 py-1 rounded border">
              {location.pathname}
            </code>
            <span className="text-sm font-semibold text-blue-600 bg-blue-50 px-3 py-1 rounded-full border border-blue-200 ml-2">
              Super Admin
            </span>
          </div>
        </header>

        {/* Dynamic Body Content based on Route */}
        <main className="flex-1 overflow-y-auto p-8">
          {/* ROUTE 1: Add Restaurant Form (/superadmin/addrestrunt) */}
          {isAddRestaurant && (
            <AddRestaurant onRestaurantAdded={() => navigate("/superadmin/restaurants")} />
          )}

          {/* ROUTE 2: All Restaurants List (/superadmin/restaurants) */}
          {isAllRestaurants && (
            <div className="bg-white rounded-xl shadow-sm border p-6">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="text-lg font-bold text-gray-800">Restaurants Directory</h3>
                  <p className="text-sm text-gray-500">
                    Manage status (Active/Inactive), Admin logins, and operations
                  </p>
                </div>
                <button
                  onClick={loadRestaurants}
                  className="px-4 py-2 text-sm bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-lg transition"
                >
                  🔄 Refresh
                </button>
              </div>

              {loading ? (
                <div className="text-center py-12 text-gray-500">Loading restaurants...</div>
              ) : restaurants.length === 0 ? (
                <div className="text-center py-12 text-gray-500 bg-gray-50 rounded-lg border border-dashed">
                  <p className="text-lg">No restaurants registered yet.</p>
                  <button
                    onClick={() => navigate("/superadmin/addrestrunt")}
                    className="mt-3 text-sm text-blue-600 font-semibold hover:underline"
                  >
                    + Click here to add your first restaurant
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm text-gray-600">
                    <thead className="bg-gray-50 text-gray-700 uppercase font-semibold text-xs border-b">
                      <tr>
                        <th className="py-3 px-4">Photo</th>
                        <th className="py-3 px-4">Name</th>
                        <th className="py-3 px-4">City</th>
                        <th className="py-3 px-4">Admin Login</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {restaurants.map((res) => {
                        const isActive = res.status !== "INACTIVE";
                        return (
                          <tr key={res.id || res._id} className="hover:bg-gray-50">
                            <td className="py-3 px-4">
                              {res.image ? (
                                <img
                                  src={res.image}
                                  alt={res.name}
                                  className="w-12 h-10 object-cover rounded shadow-sm"
                                  onError={(e) => { e.target.style.display = 'none'; }}
                                />
                              ) : (
                                <div className="w-12 h-10 bg-gray-200 rounded flex items-center justify-center text-xs text-gray-400">
                                  No img
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-gray-800">{res.name}</p>
                              <p className="text-xs text-gray-400">{res.phone}</p>
                            </td>
                            <td className="py-3 px-4 font-medium text-gray-700">{res.city}</td>
                            <td className="py-3 px-4">
                              <span className="font-mono text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                                {res.adminEmail || res.email}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                                  isActive
                                    ? "bg-emerald-100 text-emerald-700 border border-emerald-300"
                                    : "bg-rose-100 text-rose-700 border border-rose-300"
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    isActive ? "bg-emerald-500" : "bg-rose-500"
                                  }`}
                                ></span>
                                {isActive ? "ACTIVE" : "INACTIVE"}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <div className="flex items-center justify-center gap-2">
                                <button
                                  onClick={() => setEditRestaurant({ ...res })}
                                  className="px-3 py-1 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded text-xs font-semibold border border-blue-200 transition"
                                >
                                  Edit
                                </button>
                                <button
                                  onClick={() => handleToggleStatus(res)}
                                  className={`px-3 py-1 rounded text-xs font-semibold transition ${
                                    isActive
                                      ? "bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200"
                                      : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200"
                                  }`}
                                >
                                  {isActive ? "Deactivate" : "Activate"}
                                </button>
                                <button
                                  onClick={() => handleDelete(res.id || res._id)}
                                  className="px-3 py-1 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded text-xs font-semibold border border-rose-200 transition"
                                >
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ROUTE 3: Overview (/superadmin/overview) */}
          {isOverview && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <div className="bg-white p-6 rounded-xl border shadow-sm">
                  <span className="text-xs uppercase font-semibold text-gray-400">Total Restaurants</span>
                  <p className="text-3xl font-bold text-gray-800 mt-2">{totalCount}</p>
                  <p className="text-xs text-gray-500 mt-2">All registered properties</p>
                </div>

                <div className="bg-white p-6 rounded-xl border shadow-sm">
                  <span className="text-xs uppercase font-semibold text-emerald-600">Active Restaurants</span>
                  <p className="text-3xl font-bold text-emerald-600 mt-2">{activeCount}</p>
                  <p className="text-xs text-emerald-500 mt-2">Available for customer booking</p>
                </div>

                <div className="bg-white p-6 rounded-xl border shadow-sm">
                  <span className="text-xs uppercase font-semibold text-rose-500">Inactive Restaurants</span>
                  <p className="text-3xl font-bold text-rose-600 mt-2">{inactiveCount}</p>
                  <p className="text-xs text-rose-400 mt-2">Temporarily paused</p>
                </div>

                <div className="bg-white p-6 rounded-xl border shadow-sm">
                  <span className="text-xs uppercase font-semibold text-blue-500">Active Cities</span>
                  <p className="text-3xl font-bold text-blue-600 mt-2">{citiesCount || 1}</p>
                  <p className="text-xs text-blue-400 mt-2">Multi-location operational</p>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ================= EDIT / UPDATE RESTAURANT MODAL ================= */}
      {editRestaurant && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-lg w-full border border-gray-100 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <h2 className="text-lg font-bold text-gray-800">Update Restaurant Details</h2>
              <button
                onClick={() => setEditRestaurant(null)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdateSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Restaurant Name *</label>
                <input
                  type="text"
                  value={editRestaurant.name || ""}
                  onChange={(e) => setEditRestaurant({ ...editRestaurant, name: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={editRestaurant.email || ""}
                    onChange={(e) => setEditRestaurant({ ...editRestaurant, email: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={editRestaurant.phone || ""}
                    onChange={(e) => setEditRestaurant({ ...editRestaurant, phone: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">City *</label>
                  <input
                    type="text"
                    value={editRestaurant.city || ""}
                    onChange={(e) => setEditRestaurant({ ...editRestaurant, city: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">State</label>
                  <input
                    type="text"
                    value={editRestaurant.state || ""}
                    onChange={(e) => setEditRestaurant({ ...editRestaurant, state: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Pincode</label>
                  <input
                    type="text"
                    value={editRestaurant.pincode || ""}
                    onChange={(e) => setEditRestaurant({ ...editRestaurant, pincode: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Address *</label>
                <textarea
                  rows="2"
                  value={editRestaurant.address || ""}
                  onChange={(e) => setEditRestaurant({ ...editRestaurant, address: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                  required
                ></textarea>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Description</label>
                <textarea
                  rows="2"
                  value={editRestaurant.description || ""}
                  onChange={(e) => setEditRestaurant({ ...editRestaurant, description: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                ></textarea>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Status</label>
                <select
                  value={editRestaurant.status || "ACTIVE"}
                  onChange={(e) => setEditRestaurant({ ...editRestaurant, status: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg p-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </div>

              <div className="pt-3 flex gap-3">
                <button
                  type="submit"
                  disabled={updateLoading}
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition disabled:opacity-50"
                >
                  {updateLoading ? "Updating..." : "Save Changes"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditRestaurant(null)}
                  className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-lg transition"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default SuperAdminDashboard;
