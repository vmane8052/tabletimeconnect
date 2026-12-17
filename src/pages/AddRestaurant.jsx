import { useState, useEffect } from "react";
import { addRestaurant, getAllRestaurants } from "../service/Api";

function AddRestaurant({ onRestaurantAdded }) {
  const [restaurant, setRestaurant] = useState({
    name: "",
    email: "",
    phone: "",
    city: "",
    state: "",
    pincode: "",
    address: "",
    description: "",
    image: "",
    // Restaurant Admin Credentials
    adminName: "",
    adminEmail: "",
    adminPhone: "",
    adminPassword: "",
    status: "ACTIVE",
  });

  const [existingRestaurants, setExistingRestaurants] = useState([]);
  const [createdAdmin, setCreatedAdmin] = useState(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  // आधीपासून अस्तित्वात असलेले रेस्टॉरंट्स / ॲडमिन लोड करणे (Duplicate चेकसाठी)
  useEffect(() => {
    const fetchExisting = async () => {
      try {
        const res = await getAllRestaurants();
        const list = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.data)
          ? res.data.data
          : [];
        setExistingRestaurants(list);
      } catch (err) {
        console.warn("Failed to load existing restaurants for validation:", err);
      }
    };
    fetchExisting();
  }, []);

  const handleChange = (e) => {
    setRestaurant({
      ...restaurant,
      [e.target.name]: e.target.value,
    });
  };

  // Device मधून फोटो निवडण्यासाठी FileReader फंक्शन
  const handleImageFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setRestaurant((prev) => ({
          ...prev,
          image: reader.result, // Base64 data URL
        }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveImage = () => {
    setRestaurant((prev) => ({
      ...prev,
      image: "",
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    // 1. रेस्टॉरंट मूलभूत माहिती व्हॅलिडेशन
    const restoName = (restaurant.name || "").trim();
    if (!restoName) {
      alert("कृपया रेस्टॉरंटचे नाव टाका.");
      return;
    }

    const restoEmail = (restaurant.email || "").trim().toLowerCase();
    if (!restoEmail) {
      alert("कृपया रेस्टॉरंटचा अधिकृत ईमेल टाका.");
      return;
    }
    if (!emailRegex.test(restoEmail)) {
      alert("कृपया रेस्टॉरंटचा अधिकृत ईमेल योग्य फॉरमॅटमध्ये टाका (उदा. contact@restaurant.com).");
      return;
    }

    const restoPhoneClean = (restaurant.phone || "").replace(/\D/g, "");
    if (!restoPhoneClean) {
      alert("कृपया रेस्टॉरंटचा फोन नंबर टाका.");
      return;
    }
    if (restoPhoneClean.length !== 10) {
      alert("रेस्टॉरंटचा फोन नंबर नेमका 10 अंकी असावा.");
      return;
    }

    // 2. रेस्टॉरंट ॲडमिन (Resto Admin) व्हॅलिडेशन
    const adminName = (restaurant.adminName || "").trim();
    if (!adminName) {
      alert("कृपया रेस्टॉरंट ॲडमिनचे पूर्ण नाव टाका.");
      return;
    }

    // Admin Phone: 10 Digits Check
    const adminPhoneClean = (restaurant.adminPhone || "").replace(/\D/g, "");
    if (!adminPhoneClean) {
      alert("कृपया रेस्टॉरंट ॲडमिनचा मोबाईल नंबर टाका.");
      return;
    }
    if (adminPhoneClean.length !== 10) {
      alert("रेस्टॉरंट ॲडमिनचा मोबाईल नंबर नेमका 10 अंकी असावा.");
      return;
    }

    // Admin Phone: Duplicate Check (Already exists)
    const phoneAlreadyExists = existingRestaurants.some((r) => {
      const p1 = String(r.adminPhone || r.admin_phone || "").replace(/\D/g, "");
      const p2 = String(r.phone || "").replace(/\D/g, "");
      return p1 === adminPhoneClean || p2 === adminPhoneClean;
    });
    if (phoneAlreadyExists) {
      alert("हा मोबाईल नंबर आधीच दुसऱ्या रेस्टॉरंट/ॲडमिनसाठी वापरला गेला आहे. कृपया वेगळा नंबर वापरा.");
      return;
    }

    // Admin Email: Format & Required Check
    const adminEmailTrim = (restaurant.adminEmail || "").trim().toLowerCase();
    if (!adminEmailTrim) {
      alert("कृपया रेस्टॉरंट ॲडमिनचा ईमेल आयडी टाका (ईमेल भरणे अनिवार्य आहे).");
      return;
    }
    if (!emailRegex.test(adminEmailTrim)) {
      alert("कृपया रेस्टॉरंट ॲडमिनचा ईमेल योग्य फॉरमॅटमध्ये टाका (उदा. admin@restaurant.com).");
      return;
    }

    // Admin Email: Duplicate Check (Already exists)
    const emailAlreadyExists = existingRestaurants.some((r) => {
      const e1 = String(r.adminEmail || r.admin_email || "").trim().toLowerCase();
      const e2 = String(r.email || "").trim().toLowerCase();
      return e1 === adminEmailTrim || e2 === adminEmailTrim;
    });
    if (emailAlreadyExists) {
      alert("हा ईमेल आयडी आधीच दुसऱ्या रेस्टॉरंट/ॲडमिनसाठी नोंदणीकृत आहे. कृपया वेगळा ईमेल वापरा.");
      return;
    }

    const adminPassword = (restaurant.adminPassword || "").trim();
    if (!adminPassword) {
      alert("कृपया पासवर्ड टाका.");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        ...restaurant,
        name: restoName,
        email: restoEmail,
        phone: restoPhoneClean,
        adminName: adminName,
        adminEmail: adminEmailTrim,
        adminPhone: adminPhoneClean,
        adminPassword: adminPassword,
      };

      await addRestaurant(payload);

      // Save credentials to show popup
      setCreatedAdmin({
        restaurantName: restoName,
        adminName: adminName,
        adminEmail: adminEmailTrim,
        adminPhone: adminPhoneClean,
        adminPassword: adminPassword,
      });

      setExistingRestaurants((prev) => [...prev, payload]);

      setRestaurant({
        name: "",
        email: "",
        phone: "",
        city: "",
        state: "",
        pincode: "",
        address: "",
        description: "",
        image: "",
        adminName: "",
        adminEmail: "",
        adminPhone: "",
        adminPassword: "",
        status: "ACTIVE",
      });
    } catch (error) {
      console.error("Error adding restaurant:", error);
      const serverMsg =
        error.response?.data?.message ||
        error.response?.data?.error ||
        (typeof error.response?.data === "string" ? error.response?.data : null);
      alert(
        serverMsg
          ? `Backend Error: ${serverMsg}`
          : "Failed to add restaurant. Please check the backend connection."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCredentials = () => {
    if (!createdAdmin) return;
    const text = `TableTime Connect - Restaurant Admin Login Details\nRestaurant: ${createdAdmin.restaurantName}\nAdmin: ${createdAdmin.adminName}\nPhone: ${createdAdmin.adminPhone}\nUser ID: ${createdAdmin.adminEmail}\nPassword: ${createdAdmin.adminPassword}\nLogin URL: http://localhost:3000/login`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleReset = () => {
    setRestaurant({
      name: "",
      email: "",
      phone: "",
      city: "",
      state: "",
      pincode: "",
      address: "",
      description: "",
      image: "",
      adminName: "",
      adminEmail: "",
      adminPhone: "",
      adminPassword: "",
      status: "ACTIVE",
    });
  };

  return (
    <div className="max-w-4xl mx-auto">
      {/* ================= SUCCESS CREDENTIALS POPUP ================= */}
      {createdAdmin && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-md w-full border border-gray-100">
            <div className="text-center">
              <span className="text-4xl">🎉</span>
              <h3 className="text-xl font-bold text-gray-800 mt-2">Restaurant Added Successfully!</h3>
              <p className="text-xs text-gray-500 mt-1">
                Share these login details with the restaurant owner / manager.
              </p>
            </div>

            <div className="mt-5 bg-slate-50 border rounded-xl p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Restaurant:</span>
                <span className="font-semibold text-gray-800">{createdAdmin.restaurantName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Admin Name:</span>
                <span className="font-semibold text-gray-800">{createdAdmin.adminName || "N/A"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Admin Phone:</span>
                <span className="font-semibold text-gray-800">{createdAdmin.adminPhone || "N/A"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">User ID (Email):</span>
                <span className="font-mono font-bold text-blue-600">{createdAdmin.adminEmail}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Password:</span>
                <span className="font-mono font-bold text-slate-800">{createdAdmin.adminPassword}</span>
              </div>
            </div>

            <div className="mt-5 space-y-2">
              <button
                type="button"
                onClick={handleCopyCredentials}
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition"
              >
                {copied ? "✅ Copied to Clipboard!" : "📋 Copy Login Details"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setCreatedAdmin(null);
                  if (onRestaurantAdded) onRestaurantAdded();
                }}
                className="w-full py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-lg text-sm transition"
              >
                Done & View Restaurants
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= FORM CARD ================= */}
      <div className="bg-white shadow-md rounded-xl p-8 border border-gray-100">
        <div className="border-b pb-4 mb-6">
          <h2 className="text-2xl font-bold text-gray-800">Add New Restaurant</h2>
          <p className="text-sm text-gray-500 mt-1">Register restaurant and generate Admin account</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Restaurant Basic Info */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Restaurant Name *</label>
            <input
              type="text"
              name="name"
              value={restaurant.name}
              onChange={handleChange}
              placeholder="e.g. Hotel Spice Garden"
              className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-blue-500 outline-none"
              required
            />
          </div>

          {/* Restaurant Photo Upload from Device */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Restaurant Photo (Device मधून निवडा)
            </label>

            {!restaurant.image ? (
              <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-300 hover:border-blue-500 rounded-xl p-6 cursor-pointer bg-gray-50 hover:bg-blue-50/40 transition">
                <span className="text-3xl mb-1">📁</span>
                <span className="text-sm font-medium text-gray-700">Click to choose photo from your device</span>
                <span className="text-xs text-gray-400 mt-1">PNG, JPG, JPEG</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageFileChange}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="flex items-center gap-4 p-3 bg-gray-50 rounded-xl border border-gray-200">
                <img
                  src={restaurant.image}
                  alt="Restaurant Preview"
                  className="w-28 h-20 object-cover rounded-lg border shadow-sm"
                />
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-800">Photo Selected ✅</p>
                  <p className="text-xs text-gray-500">Ready to save with restaurant profile</p>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveImage}
                  className="px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg border border-red-200 transition"
                >
                  Change Photo
                </button>
              </div>
            )}
          </div>

          {/* Restaurant Official Email & Phone */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Restaurant Official Email *</label>
              <input
                type="email"
                name="email"
                value={restaurant.email}
                onChange={handleChange}
                placeholder="contact@spicegarden.com"
                className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-blue-500 outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Restaurant Phone (10 Digits) *
              </label>
              <input
                type="tel"
                maxLength={10}
                name="phone"
                value={restaurant.phone}
                onChange={(e) =>
                  setRestaurant({
                    ...restaurant,
                    phone: e.target.value.replace(/\D/g, "").slice(0, 10),
                  })
                }
                placeholder="10 अंकी मोबाईल नंबर (उदा. 9876543210)"
                className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-blue-500 outline-none"
                required
              />
            </div>
          </div>

          {/* City, State, Pincode */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">City *</label>
              <input
                type="text"
                name="city"
                value={restaurant.city}
                onChange={handleChange}
                placeholder="e.g. Pune"
                className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-blue-500 outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">State</label>
              <input
                type="text"
                name="state"
                value={restaurant.state}
                onChange={handleChange}
                placeholder="e.g. Maharashtra"
                className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Pincode</label>
              <input
                type="text"
                name="pincode"
                value={restaurant.pincode}
                onChange={handleChange}
                placeholder="e.g. 411038"
                className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>

          {/* Full Address */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Full Address *</label>
            <textarea
              name="address"
              value={restaurant.address}
              onChange={handleChange}
              rows="3"
              placeholder="Street, Landmark, Area"
              className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-blue-500 outline-none"
              required
            ></textarea>
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Description / Specialty</label>
            <textarea
              name="description"
              value={restaurant.description}
              onChange={handleChange}
              rows="2"
              placeholder="e.g. Pure Veg, Rooftop, Family Restaurant"
              className="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-blue-500 outline-none"
            ></textarea>
          </div>

          {/* ================= 🔐 RESTAURANT ADMIN LOGIN DETAILS (NAME, EMAIL, PHONE, PASSWORD) ================= */}
          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <span className="text-xl">🔐</span>
              <div>
                <h3 className="text-base font-bold text-gray-800">Restaurant Admin Login Form</h3>
                <p className="text-xs text-gray-500">हॉटेल मालक / मॅनेजरच्या लॉगिन खात्याची माहिती (Name, Email, Phone)</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
              {/* Admin Name */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Admin Name *</label>
                <input
                  type="text"
                  name="adminName"
                  value={restaurant.adminName}
                  onChange={handleChange}
                  placeholder="e.g. Sachin Patil"
                  className="w-full border border-gray-300 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  required
                />
              </div>

              {/* Admin Email */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Admin Email (User ID) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  name="adminEmail"
                  value={restaurant.adminEmail}
                  onChange={handleChange}
                  placeholder="admin@spicegarden.com"
                  className="w-full border border-gray-300 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  required
                />
              </div>

              {/* Admin Phone */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Admin Phone (10 Digits) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="tel"
                  maxLength={10}
                  name="adminPhone"
                  value={restaurant.adminPhone}
                  onChange={(e) =>
                    setRestaurant({
                      ...restaurant,
                      adminPhone: e.target.value.replace(/\D/g, "").slice(0, 10),
                    })
                  }
                  placeholder="10 अंकी मोबाईल नंबर (उदा. 9876543210)"
                  className="w-full border border-gray-300 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  required
                />
              </div>

              {/* Password */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Password *</label>
                <input
                  type="text"
                  name="adminPassword"
                  value={restaurant.adminPassword}
                  onChange={handleChange}
                  placeholder="e.g. Resto@1234"
                  className="w-full border border-gray-300 bg-white rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  required
                />
              </div>
            </div>
          </div>

          {/* Buttons */}
          <div className="flex gap-4 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 font-semibold transition duration-200 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                  <span>Saving...</span>
                </>
              ) : (
                "Add Restaurant & Create Account"
              )}
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="w-full bg-gray-500 text-white py-3 rounded-lg hover:bg-gray-600 font-medium transition duration-200"
            >
              Reset
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default AddRestaurant;
