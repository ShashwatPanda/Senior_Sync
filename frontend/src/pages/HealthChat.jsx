import React, { useState, useEffect, useRef } from 'react';
import { 
  Stethoscope, Send, Volume2, Bot, Copy, Check, 
  Image as ImageIcon, X
} from 'lucide-react';
import { api } from '../api/client';

export default function HealthChat({ user, highContrast }) {
  const [messages, setMessages] = useState([
    {
      sender: 'assistant',
      message_text: "Hello! I am your SeniorSync Medicine & Prescription AI Assistant. You can ask me any question about your medications, doctor prescriptions (including medical shorthand like PO, TID, PRN), dosages, side effects, or general health. You can also upload a photo of your prescription to have me explain it in simple everyday words!",
      simplified_summary: "Key Advice: Type your medicine question below or upload a prescription photo.",
      safety_disclaimer: "SeniorSync AI provides general self-care and medication guidance only. Always verify with your personal doctor or pharmacist before changing routines.",
      ai_source: "SeniorSync Clinical AI"
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState(null);

  // Optional Prescription Image Attachment
  const [attachedImage, setAttachedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);

  const fileInputRef = useRef(null);
  const chatEndRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleImageSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
      if (!allowed.includes(file.type) || file.size > 10 * 1024 * 1024) {
        alert('Please upload a valid PNG/JPG/WEBP image under 10 MB.');
        return;
      }
      setAttachedImage(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const removeAttachedImage = () => {
    setAttachedImage(null);
    setImagePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSend = async (textToSend) => {
    const text = textToSend || input;
    if (!text.trim() && !imagePreview) return;

    const userMsg = { 
      sender: 'user', 
      message_text: text || "Please analyze and explain this attached prescription photo.",
      image: imagePreview 
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    const currentImg = imagePreview;
    removeAttachedImage();
    setLoading(true);

    try {
      const res = await api.sendChatMessage(
        user ? user.user_id : 1, 
        userMsg.message_text, 
        '',
        currentImg || ''
      );
      setMessages((prev) => [...prev, res]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          sender: 'assistant',
          message_text: 'I apologize, the connection failed. Please ensure the Python server is running on port 8000.',
          safety_disclaimer: 'Connection notice',
          ai_source: 'System'
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const speakText = (text) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.85; // Senior-friendly, calm cadence
      window.speechSynthesis.speak(utterance);
    }
  };

  const copyToClipboard = (text, idx) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 animate-fadeIn">
      
      {/* Module Title Banner */}
      <div className={`p-6 sm:p-7 rounded-3xl shadow-xs border ${
        highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-[#FAF8F5] text-[#1A1A1A] border-[#E5DFD5]'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-display font-black flex items-center gap-2.5 text-[#0D3B66]">
              <Stethoscope className="w-8 h-8 text-[#D97706]" />
              AI Medicine &amp; Health Assistant
            </h1>
            <p className="text-sm sm:text-base font-semibold text-slate-600">
              Plain-language explanation of prescriptions, medicine dosages, interactions, and daily self-care.
            </p>
          </div>
        </div>
      </div>

      {/* Quick Topic Shortcuts */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          'Explain Metformin',
          'What does PO TID PC mean?',
          'Blood Pressure Tips',
          'Joint Pain Relief',
        ].map((topic) => (
          <button
            key={topic}
            type="button"
            disabled={loading}
            onClick={() => handleSend(topic)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              highContrast
                ? 'bg-black border-yellow-400 text-yellow-300 hover:bg-yellow-950'
                : 'bg-white hover:bg-[#FEF3C7] text-[#0D3B66] border-slate-200 hover:border-[#FDE68A]'
            }`}
          >
            💡 {topic}
          </button>
        ))}
      </div>

      {/* Chat Messages Log */}
      <div className={`p-5 sm:p-6 rounded-3xl border shadow-sm min-h-[420px] max-h-[540px] overflow-y-auto space-y-5 ${
        highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-white border-slate-200'
      }`}>
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex items-start gap-3 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.sender === 'assistant' && (
              <div className="w-9 h-9 rounded-xl bg-[#0D3B66] text-white flex items-center justify-center font-bold text-base flex-shrink-0 shadow-xs">
                🤖
              </div>
            )}

            <div className={`max-w-xl p-4 sm:p-5 rounded-2xl space-y-3 ${
              msg.sender === 'user'
                ? 'bg-[#0D3B66] text-white font-bold text-sm sm:text-base'
                : 'bg-[#F9F9F9] text-[#1A1A1A] border border-slate-200 text-sm sm:text-base'
            }`}>
              
              {/* User Attached Image preview if present */}
              {msg.image && (
                <div className="mb-2 rounded-xl overflow-hidden border border-white/20 max-w-[200px]">
                  <img src={msg.image} alt="User prescription upload" className="w-full h-auto object-cover" />
                </div>
              )}

              {/* Source Badge for Assistant messages */}
              {msg.sender === 'assistant' && msg.ai_source && (
                <div className="flex items-center gap-1.5 mb-1">
                  <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md ${
                    msg.ai_source.includes('Gemini') 
                      ? 'bg-purple-100 text-purple-800 border border-purple-200' 
                      : 'bg-blue-100 text-blue-800 border border-blue-200'
                  }`}>
                    ⚡ {msg.ai_source}
                  </span>
                </div>
              )}

              {/* Message Content */}
              <div className="leading-relaxed whitespace-pre-line">
                {msg.message_text}
              </div>

              {/* Key Action Points if parsed */}
              {msg.key_points && msg.key_points.length > 0 && (
                <div className="p-3 bg-[#F0F5FA] rounded-xl border border-[#BAD0E6] space-y-1">
                  <span className="text-xs font-black uppercase text-[#0D3B66] block">Key Instructions:</span>
                  <ul className="text-xs font-semibold text-slate-800 space-y-0.5">
                    {msg.key_points.map((pt, pIdx) => (
                      <li key={pIdx} className="flex items-center gap-1.5">
                        <span className="text-[#D97706]">•</span>
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Simplified 1-sentence Takeaway */}
              {msg.simplified_summary && (
                <div className="p-2.5 bg-[#F0FDF4] rounded-xl border border-[#86EFAC] text-[#14532D] text-xs font-bold flex items-start gap-1.5">
                  <span className="flex-shrink-0">💡</span>
                  <span>{msg.simplified_summary}</span>
                </div>
              )}

              {/* Safety Warning */}
              {msg.safety_disclaimer && (
                <p className="text-[11px] text-[#92400E] bg-[#FFFBEB] p-2.5 rounded-lg border border-[#FDE68A] flex items-start gap-1.5">
                  <span className="flex-shrink-0">⚠️</span>
                  <span>{msg.safety_disclaimer}</span>
                </p>
              )}

              {/* Bottom Actions for Assistant */}
              {msg.sender === 'assistant' && (
                <div className="flex items-center gap-2 pt-2 border-t border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => speakText(`${msg.message_text}. ${msg.simplified_summary || ''}`)}
                    className="text-xs font-bold text-[#0D3B66] flex items-center gap-1 hover:underline"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#D97706]" />
                    <span>Listen</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => copyToClipboard(msg.message_text, idx)}
                    className="text-xs text-slate-500 hover:text-slate-900 flex items-center gap-1 ml-3"
                  >
                    {copiedIndex === idx ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedIndex === idx ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              )}
            </div>

            {msg.sender === 'user' && (
              <div className="w-9 h-9 rounded-xl bg-[#D97706] text-white flex items-center justify-center font-bold text-base flex-shrink-0 shadow-xs">
                👵
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2.5 text-xs font-bold text-[#0D3B66] p-3.5 bg-[#F0F5FA] rounded-xl w-max animate-pulse">
            <Bot className="w-4 h-4 animate-spin text-[#D97706]" />
            Analyzing prescription and medicine details with AI...
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* Image Preview Tag before sending */}
      {imagePreview && (
        <div className="flex items-center gap-3 p-2.5 bg-white border border-slate-200 rounded-2xl w-max shadow-xs">
          <img src={imagePreview} alt="Selected prescription" className="w-12 h-12 object-cover rounded-lg border" />
          <div className="text-xs font-bold text-slate-700">
            <span>Prescription photo attached</span>
          </div>
          <button
            type="button"
            onClick={removeAttachedImage}
            className="p-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Input Row with Camera/Photo Attachment and Send */}
      <form
        onSubmit={(e) => { e.preventDefault(); handleSend(); }}
        className="flex items-center gap-2"
      >
        {/* Hidden file input for prescription photo */}
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleImageSelect}
          accept="image/*"
          className="hidden"
        />

        {/* Prescription Photo Attachment Button */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="p-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 hover:text-[#0D3B66] shadow-xs transition"
          title="Attach prescription photo"
        >
          <ImageIcon className="w-5 h-5 text-[#D97706]" />
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask any prescription, pill, or symptom question (e.g., 'What is Metformin?')..."
          className="flex-1 p-3.5 text-sm sm:text-base rounded-xl border border-slate-300 text-[#1A1A1A] focus:border-[#0D3B66] outline-none shadow-xs"
        />

        <button
          type="submit"
          disabled={loading || (!input.trim() && !imagePreview)}
          className="py-3.5 px-6 rounded-xl font-bold text-sm sm:text-base bg-[#0D3B66] hover:bg-[#0B2F52] text-white shadow flex items-center gap-1.5 transition disabled:opacity-50"
        >
          <Send className="w-4 h-4 text-[#FDE68A]" />
          <span>Ask</span>
        </button>
      </form>

    </div>
  );
}
