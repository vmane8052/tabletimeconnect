import React from "react";

export default function SeatingConflictModal({ isOpen, modalData, onClose }) {
  if (!isOpen || !modalData) return null;

  const isBlocked = modalData.type === "OCCUPIED_BLOCK";

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100">
        <div className="flex items-start gap-4">
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 text-2xl ${
              isBlocked ? "bg-rose-100 text-rose-600" : "bg-amber-100 text-amber-600"
            }`}
          >
            {isBlocked ? "⚠️" : "⏱️"}
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-base font-bold text-gray-900 leading-snug">
              {modalData.title}
            </h3>
            <p className="mt-2 text-xs text-gray-600 leading-relaxed whitespace-pre-line">
              {modalData.message}
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          {isBlocked ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-4 bg-gray-900 hover:bg-black text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-xs"
            >
              समजले (OK)
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="py-2.5 px-4 bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 text-xs font-semibold rounded-xl transition cursor-pointer"
              >
                रद्द करा (Cancel)
              </button>
              <button
                type="button"
                onClick={() => {
                  if (modalData.onConfirm) modalData.onConfirm();
                  onClose();
                }}
                className="py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer flex items-center gap-1.5"
              >
                <span>होय, बसवा (Yes, Seat)</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
