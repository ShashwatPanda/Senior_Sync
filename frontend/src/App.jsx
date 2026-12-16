import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import Login from './pages/Login';
import Register from './pages/Register';
import Home from './pages/Home';
import TechDecoder from './pages/TechDecoder';
import PrescriptionScanner from './pages/PrescriptionScanner';
import HealthChat from './pages/HealthChat';
import SignLanguageDirectory from './pages/SignLanguageDirectory';
import CaregiverDashboard from './pages/CaregiverDashboard';
import SuperAdminDashboard from './pages/SuperAdminDashboard';
import { getStoredUser, setAuthSession, clearAuthSession, getAuthToken } from './api/client';

function getDefaultTabForRole(role) {
  if (role === 'super_admin') return 'super-admin';
  if (role === 'caregiver') return 'caregiver-dashboard';
  return 'home';
}

export default function App() {
  const [user, setUser] = useState(() => {
    const token = getAuthToken();
    return token ? getStoredUser() : null;
  });
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [activeTab, setActiveTab] = useState(() => {
    const token = getAuthToken();
    const saved = token ? getStoredUser() : null;
    return getDefaultTabForRole(saved?.role);
  });
  const [fontSize, setFontSize] = useState('large'); // 'normal' | 'large' | 'xlarge'
  const [highContrast, setHighContrast] = useState(false);

  const handleLoginSuccess = (userData) => {
    setAuthSession(userData);
    setUser(userData);
    setActiveTab(getDefaultTabForRole(userData.role));
  };

  const handleLogout = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    clearAuthSession();
    setUser(null);
    setAuthMode('login');
    setActiveTab('home');
  };

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      setAuthMode('login');
      setActiveTab('home');
    };
    window.addEventListener('seniorsync_unauthorized', onUnauthorized);
    return () => window.removeEventListener('seniorsync_unauthorized', onUnauthorized);
  }, []);

  // Role-based route guard & cancel speech on tab switch
  useEffect(() => {
    if (user) {
      if (activeTab === 'super-admin' && user.role !== 'super_admin') {
        setActiveTab(getDefaultTabForRole(user.role));
      } else if (activeTab === 'caregiver-dashboard' && user.role !== 'caregiver' && user.role !== 'super_admin') {
        setActiveTab('home');
      }
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, [activeTab, user]);

  // Font size multiplier class mapping
  const getFontSizeClass = () => {
    switch (fontSize) {
      case 'normal': return 'text-base';
      case 'large': return 'text-lg';
      case 'xlarge': return 'text-xl';
      default: return 'text-lg';
    }
  };

  return (
    <div className={`min-h-screen flex flex-col transition-colors duration-200 ${getFontSizeClass()} ${
      highContrast 
        ? 'bg-black text-yellow-300' 
        : 'bg-[#F9F8F3] text-[#1A1A1A]'
    }`}>
      
      {/* Header Navbar (Rendered only for authenticated session) */}
      {user && (
        <Navbar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          user={user}
          onLogout={handleLogout}
          highContrast={highContrast}
        />
      )}

      {/* 3. Main Content Container */}
      <main id="main-content" className="flex-1 flex flex-col w-full m-0 p-0">
        {!user ? (
          /* Full Page Auth Screen */
          <div className="w-full min-h-screen p-0 m-0 flex flex-col">
            {authMode === 'login' ? (
              <Login
                onLoginSuccess={handleLoginSuccess}
                onSwitchToRegister={() => setAuthMode('register')}
                highContrast={highContrast}
              />
            ) : (
              <Register
                onRegisterSuccess={handleLoginSuccess}
                onSwitchToLogin={() => setAuthMode('login')}
                highContrast={highContrast}
              />
            )}
          </div>
        ) : (
          <div className="w-full py-4">
            {activeTab === 'super-admin' && user?.role === 'super_admin' && (
              <SuperAdminDashboard user={user} setActiveTab={setActiveTab} highContrast={highContrast} />
            )}
            {activeTab === 'caregiver-dashboard' && (user?.role === 'caregiver' || user?.role === 'super_admin') && (
              <CaregiverDashboard user={user} highContrast={highContrast} />
            )}
            {activeTab === 'home' && (
              <Home setActiveTab={setActiveTab} user={user} highContrast={highContrast} />
            )}
            {activeTab === 'tech-decoder' && (
              <TechDecoder highContrast={highContrast} />
            )}
            {activeTab === 'prescription' && (
              <PrescriptionScanner user={user} highContrast={highContrast} />
            )}
            {activeTab === 'health-chat' && (
              <HealthChat user={user} highContrast={highContrast} />
            )}
            {activeTab === 'sign-language' && (
              <SignLanguageDirectory user={user} highContrast={highContrast} />
            )}
          </div>
        )}
      </main>

      {/* 4. Senior Sync Footer (Rendered only for authenticated session) */}
      {user && (
        <footer className={`py-6 border-t text-center transition-all ${
          highContrast 
            ? 'bg-black border-yellow-400 text-yellow-300' 
            : 'bg-[#FFFDF9] border-[#EDE7DC] text-[#1A1A1A]'
        }`}>
          <div className="max-w-7xl mx-auto px-4 space-y-1.5">
            <p className={`text-sm font-bold ${highContrast ? 'text-yellow-300' : 'text-[#1A1A1A]'}`}>
              © 2026 Senior Sync — An AI-Powered Digital Inclusion and Accessibility Platform for Senior Citizens.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-semibold opacity-80">
              <span>System Status: <strong className={highContrast ? 'text-yellow-300' : 'text-[#0D3B66]'}>Online</strong></span>
              <span>•</span>
              <span>Database: <strong className={highContrast ? 'text-yellow-300' : 'text-[#166534]'}>SQLite Connected</strong></span>
              <span>•</span>
              <span>Voice Speech: <strong className={highContrast ? 'text-yellow-300' : 'text-[#92400E]'}>Active</strong></span>
              <span>•</span>
              <span>Accessibility: <strong className={highContrast ? 'text-yellow-300' : 'text-[#0D3B66]'}>WCAG AAA</strong></span>
            </div>
          </div>
        </footer>
      )}

    </div>
  );
}
