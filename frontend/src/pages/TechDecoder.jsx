import React, { useState, useEffect } from 'react';
import { 
  Search, Volume2, MessageSquare, Sparkles, 
  Smartphone, ShieldCheck, Globe, PlayCircle, ExternalLink, RefreshCw, Heart, Plus, X
} from 'lucide-react';
import { api } from '../api/client';
import { completeChecklistTaskById } from '../utils/checklist';

const SENIOR_VIDEO_GUIDES = [
  {
    id: 'v1',
    title: 'How to Spot Fake Bank, OTP & KYC Scam Calls',
    category: 'Cyber Safety',
    duration: 'Short • 2 min',
    summary: 'Learn the 3 warning signs of phone scammers pretending to be bank staff or police, and why you should never share an OTP.',
    url: 'https://www.youtube.com/results?search_query=cyber+safety+otp+bank+scam+awareness+for+senior+citizens+india',
  },
  {
    id: 'v2',
    title: 'WhatsApp & UPI Payment Safety for Grandparents',
    category: 'Cyber Safety',
    duration: 'Short • 3 min',
    summary: 'Remember the golden rule: you NEVER need to enter your UPI PIN or scan a QR code to RECEIVE money.',
    url: 'https://www.youtube.com/results?search_query=upi+fraud+prevention+tips+for+seniors+safe+digital+payments',
  },
  {
    id: 'v3',
    title: '5-Minute Gentle Chair Exercises for Knee & Joint Pain',
    category: 'Health & Wellness',
    duration: 'Video • 5 min',
    summary: 'Safe, seated stretches you can do every morning to keep your knees, back, and shoulders flexible without strain.',
    url: 'https://www.youtube.com/results?search_query=gentle+chair+exercises+for+seniors+knee+joint+pain+relief',
  },
  {
    id: 'v4',
    title: 'Managing High Blood Pressure & Heart Health Naturally',
    category: 'Health & Wellness',
    duration: 'Video • 4 min',
    summary: 'Doctor-approved daily habits: reducing hidden salt, staying hydrated, and taking morning pills on time.',
    url: 'https://www.youtube.com/results?search_query=blood+pressure+management+tips+for+elderly+seniors+doctor+advice',
  },
  {
    id: 'v5',
    title: 'How to Make Phone Text Larger & Block Spam Calls',
    category: 'Phone & Daily Tech',
    duration: 'Short • 2 min',
    summary: 'Easy step-by-step guide to making letters bigger on WhatsApp and silencing unknown telemarketers.',
    url: 'https://www.youtube.com/results?search_query=how+to+increase+font+size+and+block+spam+calls+on+phone+for+seniors',
  },
  {
    id: 'v6',
    title: 'How to Spot Fake WhatsApp Links & Lottery Messages',
    category: 'Cyber Safety',
    duration: 'Short • 2 min',
    summary: 'Avoid clicking unknown blue links promising free gifts, electricity bill discounts, or pensions.',
    url: 'https://www.youtube.com/results?search_query=how+to+identify+phishing+links+whatsapp+scams+senior+safety',
  },
];

