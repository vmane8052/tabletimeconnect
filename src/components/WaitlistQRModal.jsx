import React, { useState } from "react";

export default function WaitlistQRModal({ isOpen, onClose, restaurantId, restaurantName }) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const origin = window.location.origin || "https://tablez.in";
  const waitlistUrl = `${origin}/waitlist/${restaurantId || "9"}`;
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=350x350&data=${encodeURIComponent(
    waitlistUrl
  )}&color=0f172a&bgcolor=ffffff&margin=1`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(waitlistUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback
      const input = document.createElement("input");
      input.value = waitlistUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handlePrint = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      alert("कृपया पॉप-अप ब्लॉकर तपासा.");
      return;
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${restaurantName || "Restaurant"} - Waitlist QR Standee</title>
          <style>
            @page { size: A4 portrait; margin: 15mm; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              min-height: 90vh;
              margin: 0;
              color: #0f172a;
              text-align: center;
            }
            .standee-card {
              border: 3px solid #1e40af;
              border-radius: 24px;
              padding: 40px 30px;
              max-width: 450px;
              width: 100%;
              box-sizing: border-box;
              box-shadow: 0 10px 25px rgba(0,0,0,0.08);
            }
            .brand-pill {
              display: inline-block;
              background: #eff6ff;
              color: #1d4ed8;
              font-size: 13px;
              font-weight: 700;
              letter-spacing: 1px;
              text-transform: uppercase;
              padding: 6px 16px;
              border-radius: 50px;
              margin-bottom: 12px;
            }
            .resto-name {
              font-size: 28px;
              font-weight: 900;
              color: #0f172a;
              margin: 0 0 6px 0;
            }
            .sub-title {
              font-size: 14px;
              color: #475569;
              margin: 0 0 24px 0;
            }
            .qr-wrapper {
              background: white;
              padding: 16px;
              border-radius: 20px;
              display: inline-block;
              box-shadow: 0 4px 12px rgba(0,0,0,0.1);
              border: 1px solid #e2e8f0;
              margin-bottom: 20px;
            }
            .qr-wrapper img {
              width: 240px;
              height: 240px;
              display: block;
            }
            .instructions {
              text-align: left;
              background: #f8fafc;
              border-radius: 14px;
              padding: 16px;
              margin: 16px 0;
              font-size: 12px;
              color: #334155;
              line-height: 1.6;
            }
            .instructions strong {
              color: #1e293b;
            }
            .url-display {
              font-size: 11px;
              color: #64748b;
              word-break: break-all;
              margin-top: 10px;
            }
            .footer-tag {
              margin-top: 20px;
              font-size: 11px;
              color: #94a3b8;
            }
          </style>
        </head>
        <body>
          <div class="standee-card">
            <div class="brand-pill">TableTime Connect • Smart Waitlist</div>
            <h1 class="resto-name">🍽️ ${restaurantName || "Our Restaurant"}</h1>
            <p class="sub-title">प्रवेशद्वारावर रांगेत थांबण्याची गरज नाही!</p>

            <div class="qr-wrapper">
              <img src="${qrImageUrl}" alt="Waitlist QR Code" />
            </div>

            <h2 style="font-size: 18px; font-weight: 800; color: #1e3a8a; margin: 0 0 10px 0;">
              📲 QR स्कॅन करून रांगेत नाव नोंदवा
            </h2>

            <div class="instructions">
              <div><strong>१. मोबाईल कॅमेरा उघडा:</strong> वरील QR कोड स्कॅन करा.</div>
              <div><strong>२. माहिती भरा:</strong> आपले नाव, मोबाईल आणि व्यक्ती संख्या टाका.</div>
              <div><strong>३. डिजिटल टोकन मिळवा:</strong> जागेवर बसून किंवा फिरून मोबाईलवर लाईव्ह स्टेटस पाहा. टेबल तयार झाल्यावर मेसेज/कॉल येईल!</div>
            </div>

            <div class="url-display">${waitlistUrl}</div>
            <div class="footer-tag">Powered by TableTime Connect</div>
          </div>
          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-100 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-700 to-indigo-800 text-white p-6 relative">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-sm font-bold transition cursor-pointer"
          >
            ✕
          </button>
          <div className="text-[11px] font-bold uppercase tracking-wider text-blue-200 mb-1">
            रेस्टॉरंट QR कोड जनरेटर
          </div>
          <h2 className="text-xl font-black flex items-center gap-2">
            <span>📱</span>
            <span>{restaurantName || "Restaurant"}</span>
          </h2>
          <p className="text-xs text-blue-100 mt-0.5">
            ग्राहकांसाठी डिजिटल वेटलिस्ट QR कोड (ID #{restaurantId})
          </p>
        </div>

        {/* Content Body */}
        <div className="p-6 flex flex-col items-center">
          {/* Printable Standee Preview Box */}
          <div className="bg-slate-50 border-2 border-slate-200/80 rounded-2xl p-4 flex flex-col items-center w-full shadow-inner">
            <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-full uppercase tracking-wider border border-blue-200 mb-2">
              Scan To Join Waitlist
            </span>

            {/* QR Image */}
            <div className="bg-white p-3 rounded-2xl shadow-sm border border-slate-200 my-1">
              <img
                src={qrImageUrl}
                alt="Restaurant QR Code"
                className="w-48 h-48 object-contain rounded-lg"
              />
            </div>

            <p className="text-xs font-bold text-slate-800 mt-2 text-center">
              📲 ग्राहक हा QR स्कॅन करून थेट रांगेत नाव नोंदवतील
            </p>
            <p className="text-[11px] text-slate-500 text-center mt-0.5">
              त्यांना त्यांच्या मोबाईलवर लाईव्ह डिजिटल टोकन (उदा. W-01) आणि प्रतीक्षा वेळ दिसेल.
            </p>
          </div>

          {/* Direct Link Box */}
          <div className="w-full mt-4">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              थेट वेब लिंक / Direct URL:
            </label>
            <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-xl p-1.5 pl-3">
              <input
                type="text"
                readOnly
                value={waitlistUrl}
                className="bg-transparent text-xs text-slate-700 w-full outline-none font-mono truncate"
              />
              <button
                type="button"
                onClick={handleCopyLink}
                className={`text-xs px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  copied
                    ? "bg-emerald-600 text-white"
                    : "bg-blue-600 hover:bg-blue-700 text-white shadow-xs"
                }`}
              >
                {copied ? "✓ कॉपी झाली!" : "📋 कॉपी"}
              </button>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-3 w-full mt-5">
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-sm cursor-pointer"
            >
              <span>🖨️</span>
              <span>QR स्टँडी प्रिंट करा</span>
            </button>

            <a
              href={waitlistUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 py-2.5 px-4 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold transition cursor-pointer text-center"
            >
              <span>🔗</span>
              <span>पेज उघडून पहा</span>
            </a>
          </div>

          {/* Footer note */}
          <p className="text-[11px] text-slate-400 mt-4 text-center">
            💡 ही प्रिंट काढून तुमच्या रेस्टॉरंटच्या रिसेप्शन काउंटर किंवा प्रवेशद्वारावर स्टँडी म्हणून लावा.
          </p>
        </div>
      </div>
    </div>
  );
}
