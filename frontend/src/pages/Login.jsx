import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { api } from '../api/client';

export default function Login({ onLoginSuccess, onSwitchToRegister }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [adminMode, setAdminMode] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login({ email, password });
      onLoginSuccess(res);
    } catch (err) {
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await api.demoLogin();
      onLoginSuccess(res);
    } catch (err) {
      setError(err.message || 'Demo login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container d-flex flex-column flex-lg-row w-100 min-vh-100 m-0 p-0 position-relative">
      
      {/* Left Panel: Form Section */}
      <div className="col-12 col-lg-5 form-section d-flex flex-column justify-content-between p-4 p-sm-5 p-xl-5 min-vh-100">
        
        {/* Logo area */}
        <div className="d-flex align-items-center justify-content-between">
          <span className="brand-badge">SeniorSync</span>
          <button
            type="button"
            onClick={() => {
              const next = !adminMode;
              setAdminMode(next);
              setError('');
              setEmail(next ? 'superadmin@seniorsync.org' : '');
              setPassword('');
            }}
            className="btn btn-sm rounded-pill px-3 py-1 fw-semibold"
            style={{
              backgroundColor: adminMode ? '#0D3B66' : 'transparent',
              color: adminMode ? '#FFFFFF' : '#495057',
              border: '1px solid ' + (adminMode ? '#0D3B66' : '#ced4da'),
              fontSize: '12px'
            }}
          >
            {adminMode ? '← Standard Login' : '🛡️ Super Admin'}
          </button>
        </div>

        {/* Form Content */}
        <div className="my-auto mx-auto w-100 py-4" style={{ maxWidth: '420px' }}>
          
          {/* Headers */}
          <div className="text-center text-lg-start mb-4">
            <h1 className="fs-2 fw-bold text-dark mb-2">
              {adminMode ? 'Super Admin Sign In' : 'Welcome back'}
            </h1>
            <p className="text-muted small">
              {adminMode
                ? 'Enter your Super Admin credentials to open the Control Center'
                : 'Please sign in to your SeniorSync account'}
            </p>
          </div>

          {/* Error Alert */}
          {error && (
            <div className="mb-3 p-3 rounded-4 bg-danger bg-opacity-10 border border-danger-subtle text-danger small fw-semibold">
              ⚠️ {error}
            </div>
          )}

          {/* Form Fields */}
          <form onSubmit={handleLogin}>
            {/* Email */}
            <div className="mb-3">
              <label className="form-label text-muted small ms-3 mb-1">Email</label>
              <input
                type="email"
                className="form-control form-control-custom"
                placeholder="eleanor.rigby@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            {/* Password */}
            <div className="mb-4">
              <label className="form-label text-muted small ms-3 mb-1">Password</label>
              <div className="position-relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="form-control form-control-custom pe-5"
                  placeholder="••••••••••••"
                  style={{ letterSpacing: showPassword ? 'normal' : '2px' }}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="btn position-absolute end-0 top-50 translate-middle-y me-3 text-muted border-0 shadow-none d-flex align-items-center justify-content-center p-0"
                  style={{ background: 'transparent', width: '28px', height: '28px' }}
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="btn-primary-custom mt-3 shadow-sm py-3"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-3">
            <button
              type="button"
              disabled={loading}
              onClick={handleDemoLogin}
              className="btn-social py-2.5"
            >
              <span>👵 One-Tap Demo Login (Grandpa Robert)</span>
            </button>
          </div>

        </div>

        {/* Footer Links */}
        <div className="d-flex justify-content-between align-items-center w-100 mx-auto pt-3" style={{ maxWidth: '420px', fontSize: '12px' }}>
          <p className="text-muted mb-0">
            Don't have an account?{' '}
            <button
              type="button"
              onClick={onSwitchToRegister}
              className="link-custom"
            >
              Create an account
            </button>
          </p>
          <span className="text-muted" style={{ fontWeight: 400 }}>Terms &amp; Conditions</span>
        </div>
        
      </div>

      {/* Right Panel: Image & Dashboard Overlays */}
      <div className="col-12 col-lg-7 d-none d-lg-block p-3 p-xl-4 min-vh-100">
        <div className="image-section h-100 w-100 position-relative rounded-4 overflow-hidden shadow-lg">
          {/* Background Image of Happy Elder matching warm background */}
          <img
            src="/happy_senior.jpg" 
            alt="Happy Elderly Person" 
            className="bg-img w-100 h-100"
            style={{ objectFit: 'cover' }}
            onError={(e) => {
              e.currentTarget.src = 'https://images.unsplash.com/photo-1516307365426-bea591f05011?auto=format&fit=crop&w=1200&q=80';
            }}
          />
          
          {/* Overlay Tint */}
          <div className="position-absolute top-0 start-0 w-100 h-100 bg-dark opacity-10" style={{ mixBlendMode: 'multiply' }}></div>

          {/* Floating Element 1: Medication Reminder */}
          <div className="widget-medication">
            <div className="d-flex justify-content-between align-items-start mb-1">
              <span className="text-dark fw-semibold" style={{ fontSize: '0.85rem' }}>Morning Medication</span>
              <span className="bg-dark rounded-circle mt-2" style={{ width: '6px', height: '6px' }}></span>
            </div>
            <span className="text-dark opacity-75" style={{ fontSize: '10px' }}>08:00am - 08:15am</span>
          </div>

          {/* Floating Element 2: Glassmorphism Calendar */}
          <div className="widget-calendar glass-panel d-flex p-0">
            <div className="flex-grow-1 d-flex justify-content-between p-3 pe-4 position-relative" style={{ zIndex: 2 }}>
              {/* Days */}
              <div className="text-center text-white-50">
                <div className="text-uppercase mb-1" style={{ fontSize: '10px', letterSpacing: '1px' }}>Sun</div>
                <div className="fs-5 fw-light">22</div>
              </div>
              <div className="text-center text-white-50">
                <div className="text-uppercase mb-1" style={{ fontSize: '10px', letterSpacing: '1px' }}>Mon</div>
                <div className="fs-5 fw-light">23</div>
              </div>
              <div className="text-center text-white-50">
                <div className="text-uppercase mb-1" style={{ fontSize: '10px', letterSpacing: '1px' }}>Tue</div>
                <div className="fs-5 fw-light">24</div>
              </div>
              {/* Active Day */}
              <div className="text-center text-white position-relative">
                <div className="position-absolute start-50 translate-middle-x bg-warning rounded-circle" style={{ width: '4px', height: '4px', top: '-8px' }}></div>
                <div className="text-uppercase mb-1 fw-medium" style={{ fontSize: '10px', letterSpacing: '1px' }}>Wed</div>
                <div className="fs-5 fw-medium">25</div>
              </div>
              <div className="text-center text-white-50">
                <div className="text-uppercase mb-1" style={{ fontSize: '10px', letterSpacing: '1px' }}>Thu</div>
                <div className="fs-5 fw-light">26</div>
              </div>
            </div>
            {/* Right side decoration */}
            <div className="position-absolute top-0 end-0 h-100 diagonal-stripes border-start border-light border-opacity-25" style={{ width: '90px', zIndex: 1 }}>
              <div className="d-flex justify-content-between px-3 pt-3 h-100 position-relative text-white-50" style={{ zIndex: 2 }}>
                <div className="text-center">
                  <div className="text-uppercase mb-1 bg-dark bg-opacity-25 px-1 rounded" style={{ fontSize: '10px', letterSpacing: '1px' }}>Fri</div>
                  <div className="fs-5 fw-light shadow-sm">27</div>
                </div>
                <div className="text-center">
                  <div className="text-uppercase mb-1 bg-dark bg-opacity-25 px-1 rounded" style={{ fontSize: '10px', letterSpacing: '1px' }}>Sat</div>
                  <div className="fs-5 fw-light shadow-sm">28</div>
                </div>
              </div>
            </div>
          </div>

          {/* Floating Element 3: Doctor's Appointment */}
          <div className="widget-appointment">
            <div className="d-flex justify-content-between align-items-start mb-3">
              <div>
                <h6 className="mb-0 fw-bold text-dark" style={{ fontSize: '0.85rem' }}>Doctor's Appointment</h6>
                <span className="text-muted" style={{ fontSize: '10px' }}>02:00pm - 03:00pm</span>
              </div>
              <span className="bg-warning rounded-circle mt-1" style={{ width: '6px', height: '6px' }}></span>
            </div>
            
            <div className="d-flex align-items-center">
              <img 
                className="rounded-circle border border-2 border-white me-2 shadow-sm" 
                src="/media/Doctor.jpg" 
                alt="Doctor" 
                style={{ width: '32px', height: '32px', objectFit: 'cover' }}
                onError={(e) => {
                  e.currentTarget.src = 'https://i.pravatar.cc/150?img=32';
                }}
              />
              <span className="small text-dark fw-medium" style={{ fontSize: '12px' }}>Dr. Sarah Smith</span>
            </div>
          </div>
          
        </div>
      </div>
    </div>
  );
}