export default function TechDecoder({ highContrast }) {
  const [guides, setGuides] = useState([]);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [autoSyncStatus, setAutoSyncStatus] = useState('Worldwide auto-sync active');
  const [videoFilter, setVideoFilter] = useState('All');

  // View Mode: 'directory' | 'quiz'
  const [viewMode, setViewMode] = useState('directory');

  // Bookmarks & Add Word Modal
  const [bookmarkedIds, setBookmarkedIds] = useState([]);
  const [bookmarksOnly, setBookmarksOnly] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({
    term_or_app: '',
    category: 'gen_z_slang',
    definition: '',
    simple_explanation: '',
    example_usage: '',
    difficulty_level: 'easy',
  });
  const [addError, setAddError] = useState('');
  const [adding, setAdding] = useState(false);

  // Quiz State
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizFlipped, setQuizFlipped] = useState(false);

  // Automatically sync worldwide modern words on load, then fetch guides & bookmarks
  useEffect(() => {
    let mounted = true;
    const initAndSync = async () => {
      try {
        const [syncRes, bmRes] = await Promise.all([
          api.autoSyncGuides().catch(() => null),
          api.getBookmarks('tech_guide').catch(() => []),
        ]);
        if (mounted && Array.isArray(bmRes)) {
          setBookmarkedIds(bmRes.map((b) => b.item_id));
        }
        if (mounted && syncRes) {
          if (syncRes.added_count > 0) {
            setAutoSyncStatus(`Auto-added ${syncRes.added_count} new worldwide term${syncRes.added_count > 1 ? 's' : ''} today`);
          } else {
            setAutoSyncStatus(`Worldwide dictionary up to date (${syncRes.total_guides} terms)`);
          }
        }
      } catch (err) {
        console.warn("Auto-sync skipped:", err);
      } finally {
        if (mounted) {
          fetchGuides();
        }
      }
    };
    initAndSync();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    fetchGuides();
  }, [category, search]);

  const fetchGuides = async () => {
    setLoading(true);
    try {
      const data = await api.getGuides(category, search);
      setGuides(data);
    } catch (err) {
      console.error("Failed to load tech guides:", err);
    } finally {
      setLoading(false);
    }
  };

  const speakText = (text) => {
    completeChecklistTaskById(2);
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.85;
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleToggleBookmark = async (guideId) => {
    try {
      const res = await api.toggleItemBookmark('tech_guide', guideId);
      setBookmarkedIds((prev) =>
        res.status === 'bookmarked'
          ? [...new Set([...prev, guideId])]
          : prev.filter((id) => id !== guideId)
      );
    } catch (err) {
      console.warn('Bookmark toggle failed:', err);
    }
  };

  const handleAddGuideSubmit = async (e) => {
    e.preventDefault();
    setAddError('');
    if (!addForm.term_or_app.trim() || !addForm.definition.trim() || !addForm.simple_explanation.trim()) {
      setAddError('Term, definition, and senior explanation are required.');
      return;
    }
    setAdding(true);
    try {
      await api.addGuide(addForm);
      setShowAddModal(false);
      setAddForm({
        term_or_app: '',
        category: 'gen_z_slang',
        definition: '',
        simple_explanation: '',
        example_usage: '',
        difficulty_level: 'easy',
      });
      await fetchGuides();
    } catch (err) {
      setAddError(err.message || 'Could not save term.');
    } finally {
      setAdding(false);
    }
  };

  const displayedGuides = bookmarksOnly
    ? guides.filter((g) => bookmarkedIds.includes(g.guide_id))
    : guides;

  const categories = [
    { id: '', label: 'All Terms' },
    { id: 'gen_z_slang', label: 'Gen Z Slang' },
    { id: 'app_guide', label: 'App Guides' },
    { id: 'digital_security', label: 'Safety Tips' },
  ];

  const videoCategories = ['All', 'Cyber Safety', 'Health & Wellness', 'Phone & Daily Tech'];
  const filteredVideos = videoFilter === 'All'
    ? SENIOR_VIDEO_GUIDES
    : SENIOR_VIDEO_GUIDES.filter((v) => v.category === videoFilter);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 animate-fadeIn">
      
      {/* Module Title Banner */}
      <div className={`p-6 sm:p-8 rounded-3xl shadow-xs border ${
        highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-[#FAF8F5] text-[#1A1A1A] border-[#E5DFD5]'
      }`}>
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1.5 text-left">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                <Globe className="w-3.5 h-3.5 text-emerald-600" />
                {autoSyncStatus}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-black flex items-center gap-2.5 text-[#0D3B66]">
              <MessageSquare className="w-8 h-8 text-[#D97706]" />
              Gen Z &amp; Tech Decoder
            </h1>
            <p className="text-sm sm:text-base font-semibold text-[#1A1A1A]/80">
              Automatically updated worldwide modern words, texting slang, cyber safety, and helpful video guides for grandparents.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="px-4 py-2 rounded-xl font-black text-xs sm:text-sm bg-[#0D3B66] hover:bg-[#0B2F52] text-white flex items-center gap-1.5 shadow transition"
            >
              <Plus className="w-4 h-4" />
              <span>Add Word</span>
            </button>

            <button
              type="button"
              onClick={() => setBookmarksOnly(!bookmarksOnly)}
              className={`px-3.5 py-2 rounded-xl font-bold text-xs sm:text-sm border flex items-center gap-1.5 transition ${
                bookmarksOnly ? 'bg-rose-600 text-white border-rose-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Heart className={`w-4 h-4 ${bookmarksOnly ? 'fill-white' : 'text-rose-500'}`} />
              <span>Saved ({bookmarkedIds.length})</span>
            </button>

            <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('directory')}
                className={`px-4 py-2 rounded-xl font-bold text-xs sm:text-sm transition ${
                  viewMode === 'directory' ? 'bg-[#D97706] text-white shadow' : 'text-slate-700 hover:bg-slate-200'
                }`}
              >
                📚 Word List
              </button>
              <button
                type="button"
                onClick={() => { setViewMode('quiz'); setQuizIndex(0); setQuizFlipped(false); }}
                className={`px-4 py-2 rounded-xl font-bold text-xs sm:text-sm transition ${
                  viewMode === 'quiz' ? 'bg-[#D97706] text-white shadow' : 'text-slate-700 hover:bg-slate-200'
                }`}
              >
                🧠 Practice Cards
              </button>
            </div>
          </div>
        </div>
      </div>

      {viewMode === 'directory' ? (
        <>
          {/* Clean Search & Category Bar (Automatic Word Updater replaces manual Add Word) */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
            
            {/* Search Input */}
            <div className="relative w-full md:w-1/2">
              <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search word (e.g. 'No Cap', 'Rizz', 'UPI', 'OTP')..."
                className="w-full pl-10 pr-4 py-2.5 text-sm sm:text-base rounded-xl border border-slate-300 text-[#1A1A1A] focus:border-[#0D3B66] outline-none"
              />
            </div>

            {/* Category Filter Pills */}
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`px-3.5 py-2 rounded-xl font-bold text-xs sm:text-sm transition ${
                    category === cat.id
                      ? 'bg-[#0D3B66] text-white'
                      : 'bg-[#F0F5FA] hover:bg-slate-200 text-[#1A1A1A]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

          </div>

          {/* Cards Display: 2-Column Equal Grid */}
          {loading ? (
            <div className="text-center py-12 font-bold text-slate-500">
              Loading worldwide words...
            </div>
          ) : displayedGuides.length === 0 ? (
            <div className={`text-center py-12 font-bold p-8 rounded-2xl border ${
              highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'text-[#1A1A1A] bg-white'
            }`}>
              No matching terms found. Try another word or add it!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {displayedGuides.map((item) => {
                const isSaved = bookmarkedIds.includes(item.guide_id);
                const diff = (item.difficulty_level || 'easy').toLowerCase();
                return (
                <div
                  key={item.guide_id}
                  className={`p-6 rounded-3xl border shadow-sm hover:shadow-md transition flex flex-col justify-between space-y-4 ${
                    highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-2xl font-display font-black ${highContrast ? 'text-yellow-300' : 'text-[#0D3B66]'}`}>
                        "{item.term_or_app}"
                      </span>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full capitalize ${
                          diff === 'easy'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : diff === 'medium'
                              ? 'bg-blue-50 text-blue-800 border border-blue-200'
                              : 'bg-purple-50 text-purple-800 border border-purple-200'
                        }`}>
                          {diff}
                        </span>
                        <span className="text-xs font-bold px-3 py-1 bg-[#FEF3C7] text-[#92400E] rounded-full">
                          {item.category.replace('_', ' ')}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleBookmark(item.guide_id)}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                          title={isSaved ? 'Remove bookmark' : 'Save bookmark'}
                        >
                          <Heart className={`w-4 h-4 ${isSaved ? 'fill-rose-500 text-rose-500' : 'text-slate-400'}`} />
                        </button>
                      </div>
                    </div>

                    <div>
                      <p className={`text-base font-bold ${highContrast ? 'text-yellow-200' : 'text-[#1A1A1A]'}`}>{item.definition}</p>
                      <p className={`text-sm font-medium mt-1 whitespace-pre-line ${highContrast ? 'text-yellow-100' : 'text-slate-600'}`}>{item.simple_explanation}</p>
                    </div>

                    {item.example_usage && (
                      <div className={`p-3 rounded-xl border text-xs ${
                        highContrast ? 'bg-black border-yellow-400 text-yellow-200' : 'bg-[#FFFBEB] border-[#FDE68A] text-[#1A1A1A]'
                      }`}>
                        <strong>Example:</strong> "{item.example_usage}"
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => speakText(`${item.term_or_app}. Meaning: ${item.definition}. ${item.simple_explanation}`)}
                    className={`w-full py-2.5 px-4 rounded-xl font-bold flex items-center justify-center gap-2 text-sm transition ${
                      highContrast ? 'bg-yellow-400 text-black font-black' : 'bg-[#0D3B66] hover:bg-[#0B2F52] text-white'
                    }`}
                  >
                    <Volume2 className={`w-4 h-4 ${highContrast ? 'text-black' : 'text-[#FDE68A]'}`} />
                    <span>Listen to Explanation</span>
                  </button>
                </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Practice Flashcards Mode */
        <div className="max-w-xl mx-auto p-6 sm:p-8 rounded-3xl bg-white border-2 border-[#D97706] shadow-lg space-y-5 text-center">
          <div className="flex items-center justify-between border-b pb-3">
            <span className="text-xs font-black uppercase text-[#92400E] bg-[#FEF3C7] px-3 py-1 rounded-full">
              Card {guides.length > 0 ? quizIndex + 1 : 0} of {guides.length}
            </span>
            <button
              type="button"
              onClick={() => setViewMode('directory')}
              className="text-xs font-bold text-slate-500 hover:text-slate-900"
            >
              Exit ✕
            </button>
          </div>

          {guides.length > 0 ? (
            <div
              onClick={() => {
                const nextFlipped = !quizFlipped;
                setQuizFlipped(nextFlipped);
                if (nextFlipped) {
                  completeChecklistTaskById(2);
                }
              }}
              className="p-8 rounded-2xl bg-[#FFFBEB] border-2 border-[#D97706] shadow-sm cursor-pointer min-h-[200px] flex flex-col items-center justify-center space-y-3"
            >
              {!quizFlipped ? (
                <>
                  <span className="text-xs font-bold text-slate-500 uppercase">What does this word mean?</span>
                  <span className="text-4xl font-display font-black text-[#0D3B66]">
                    "{guides[quizIndex]?.term_or_app}"
                  </span>
                  <span className="text-xs font-bold text-[#92400E] bg-white px-3 py-1 rounded-full border border-[#FDE68A]">
                    👆 Tap card to flip
                  </span>
                </>
              ) : (
                <>
                  <span className="text-xs font-bold text-[#0D3B66] uppercase">Meaning:</span>
                  <p className="text-base font-bold text-[#1A1A1A]">
                    {guides[quizIndex]?.simple_explanation}
                  </p>
                  <p className="text-xs text-[#D97706] italic">
                    Example: {guides[quizIndex]?.example_usage}
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="py-6 text-slate-500">No words available.</div>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => {
                setQuizIndex((prev) => (prev > 0 ? prev - 1 : guides.length - 1));
                setQuizFlipped(false);
              }}
              className="px-4 py-2 rounded-xl font-bold bg-[#F0F5FA] text-[#1A1A1A]"
            >
              ⬅ Previous
            </button>

            <button
              type="button"
              onClick={() => {
                setQuizIndex((prev) => (prev < guides.length - 1 ? prev + 1 : 0));
                setQuizFlipped(false);
              }}
              className="px-6 py-2 rounded-xl font-black bg-[#D97706] hover:bg-[#B45309] text-white shadow"
            >
              Next Word ➔
            </button>
          </div>
        </div>
      )}

      {/* Helpful Video & Short Guides Section (Cyber Safety, Health & Daily Senior Problems) */}
      <div className={`p-6 sm:p-8 rounded-3xl border shadow-xs space-y-5 ${
        highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-white border-[#EDE7DC] text-[#1A1A1A]'
      }`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1 text-left">
            <h2 className="text-xl sm:text-2xl font-display font-black flex items-center gap-2 text-[#0D3B66]">
              <PlayCircle className="w-6 h-6 text-[#D97706]" />
              Helpful Video &amp; Short Guides for Seniors
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-slate-600">
              Quick, easy-to-follow videos on cyber safety, scam protection, senior health, and everyday phone help.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {videoCategories.map((vc) => (
              <button
                key={vc}
                type="button"
                onClick={() => setVideoFilter(vc)}
                className={`px-3 py-1.5 rounded-xl font-bold text-xs transition ${
                  videoFilter === vc
                    ? 'bg-[#D97706] text-white shadow-xs'
                    : 'bg-[#F0F5FA] hover:bg-slate-200 text-[#0D3B66]'
                }`}
              >
                {vc}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredVideos.map((vid) => (
            <div
              key={vid.id}
              className="p-5 rounded-2xl bg-[#FFFDF9] border border-[#EDE7DC] hover:border-[#D97706]/60 shadow-2xs flex flex-col justify-between space-y-4 transition"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[11px] font-black px-2.5 py-0.5 rounded-full border ${
                    vid.category === 'Cyber Safety'
                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                      : vid.category === 'Health & Wellness'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-blue-50 text-blue-800 border-blue-200'
                  }`}>
                    {vid.category}
                  </span>
                  <span className="text-[11px] font-bold text-slate-500">{vid.duration}</span>
                </div>

                <h3 className="text-base font-black text-[#0D3B66] leading-snug">
                  {vid.title}
                </h3>
                <p className="text-xs font-medium text-slate-600 leading-relaxed">
                  {vid.summary}
                </p>
              </div>

              <a
                href={vid.url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-xl bg-[#0D3B66] hover:bg-[#0B2F52] text-white font-bold text-xs flex items-center justify-center gap-2 transition shadow-xs"
              >
                <PlayCircle className="w-4 h-4 text-[#FDE68A]" />
                <span>Watch Video / Short</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </a>
            </div>
          ))}
        </div>
      </div>

      {/* Add Custom Word Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-lg w-full p-6 sm:p-7 rounded-3xl border-2 border-[#0D3B66] shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-xl font-display font-black text-[#0D3B66]">Add New Word or Tech Guide</h2>
              <button type="button" onClick={() => setShowAddModal(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            {addError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">{addError}</div>
            )}
            <form onSubmit={handleAddGuideSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Term or App Name *</label>
                <input
                  type="text"
                  value={addForm.term_or_app}
                  onChange={(e) => setAddForm({ ...addForm, term_or_app: e.target.value })}
                  placeholder="e.g. Lowkey"
                  required
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">Category</label>
                  <select
                    value={addForm.category}
                    onChange={(e) => setAddForm({ ...addForm, category: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 font-bold"
                  >
                    <option value="gen_z_slang">Gen Z Slang</option>
                    <option value="app_guide">App Guide</option>
                    <option value="digital_security">Safety Tips</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Difficulty</label>
                  <select
                    value={addForm.difficulty_level}
                    onChange={(e) => setAddForm({ ...addForm, difficulty_level: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 font-bold"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="advanced">Advanced</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">Short Definition *</label>
                <input
                  type="text"
                  value={addForm.definition}
                  onChange={(e) => setAddForm({ ...addForm, definition: e.target.value })}
                  placeholder="e.g. Secretly, quietly, or a little bit."
                  required
                  className="w-full p-2.5 rounded-xl border border-slate-300 font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Simple Senior Explanation *</label>
                <textarea
                  rows="3"
                  value={addForm.simple_explanation}
                  onChange={(e) => setAddForm({ ...addForm, simple_explanation: e.target.value })}
                  placeholder="Explain in warm everyday language..."
                  required
                  className="w-full p-2.5 rounded-xl border border-slate-300 font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Example Sentence</label>
                <input
                  type="text"
                  value={addForm.example_usage}
                  onChange={(e) => setAddForm({ ...addForm, example_usage: e.target.value })}
                  placeholder="e.g. I lowkey love afternoon naps."
                  className="w-full p-2.5 rounded-xl border border-slate-300 font-semibold"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">Cancel</button>
                <button type="submit" disabled={adding} className="px-5 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white font-black">
                  {adding ? 'Saving...' : 'Save Word'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
