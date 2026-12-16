import React, { useState, useEffect } from 'react';
import { 
  Hand, Search, AlertTriangle, Volume2, Heart, 
  Sparkles, X, MessageCircle, Stethoscope, Star, 
  ExternalLink, CheckCircle2, Bookmark, Info, RotateCcw, PlayCircle
} from 'lucide-react';
import { api } from '../api/client';
import { completeChecklistTaskById } from '../utils/checklist';

export default function SignLanguageDirectory({ user, highContrast }) {
  const [signs, setSigns] = useState([]);
  const [categories, setCategories] = useState([
    { category_id: 1, category_name: 'Daily Communication' },
    { category_id: 2, category_name: 'Healthcare' },
    { category_id: 3, category_name: 'Emergency' }
  ]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('senior_sync_sign_favs')) || [];
    } catch {
      return [];
    }
  });
  const [selectedSign, setSelectedSign] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadCategories();
    loadSigns();
    api.getBookmarks('sign_language')
      .then((rows) => {
        if (Array.isArray(rows)) {
          const ids = rows.map((r) => r.item_id);
          setFavorites(ids);
          localStorage.setItem('senior_sync_sign_favs', JSON.stringify(ids));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadSigns();
  }, [selectedCategory, search, emergencyOnly]);

  const loadCategories = async () => {
    try {
      const data = await api.getSignCategories();
      if (Array.isArray(data) && data.length > 0) {
        setCategories(data);
      }
    } catch (err) {
      console.error("Error loading sign categories:", err);
    }
  };

  const loadSigns = async () => {
    setLoading(true);
    try {
      const isEmerg = emergencyOnly ? 1 : null;
      // Pass category_id if chosen, or empty string for All
      const catParam = selectedCategory === 'All' ? '' : selectedCategory;
      const data = await api.getSigns(catParam, isEmerg, search);
      setSigns(data || []);
    } catch (err) {
      console.error("Error loading signs:", err);
    } finally {
      setLoading(false);
    }
  };

  const toggleFavorite = async (signId) => {
    let updated;
    if (favorites.includes(signId)) {
      updated = favorites.filter(id => id !== signId);
    } else {
      updated = [...favorites, signId];
    }
    setFavorites(updated);
    localStorage.setItem('senior_sync_sign_favs', JSON.stringify(updated));
    try {
      await api.toggleBookmark(user ? user.user_id : 1, signId);
    } catch (e) {
      console.warn('Could not sync bookmark with server:', e);
    }
  };

  useEffect(() => {
    if (selectedSign) {
      completeChecklistTaskById(4);
    }
  }, [selectedSign]);

  const speakText = (text) => {
    completeChecklistTaskById(4);
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.85; // Senior-friendly, clear pacing
      window.speechSynthesis.speak(utterance);
    }
  };

  const resetFilters = () => {
    setSelectedCategory('All');
    setEmergencyOnly(false);
    setSearch('');
    setFavoritesOnly(false);
  };

  // Filtered signs including favorites toggle
  const displayedSigns = signs.filter(s => {
    if (favoritesOnly && !favorites.includes(s.sign_id)) {
      return false;
    }
    return true;
  });

  const getImageSrc = (url) => {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
      return url;
    }
    return `http://127.0.0.1:8000${url.startsWith('/') ? '' : '/'}${url}`;
  };

  const getCategoryIcon = (catName) => {
    if (catName === 'Emergency') return <AlertTriangle className="w-4 h-4 text-rose-500" />;
    if (catName === 'Healthcare') return <Stethoscope className="w-4 h-4 text-emerald-600" />;
    return <MessageCircle className="w-4 h-4 text-[#0D3B66]" />;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 animate-fadeIn">
      
      {/* Module Header Banner */}
      <div className={`p-6 sm:p-8 rounded-3xl shadow-xs border ${
        highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-[#FAF8F5] text-[#1A1A1A] border-[#E5DFD5]'
      }`}>
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center md:text-left">
            <h1 className="text-2xl sm:text-3xl font-display font-black flex items-center gap-2.5 justify-center md:justify-start text-[#0D3B66]">
              <Hand className="w-8 h-8 text-[#D97706]" />
              Sign Language &amp; Gesture Directory
            </h1>
            <p className="text-sm sm:text-base font-semibold text-[#1A1A1A]/80">
              Visual illustrated hand gestures for everyday communication, healthcare, and emergency safety.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFavoritesOnly(!favoritesOnly)}
              className={`px-4 py-2.5 rounded-2xl font-bold text-xs sm:text-sm flex items-center gap-1.5 transition shadow-xs ${
                favoritesOnly
                  ? 'bg-[#D97706] text-white'
                  : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Heart className={`w-4 h-4 ${favoritesOnly ? 'fill-white' : 'text-[#D97706]'}`} />
              <span>{favoritesOnly ? 'Showing Bookmarks' : `Bookmarks (${favorites.length})`}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Search & Category Filter Navigation */}
      <div className={`p-5 sm:p-6 rounded-3xl border shadow-sm space-y-4 ${
        highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-white border-slate-200'
      }`}>
        
        {/* Search Input Bar */}
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-5 h-5 absolute left-3.5 top-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search sign gesture (e.g., 'Hello', 'Doctor', 'Help', 'Water', 'Emergency')..."
              className={`w-full pl-11 pr-4 py-3 rounded-2xl border text-sm sm:text-base font-bold outline-none transition ${
                highContrast 
                  ? 'bg-black text-yellow-300 border-yellow-400 placeholder-yellow-700' 
                  : 'bg-[#F9F8F3] border-slate-300 text-[#1A1A1A] focus:border-[#0D3B66] focus:bg-white'
              }`}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            )}
          </div>

          {/* Emergency SOS Filter Button */}
          <button
            type="button"
            onClick={() => {
              const next = !emergencyOnly;
              setEmergencyOnly(next);
              if (next) setSelectedCategory('All');
            }}
            className={`w-full sm:w-auto px-5 py-3 rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition ${
              emergencyOnly
                ? 'bg-[#B91C1C] text-white shadow-md'
                : 'bg-rose-50 text-rose-800 hover:bg-rose-100 border border-rose-300'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            <span>{emergencyOnly ? 'Showing SOS Signs Only' : '🚨 Emergency Signs'}</span>
          </button>
        </div>

        {/* Dynamic Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => { setSelectedCategory('All'); setEmergencyOnly(false); }}
            className={`px-4 py-2.5 rounded-xl font-black text-xs sm:text-sm transition flex items-center gap-1.5 ${
              selectedCategory === 'All' && !emergencyOnly
                ? highContrast ? 'bg-yellow-400 text-black' : 'bg-[#0D3B66] text-white shadow-sm'
                : 'bg-[#F0F5FA] hover:bg-slate-200 text-slate-700'
            }`}
          >
            <span>📚 All Signs</span>
          </button>

          {categories.map((cat) => {
            const isSelected = !emergencyOnly && (
              selectedCategory === cat.category_id || 
              selectedCategory === cat.category_name ||
              String(selectedCategory) === String(cat.category_id)
            );

            return (
              <button
                key={cat.category_id}
                type="button"
                onClick={() => { 
                  setSelectedCategory(cat.category_id); 
                  setEmergencyOnly(false); 
                }}
                className={`px-4 py-2.5 rounded-xl font-black text-xs sm:text-sm flex items-center gap-2 transition ${
                  isSelected
                    ? highContrast ? 'bg-yellow-400 text-black' : 'bg-[#0D3B66] text-white shadow-sm'
                    : 'bg-[#F0F5FA] hover:bg-slate-200 text-slate-700'
                }`}
              >
                {getCategoryIcon(cat.category_name)}
                <span>{cat.category_name}</span>
              </button>
            );
          })}

          {(selectedCategory !== 'All' || emergencyOnly || search || favoritesOnly) && (
            <button
              type="button"
              onClick={resetFilters}
              className="ml-auto px-3 py-1.5 rounded-lg text-xs font-bold text-slate-500 hover:text-[#0D3B66] flex items-center gap-1 hover:bg-slate-100 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>

      </div>

      {/* Grid of Gesture Cards with Actual Media Images */}
      {loading ? (
        <div className="text-center py-16 font-bold text-slate-500 animate-pulse">
          Loading sign language gestures...
        </div>
      ) : displayedSigns.length === 0 ? (
        <div className="text-center py-16 text-[#1A1A1A] font-bold bg-white p-8 rounded-3xl border space-y-3">
          <p className="text-lg">No matching sign language gestures found.</p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 bg-[#0D3B66] text-white rounded-xl text-sm font-bold shadow-xs"
          >
            Show All Signs
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {displayedSigns.map((s) => {
            const isFav = favorites.includes(s.sign_id);
            const isEmerg = s.is_emergency === 1 || s.category_name === 'Emergency';

            return (
              <div
                key={s.sign_id}
                className={`p-5 rounded-3xl border-2 transition-all duration-200 hover:shadow-lg flex flex-col justify-between space-y-4 ${
                  highContrast
                    ? 'bg-black border-yellow-400 text-yellow-300'
                    : isEmerg
                      ? 'bg-white border-rose-200 hover:border-rose-400 shadow-xs'
                      : 'bg-white border-slate-200 hover:border-[#BAD0E6] shadow-xs'
                }`}
              >
                <div className="space-y-3">
                  
                  {/* Image Frame with Badge Overlay */}
                  <div 
                    onClick={() => setSelectedSign(s)}
                    className="relative w-full h-48 rounded-2xl overflow-hidden bg-slate-50 border border-slate-200 cursor-pointer group flex items-center justify-center"
                  >
                    {s.image_url ? (
                      <img
                        src={getImageSrc(s.image_url)}
                        alt={`Sign for ${s.sign_name}`}
                        className="w-full h-full object-contain p-2 group-hover:scale-105 transition duration-300"
                        onError={(e) => {
                          e.target.style.display = 'none';
                        }}
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-2 text-center px-4">
                        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center border ${
                          isEmerg ? 'bg-rose-50 text-[#B91C1C] border-rose-200' : 'bg-[#FEF3C7] text-[#D97706] border-[#FDE68A]'
                        }`}>
                          <Hand className="w-7 h-7" />
                        </div>
                        <span className="text-sm font-black text-[#0D3B66]">{s.sign_name}</span>
                        <span className="text-[11px] font-semibold text-slate-500">Tap for gesture &amp; YouTube guide</span>
                      </div>
                    )}

                    {/* Bookmark Heart Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavorite(s.sign_id);
                      }}
                      className="absolute top-2.5 right-2.5 p-2 rounded-xl bg-white/90 backdrop-blur-xs hover:bg-white shadow transition"
                      title={isFav ? "Remove bookmark" : "Add to bookmarks"}
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'text-rose-600 fill-rose-600' : 'text-slate-400'}`} />
                    </button>

                    {/* Category / Emergency Tag */}
                    <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5">
                      <span className={`px-2.5 py-1 rounded-lg font-black text-[11px] shadow-xs ${
                        isEmerg
                          ? 'bg-[#B91C1C] text-white'
                          : 'bg-[#0D3B66] text-white'
                      }`}>
                        {s.category_name || (isEmerg ? 'Emergency' : 'Gesture')}
                      </span>
                    </div>
                  </div>

                  {/* Title and Meaning */}
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className={`text-2xl font-display font-black ${
                        highContrast ? 'text-yellow-300' : 'text-[#0D3B66]'
                      }`}>
                        "{s.sign_name}"
                      </h3>
                      <button
                        type="button"
                        onClick={() => setSelectedSign(s)}
                        className="text-xs font-bold text-slate-500 hover:text-[#0D3B66] flex items-center gap-0.5"
                      >
                        Details <Info className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="text-sm font-bold text-slate-800 mt-1">
                      {s.meaning_description}
                    </p>

                    {s.usage_context && (
                      <p className="text-xs font-semibold text-slate-500 mt-1">
                        📍 <strong>Usage:</strong> {s.usage_context}
                      </p>
                    )}
                  </div>

                </div>

                {/* Audio & YouTube Video Action Buttons */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => speakText(`${s.sign_name}. Sign Gesture: ${s.meaning_description}. Usage: ${s.usage_context || ''}`)}
                      className={`flex-1 py-2.5 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-2 transition ${
                        highContrast
                          ? 'bg-yellow-400 text-black hover:bg-yellow-300'
                          : isEmerg
                            ? 'bg-[#B91C1C] hover:bg-[#991B1B] text-white'
                            : 'bg-[#0D3B66] hover:bg-[#0B2F52] text-white'
                      }`}
                    >
                      <Volume2 className="w-4 h-4 text-[#FDE68A]" />
                      <span>🔊 Listen to Gesture Guide</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedSign(s)}
                      className="p-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 transition"
                      title="Enlarge & Details"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </button>
                  </div>

                  {s.video_url && (
                    <a
                      href={s.video_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => completeChecklistTaskById(4)}
                      className="w-full py-2 px-3 rounded-xl font-bold text-xs bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] flex items-center justify-center gap-1.5 transition"
                    >
                      <PlayCircle className="w-4 h-4 text-[#D97706]" />
                      <span>Watch YouTube Video Tutorial</span>
                      <ExternalLink className="w-3 h-3 opacity-75" />
                    </a>
                  )}
                </div>

              </div>
            );
          })}
        </div>
      )}

      {/* Large Detail Modal on Click */}
      {selectedSign && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className={`max-w-lg w-full p-6 sm:p-8 rounded-3xl shadow-2xl border-2 space-y-5 max-h-[90vh] overflow-y-auto ${
            highContrast
              ? 'bg-black border-yellow-400 text-yellow-300'
              : 'bg-white border-[#0D3B66] text-[#1A1A1A]'
          }`}>
            
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <span className="text-xs font-black uppercase text-[#D97706] tracking-wide">
                  {selectedSign.category_name || 'Sign Gesture Guide'}
                </span>
                <h2 className="text-3xl font-display font-black text-[#0D3B66]">
                  "{selectedSign.sign_name}"
                </h2>
              </div>
              <button 
                type="button" 
                onClick={() => setSelectedSign(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 font-bold"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Large Image View */}
            <div className="w-full h-64 rounded-2xl bg-slate-50 border border-slate-200 overflow-hidden flex items-center justify-center p-2">
              {selectedSign.image_url ? (
                <img
                  src={getImageSrc(selectedSign.image_url)}
                  alt={selectedSign.sign_name}
                  className="w-full h-full object-contain"
                  onError={(e) => {
                    e.target.style.display = 'none';
                  }}
                />
              ) : (
                <div className="flex flex-col items-center justify-center gap-2 text-center px-4">
                  <div className="w-16 h-16 rounded-2xl bg-[#FEF3C7] text-[#D97706] border border-[#FDE68A] flex items-center justify-center">
                    <Hand className="w-9 h-9" />
                  </div>
                  <span className="text-base font-black text-[#0D3B66]">{selectedSign.sign_name}</span>
                </div>
              )}
            </div>

            {/* Explanations */}
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-[#F0F5FA] border border-[#BAD0E6]">
                <h4 className="text-xs font-black uppercase text-[#0D3B66] mb-1">
                  How to perform this sign:
                </h4>
                <p className="text-base font-bold text-slate-900">
                  {selectedSign.meaning_description}
                </p>
              </div>

              {selectedSign.usage_context && (
                <div className="p-4 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A]">
                  <h4 className="text-xs font-black uppercase text-[#92400E] mb-1">
                    When to use:
                  </h4>
                  <p className="text-sm font-semibold text-slate-800">
                    {selectedSign.usage_context}
                  </p>
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="pt-2 space-y-2.5">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => speakText(`${selectedSign.sign_name}. Gesture guide: ${selectedSign.meaning_description}. Usage: ${selectedSign.usage_context || ''}`)}
                  className="flex-1 py-3 px-4 rounded-2xl font-black text-sm bg-[#0D3B66] hover:bg-[#0B2F52] text-white flex items-center justify-center gap-2 shadow transition"
                >
                  <Volume2 className="w-4 h-4 text-[#FDE68A]" />
                  <span>Listen to Instructions</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleFavorite(selectedSign.sign_id)}
                  className={`py-3 px-4 rounded-2xl font-bold text-sm border flex items-center gap-1.5 transition ${
                    favorites.includes(selectedSign.sign_id)
                      ? 'bg-rose-50 text-rose-800 border-rose-300'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${favorites.includes(selectedSign.sign_id) ? 'fill-rose-600 text-rose-600' : ''}`} />
                  <span>{favorites.includes(selectedSign.sign_id) ? 'Bookmarked' : 'Bookmark'}</span>
                </button>
              </div>

              {selectedSign.video_url && (
                <a
                  href={selectedSign.video_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => completeChecklistTaskById(4)}
                  className="w-full py-3 px-4 rounded-2xl font-black text-sm bg-[#D97706] hover:bg-[#B45309] text-white flex items-center justify-center gap-2 shadow transition"
                >
                  <PlayCircle className="w-5 h-5" />
                  <span>Watch YouTube Video Tutorial</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
