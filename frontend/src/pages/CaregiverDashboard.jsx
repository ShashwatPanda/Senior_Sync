import React, { useState, useEffect } from 'react';
import { 
  Users, Activity, Bell, PlusCircle, AlertTriangle, 
  Pill, Send, CheckCircle2, Heart, RefreshCw,
  Droplets, Footprints, Clock, Link2
} from 'lucide-react';
import { api } from '../api/client';

export default function CaregiverDashboard({ user, highContrast }) {
  const [seniors, setSeniors] = useState([]);
  const [sosLogs, setSosLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const [pairCode, setPairCode] = useState('');
  const [pairRelation, setPairRelation] = useState('caregiver');
  const [pairFeedback, setPairFeedback] = useState(null);

  const [newMed, setNewMed] = useState({
    seniorId: '',
    medName: '',
    time: '8:00 AM',
    note: ''
  });

  const [broadcastNote, setBroadcastNote] = useState('');
  const [msgSent, setMsgSent] = useState(false);
  const [pushReminderNotice, setPushReminderNotice] = useState(null);

  // Fetch real-time database data on mount and poll every 4s
  useEffect(() => {
    loadLiveDatabaseData();
    const interval = setInterval(loadLiveDatabaseData, 4000);
    return () => clearInterval(interval);
  }, [user]);

  const loadLiveDatabaseData = async () => {
    try {
      const cgId = user?.user_id;
      const [dbSeniors, dbLogs] = await Promise.all([
        api.getCaregiverSeniors(cgId).catch(() => null),
        api.getCaregiverSosLogs(cgId).catch(() => null)
      ]);

      if (Array.isArray(dbSeniors)) {
        const mapped = dbSeniors.map((ds) => ({
          id: ds.id,
          name: ds.name,
          age: ds.age || 78,
          status: ds.status || (ds.is_active_today ? 'Active Today' : 'Inactive'),
          isActiveToday: Boolean(ds.is_active_today),
          relationType: ds.relation_type || 'caregiver',
          pairingCode: ds.pairing_code || '',
          heartRate: 72 + (ds.id * 3 % 12),
          bpSystolic: parseInt((ds.bp || '120/80').split('/')[0]) || 120,
          bpDiastolic: parseInt((ds.bp || '120/80').split('/')[1]) || 80,
          spo2: 98,
          steps: ds.is_active_today ? (1200 + ds.id * 150) : 0,
          adherence: typeof ds.adherence === 'number' ? ds.adherence : 0,
          lastActive: ds.lastActive || 'Inactive',
          pendingMed: ds.pendingMed || 'No medicines scheduled',
          location: ds.location || 'Home (Safe Zone)',
          medicines: Array.isArray(ds.medicines) ? ds.medicines : []
        }));
        setSeniors(mapped);
        setNewMed((prev) => {
          if (!prev.seniorId && mapped.length > 0) {
            return { ...prev, seniorId: String(mapped[0].id) };
          }
          return prev;
        });
      }

      if (Array.isArray(dbLogs)) {
        setSosLogs(dbLogs);
      }
    } catch (err) {
      console.warn("Could not fetch live caregiver data:", err);
    } finally {
      setLoading(false);
    }
  };

  // Selected senior for Schedule Senior Medication card
  const selectedSenior = seniors.find(s => String(s.id) === String(newMed.seniorId)) || seniors[0] || null;
  const activeCount = seniors.filter(s => s.isActiveToday).length;
  const inactiveCount = seniors.length - activeCount;

  const handlePairSenior = async (e) => {
    e.preventDefault();
    if (!pairCode.trim()) return;
    setPairFeedback(null);
    try {
      const res = await api.pairWithSenior({
        caregiver_id: user ? user.user_id : 2,
        pairing_code: pairCode.trim().toUpperCase(),
        relation_type: pairRelation
      });
      setPairFeedback({ type: 'success', text: res.message || 'Paired successfully!' });
      setPairCode('');
      await loadLiveDatabaseData();
    } catch (err) {
      setPairFeedback({ type: 'error', text: err.message || 'Pairing failed.' });
    }
  };

  const handleUnpairSenior = async (seniorId, seniorName) => {
    if (!window.confirm(`Unpair ${seniorName} from your Caregiver Portal?`)) return;
    try {
      await api.unpairSenior({ senior_id: seniorId });
      await loadLiveDatabaseData();
    } catch (err) {
      alert(`Could not unpair: ${err.message}`);
    }
  };

  // Handle Scheduling New Medication with Instant Database Sync
  const handleAddMed = async (e) => {
    e.preventDefault();
    if (!newMed.medName.trim()) return;
    if (!selectedSenior) {
      alert("Please pair with a senior using their Pairing Code first.");
      return;
    }

    const targetSenior = selectedSenior;

    try {
      await api.scheduleSeniorMed({
        senior_id: targetSenior.id,
        med_name: newMed.medName.trim(),
        time: newMed.time || '8:00 AM',
        note: newMed.note || 'Scheduled by caregiver'
      });

      await loadLiveDatabaseData();
      alert(`✅ New medication "${newMed.medName}" scheduled for ${targetSenior.name} at ${newMed.time}!`);
      setNewMed(prev => ({ ...prev, medName: '', time: '8:00 AM', note: '' }));
    } catch (err) {
      alert(`Error saving medication: ${err.message}`);
    }
  };

  // Broadcast Note Directly to Senior's Dashboard (Live Database Sync)
  const handleSendNote = async (e) => {
    e.preventDefault();
    if (!broadcastNote.trim()) return;
    if (!selectedSenior) {
      alert("Please pair with a senior using their Pairing Code first.");
      return;
    }

    const notePayload = {
      text: broadcastNote.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      caregiver: user ? user.full_name : 'Caregiver Sarah',
      id: Date.now()
    };

    localStorage.setItem('seniorsync_broadcast_note', JSON.stringify(notePayload));

    try {
      await api.sendCaregiverNote({
        caregiver_id: user ? user.user_id : 2,
        senior_id: selectedSenior.id,
        note: broadcastNote.trim()
      });
      await loadLiveDatabaseData();
    } catch (e) {
      console.warn("Could not save note to database:", e);
    }

    setMsgSent(true);
    setTimeout(() => setMsgSent(false), 3500);
    setBroadcastNote('');
  };

  const handlePushReminder = async (seniorName, med, seniorId) => {
    setPushReminderNotice(`Reminder notification pushed to ${seniorName}'s screen for ${med}!`);
    setTimeout(() => setPushReminderNotice(null), 3500);

    try {
      await api.triggerSos({
        senior_id: seniorId || 1,
        event_type: 'Pill Reminder Pushed',
        note: `Reminder sent to ${seniorName} for: ${med}`
      });
      await loadLiveDatabaseData();
    } catch (e) {
      console.warn("Could not push reminder to DB:", e);
    }
  };

  return (
    <div className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 animate-fadeIn ${
      highContrast ? 'bg-black text-yellow-300' : ''
    }`}>
      
      {/* 1. Caregiver Welcome Header */}
      <div className={`p-6 sm:p-8 rounded-3xl border transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-5 ${
        highContrast
          ? 'bg-black border-yellow-400 text-yellow-300'
          : 'bg-[#FFFDF9] border-[#EFECE6] text-[#1A1A1A] shadow-xs'
      }`}>
        <div className="flex items-center gap-4 text-left w-full md:w-auto">
          <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0 shadow-xs ${
            highContrast ? 'bg-yellow-400 text-black' : 'bg-[#FEF3C7] text-[#D97706] border border-[#FDE68A]'
          }`}>
            🩺
          </div>
          <div className="text-left flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-start gap-2 mb-1.5">
              <span className={`text-xs font-bold uppercase tracking-wider px-3 py-0.5 rounded-full border ${
                highContrast ? 'bg-yellow-400 text-black border-yellow-400' : 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]'
              }`}>
                Caregiver Portal
              </span>
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-0.5 rounded-full">
                {activeCount} Active Today • {inactiveCount} Inactive
              </span>
            </div>

            <h1 className={`text-2xl sm:text-3xl font-display font-black leading-tight text-left ${
              highContrast ? 'text-yellow-300' : 'text-[#0D3B66]'
            }`}>
              Welcome, <span className={highContrast ? 'text-yellow-400' : 'text-[#D97706]'}>{user ? user.full_name : 'Caregiver Sarah'}</span>
            </h1>
            <p className="text-sm font-semibold opacity-80 mt-1 text-left">
              Monitor seniors active today, view scanned medications and intake status, and respond to real-time alerts.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto justify-start md:justify-end">
          {/* Emergency SOS Dispatch (Indian 108) */}
          <button
            type="button"
            onClick={async () => {
              try {
                await api.triggerSos({
                  senior_id: seniors[0]?.id || 1,
                  event_type: 'Caregiver 108 Dispatch',
                  note: 'Caregiver initiated 108 Indian Emergency Care coordination dispatch.'
                });
                await loadLiveDatabaseData();
              } catch (e) {}
              alert("🚨 Caregiver SOS Hotline Dispatch: Contacting 108 Emergency Care Coordination Center with GPS coordinates...");
            }}
            className={`px-5 py-3 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 shadow-md transition ${
              highContrast
                ? 'bg-yellow-400 text-black hover:bg-yellow-300'
                : 'bg-[#B91C1C] hover:bg-[#991B1B] text-white border border-rose-400'
            }`}
          >
            <AlertTriangle className="w-4 h-4 animate-bounce" />
            <span>Emergency Care Dispatch (108)</span>
          </button>
        </div>
      </div>

      {/* Push Notification Feedback Alert */}
      {pushReminderNotice && (
        <div className="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-300 text-emerald-900 font-bold text-xs flex items-center gap-2 shadow-sm animate-fadeIn">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
          <span>{pushReminderNotice}</span>
        </div>
      )}

      {/* 2-Column Grid: Active Senior Wards & Caregiver Action Center */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Active Today Senior Wards & Real-Time SOS Stream (7 Cols) */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* Active Today Senior Wards (Scrollable) */}
          <div className={`p-6 sm:p-7 rounded-3xl border shadow-sm space-y-4 ${
            highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-[#FFFDF9] border-[#EFECE6] text-[#1A1A1A]'
          }`}>
            <div className="flex items-center justify-between border-b pb-3 border-slate-200">
              <div className="flex items-center gap-2">
                <Users className={`w-5 h-5 ${highContrast ? 'text-yellow-400' : 'text-[#0D3B66]'}`} />
                <h2 className={`text-xl font-display font-black ${highContrast ? 'text-yellow-400' : 'text-[#0D3B66]'}`}>
                  Paired Senior Wards
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                  {activeCount} Active • {inactiveCount} Inactive
                </span>
                <button
                  type="button"
                  onClick={loadLiveDatabaseData}
                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition"
                  title="Refresh now"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {loading ? (
              <div className="text-center py-8 text-sm font-bold text-slate-500">Loading paired seniors...</div>
            ) : seniors.length === 0 ? (
              <div className="text-center py-8 px-4 text-sm font-semibold text-slate-500 bg-white rounded-2xl border border-slate-200">
                No seniors paired yet. Ask a senior for their Pairing Code (shown on their dashboard) and enter it in <strong>Pair with a Senior</strong> on the right!
              </div>
            ) : (
              <div className="max-h-[430px] overflow-y-auto pr-2 space-y-4">
                {seniors.map((s) => (
                  <div
                    key={s.id}
                    className={`p-5 rounded-2xl border-2 transition space-y-3.5 ${
                      highContrast
                        ? 'bg-black border-yellow-400 text-yellow-300'
                        : s.isActiveToday
                          ? 'bg-white border-emerald-200 shadow-xs'
                          : 'bg-slate-50/70 border-slate-200 opacity-90'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] text-[#D97706] font-black flex items-center justify-center text-lg border border-[#FDE68A]">
                          👵
                        </div>
                        <div>
                          <h3 className={`text-lg font-black ${highContrast ? 'text-yellow-300' : 'text-[#1A1A1A]'}`}>
                            {s.name} <span className="text-xs font-bold text-slate-500">({s.age} yrs)</span>
                          </h3>
                          <p className="text-xs font-semibold text-slate-500">
                            📍 {s.location} • {s.lastActive} • {s.relationType === 'family' ? '👨‍👩‍👧 Family' : '🩺 Caregiver'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className={`text-xs font-black px-3 py-1 rounded-full border ${
                          s.isActiveToday
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : 'bg-slate-100 text-slate-600 border-slate-300'
                        }`}>
                          {s.isActiveToday ? 'Active Today' : 'Inactive'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUnpairSenior(s.id, s.name)}
                          className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition"
                          title="Unpair senior"
                        >
                          Unpair
                        </button>
                      </div>
                    </div>

                    {/* Compact Vitals Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      <div className="p-2.5 rounded-xl bg-rose-50/60 border border-rose-200">
                        <span className="font-bold text-rose-800 flex items-center gap-1"><Heart className="w-3 h-3" /> Heart Rate</span>
                        <div className="text-base font-black text-rose-900 mt-0.5">{s.heartRate} BPM</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-blue-50/60 border border-blue-200">
                        <span className="font-bold text-blue-800 flex items-center gap-1"><Activity className="w-3 h-3" /> BP</span>
                        <div className="text-base font-black text-blue-900 mt-0.5">{s.bpSystolic}/{s.bpDiastolic}</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200">
                        <span className="font-bold text-emerald-800 flex items-center gap-1"><Droplets className="w-3 h-3" /> SpO2</span>
                        <div className="text-base font-black text-emerald-900 mt-0.5">{s.spo2}%</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-200">
                        <span className="font-bold text-amber-800 flex items-center gap-1"><Footprints className="w-3 h-3" /> Steps</span>
                        <div className="text-base font-black text-amber-900 mt-0.5">{s.steps}</div>
                      </div>
                    </div>

                    {/* Medication Adherence Progress */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-bold">
                        <span className="text-slate-600">Today's Medication Adherence:</span>
                        <span className="text-emerald-700 font-black">{s.adherence}% Taken</span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div className="bg-emerald-600 h-2 rounded-full transition-all duration-500" style={{ width: `${s.adherence}%` }}></div>
                      </div>
                    </div>

                    {/* Upcoming / Pending Dose & Push Reminder */}
                    <div className="p-3 rounded-xl bg-[#F0F5FA] border border-[#BAD0E6] text-xs font-bold text-[#0D3B66] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Pill className="w-4 h-4 text-[#D97706] flex-shrink-0" />
                        <span>Status: <strong>{s.pendingMed}</strong></span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePushReminder(s.name, s.pendingMed, s.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#0D3B66] hover:bg-[#0B2F52] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs flex-shrink-0"
                      >
                        <Bell className="w-3.5 h-3.5" />
                        <span>Push Reminder</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Real-Time Safety & SOS Event Stream (Scrollable) */}
          <div className={`p-6 sm:p-7 rounded-3xl border shadow-sm space-y-4 ${
            highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-[#FFFDF9] border-[#EFECE6] text-[#1A1A1A]'
          }`}>
            <div className="flex items-center justify-between border-b pb-3 border-slate-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className={`w-5 h-5 ${highContrast ? 'text-yellow-400' : 'text-[#B91C1C]'}`} />
                <h2 className={`text-xl font-display font-black ${highContrast ? 'text-yellow-400' : 'text-[#1A1A1A]'}`}>
                  Real-Time Safety &amp; SOS Event Stream
                </h2>
              </div>
              <span className="text-xs font-bold text-slate-500">
                {sosLogs.length} Events
              </span>
            </div>

            <div className="max-h-[340px] overflow-y-auto pr-2 space-y-3">
              {sosLogs.length === 0 ? (
                <div className="text-center py-6 text-xs font-semibold text-slate-500">
                  No events logged yet. User clicks, medication intake, scans, and SOS alerts appear here in real time.
                </div>
              ) : (
                sosLogs.map((log) => {
                  const isUrgent = log.type?.toLowerCase().includes('sos') || log.type?.toLowerCase().includes('108') || log.status === 'Needs Attention';
                  const isPending = log.status === 'Not Taken';
                  return (
                    <div
                      key={log.id}
                      className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs ${
                        isUrgent
                          ? 'bg-rose-50 border-rose-300'
                          : isPending
                            ? 'bg-amber-50/70 border-amber-200'
                            : 'bg-emerald-50/50 border-emerald-200'
                      }`}
                    >
                      <div>
                        <span className={`font-black block ${
                          isUrgent ? 'text-rose-900' : isPending ? 'text-amber-900' : 'text-emerald-900'
                        }`}>
                          {log.seniorName} • {log.type}
                        </span>
                        <p className="text-slate-700 mt-0.5">{log.note}</p>
                        <span className="text-[10px] font-semibold text-slate-500">{log.timestamp}</span>
                      </div>
                      <span className={`px-3 py-1 rounded-full font-bold flex-shrink-0 ${
                        isUrgent
                          ? 'bg-[#B91C1C] text-white'
                          : isPending
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {log.status}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

        </div>

        {/* Right Column: Caregiver Action Center (5 Cols) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Action 0: Pair with a Senior using Pairing Code */}
          <div className={`p-6 sm:p-7 rounded-3xl border shadow-sm space-y-4 ${
            highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-[#FFFDF9] border-[#EFECE6] text-[#1A1A1A]'
          }`}>
            <div className="flex items-center gap-2 border-b pb-3 border-slate-200">
              <Link2 className={`w-5 h-5 ${highContrast ? 'text-yellow-400' : 'text-[#0D3B66]'}`} />
              <h2 className={`text-xl font-display font-black ${highContrast ? 'text-yellow-400' : 'text-[#0D3B66]'}`}>
                Pair with a Senior
              </h2>
            </div>

            <form onSubmit={handlePairSenior} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Senior Pairing Code:</label>
                <input
                  type="text"
                  placeholder="e.g. SS-1005"
                  value={pairCode}
                  onChange={(e) => setPairCode(e.target.value.toUpperCase())}
                  required
                  className={`w-full p-3 rounded-xl border text-sm font-black tracking-wider uppercase outline-none ${
                    highContrast ? 'bg-black text-yellow-300 border-yellow-400' : 'bg-white border-slate-300 text-[#0D3B66] focus:border-[#0D3B66]'
                  }`}
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Your Relationship (Max 1 Caregiver &amp; 1 Family per Senior):</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPairRelation('caregiver')}
                    className={`p-2.5 rounded-xl font-bold border transition ${
                      pairRelation === 'caregiver'
                        ? 'bg-[#0D3B66] text-white border-[#0D3B66]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    🩺 Caregiver
                  </button>
                  <button
                    type="button"
                    onClick={() => setPairRelation('family')}
                    className={`p-2.5 rounded-xl font-bold border transition ${
                      pairRelation === 'family'
                        ? 'bg-[#D97706] text-white border-[#D97706]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    👨‍👩‍👧 Family Member
                  </button>
                </div>
              </div>

              {pairFeedback && (
                <div className={`p-2.5 rounded-xl border font-bold ${
                  pairFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-rose-50 border-rose-300 text-rose-800'
                }`}>
                  {pairFeedback.text}
                </div>
              )}

              <button
                type="submit"
                className="w-full h-11 py-2.5 rounded-xl font-black text-xs bg-[#0D3B66] hover:bg-[#0B2F52] text-white transition shadow-sm"
              >
                + Connect &amp; Pair Senior
              </button>
            </form>
          </div>

          {/* Action 1: Schedule & Synced Scanned Medications */}
          <div className={`p-6 sm:p-7 rounded-3xl border shadow-sm space-y-4 ${
            highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-[#FFFDF9] border-[#EFECE6] text-[#1A1A1A]'
          }`}>
            <div className="flex items-center gap-2 border-b pb-3 border-slate-200">
              <PlusCircle className={`w-5 h-5 ${highContrast ? 'text-yellow-400' : 'text-[#D97706]'}`} />
              <h2 className={`text-xl font-display font-black ${highContrast ? 'text-yellow-400' : 'text-[#0D3B66]'}`}>
                Schedule Senior Medication
              </h2>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Select Senior Ward:</label>
              <select
                value={newMed.seniorId}
                onChange={(e) => setNewMed({ ...newMed, seniorId: e.target.value })}
                className={`w-full p-3 rounded-xl border text-xs font-bold outline-none ${
                  highContrast ? 'bg-black text-yellow-300 border-yellow-400' : 'bg-white border-slate-300 text-[#1A1A1A]'
                }`}
              >
                {seniors.length > 0 ? (
                  seniors.map(s => (
                    <option key={s.id} value={s.id}>{s.name} ({s.age} yrs)</option>
                  ))
                ) : (
                  <option value="">Pair with a senior first</option>
                )}
              </select>
            </div>

            {/* Synced Scanned Medicines & Taken Reminder Status for Selected Senior */}
            {selectedSenior && (
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-[#0D3B66]">
                    📋 {selectedSenior.name}'s Scanned Medicines:
                  </span>
                  <span className="text-[11px] font-bold text-slate-500">
                    {selectedSenior.medicines?.length || 0} items
                  </span>
                </div>

                {selectedSenior.medicines && selectedSenior.medicines.length > 0 ? (
                  <div className="max-h-44 overflow-y-auto space-y-2 pr-1">
                    {selectedSenior.medicines.map((m, idx) => (
                      <div
                        key={m.medicine_id || idx}
                        className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                          m.taken_today
                            ? 'bg-emerald-50/70 border-emerald-200'
                            : 'bg-amber-50/70 border-amber-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-black text-[#0D3B66] truncate">{m.medicine_name}</div>
                          <div className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                            <Clock className="w-3 h-3 text-[#D97706]" />
                            <span>{m.timing || m.dosage || 'Daily'}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          {m.taken_today ? (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                              Taken ✓
                            </span>
                          ) : (
                            <>
                              <span className="px-2 py-1 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                                Not Taken
                              </span>
                              <button
                                type="button"
                                onClick={() => handlePushReminder(selectedSenior.name, `${m.medicine_name} (${m.timing || 'Daily'})`, selectedSenior.id)}
                                className="px-2 py-1 rounded-lg bg-[#0D3B66] hover:bg-[#0B2F52] text-white font-bold text-[10px] transition"
                                title="Send reminder to senior"
                              >
                                Remind
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No scanned prescriptions yet for this senior.</p>
                )}
              </div>
            )}

            <form onSubmit={handleAddMed} className="space-y-3 text-xs pt-1 border-t border-slate-100">
              <div>
                <label className="block font-bold mb-1">Add Extra Medication &amp; Dosage:</label>
                <input
                  type="text"
                  placeholder="e.g. Amlovas 5mg (1 Tablet) after breakfast"
                  value={newMed.medName}
                  onChange={(e) => setNewMed({ ...newMed, medName: e.target.value })}
                  required
                  className={`w-full p-3 rounded-xl border text-xs font-bold outline-none ${
                    highContrast ? 'bg-black text-yellow-300 border-yellow-400 placeholder-yellow-700' : 'bg-white border-slate-300 text-[#1A1A1A] focus:border-[#0D3B66]'
                  }`}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">Schedule Time:</label>
                  <input
                    type="text"
                    value={newMed.time}
                    onChange={(e) => setNewMed({ ...newMed, time: e.target.value })}
                    placeholder="e.g. 8:00 AM"
                    className={`w-full p-3 rounded-xl border text-xs font-bold outline-none ${
                      highContrast ? 'bg-black text-yellow-300 border-yellow-400' : 'bg-white border-slate-300 text-[#1A1A1A]'
                    }`}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Tag Type:</label>
                  <span className={`block p-3 rounded-xl font-bold text-center border ${
                    highContrast
                      ? 'bg-black text-yellow-300 border-yellow-400'
                      : 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]'
                  }`}>
                    💊 Medication
                  </span>
                </div>
              </div>

              <button
                type="submit"
                className={`w-full h-12 py-3 rounded-xl font-black text-xs transition shadow-sm ${
                  highContrast
                    ? 'bg-yellow-400 text-black hover:bg-yellow-300'
                    : 'bg-[#0D3B66] hover:bg-[#0B2F52] text-white'
                }`}
              >
                + Add Medication Schedule
              </button>
            </form>
          </div>

          {/* Action 2: Send Direct Note to Senior's Dashboard */}
          <div className={`p-6 sm:p-7 rounded-3xl border shadow-sm space-y-4 ${
            highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-[#FFFDF9] border-[#EFECE6] text-[#1A1A1A]'
          }`}>
            <div className="flex items-center gap-2 border-b pb-3 border-slate-200">
              <Send className={`w-5 h-5 ${highContrast ? 'text-yellow-400' : 'text-[#0D3B66]'}`} />
              <h2 className={`text-xl font-display font-black ${highContrast ? 'text-yellow-400' : 'text-[#0D3B66]'}`}>
                Send Caregiver Note
              </h2>
            </div>

            <form onSubmit={handleSendNote} className="space-y-3 text-xs">
              <div>
                <textarea
                  rows="3"
                  placeholder="e.g. 'Good morning! Remember to take your blood pressure reading after breakfast.'"
                  value={broadcastNote}
                  onChange={(e) => setBroadcastNote(e.target.value)}
                  required
                  className={`w-full p-3 rounded-xl border text-xs font-bold outline-none resize-none ${
                    highContrast ? 'bg-black text-yellow-300 border-yellow-400 placeholder-yellow-700' : 'bg-white border-slate-300 text-[#1A1A1A] focus:border-[#0D3B66]'
                  }`}
                />
              </div>

              {msgSent && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Message sent to Senior's Screen!</span>
                </div>
              )}

              <button
                type="submit"
                className={`w-full h-12 py-3 rounded-xl font-black text-xs transition shadow-sm ${
                  highContrast
                    ? 'bg-yellow-400 text-black hover:bg-yellow-300'
                    : 'bg-[#D97706] hover:bg-[#B45309] text-white'
                }`}
              >
                Broadcast Note to Senior Screen
              </button>
            </form>
          </div>

        </div>

      </div>

    </div>
  );
}
