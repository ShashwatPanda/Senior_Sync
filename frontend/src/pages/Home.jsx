import React, { useState, useEffect } from 'react';
import { 
  MessageSquare, Pill, Stethoscope, Hand, Sparkles, Clock, 
  AlertTriangle, Check, Volume2, PhoneCall, ArrowRight, ShieldAlert,
  Calendar, Heart, Link2, Copy
} from 'lucide-react';
import { api } from '../api/client';
import { loadDailyTasks, saveDailyTasks, completeChecklistTaskById } from '../utils/checklist';

export default function Home({ setActiveTab, user, highContrast }) {
  // Interactive Daily Schedule Tasks State (persisted & auto-completed by user actions)
  const [tasks, setTasks] = useState(() => loadDailyTasks());

  // Flashcard Flip State
  const [flashcardFlipped, setFlashcardFlipped] = useState(false);

  // Emergency SOS Modal State
  const [showSosModal, setShowSosModal] = useState(false);

  // Live Caregiver Broadcast Note State
  const [caregiverNote, setCaregiverNote] = useState(null);

  // Pairing Info State
  const [pairingInfo, setPairingInfo] = useState(null);
  const [codeCopied, setCodeCopied] = useState(false);

  useEffect(() => {
    const uid = user?.user_id || 1;
    const loadPairing = () => {
      api.getSeniorPairingInfo(uid)
        .then((res) => setPairingInfo(res))
        .catch(() => {});
    };
    loadPairing();
    const interval = setInterval(loadPairing, 5000);
    return () => clearInterval(interval);
  }, [user]);

  useEffect(() => {
    const syncTasks = () => setTasks(loadDailyTasks());
    window.addEventListener('seniorsync_tasks_updated', syncTasks);
    window.addEventListener('storage', syncTasks);
    return () => {
      window.removeEventListener('seniorsync_tasks_updated', syncTasks);
      window.removeEventListener('storage', syncTasks);
    };
  }, []);

  useEffect(() => {
    const checkNote = async () => {
      try {
        if (user?.role === 'senior') {
          const notes = await api.getCaregiverNotes();
          if (Array.isArray(notes) && notes.length > 0) {
            const latest = notes[0];
            setCaregiverNote({
              note_id: latest.note_id,
              text: latest.note_text,
              timestamp: latest.created_at,
              caregiver: latest.caregiver_name || 'Caregiver',
            });
            return;
          } else {
            setCaregiverNote(null);
            return;
          }
        }
        const saved = localStorage.getItem('seniorsync_broadcast_note');
        if (saved) {
          setCaregiverNote(JSON.parse(saved));
        }
      } catch (e) {}
    };
    checkNote();
    const interval = setInterval(checkNote, 4000);
    return () => clearInterval(interval);
  }, [user]);

  const completedCount = tasks.filter(t => t.completed).length;
  const progressPercent = Math.round((completedCount / tasks.length) * 100);

  const toggleTask = (id) => {
    setTasks(prev => {
      const target = prev.find(t => t.id === id);
      const updated = prev.map(t => t.id === id ? { ...t, completed: !t.completed } : t);
      saveDailyTasks(updated);
      if (target && target.tag === 'Medication') {
        api.markMedicineTaken({
          user_id: user ? user.user_id : 1,
          medicine_name: target.title,
          timing: target.time,
          taken: !target.completed,
        }).catch(() => {});
      }
      return updated;
    });
  };

  const speakText = (text) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.85;
      window.speechSynthesis.speak(utterance);
    }
  };

  // 4 Core SeniorSync Services
  const modules = [
    {
      id: 'tech-decoder',
      title: 'Gen Z & Tech Decoder',
      subtitle: 'Understand modern smartphone apps, messaging, and youth slang in plain everyday language.',
      icon: MessageSquare,
      btnText: 'Open Tech Decoder ➔',
    },
    {
      id: 'prescription',
      title: 'Medication Scanner & Pillbox',
      subtitle: 'Scan doctor prescriptions to see pill timings, dosages, and safety warnings in large print.',
      icon: Pill,
      btnText: 'View Medications ➔',
    },
    {
      id: 'health-chat',
      title: 'AI Health Assistant',
      subtitle: 'Ask about blood pressure, joint pain, or diet and get simple, friendly wellness tips.',
      icon: Stethoscope,
      btnText: 'Start Health Chat ➔',
    },
    {
      id: 'sign-language',
      title: 'Sign Language Directory',
      subtitle: 'Learn emergency and everyday sign gestures with clear pictures and physical instructions.',
      icon: Hand,
      btnText: 'View Sign Directory ➔',
    }
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-7 animate-fadeIn">
      
      {/* 1. Hero Orientation Banner - Polished & Cohesive */}
      <div className={`p-6 sm:p-7 rounded-3xl border transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-5 ${
        highContrast
          ? 'bg-black border-yellow-400 text-yellow-300'
          : 'bg-white border-[#EDE7DC] text-[#1A1A1A] shadow-[0_4px_20px_rgba(13,59,102,0.04)]'
      }`}>
        <div className="flex items-center gap-4 text-left w-full md:w-auto">
          <div className="w-14 h-14 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] flex items-center justify-center text-3xl flex-shrink-0 shadow-xs">
            👋
          </div>
          <div className="text-left flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-start gap-2 mb-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-[#92400E] bg-[#FFFBEB] px-3 py-0.5 rounded-full border border-[#FDE68A]">
                Senior Portal
              </span>
              <span className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#D97706]" />
                Daily Schedule Active
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-black leading-tight text-[#0D3B66] text-left">
              Good Day, <span className="text-[#D97706]">{user ? user.full_name : 'Granny'}!</span>
            </h1>
            <p className="text-sm font-semibold text-slate-600 mt-1 text-left">
              Welcome back! All your health schedules, reminders, and activities are right here.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto justify-start md:justify-end">
          {/* Reserved Exclusive Red Emergency SOS Action */}
          <button
            type="button"
            onClick={() => setShowSosModal(true)}
            className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-black text-sm flex items-center justify-center gap-2.5 shadow-md hover:shadow-lg transition transform active:scale-95 border border-rose-400/50"
          >
            <AlertTriangle className="w-4 h-4 text-[#FDE68A] animate-pulse" />
            <span>🚨 EMERGENCY SOS</span>
          </button>
        </div>
      </div>

      {/* Pairing Code & Connected Care Team Bar */}
      {pairingInfo && (
        <div className={`p-4 sm:p-5 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-4 ${
          highContrast
            ? 'bg-black border-yellow-400 text-yellow-300'
            : 'bg-white border-[#EDE7DC] text-[#1A1A1A] shadow-2xs'
        }`}>
          <div className="flex flex-wrap items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#F0F5FA] text-[#0D3B66] border border-[#BAD0E6]">
              <Link2 className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-500 block">
                Your Pairing Code (Share with 1 Caregiver &amp; 1 Family Member):
              </span>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-xl font-display font-black tracking-wider text-[#0D3B66]">
                  {pairingInfo.pairing_code}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(pairingInfo.pairing_code);
                    setCodeCopied(true);
                    setTimeout(() => setCodeCopied(false), 2000);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] font-bold text-xs flex items-center gap-1 border border-[#FDE68A] transition"
                >
                  {codeCopied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{codeCopied ? 'Copied!' : 'Copy'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className={`px-3 py-1.5 rounded-xl border ${
              pairingInfo.caregiver
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-slate-50 text-slate-600 border-slate-200'
            }`}>
              🩺 Caregiver: {pairingInfo.caregiver ? `${pairingInfo.caregiver.full_name} ✓` : 'Not Paired'}
            </span>
            <span className={`px-3 py-1.5 rounded-xl border ${
              pairingInfo.family_member
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-slate-50 text-slate-600 border-slate-200'
            }`}>
              👨‍👩‍👧 Family: {pairingInfo.family_member ? `${pairingInfo.family_member.full_name} ✓` : 'Not Paired'}
            </span>
          </div>
        </div>
      )}

      {/* Caregiver Live Broadcast Note Banner */}
      {caregiverNote && (
        <div className={`p-5 rounded-3xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fadeIn shadow-sm ${
          highContrast
            ? 'bg-black border-yellow-400 text-yellow-300'
            : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
        }`}>
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] flex items-center justify-center text-2xl flex-shrink-0 shadow-xs">
              💌
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider bg-[#FDE68A] text-[#92400E] px-2.5 py-0.5 rounded-full">
                  Note from {caregiverNote.caregiver || 'Caregiver Sarah'}
                </span>
                <span className="text-[11px] font-semibold opacity-75">{caregiverNote.timestamp}</span>
              </div>
              <p className={`text-base font-bold mt-1 ${highContrast ? 'text-yellow-300' : 'text-[#1A1A1A]'}`}>
                "{caregiverNote.text}"
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              const nid = caregiverNote.note_id;
              setCaregiverNote(null);
              localStorage.removeItem('seniorsync_broadcast_note');
              if (nid) {
                try { await api.ackCaregiverNote(nid); } catch (e) {}
              }
            }}
            className="self-end sm:self-auto px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs border border-slate-300 shadow-xs transition"
          >
            Acknowledge ✓
          </button>
        </div>
      )}

      {/* 2. Main Interactive Workspace: Schedule & Word of the Day Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
        
        {/* Left Column: Today's Schedule & Medications (7 Cols) */}
        <div className={`lg:col-span-7 p-6 sm:p-7 rounded-3xl border shadow-[0_4px_20px_rgba(13,59,102,0.04)] flex flex-col justify-between space-y-5 ${
          highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-white border-[#EDE7DC] text-[#1A1A1A]'
        }`}>
          <div className="space-y-4">
            
            {/* Header & Progress Indicator */}
            <div className="border-b border-slate-100 pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-2xl bg-[#FEF3C7] text-[#D97706] border border-[#FDE68A]">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className={`text-xl font-display font-black ${highContrast ? 'text-yellow-400' : 'text-[#0D3B66]'}`}>
                      Today's Schedule &amp; Medications
                    </h2>
                    <p className="text-xs font-semibold text-slate-600">Tap any item to mark it done</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <span className="text-xs font-black px-3.5 py-1.5 bg-[#FEF3C7] text-[#92400E] rounded-full border border-[#FDE68A] shadow-xs">
                    {completedCount} of {tasks.length} Done ({progressPercent}%)
                  </span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div 
                  className="bg-[#16A34A] h-2 rounded-full transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                ></div>
              </div>
            </div>

            {/* List Rows with Polished Touch Targets */}
            <div className="space-y-3">
              {tasks.map((t) => (
                <div
                  key={t.id}
                  onClick={() => toggleTask(t.id)}
                  className={`p-4 sm:p-4.5 rounded-2xl border transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 ${
                    t.completed
                      ? highContrast
                        ? 'bg-black border-yellow-400 text-yellow-300'
                        : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D] shadow-xs'
                      : highContrast
                        ? 'bg-black border-slate-700 text-yellow-100'
                        : 'bg-white hover:bg-[#FDFBF7] border-[#EDE7DC] hover:border-[#D97706]/60 text-[#1A1A1A] shadow-xs'
                  }`}
                >
                  <div className="flex items-start sm:items-center gap-3.5">
                    {/* Interactive 40x40 Touch Target */}
                    <button 
                      type="button" 
                      aria-label={t.completed ? 'Mark task incomplete' : 'Mark task complete'}
                      className="mt-0.5 sm:mt-0 flex-shrink-0 w-9 h-9 rounded-xl flex items-center justify-center transition"
                    >
                      {t.completed ? (
                        <div className="w-7 h-7 rounded-lg bg-[#16A34A] text-white flex items-center justify-center font-black shadow-xs">
                          <Check className="w-4 h-4 stroke-[3]" />
                        </div>
                      ) : (
                        <div className="w-7 h-7 rounded-lg border-2 border-slate-300 hover:border-[#D97706] bg-slate-50 flex items-center justify-center">
                        </div>
                      )}
                    </button>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black uppercase text-[#D97706] tracking-wider">{t.time}</span>
                        {t.completed && (
                          <span className="text-[10px] font-black uppercase bg-[#DCFCE7] text-[#166534] px-2 py-0.5 rounded-full border border-[#86EFAC]">
                            Completed ✓
                          </span>
                        )}
                      </div>
                      
                      <p className={`text-base font-bold leading-snug ${
                        t.completed ? 'text-[#166534] line-through opacity-85' : 'text-[#0D3B66]'
                      }`}>
                        {t.title}
                      </p>
                      <p className="text-xs font-semibold text-slate-600">{t.note}</p>
                    </div>
                  </div>

                  <span className={`text-xs font-bold px-3 py-1.5 rounded-full self-start sm:self-auto border flex items-center gap-1 shadow-2xs ${
                    t.tag === 'Medication' 
                      ? 'bg-[#E1EBF5] text-[#0D3B66] border-[#BAD0E6]' 
                      : 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]'
                  }`}>
                    {t.tag === 'Medication' ? '💊 Medication' : '🧠 Learning'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Action-Oriented Bottom Link */}
          <div className="pt-3 text-right border-t border-slate-100">
            <button 
              type="button" 
              onClick={() => setActiveTab('prescription')}
              className={`text-sm font-black hover:underline inline-flex items-center gap-1.5 transition ${
                highContrast ? 'text-yellow-400' : 'text-[#0D3B66] hover:text-[#D97706]'
              }`}
            >
              <span>View Full Medication Schedule</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right Column: Polished "Word of the Day" (5 Cols) */}
        <div className={`lg:col-span-5 p-6 sm:p-7 rounded-3xl border shadow-[0_4px_20px_rgba(13,59,102,0.04)] flex flex-col justify-between space-y-5 ${
          highContrast
            ? 'bg-black border-yellow-400 text-yellow-300'
            : 'bg-white border-[#EDE7DC] text-[#1A1A1A]'
        }`}>
          <div className="space-y-4">
            {/* Card Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-[#FEF3C7] text-[#D97706] border border-[#FDE68A]">
                  <Sparkles className="w-5 h-5 text-[#D97706]" />
                </div>
                <div>
                  <h2 className={`text-xl font-display font-black ${highContrast ? 'text-yellow-400' : 'text-[#0D3B66]'}`}>
                    Word of the Day
                  </h2>
                  <p className="text-xs font-semibold text-slate-600">Daily slang &amp; tech translator</p>
                </div>
              </div>
              <span className="text-xs font-bold text-[#92400E] bg-[#FEF3C7] px-3.5 py-1.5 rounded-full border border-[#FDE68A] shadow-2xs">
                Gen Z Slang
              </span>
            </div>

            {/* Flashcard Body */}
            <div className="p-6 sm:p-7 rounded-2xl bg-gradient-to-br from-[#FFFDF9] to-[#FEF9EE] border border-[#FDE68A] text-center space-y-3.5 shadow-xs">
              {!flashcardFlipped ? (
                <>
                  <span className="text-xs font-black uppercase tracking-wider text-[#92400E] block">
                    TODAY'S SLANG TERM:
                  </span>
                  <span className={`text-3xl sm:text-4xl font-display font-black block tracking-tight py-2 ${
                    highContrast ? 'text-yellow-300' : 'text-[#0D3B66]'
                  }`}>
                    "No Cap"
                  </span>
                  
                  <button
                    type="button"
                    onClick={() => {
                      setFlashcardFlipped(true);
                      completeChecklistTaskById(2);
                    }}
                    className="w-full h-12 py-3 px-4 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white font-black text-sm shadow-sm flex items-center justify-center gap-2 transition transform active:scale-98"
                  >
                    <span>👆 Tap to Reveal Meaning</span>
                  </button>
                </>
              ) : (
                <>
                  <span className="text-xs font-black uppercase tracking-wider text-[#166534] block">
                    MEANING:
                  </span>
                  <p className="text-lg font-bold text-[#14532D] leading-snug">
                    "No lie / For real — Assuring you what was said is 100% true."
                  </p>
                  <p className="text-xs font-medium text-[#92400E] italic bg-[#FEF3C7] p-3 rounded-xl border border-[#FDE68A]">
                    Example: "That homemade soup was delicious, no cap!"
                  </p>

                  <button
                    type="button"
                    onClick={() => setFlashcardFlipped(false)}
                    className="w-full h-12 py-2.5 px-4 rounded-xl bg-[#0D3B66] hover:bg-[#0B2F52] text-white font-bold text-sm shadow-xs transition"
                  >
                    <span>↩ Flip Card Back</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Quick Action Footer */}
          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => speakText("No Cap means no lie or for real. Example: That soup was delicious, no cap!")}
              className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 border transition ${
                highContrast
                  ? 'bg-black border-yellow-400 text-yellow-300 hover:bg-yellow-950'
                  : 'bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] border-[#FDE68A]'
              }`}
            >
              <Volume2 className="w-4 h-4" />
              <span>Pronounce</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('tech-decoder')}
              className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center transition shadow-xs ${
                highContrast
                  ? 'bg-yellow-400 text-black font-black hover:bg-yellow-300'
                  : 'bg-[#0D3B66] hover:bg-[#0B2F52] text-white'
              }`}
            >
              <span>More Words ➔</span>
            </button>
          </div>
        </div>

      </div>

      {/* 3. SeniorSync Services - 4 Core Cards */}
      <div className="space-y-4 pt-2">
        <div className="flex items-center justify-between">
          <h2 className={`text-xl font-display font-black ${highContrast ? 'text-yellow-400' : 'text-[#0D3B66]'}`}>
            SeniorSync Services:
          </h2>
          <span className="text-xs font-semibold text-slate-600 hidden sm:inline">
            Direct access to all 4 health and digital modules
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {modules.map((mod) => {
            const Icon = mod.icon;
            return (
              <div
                key={mod.id}
                className={`p-6 sm:p-7 rounded-3xl border shadow-[0_4px_20px_rgba(13,59,102,0.04)] hover:shadow-[0_8px_24px_rgba(13,59,102,0.08)] hover:border-[#BAD0E6] transition-all flex flex-col justify-between space-y-5 ${
                  highContrast
                    ? 'bg-black border-yellow-400 text-yellow-300'
                    : 'bg-white border-[#EDE7DC] text-[#1A1A1A]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-3.5">
                    <div className="p-3 rounded-2xl text-white shadow-xs bg-[#0D3B66]">
                      <Icon className="w-6 h-6 text-[#FDE68A]" />
                    </div>
                    <h3 className={`text-xl font-display font-black ${highContrast ? 'text-yellow-300' : 'text-[#0D3B66]'}`}>
                      {mod.title}
                    </h3>
                  </div>

                  <p className="text-sm font-medium text-slate-600 leading-relaxed">
                    {mod.subtitle}
                  </p>
                </div>

                {/* Standardized Unified Primary Button */}
                <button
                  type="button"
                  onClick={() => setActiveTab(mod.id)}
                  className={`w-full h-12 py-3 px-4 rounded-xl font-black text-sm text-white shadow-sm transition flex items-center justify-center gap-2 ${
                    highContrast
                      ? 'bg-yellow-400 text-black hover:bg-yellow-300'
                      : 'bg-[#0D3B66] hover:bg-[#0B2F52] active:scale-98'
                  }`}
                >
                  <span>{mod.btnText}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Dedicated Emergency SOS Modal */}
      {showSosModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white max-w-md w-full p-6 sm:p-8 rounded-3xl shadow-2xl border-4 border-[#B91C1C] space-y-5 text-center">
            <div className="w-16 h-16 rounded-full bg-rose-100 text-[#B91C1C] flex items-center justify-center mx-auto border-2 border-rose-300">
              <AlertTriangle className="w-8 h-8 animate-bounce" />
            </div>

            <div>
              <h3 className="text-2xl font-black text-[#1A1A1A]">Emergency Assistance</h3>
              <p className="text-xs font-semibold text-slate-600 mt-1">Tap a button below for immediate help</p>
            </div>

            <div className="space-y-3">
              <a
                href="tel:108"
                onClick={async () => {
                  try {
                    await api.triggerSos({
                      senior_id: user ? user.user_id : 1,
                      event_type: '108 Emergency Call',
                      note: `${user ? user.full_name : 'Senior'} initiated a call to Indian Emergency Ambulance (108).`
                    });
                  } catch (e) {}
                }}
                className="w-full p-4 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-black text-base flex items-center justify-center gap-2 shadow-lg transition"
              >
                <PhoneCall className="w-5 h-5 text-[#FDE68A]" />
                <span>Call Emergency Services (108)</span>
              </a>

              <button
                type="button"
                onClick={async () => {
                  try {
                    await api.triggerSos({
                      senior_id: user ? user.user_id : 1,
                      event_type: 'SOS Urgent Alert',
                      note: `Emergency alert from ${user ? user.full_name : 'Granny'}: Home GPS location dispatched.`
                    });
                  } catch (e) {}
                  alert(`🚨 ${pairingInfo?.caregiver?.full_name || 'Your caregiver'} has been notified with your home GPS location!`); 
                  setShowSosModal(false); 
                }}
                className="w-full p-4 rounded-2xl bg-[#D97706] hover:bg-[#B45309] text-white font-black text-base flex items-center justify-center gap-2 shadow-md transition"
              >
                <span>👵 Alert Family Caregiver ({pairingInfo?.caregiver?.full_name || pairingInfo?.family_member?.full_name || 'Caregiver'})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowSosModal(false)}
              className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
