import React, { useState } from 'react';
import { Heart, MessageSquare, Pill, Stethoscope, Hand, LogOut, Menu, X, Users, Shield } from 'lucide-react';

export default function Navbar({ activeTab, setActiveTab, user, onLogout, highContrast }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isSuperAdmin = user?.role === 'super_admin';
  const isCaregiver = user?.role === 'caregiver';

  const navItems = isSuperAdmin ? [
    { id: 'super-admin', label: 'Admin', icon: Shield },
    { id: 'caregiver-dashboard', label: 'Caregiver', icon: Users },
    { id: 'home', label: 'Senior', icon: Heart },
    { id: 'tech-decoder', label: 'Tech', icon: MessageSquare },
    { id: 'prescription', label: 'Meds', icon: Pill },
    { id: 'health-chat', label: 'Health AI', icon: Stethoscope },
    { id: 'sign-language', label: 'Signs', icon: Hand },
  ] : isCaregiver ? [
    { id: 'caregiver-dashboard', label: 'Caregiver Portal', icon: Users },
    { id: 'home', label: 'Senior Screen', icon: Heart },
    { id: 'prescription', label: 'Medications', icon: Pill },
    { id: 'health-chat', label: 'AI Health Chat', icon: Stethoscope },
    { id: 'sign-language', label: 'Sign Directory', icon: Hand },
  ] : [
    { id: 'home', label: 'Dashboard', icon: Heart },
    { id: 'tech-decoder', label: 'Tech & Slang', icon: MessageSquare },
    { id: 'prescription', label: 'Medications', icon: Pill },
    { id: 'health-chat', label: 'AI Health Chat', icon: Stethoscope },
    { id: 'sign-language', label: 'Sign Language', icon: Hand },
  ];

  const handleTabClick = (tabId) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
  };

  return (
    <nav className={`border-b sticky top-0 z-40 transition-all duration-200 ${
      highContrast 
        ? 'bg-black border-yellow-400 text-yellow-300 shadow-md' 
        : 'bg-white/95 backdrop-blur-md border-[#EDE7DC] text-[#1A1A1A] shadow-xs'
    }`}>
      {/* Increased Width - Wide Fluid Container */}
      <div className="w-full px-6 sm:px-10 lg:px-12">
        <div className="flex items-center justify-between h-16">
          
          {/* Brand Logo */}
          <button 
            type="button"
            onClick={() => handleTabClick(isSuperAdmin ? 'super-admin' : isCaregiver ? 'caregiver-dashboard' : 'home')} 
            className="flex items-center gap-2.5 text-left group focus:outline-none flex-shrink-0"
          >
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white text-xl font-black shadow-sm group-hover:scale-105 transition flex-shrink-0 ${
              highContrast ? 'bg-yellow-400 text-black font-black' : 'bg-[#0D3B66]'
            }`}>
              {isSuperAdmin ? '🛡️' : isCaregiver ? '🩺' : '👵'}
            </div>
            <div className="whitespace-nowrap">
              <span className={`text-xl font-display font-black tracking-tight ${highContrast ? 'text-yellow-400' : 'text-[#0D3B66]'}`}>
                Senior<span className={highContrast ? 'text-yellow-300' : 'text-[#D97706]'}>Sync</span>
              </span>
            </div>
          </button>

          {/* Desktop Navigation Links */}
          <div className={`hidden lg:flex items-center gap-1 p-1 rounded-xl border ${
            highContrast ? 'bg-black border-yellow-400' : 'bg-white border-slate-200 shadow-2xs'
          }`}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabClick(item.id)}
                  className={`flex items-center gap-1.5 whitespace-nowrap ${isSuperAdmin ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-sm'} rounded-lg font-bold transition ${
                    isActive
                      ? highContrast
                        ? 'bg-yellow-400 text-black shadow font-black'
                        : 'bg-[#0D3B66] text-white shadow font-black'
                      : highContrast
                        ? 'text-yellow-300 hover:bg-yellow-950 font-bold'
                        : 'text-[#1A1A1A] hover:text-[#0D3B66] hover:bg-slate-100'
                  }`}
                >
                  <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? (highContrast ? 'text-black' : 'text-[#FDE68A]') : (highContrast ? 'text-yellow-400' : 'text-[#0D3B66]')}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* User Profile & Actions */}
          <div className="flex items-center gap-2.5 flex-shrink-0">
            {user && (
              <div className="flex items-center gap-2">
                <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F0F5FA] border border-slate-200 text-xs font-bold whitespace-nowrap">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0"></span>
                  <span>{user.full_name}</span>
                </div>

                <button
                  type="button"
                  onClick={onLogout}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 transition"
                  title="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Exit</span>
                </button>
              </div>
            )}

            {/* Mobile Hamburger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 bg-[#F0F5FA] text-[#0D3B66]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>

        </div>

        {/* Mobile Dropdown */}
        {mobileMenuOpen && (
          <div className="lg:hidden py-3 border-t border-slate-200 grid grid-cols-2 gap-2 animate-fadeIn">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabClick(item.id)}
                  className={`flex items-center gap-2 p-3 rounded-xl font-bold text-xs transition ${
                    isActive
                      ? 'bg-[#0D3B66] text-white shadow'
                      : 'bg-[#F9F9F9] hover:bg-slate-100 text-[#1A1A1A] border border-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

      </div>
    </nav>
  );
}
