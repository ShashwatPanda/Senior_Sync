import React, { useState, useEffect } from 'react';
import { Volume2, Eye, Type, Play, Square } from 'lucide-react';

export default function SeniorAccessibilityBar({ 
  fontSize, 
  setFontSize, 
  highContrast, 
  setHighContrast
}) {
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    return () => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakPage = () => {
    if (!('speechSynthesis' in window)) {
      alert("Audio reader is not supported on this browser.");
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    } else {
      window.speechSynthesis.cancel();
      const textToRead = document.getElementById('main-content')?.innerText || 
        "Welcome to SeniorSync! An accessible, simple digital and healthcare assistant for seniors.";
      
      const utterance = new SpeechSynthesisUtterance(textToRead);
      utterance.rate = 0.85;
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      
      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    }
  };

  return (
    <div 
      className={`py-2 px-4 sm:px-8 border-b transition-colors duration-200 ${
        highContrast 
          ? 'bg-black border-yellow-400 text-yellow-300' 
          : 'bg-[#F9F8F3] border-[#EDE7DC] text-[#1A1A1A] shadow-xs'
      }`}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        
        {/* Simple Brand Note */}
        <div className="flex items-center gap-2">
          <span className="font-display font-black text-sm tracking-wide text-[#0D3B66]">
            SeniorSync
          </span>
          <span className="hidden sm:inline text-xs text-[#D97706] font-bold">
            • Easy &amp; Accessible
          </span>
        </div>

        {/* Simplified Essential Controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          
          {/* Font Resizer */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            <span className="text-xs font-bold px-2 text-slate-600 hidden xs:inline">Text:</span>
            
            <button
              type="button"
              onClick={() => setFontSize('normal')}
              className={`px-2.5 py-1 text-xs rounded-lg font-bold transition ${
                fontSize === 'normal' 
                  ? 'bg-[#D97706] text-white shadow font-black' 
                  : 'text-slate-700 hover:bg-slate-200'
              }`}
            >
              A Standard
            </button>

            <button
              type="button"
              onClick={() => setFontSize('large')}
              className={`px-2.5 py-1 text-xs rounded-lg font-bold transition ${
                fontSize === 'large' 
                  ? 'bg-[#D97706] text-white shadow font-black' 
                  : 'text-slate-700 hover:bg-slate-200'
              }`}
            >
              A+ Large
            </button>

            <button
              type="button"
              onClick={() => setFontSize('xlarge')}
              className={`px-2.5 py-1 text-xs rounded-lg font-bold transition ${
                fontSize === 'xlarge' 
                  ? 'bg-[#D97706] text-white shadow font-black' 
                  : 'text-slate-700 hover:bg-slate-200'
              }`}
            >
              A++ XL
            </button>
          </div>

          {/* Read Aloud Button */}
          <button
            type="button"
            onClick={speakPage}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-bold text-xs sm:text-sm shadow-xs transition transform active:scale-95 ${
              isSpeaking
                ? 'bg-rose-600 text-white animate-pulse'
                : 'bg-[#D97706] hover:bg-[#B45309] text-white'
            }`}
          >
            {isSpeaking ? <Square className="w-3.5 h-3.5 fill-white" /> : <Play className="w-3.5 h-3.5 fill-white" />}
            <span>{isSpeaking ? 'Stop Audio' : '🔊 Read Aloud'}</span>
          </button>

          {/* High Contrast */}
          <button
            type="button"
            onClick={() => setHighContrast(!highContrast)}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold text-xs sm:text-sm border transition ${
              highContrast
                ? 'bg-yellow-400 text-black border-yellow-300 font-black'
                : 'bg-white text-[#0D3B66] border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Eye className="w-3.5 h-3.5 text-[#0D3B66]" />
            <span className="hidden sm:inline">{highContrast ? 'Contrast ON' : 'High Contrast'}</span>
          </button>

        </div>

      </div>
    </div>
  );
}
