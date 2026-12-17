import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams, useParams } from "react-router-dom";
import {
  joinWaitlist,
  getWaitlistLiveStatus,
  getWaitlistByRestaurant,
  updateWaitlistStatus,
  getAllRestaurants,
} from "../service/Api";

export default function CustomerWaitlist() {
  const [searchParams] = useSearchParams();
  const { restoId } = useParams();

  // 1. Determine Restaurant ID (from URL param /:restoId, query ?resto_id=9 or default 9)
  const queryRestoId = searchParams.get("resto_id") || searchParams.get("restaurant_id");
  const queryWaitlistId = searchParams.get("id");

  const targetRestaurantId = useMemo(() => {
    return restoId || queryRestoId || "9";
  }, [restoId, queryRestoId]);

  // Restaurant details
  const [restaurantName, setRestaurantName] = useState("Vikas Resto");
  const [activeQueueCount, setActiveQueueCount] = useState(0);
  const [estWaitMinutes, setEstWaitMinutes] = useState(15);

  // Form State
  const [guestName, setGuestName] = useState("");
  const [phone, setPhone] = useState("");
  const [partySize, setPartySize] = useState(2);
  const [preferredSection, setPreferredSection] = useState("ANY");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  // Live Token Tracking State
  const [activeToken, setActiveToken] = useState(() => {
    try {
      const saved = localStorage.getItem(`ttc_active_waitlist_${targetRestaurantId}`);
      if (saved) return JSON.parse(saved);
      // Fallback: check generic storage
      const genSaved = localStorage.getItem("ttc_active_waitlist");
      return genSaved ? JSON.parse(genSaved) : null;
    } catch {
      return null;
    }
  });

  const [liveStatusData, setLiveStatusData] = useState(null);
  const [fetchingLive, setFetchingLive] = useState(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState(null);

  // Load restaurant info & initial queue count
  useEffect(() => {
    let isMounted = true;

    // Fetch restaurant name
    getAllRestaurants()
      .then((res) => {
        if (!isMounted) return;
        const list = res?.data || res || [];
        if (Array.isArray(list)) {
          const matched = list.find((r) => String(r.id) === String(targetRestaurantId));
          if (matched?.name) {
            setRestaurantName(matched.name);
          }
        }
      })
      .catch(() => {});

    // Fetch current waiting queue length
    getWaitlistByRestaurant(targetRestaurantId)
      .then((res) => {
        if (!isMounted) return;
        const data = res?.data || res || {};
        const count = data?.summary?.waiting ?? (data?.active_queue ? data.active_queue.length : 0);
        setActiveQueueCount(count);
        setEstWaitMinutes(Math.max(10, (count + 1) * 12));
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [targetRestaurantId]);

  // If URL has direct id query (?id=123), set that as active token ID
  useEffect(() => {
    if (queryWaitlistId && (!activeToken || String(activeToken.id) !== String(queryWaitlistId))) {
      setActiveToken({ id: Number(queryWaitlistId), restaurant_id: targetRestaurantId });
    }
  }, [queryWaitlistId, targetRestaurantId, activeToken]);

  // Fetch Live Status for Active Token
  const fetchStatus = useCallback(async () => {
    if (!activeToken?.id && !activeToken?.waitlist_id) return;
    const tokenRecordId = activeToken.id || activeToken.waitlist_id;

    try {
      setFetchingLive(true);
      const res = await getWaitlistLiveStatus({ id: tokenRecordId });
      const resData = res?.data || res;
      if (resData?.status === "success" && resData?.data) {
        setLiveStatusData(resData);
        setLastRefreshedAt(new Date().toLocaleTimeString());

        // Update stored token with latest details
        const updated = {
          ...activeToken,
          ...resData.data,
          ahead_count: resData.ahead_count,
          queue_position: resData.queue_position,
          estimated_wait_minutes: resData.estimated_wait_minutes,
        };
        localStorage.setItem(`ttc_active_waitlist_${targetRestaurantId}`, JSON.stringify(updated));
        localStorage.setItem("ttc_active_waitlist", JSON.stringify(updated));
      }
    } catch (err) {
      // If not found or error, keep existing state
    } finally {
      setFetchingLive(false);
    }
  }, [activeToken, targetRestaurantId]);

  // Initial fetch and auto-polling every 12 seconds when waiting
  useEffect(() => {
    if (activeToken) {
      fetchStatus();
      const interval = setInterval(() => {
        fetchStatus();
      }, 12000);
      return () => clearInterval(interval);
    }
  }, [activeToken, fetchStatus]);

  // Handle Form Submission (Customer joins waitlist)
  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!guestName.trim()) {
      setFormError("कृपया आपले नाव प्रविष्ट करा (Please enter your name).");
      return;
    }

    const cleanPhone = phone.trim().replace(/\D/g, "");
    if (!cleanPhone || cleanPhone.length < 10) {
      setFormError("कृपया वैध १० अंकी मोबाईल नंबर टाका (Please enter valid 10-digit mobile number).");
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        restaurant_id: Number(targetRestaurantId),
        guest_name: guestName.trim(),
        phone: cleanPhone,
        party_size: Number(partySize),
        preferred_section: preferredSection,
        notes: notes.trim() || null,
      };

      const res = await joinWaitlist(payload);
      const resData = res?.data || res;

      if (resData?.status === "success" || resData?.status === "already_joined") {
        const savedToken = {
          id: resData.waitlist_id || resData?.data?.id,
          token_number: resData.token_number,
          guest_name: guestName.trim(),
          phone: cleanPhone,
          party_size: Number(partySize),
          restaurant_id: targetRestaurantId,
          ahead_count: resData.ahead_count ?? 0,
          queue_position: resData.queue_position ?? 1,
          estimated_wait_minutes: resData.estimated_wait_minutes ?? 15,
          status: "WAITING",
        };

        localStorage.setItem(`ttc_active_waitlist_${targetRestaurantId}`, JSON.stringify(savedToken));
        localStorage.setItem("ttc_active_waitlist", JSON.stringify(savedToken));
        setActiveToken(savedToken);
        setLiveStatusData({
          data: savedToken,
          ahead_count: savedToken.ahead_count,
          queue_position: savedToken.queue_position,
          estimated_wait_minutes: savedToken.estimated_wait_minutes,
        });
      } else {
        setFormError(resData?.message || "नोंदणी करताना त्रुटी आली. कृपया पुन्हा प्रयत्न करा.");
      }
    } catch (err) {
      setFormError(err?.response?.data?.message || err?.message || "सर्व्हरशी संपर्क होऊ शकला नाही.");
    } finally {
      setSubmitting(false);
    }
  };

  // Leave / Cancel Waitlist
  const handleCancelWaitlist = async () => {
    if (!window.confirm("तुम्हाला खात्री आहे का की तुम्हाला वेटिंग लिस्टमधून नाव रद्द करायचे आहे?")) {
      return;
    }

    const tokenRecordId = activeToken?.id || activeToken?.waitlist_id;
    if (tokenRecordId) {
      try {
        await updateWaitlistStatus({
          waitlist_id: tokenRecordId,
          status: "CANCELLED",
        });
      } catch {}
    }

    localStorage.removeItem(`ttc_active_waitlist_${targetRestaurantId}`);
    localStorage.removeItem("ttc_active_waitlist");
    setActiveToken(null);
    setLiveStatusData(null);
  };

  // Reset to join again after completed/cancelled
  const handleStartNewToken = () => {
    localStorage.removeItem(`ttc_active_waitlist_${targetRestaurantId}`);
    localStorage.removeItem("ttc_active_waitlist");
    setActiveToken(null);
    setLiveStatusData(null);
    setGuestName("");
    setPhone("");
    setNotes("");
  };

  const currentStatus = liveStatusData?.data?.status || activeToken?.status || "WAITING";
  const displayTokenNum = liveStatusData?.data?.token_number || activeToken?.token_number || "W-01";
  const displayAheadCount = liveStatusData?.ahead_count ?? activeToken?.ahead_count ?? 0;
  const displayEstWait = liveStatusData?.estimated_wait_minutes ?? activeToken?.estimated_wait_minutes ?? 15;
  const assignedTable = liveStatusData?.data?.assigned_table_number || null;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-start p-3 sm:p-6 font-sans antialiased text-slate-800">
      {/* Container - Mobile App Card Sized */}
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl overflow-hidden border border-slate-100 flex flex-col">
        {/* Top Header Banner */}
        <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 text-white p-6 relative">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs uppercase tracking-widest font-bold bg-white/20 px-2.5 py-0.5 rounded-full backdrop-blur-sm">
              डिजिटल वेटलिस्ट • Live
            </span>
            <span className="text-xs text-blue-200">ID #{targetRestaurantId}</span>
          </div>

          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2">
            <span>🍽️</span>
            <span>{restaurantName}</span>
          </h1>
          <p className="text-xs text-blue-100 mt-1">
            TableTime Connect • स्मार्ट रांग व्यवस्थापन प्रणाली
          </p>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* VIEW 1: ACTIVE LIVE TOKEN STATUS (Customer already joined) */}
        {/* ------------------------------------------------------------- */}
        {activeToken ? (
          <div className="p-6 flex flex-col gap-5">
            {/* Live Status Badge */}
            {currentStatus === "WAITING" && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-amber-500 text-white flex items-center justify-center font-bold text-lg animate-pulse">
                    ⏳
                  </div>
                  <div>
                    <h3 className="font-bold text-amber-900 text-sm">प्रतीक्षेत आहात (Waiting)</h3>
                    <p className="text-xs text-amber-700">कृपया रेस्टॉरंटजवळ उपस्थित राहा</p>
                  </div>
                </div>
                <button
                  onClick={fetchStatus}
                  disabled={fetchingLive}
                  className="text-xs text-amber-800 bg-amber-200/80 hover:bg-amber-300 px-2.5 py-1.5 rounded-lg font-medium transition"
                  title="स्थिती रिफ्रेश करा"
                >
                  {fetchingLive ? "..." : "🔄 रिफ्रेश"}
                </button>
              </div>
            )}

            {currentStatus === "NOTIFIED" && (
              <div className="bg-emerald-50 border-2 border-emerald-500 rounded-2xl p-5 text-center animate-bounce">
                <div className="text-3xl mb-1">🔔</div>
                <h3 className="font-extrabold text-emerald-900 text-lg">तुमचे टेबल तयार आहे!</h3>
                <p className="text-xs font-medium text-emerald-800 mt-1">
                  कृपया ताबडतोब रिसेप्शन / होस्ट डेस्कवर संपर्क साधा.
                </p>
              </div>
            )}

            {currentStatus === "SEATED" && (
              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-5 text-center">
                <div className="text-3xl mb-1">🎉</div>
                <h3 className="font-extrabold text-blue-900 text-lg">
                  टेबलवर स्वागत आहे! {assignedTable ? `(टेबल: ${assignedTable})` : ""}
                </h3>
                <p className="text-xs text-blue-700 mt-1">आपल्या जेवणाचा आनंद घ्या!</p>
              </div>
            )}

            {(currentStatus === "CANCELLED" || currentStatus === "NO_SHOW") && (
              <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-center">
                <div className="text-2xl mb-1">❌</div>
                <h3 className="font-bold text-red-900 text-sm">
                  {currentStatus === "CANCELLED" ? "नोंदणी रद्द केली आहे" : "उपस्थित न राहिल्यामुळे रद्द"}
                </h3>
              </div>
            )}

            {/* Token Card */}
            <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-lg flex flex-col items-center relative overflow-hidden">
              <div className="absolute top-0 right-0 w-28 h-28 bg-blue-500/10 rounded-full blur-2xl"></div>
              <div className="text-xs uppercase tracking-widest text-slate-400 font-semibold mb-1">
                आपला डिजिटल टोकन
              </div>
              <div className="text-5xl font-black text-blue-400 tracking-wider my-2">
                {displayTokenNum}
              </div>

              <div className="w-full border-t border-slate-800 my-3"></div>

              {/* Guest Summary Details */}
              <div className="w-full grid grid-cols-2 gap-2 text-center text-xs">
                <div>
                  <span className="text-slate-400 block">नाव / Name</span>
                  <span className="font-bold text-white text-sm">
                    {liveStatusData?.data?.guest_name || activeToken?.guest_name}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">व्यक्ती / Guests</span>
                  <span className="font-bold text-white text-sm">
                    👥 {liveStatusData?.data?.party_size || activeToken?.party_size} लोक
                  </span>
                </div>
              </div>
            </div>

            {/* Live Queue Position Details (Only if Waiting) */}
            {currentStatus === "WAITING" && (
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-center">
                  <div className="text-xs text-slate-500 mb-1">पुढे असलेले ग्रुप्स</div>
                  <div className="text-2xl font-black text-slate-800">
                    {displayAheadCount} <span className="text-xs font-normal text-slate-500">ग्रुप</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">तुमचा क्रमांक: #{displayAheadCount + 1}</div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-center">
                  <div className="text-xs text-slate-500 mb-1">अंदाजे वेळ</div>
                  <div className="text-2xl font-black text-indigo-600">
                    ~{displayEstWait} <span className="text-xs font-normal text-slate-500">मिनिटे</span>
                  </div>
                  <div className="text-[11px] text-emerald-600 mt-0.5">🟢 लाईव्ह ट्रॅकिंग सुरू</div>
                </div>
              </div>
            )}

            {/* Auto refresh note */}
            <div className="text-center text-[11px] text-slate-400">
              {lastRefreshedAt ? `शेवटचे अपडेट: ${lastRefreshedAt}` : "माहिती दर १२ सेकंदांनी आपोआप अपडेट होते."}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col gap-2 pt-2">
              {currentStatus === "WAITING" && (
                <button
                  type="button"
                  onClick={handleCancelWaitlist}
                  className="w-full py-2.5 px-4 text-xs font-semibold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 rounded-xl transition border border-red-200"
                >
                  वेटिंग लिस्टमधून नाव मागे घ्या (Cancel)
                </button>
              )}

              {(currentStatus === "SEATED" || currentStatus === "CANCELLED" || currentStatus === "NO_SHOW") && (
                <button
                  type="button"
                  onClick={handleStartNewToken}
                  className="w-full py-3 px-4 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow transition"
                >
                  + नवीन टोकन घ्या (Join New Waitlist)
                </button>
              )}
            </div>
          </div>
        ) : (
          /* ------------------------------------------------------------- */
          /* VIEW 2: CUSTOMER JOIN WAITLIST FORM (QR Scan Landing Form)    */
          /* ------------------------------------------------------------- */
          <div className="p-6 flex flex-col gap-5">
            {/* Live Queue Overview Card */}
            <div className="bg-blue-50/70 border border-blue-100 rounded-2xl p-4 flex items-center justify-between">
              <div>
                <span className="text-xs font-medium text-blue-900 block">सध्याची रांग / Current Queue</span>
                <span className="text-xl font-black text-blue-700">
                  {activeQueueCount} <span className="text-xs font-normal text-blue-800">ग्रुप्स प्रतीक्षेत</span>
                </span>
              </div>
              <div className="text-right">
                <span className="text-xs font-medium text-slate-500 block">अंदाजे प्रतीक्षा वेळ</span>
                <span className="text-base font-bold text-indigo-700">~{estWaitMinutes} मिनिटे</span>
              </div>
            </div>

            {formError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs p-3 rounded-xl font-medium">
                ⚠️ {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {/* Full Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  आपले नाव / Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="उदा. राहुल शिंदे (Rahul Shinde)"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
                />
              </div>

              {/* Mobile Phone */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  मोबाईल नंबर / Mobile Phone <span className="text-red-500">*</span>
                </label>
                <div className="flex">
                  <span className="inline-flex items-center px-3 text-xs font-bold text-slate-500 bg-slate-100 border border-r-0 border-slate-200 rounded-l-xl">
                    +91
                  </span>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    placeholder="98XXXXXXXX"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-r-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">टेबल तयार झाल्यावर या नंबरवर कॉल / मेसेज येईल.</p>
              </div>

              {/* Party Size (Number of Guests) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  किती व्यक्ती आहात? / Number of Guests
                </label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5, 6].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setPartySize(num)}
                      className={`flex-1 py-2 rounded-xl text-xs font-bold border transition ${
                        partySize === num
                          ? "bg-blue-600 text-white border-blue-600 shadow"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      const custom = prompt("एकूण व्यक्ती संख्या टाका:", partySize > 6 ? partySize : "7");
                      if (custom && Number(custom) > 0) setPartySize(Number(custom));
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
                      partySize > 6
                        ? "bg-blue-600 text-white border-blue-600 shadow"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {partySize > 6 ? `${partySize}+` : "7+"}
                  </button>
                </div>
              </div>

              {/* Preferred Section */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  पसंतीची जागा / Preferred Area
                </label>
                <select
                  value={preferredSection}
                  onChange={(e) => setPreferredSection(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
                >
                  <option value="ANY">कोणतीही जागा चालेल (First Available)</option>
                  <option value="Main Hall">मेन हॉल (Main Hall)</option>
                  <option value="AC Section">एसी हॉल (AC Section)</option>
                  <option value="Garden">गार्डन (Garden / Open Air)</option>
                  <option value="Rooftop">रूफटॉप (Rooftop)</option>
                </select>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  काही विशेष सूचना? / Special Request (पर्यायी)
                </label>
                <input
                  type="text"
                  placeholder="उदा. लहान बाळासाठी हाय चेअर, शांत जागा इ."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
                />
              </div>

              {/* Submit CTA */}
              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 py-3.5 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-extrabold text-sm rounded-xl shadow-lg shadow-blue-500/25 transition disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <span>नोंदणी होत आहे...</span>
                ) : (
                  <>
                    <span>रांगेत नाव नोंदवा / Join Waitlist</span>
                    <span>🎟️</span>
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-100 p-3 text-center text-[11px] text-slate-400">
          Powered by <strong className="text-slate-600">TableTime Connect</strong>
        </div>
      </div>
    </div>
  );
}
