import React, { useState, useEffect, useRef } from 'react';
import { 
  Pill, UploadCloud, Clock, CheckCircle2, FileText, Sparkles, 
  Sun, Moon, Utensils, Bell, BellOff, Calendar, Volume2, 
  Image as ImageIcon, AlertCircle, RefreshCw
} from 'lucide-react';
import { api } from '../api/client';
import { completeNextTaskByTag, syncScannedMedicationsToChecklist } from '../utils/checklist';

export default function PrescriptionScanner({ user, highContrast }) {
  const [prescriptions, setPrescriptions] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Daily Pillbox state
  const [pillsTaken, setPillsTaken] = useState({});
  const [reminders, setReminders] = useState({});

  const fileInputRef = useRef(null);

  useEffect(() => {
    if (user) {
      loadPrescriptions();
    }
  }, [user]);

  const loadPrescriptions = async () => {
    try {
      const data = await api.getUserPrescriptions(user ? user.user_id : 1);
      setPrescriptions(data);
      if (Array.isArray(data) && data.length > 0 && Array.isArray(data[0].medicines)) {
        const takenMap = {};
        data[0].medicines.forEach((m, idx) => {
          takenMap[`slot-${idx}`] = Boolean(m.taken_today);
        });
        setPillsTaken(takenMap);
      }
    } catch (err) {
      console.error("Error loading prescriptions:", err);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      processFile(file);
    }
  };

  const processFile = (file) => {
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setErrorMsg("Please select a valid image file (PNG, JPG, JPEG, or WEBP). Non-image files are not supported.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg("Image file exceeds 10 MB limit. Please upload a smaller photo.");
      return;
    }
    setSelectedImage(file);
    setErrorMsg('');
    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleScan = async () => {
    if (!imagePreview) {
      setErrorMsg("Please upload a prescription photo first.");
      return;
    }

    setScanning(true);
    setErrorMsg('');
    setScanResult(null);

    try {
      const userId = user ? user.user_id : 1;

      const res = await api.scanPrescription(
        userId, 
        selectedImage ? `Prescription Photo (${selectedImage.name})` : "Uploaded Prescription",
        imagePreview,
        ''
      );

      setScanResult(res);
      setPillsTaken({});
      if (res?.medicines?.length > 0) {
        syncScannedMedicationsToChecklist(res.medicines);
      }
      await loadPrescriptions();
    } catch (err) {
      setErrorMsg(err.message || "Failed to scan prescription. Please try again.");
    } finally {
      setScanning(false);
    }
  };

  const togglePillTaken = (slotKey, med) => {
    setPillsTaken(prev => {
      const nextVal = !prev[slotKey];
      if (nextVal) {
        completeNextTaskByTag('Medication');
      }
      if (med) {
        api.markMedicineTaken({
          user_id: user ? user.user_id : 1,
          medicine_name: med.name || med.medicine_name || 'Medication',
          timing: med.time || med.timing || med.dosage || 'Daily',
          taken: nextVal,
        }).catch(() => {});
      }
      return { ...prev, [slotKey]: nextVal };
    });
  };

  const toggleReminder = (medId, medName) => {
    const newState = !reminders[medId];
    setReminders(prev => ({ ...prev, [medId]: newState }));
    if (newState) {
      alert(`⏰ Reminder alert set for ${medName}!`);
    }
  };

  // Text-to-Speech Accessibility for Elderly users
  const speakSchedule = (medicinesList) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      let text = "Here is your prescription medication schedule. ";
      medicinesList.forEach((med, idx) => {
        text += `Number ${idx + 1}: ${med.name || med.medicine_name}. Take at ${med.time || med.timing}. Instructions: ${med.instructions || med.purpose}. `;
      });
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.85; // Slightly slower, clear voice for seniors
      window.speechSynthesis.speak(utterance);
    }
  };

  // Active medicines display list (from latest scan result, latest DB prescription, or default schedule)
  const latestDbMedicines = prescriptions.length > 0 && Array.isArray(prescriptions[0].medicines) && prescriptions[0].medicines.length > 0
    ? prescriptions[0].medicines
    : null;

  const activeMedicines = scanResult?.medicines || latestDbMedicines || [
    {
      time: "Morning (8:00 AM)",
      name: "Amlovas 5 mg (Amlodipine)",
      instructions: "Take 1 tablet by mouth once daily in the morning after breakfast to control blood pressure.",
      color_theme: "morning"
    },
    {
      time: "Noon (1:30 PM)",
      name: "Metformin 500 mg",
      instructions: "Take 1 tablet by mouth with your afternoon meal to help manage blood sugar levels.",
      color_theme: "noon"
    },
    {
      time: "Bedtime (9:00 PM)",
      name: "Atorva 10 mg (Atorvastatin)",
      instructions: "Take 1 tablet by mouth before sleep to protect your heart and regulate cholesterol.",
      color_theme: "bedtime"
    }
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 animate-fadeIn">
      
      {/* Module Header Banner */}
      <div className={`p-6 sm:p-8 rounded-3xl shadow-xs border ${
        highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-[#FAF8F5] text-[#1A1A1A] border-[#E5DFD5]'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-display font-black mb-1 flex items-center gap-2.5 text-[#0D3B66]">
              <Pill className="w-8 h-8 text-[#D97706]" />
              Medication Scanner &amp; Pillbox
            </h1>
            <p className="text-sm sm:text-base font-semibold text-[#1A1A1A]/80">
              AI Vision translates handwritten doctor prescriptions into simple, color-coded daily pill schedules.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => speakSchedule(activeMedicines)}
              className="py-2.5 px-4 rounded-xl font-bold bg-[#0D3B66] hover:bg-[#0B2F52] text-white flex items-center gap-2 text-xs sm:text-sm shadow transition"
            >
              <Volume2 className="w-4 h-4 text-[#FDE68A]" />
              <span>🔊 Read Aloud</span>
            </button>
          </div>
        </div>
      </div>

      {/* 1. Upload & Vision AI Scanner Card */}
      <div className={`p-6 sm:p-8 rounded-3xl border shadow-sm space-y-5 ${
        highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-white border-slate-200'
      }`}>
        <div className="flex items-center justify-between border-b pb-3 border-slate-100">
          <div className="flex items-center gap-2">
            <UploadCloud className="w-5 h-5 text-[#0D3B66]" />
            <h2 className="text-xl font-display font-black text-[#1A1A1A]">
              Scan Paper Prescription Photo
            </h2>
          </div>
          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
            ✨ Gemini Vision AI Active
          </span>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Upload Dropzone */}
        <div 
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-3xl p-6 sm:p-8 text-center cursor-pointer transition ${
            highContrast
              ? 'border-yellow-400 bg-black text-yellow-300'
              : 'border-[#0D3B66]/30 bg-[#F0F5FA]/40 hover:bg-[#E1EBF5]/50'
          }`}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept="image/*"
            className="hidden"
          />

          {imagePreview ? (
            <div className="space-y-3">
              <img 
                src={imagePreview} 
                alt="Prescription Preview" 
                className="max-h-56 mx-auto rounded-2xl shadow-md border border-slate-200 object-contain bg-white"
              />
              <p className="text-xs font-bold text-slate-600">
                📄 {selectedImage?.name || 'Uploaded Prescription Photo'} • Tap to change
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center border border-[#FDE68A]">
                <FileText className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-black text-[#0D3B66]">
                  Click or Drag &amp; Drop Prescription Image
                </h3>
                <p className="text-xs sm:text-sm font-semibold text-slate-500 mt-0.5">
                  Take a photo of your doctor's handwritten slip (PNG, JPG, JPEG)
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={handleScan}
            disabled={scanning || !imagePreview}
            className={`w-full sm:w-auto py-3.5 px-8 rounded-2xl font-black text-sm sm:text-base shadow-md flex items-center justify-center gap-2 transition ${
              imagePreview
                ? highContrast
                  ? 'bg-yellow-400 text-black hover:bg-yellow-300'
                  : 'bg-[#D97706] hover:bg-[#B45309] text-white'
                : 'bg-slate-300 text-slate-500 cursor-not-allowed'
            }`}
          >
            <Sparkles className="w-5 h-5" />
            <span>{scanning ? 'Reading Prescription with Vision AI...' : '📷 Scan Uploaded Prescription'}</span>
          </button>
        </div>

        {scanning && (
          <div className="text-center py-2 space-y-1 animate-pulse">
            <p className="text-sm font-bold text-[#0D3B66]">
              🔍 Analyzing doctor's handwriting and medical shorthand...
            </p>
            <p className="text-xs text-slate-500">
              Categorizing into Morning, Noon, and Bedtime doses.
            </p>
          </div>
        )}
      </div>

      {/* 2. Generated Daily Pill Schedule (Color Coded & Accessible) */}
      <div className={`p-6 sm:p-8 rounded-3xl border shadow-sm space-y-5 ${
        highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-white border-slate-200'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#D97706]" />
            <h2 className="text-xl sm:text-2xl font-display font-black text-[#1A1A1A]">
              Your Daily Pill Schedule
            </h2>
          </div>
          <span className="text-xs font-bold text-slate-500">
            Tap the large checkboxes below when you take each pill
          </span>
        </div>

        {scanResult && Array.isArray(scanResult.medicines) && scanResult.medicines.length === 0 ? (
          <div className="p-6 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm font-bold text-center">
            Could not confidently read any medicines from that photo. Please re-upload a clearer, well-lit image of your prescription.
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {activeMedicines.map((med, idx) => {
            const isMorning = med.color_theme === 'morning' || (med.time && med.time.toLowerCase().includes('morning'));
            const isNoon = med.color_theme === 'noon' || (med.time && (med.time.toLowerCase().includes('noon') || med.time.toLowerCase().includes('afternoon') || med.time.toLowerCase().includes('lunch')));
            const isBedtime = !isMorning && !isNoon;

            const slotKey = `slot-${idx}`;
            const isTaken = pillsTaken[slotKey];

            // Color themes from the Prescription model:
            // Morning: #E8F5E9 / #4CAF50, Noon: #FFF3E0 / #FF9800, Bedtime: #E3F2FD / #2196F3
            let themeClasses = 'bg-[#E8F5E9] border-[#4CAF50] text-[#14532D]';
            let icon = <Sun className="w-5 h-5 text-[#16A34A]" />;
            let badgeText = '☀️ Morning Routine';

            if (isNoon) {
              themeClasses = 'bg-[#FFF3E0] border-[#FF9800] text-[#9A3412]';
              icon = <Utensils className="w-5 h-5 text-[#D97706]" />;
              badgeText = '🍽️ Afternoon Routine';
            } else if (isBedtime) {
              themeClasses = 'bg-[#E3F2FD] border-[#2196F3] text-[#0C4A6E]';
              icon = <Moon className="w-5 h-5 text-[#0284C7]" />;
              badgeText = '🌙 Bedtime Routine';
            }

            return (
              <div
                key={idx}
                style={{ opacity: isTaken ? 0.5 : 1.0 }}
                className={`p-6 rounded-3xl border-2 transition-all duration-300 flex flex-col justify-between space-y-4 shadow-sm ${
                  highContrast
                    ? 'bg-black border-yellow-400 text-yellow-300'
                    : themeClasses
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-sm flex items-center gap-1.5">
                      {icon} {med.time || 'Daily Dose'}
                    </span>
                    <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-white/80 border border-current shadow-2xs">
                      {badgeText}
                    </span>
                  </div>

                  <div className={`p-4 rounded-2xl border ${
                    highContrast ? 'bg-black border-yellow-400' : 'bg-white/95 border-slate-200 shadow-xs'
                  }`}>
                    <h3 className={`text-xl font-black ${highContrast ? 'text-yellow-300' : 'text-[#0D3B66]'}`}>
                      {med.name || med.medicine_name}
                    </h3>
                    <p className="text-sm font-semibold text-slate-700 mt-1">
                      {med.instructions || med.purpose}
                    </p>
                  </div>
                </div>

                {/* Massive, Senior-Friendly Checkbox */}
                <div className="pt-2">
                  <label 
                    className={`flex items-center gap-3 p-3.5 rounded-2xl cursor-pointer select-none transition border ${
                      isTaken 
                        ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm' 
                        : highContrast
                          ? 'bg-black text-yellow-300 border-yellow-400 hover:bg-yellow-950'
                          : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={!!isTaken}
                      onChange={() => togglePillTaken(slotKey, med)}
                      className="w-7 h-7 rounded-lg text-[#16A34A] focus:ring-2 focus:ring-offset-2 cursor-pointer accent-[#16A34A]"
                    />
                    <span className="font-black text-base">
                      {isTaken ? '✅ Pill Taken' : 'Mark Pill Taken'}
                    </span>
                  </label>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </div>

      {/* 3. Saved Records History from Database */}
      <div className={`p-6 sm:p-8 rounded-3xl border shadow-sm space-y-4 ${
        highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-white border-slate-200'
      }`}>
        <div className="flex items-center justify-between border-b pb-3 border-slate-100">
          <h2 className="text-xl font-display font-black text-[#1A1A1A]">
            Prescription Records in Database ({prescriptions.length})
          </h2>
          <button
            type="button"
            onClick={loadPrescriptions}
            className="text-xs font-bold text-[#0D3B66] hover:underline flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh Records
          </button>
        </div>

        {prescriptions.length === 0 ? (
          <div className="text-center py-6 text-sm text-slate-500">
            No prescriptions saved yet. Upload an image above to record your first schedule!
          </div>
        ) : (
          <div className="space-y-4">
            {prescriptions.map((rx) => (
              <div key={rx.prescription_id} className="p-5 rounded-2xl bg-[#FAF8F5] border border-slate-200 space-y-3">
                <div className="flex justify-between items-center border-b border-slate-200 pb-2">
                  <div>
                    <h3 className="font-black text-sm text-[#0D3B66]">
                      {rx.clinic_or_hospital || 'Medical Clinic'} — {rx.doctor_name || 'Physician'}
                    </h3>
                    <p className="text-[11px] text-slate-500">{rx.notes || 'Prescription scan'}</p>
                  </div>
                  <span className="text-xs font-black px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full">
                    Active Prescription
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {rx.medicines?.map((m) => (
                    <div key={m.medicine_id} className="p-3.5 bg-white rounded-xl border border-slate-200 text-xs space-y-1">
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-[#0D3B66] text-sm">{m.medicine_name}</span>
                        <button
                          type="button"
                          onClick={() => toggleReminder(m.medicine_id, m.medicine_name)}
                          className={`p-1 rounded ${reminders[m.medicine_id] ? 'text-[#D97706]' : 'text-slate-400'}`}
                        >
                          {reminders[m.medicine_id] ? <Bell className="w-4 h-4 fill-[#D97706]" /> : <BellOff className="w-4 h-4" />}
                        </button>
                      </div>
                      <p className="text-slate-600 font-semibold">{m.dosage || m.timing}</p>
                      <p className="text-[#14532D] text-[11px]">{m.purpose}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
}

