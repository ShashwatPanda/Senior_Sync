import React, { useState, useEffect } from 'react';
import {
  Shield, Users, Pill, MessageSquare, AlertTriangle, Link2,
  Search, RefreshCw, Eye, KeyRound, Trash2, CheckCircle2,
  X, Send, PlusCircle, Lock, Sparkles, Activity
} from 'lucide-react';
import { api } from '../api/client';

export default function SuperAdminDashboard({ user, setActiveTab, highContrast }) {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [section, setSection] = useState('users'); // 'users' | 'sos' | 'prescriptions' | 'chats' | 'pairings'

  // Users filter
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  // Inspect User Modal
  const [inspectedUser, setInspectedUser] = useState(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [actionMsg, setActionMsg] = useState(null);

  // Direct Admin Actions (Send Note / Schedule Med for any Senior)
  const [targetSeniorId, setTargetSeniorId] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [adminMed, setAdminMed] = useState({ name: '', time: '8:00 AM', note: '' });

  const loadOverview = async () => {
    try {
      setError('');
      const data = await api.getAdminOverview();
      setOverview(data);
      const seniors = (data.users || []).filter((u) => u.role === 'senior');
      if (!targetSeniorId && seniors.length > 0) {
        setTargetSeniorId(String(seniors[0].user_id));
      }
    } catch (err) {
      setError(err.message || 'Failed to load Super Admin overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
    const interval = setInterval(loadOverview, 8000);
    return () => clearInterval(interval);
  }, []);

  const flashNotice = (type, text) => {
    setActionMsg({ type, text });
    setTimeout(() => setActionMsg(null), 4000);
  };

  const handleInspectUser = async (userId) => {
    setInspectLoading(true);
    setInspectedUser(null);
    try {
      const detail = await api.getAdminUserDetail(userId);
      setInspectedUser(detail);
    } catch (err) {
      flashNotice('error', err.message || 'Could not load user details.');
    } finally {
      setInspectLoading(false);
    }
  };

  const handleRoleChange = async (userId, newRole) => {
    try {
      await api.adminUpdateUserRole(userId, newRole);
      flashNotice('success', `Updated user #${userId} role to ${newRole}.`);
      await loadOverview();
    } catch (err) {
      flashNotice('error', err.message);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resetTarget || newPassword.length < 6) {
      flashNotice('error', 'Password must be at least 6 characters.');
      return;
    }
    try {
      await api.adminResetUserPassword(resetTarget.user_id, newPassword);
      flashNotice('success', `Password reset for ${resetTarget.email}.`);
      setResetTarget(null);
      setNewPassword('');
      await loadOverview();
    } catch (err) {
      flashNotice('error', err.message);
    }
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Permanently delete user "${u.full_name}" (${u.email}) and all their records?`)) return;
    try {
      await api.adminDeleteUser(u.user_id);
      flashNotice('success', `Deleted user ${u.email}.`);
      await loadOverview();
    } catch (err) {
      flashNotice('error', err.message);
    }
  };

  const handleResolveSos = async (eventId) => {
    try {
      await api.adminResolveSos(eventId);
      flashNotice('success', `Event #${eventId} marked Resolved.`);
      await loadOverview();
    } catch (err) {
      flashNotice('error', err.message);
    }
  };

  const handleUnpair = async (pairing) => {
    if (!window.confirm(`Unpair ${pairing.caregiver_name} from ${pairing.senior_name}?`)) return;
    try {
      await api.unpairSenior({ senior_id: pairing.senior_id, pairing_id: pairing.pairing_id });
      flashNotice('success', 'Pairing removed.');
      await loadOverview();
    } catch (err) {
      flashNotice('error', err.message);
    }
  };

  const handleAdminSendNote = async (e) => {
    e.preventDefault();
    if (!targetSeniorId || !adminNote.trim()) return;
    try {
      await api.sendCaregiverNote({ senior_id: Number(targetSeniorId), note: adminNote.trim() });
      setAdminNote('');
      flashNotice('success', 'Care note sent to senior screen.');
      await loadOverview();
    } catch (err) {
      flashNotice('error', err.message);
    }
  };

  const handleAdminScheduleMed = async (e) => {
    e.preventDefault();
    if (!targetSeniorId || !adminMed.name.trim()) return;
    try {
      await api.scheduleSeniorMed({
        senior_id: Number(targetSeniorId),
        med_name: adminMed.name.trim(),
        time: adminMed.time || '8:00 AM',
        note: adminMed.note || 'Scheduled by Super Admin',
      });
      setAdminMed({ name: '', time: '8:00 AM', note: '' });
      flashNotice('success', 'Medication scheduled for senior.');
      await loadOverview();
    } catch (err) {
      flashNotice('error', err.message);
    }
  };

  const users = overview?.users || [];
  const seniors = users.filter((u) => u.role === 'senior');
  const filteredUsers = users.filter((u) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        u.full_name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        (u.pairing_code || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const counts = overview?.counts || {};
  const system = overview?.system || {};

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 animate-fadeIn">
      {/* Clean Header Banner */}
      <div className={`p-6 rounded-3xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
        highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-[#0D3B66] text-white border-[#0B2F52] shadow-sm'
      }`}>
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-[#FDE68A]">
            <Shield className="w-3.5 h-3.5" />
            <span>Super Admin Control Center</span>
          </div>
          <h1 className="text-2xl font-display font-black leading-tight">
            Platform Overview
          </h1>
          <p className="text-xs text-white/75 font-medium">
            Manage users, inspect health &amp; medication records, monitor SOS alerts, and oversee pairings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-shrink-0">
          <span className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border ${
            system.gemini_configured
              ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
              : 'bg-white/10 border-white/15 text-white/80'
          }`}>
            <Sparkles className="w-3.5 h-3.5" />
            <span>{system.gemini_configured ? 'Gemini AI Ready' : 'Offline AI'}</span>
          </span>
          <span className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white/10 border border-white/15 text-white/85 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#FDE68A]" />
            <span>{system.db_size_kb ?? 0} KB DB</span>
          </span>
          <button
            type="button"
            onClick={loadOverview}
            className="px-4 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white font-black text-xs flex items-center gap-1.5 shadow-xs transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {actionMsg && (
        <div className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
          actionMsg.type === 'success'
            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
            : 'bg-rose-50 border-rose-300 text-rose-900'
        }`}>
          <CheckCircle2 className="w-4 h-4" />
          <span>{actionMsg.text}</span>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-300 text-rose-800 text-sm font-bold">
          ⚠️ {error}
        </div>
      )}

      {/* Clean 4-Card KPI Summary Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Users & Pairings',
            val: counts.total_users ?? 0,
            sub: `${counts.seniors ?? 0} Seniors • ${counts.caregivers ?? 0} Caregivers • ${counts.pairings ?? 0} Paired`,
            icon: Users,
            iconBg: 'bg-[#F0F5FA] text-[#0D3B66]'
          },
          {
            label: 'Prescriptions',
            val: counts.prescriptions ?? 0,
            sub: `${counts.medicines ?? 0} medicines scheduled`,
            icon: Pill,
            iconBg: 'bg-[#FEF3C7] text-[#D97706]'
          },
          {
            label: 'AI Health Chats',
            val: counts.chat_sessions ?? 0,
            sub: `${counts.chat_messages ?? 0} messages exchanged`,
            icon: MessageSquare,
            iconBg: 'bg-blue-50 text-blue-700'
          },
          {
            label: 'SOS & Security',
            val: counts.pending_sos ?? 0,
            sub: `${counts.sos_events ?? 0} total events • ${counts.pbkdf2_users ?? 0}/${counts.total_users ?? 0} PBKDF2`,
            icon: AlertTriangle,
            iconBg: 'bg-rose-50 text-[#B91C1C]'
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className={`p-5 rounded-2xl border shadow-2xs flex items-center justify-between gap-3 ${
                highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-white border-[#EDE7DC]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-500">{kpi.label}</div>
                <div className={`text-2xl font-display font-black mt-0.5 ${highContrast ? 'text-yellow-300' : 'text-[#0D3B66]'}`}>
                  {kpi.val}
                </div>
                <div className="text-[11px] font-semibold text-slate-500 truncate mt-0.5">{kpi.sub}</div>
              </div>
              <div className={`w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0 ${kpi.iconBg}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Cohesive Segmented Tab Bar */}
      <div className={`p-1.5 rounded-2xl border inline-flex flex-wrap gap-1 ${
        highContrast ? 'bg-black border-yellow-400' : 'bg-white border-[#EDE7DC] shadow-2xs'
      }`}>
        {[
          { id: 'users', label: `Users (${users.length})`, icon: Users },
          { id: 'sos', label: `SOS & Notes (${(overview?.sos_events || []).length})`, icon: AlertTriangle },
          { id: 'prescriptions', label: `Prescriptions (${(overview?.prescriptions || []).length})`, icon: Pill },
          { id: 'chats', label: `Health Chats (${(overview?.chat_sessions || []).length})`, icon: MessageSquare },
          { id: 'pairings', label: `Pairings (${(overview?.pairings || []).length})`, icon: Link2 },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 whitespace-nowrap transition ${
                active
                  ? highContrast ? 'bg-yellow-400 text-black' : 'bg-[#0D3B66] text-white shadow-xs'
                  : highContrast ? 'text-yellow-300 hover:bg-yellow-950' : 'text-slate-600 hover:bg-slate-100 hover:text-[#0D3B66]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="p-12 text-center font-bold text-slate-500 bg-white rounded-3xl border">Loading platform data...</div>
      ) : (
        <>
          {/* USERS DIRECTORY */}
          {section === 'users' && (
            <div className={`p-6 rounded-3xl border space-y-4 ${
              highContrast ? 'bg-black border-yellow-400 text-yellow-300' : 'bg-white border-[#EDE7DC]'
            }`}>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search user by name, email, or pairing code..."
                    className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-[#1A1A1A]"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['all', 'senior', 'caregiver', 'super_admin'].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRoleFilter(r)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold capitalize transition ${
                        roleFilter === r ? 'bg-[#D97706] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {r.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase">
                      <th className="py-3 px-2">User</th>
                      <th className="py-3 px-2">Role</th>
                      <th className="py-3 px-2">Code</th>
                      <th className="py-3 px-2">Activity (Rx / Chat / SOS)</th>
                      <th className="py-3 px-2">Password Hash</th>
                      <th className="py-3 px-2">Last Active</th>
                      <th className="py-3 px-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredUsers.map((u) => {
                      const isSelf = u.user_id === user?.user_id;
                      return (
                        <tr key={u.user_id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-2">
                            <div className="font-black text-[#0D3B66] text-sm">#{u.user_id} {u.full_name}</div>
                            <div className="text-slate-500 font-medium">{u.email}</div>
                          </td>
                          <td className="py-3 px-2">
                            {u.role === 'super_admin' ? (
                              <span className="px-2.5 py-1 rounded-full bg-purple-100 text-purple-900 font-black">super_admin</span>
                            ) : (
                              <select
                                value={u.role}
                                onChange={(e) => handleRoleChange(u.user_id, e.target.value)}
                                className="px-2.5 py-1 rounded-lg border border-slate-300 font-bold bg-white text-[#1A1A1A]"
                              >
                                <option value="senior">senior</option>
                                <option value="caregiver">caregiver</option>
                              </select>
                            )}
                          </td>
                          <td className="py-3 px-2 font-mono font-bold text-slate-700">{u.pairing_code || '—'}</td>
                          <td className="py-3 px-2 font-bold text-slate-700">
                            {u.prescription_count} Rx • {u.chat_count} Chats • {u.sos_count} SOS
                          </td>
                          <td className="py-3 px-2">
                            <span className={`px-2 py-0.5 rounded-full font-bold ${
                              u.hash_type === 'PBKDF2-SHA256'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}>
                              {u.hash_type}
                            </span>
                          </td>
                          <td className="py-3 px-2 text-slate-500 font-medium">
                            {u.last_active_at || u.created_at || '—'}
                          </td>
                          <td className="py-3 px-2 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleInspectUser(u.user_id)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#0D3B66] hover:bg-[#0B2F52] text-white font-bold flex items-center gap-1"
                                title="Inspect all user data"
                              >
                                <Eye className="w-3.5 h-3.5" /> Inspect
                              </button>
                              <button
                                type="button"
                                onClick={() => { setResetTarget(u); setNewPassword(''); }}
                                className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200"
                                title="Reset password"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                              </button>
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUser(u)}
                                  className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200"
                                  title="Delete user"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SOS EVENTS & DIRECT ADMIN ACTIONS */}
          {section === 'sos' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 p-6 rounded-3xl bg-white border border-[#EDE7DC] space-y-3">
                <h2 className="text-lg font-display font-black text-[#0D3B66]">All Platform SOS &amp; Activity Events</h2>
                <div className="max-h-[480px] overflow-y-auto space-y-2.5 pr-1">
                  {(overview?.sos_events || []).map((ev) => (
                    <div key={ev.event_id} className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-black text-[#0D3B66]">{ev.senior_name} • {ev.event_type}</div>
                        <div className="text-slate-700 mt-0.5">{ev.note}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{ev.created_at}</div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className={`px-2.5 py-1 rounded-full font-bold ${
                          ev.status === 'Needs Attention' ? 'bg-[#B91C1C] text-white' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {ev.status}
                        </span>
                        {ev.status === 'Needs Attention' && (
                          <button
                            type="button"
                            onClick={() => handleResolveSos(ev.event_id)}
                            className="px-2.5 py-1 rounded-lg bg-[#0D3B66] text-white font-bold"
                          >
                            Resolve
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 space-y-5">
                <div className="p-6 rounded-3xl bg-white border border-[#EDE7DC] space-y-3 text-xs">
                  <h3 className="text-base font-display font-black text-[#0D3B66] flex items-center gap-2">
                    <Send className="w-4 h-4 text-[#D97706]" /> Broadcast Note to Any Senior
                  </h3>
                  <select
                    value={targetSeniorId}
                    onChange={(e) => setTargetSeniorId(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 font-bold"
                  >
                    {seniors.map((s) => (
                      <option key={s.user_id} value={s.user_id}>{s.full_name} ({s.email})</option>
                    ))}
                  </select>
                  <form onSubmit={handleAdminSendNote} className="space-y-2">
                    <textarea
                      rows="2"
                      value={adminNote}
                      onChange={(e) => setAdminNote(e.target.value)}
                      placeholder="Write a care note..."
                      required
                      className="w-full p-2.5 rounded-xl border border-slate-300 font-semibold"
                    />
                    <button type="submit" className="w-full py-2.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white font-black">
                      Send Note
                    </button>
                  </form>
                </div>

                <div className="p-6 rounded-3xl bg-white border border-[#EDE7DC] space-y-3 text-xs">
                  <h3 className="text-base font-display font-black text-[#0D3B66] flex items-center gap-2">
                    <PlusCircle className="w-4 h-4 text-[#0D3B66]" /> Schedule Medication for Senior
                  </h3>
                  <form onSubmit={handleAdminScheduleMed} className="space-y-2">
                    <input
                      type="text"
                      value={adminMed.name}
                      onChange={(e) => setAdminMed({ ...adminMed, name: e.target.value })}
                      placeholder="Medicine name & dosage"
                      required
                      className="w-full p-2.5 rounded-xl border border-slate-300 font-bold"
                    />
                    <input
                      type="text"
                      value={adminMed.time}
                      onChange={(e) => setAdminMed({ ...adminMed, time: e.target.value })}
                      placeholder="Time (e.g. 8:00 AM)"
                      className="w-full p-2.5 rounded-xl border border-slate-300 font-semibold"
                    />
                    <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0D3B66] hover:bg-[#0B2F52] text-white font-black">
                      + Schedule Medication
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}

          {/* PRESCRIPTIONS */}
          {section === 'prescriptions' && (
            <div className="p-6 rounded-3xl bg-white border border-[#EDE7DC] space-y-3">
              <h2 className="text-lg font-display font-black text-[#0D3B66]">All User Prescriptions</h2>
              <div className="space-y-2.5 max-h-[500px] overflow-y-auto">
                {(overview?.prescriptions || []).map((rx) => (
                  <div key={rx.prescription_id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-black text-[#0D3B66]">#{rx.prescription_id} • {rx.user_name} ({rx.user_email})</div>
                      <div className="text-slate-700">{rx.doctor_name} — {rx.clinic_or_hospital} ({rx.medicine_count} medicines)</div>
                      <div className="text-[11px] text-slate-500">{rx.notes} • {rx.created_at}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleInspectUser(rx.user_id)}
                      className="px-3 py-1.5 rounded-lg bg-[#0D3B66] text-white font-bold flex-shrink-0"
                    >
                      Inspect User
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* HEALTH CHATS */}
          {section === 'chats' && (
            <div className="p-6 rounded-3xl bg-white border border-[#EDE7DC] space-y-3">
              <h2 className="text-lg font-display font-black text-[#0D3B66]">Recent AI Health Chat Sessions</h2>
              <div className="space-y-2.5 max-h-[500px] overflow-y-auto">
                {(overview?.chat_sessions || []).map((cs) => (
                  <div key={cs.session_id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-black text-[#0D3B66]">{cs.user_name} ({cs.user_email})</div>
                      <div className="text-slate-700 font-semibold">{cs.session_title} ({cs.message_count} messages)</div>
                      <div className="text-[11px] text-slate-500">{cs.started_at}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleInspectUser(cs.user_id)}
                      className="px-3 py-1.5 rounded-lg bg-[#0D3B66] text-white font-bold flex-shrink-0"
                    >
                      View Transcript
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PAIRINGS */}
          {section === 'pairings' && (
            <div className="p-6 rounded-3xl bg-white border border-[#EDE7DC] space-y-3">
              <h2 className="text-lg font-display font-black text-[#0D3B66]">Caregiver &amp; Family Pairings</h2>
              {(overview?.pairings || []).length === 0 ? (
                <p className="text-sm text-slate-500">No pairings configured.</p>
              ) : (
                <div className="space-y-2.5">
                  {overview.pairings.map((p) => (
                    <div key={p.pairing_id} className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-black text-emerald-900">
                          {p.caregiver_name} ({p.caregiver_email}) → {p.senior_name} ({p.senior_email}, {p.pairing_code})
                        </div>
                        <div className="text-emerald-800">Role: {p.relation_type} • Paired: {p.created_at}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUnpair(p)}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold"
                      >
                        Unpair
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* INSPECT USER MODAL */}
      {(inspectLoading || inspectedUser) && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-3xl w-full p-6 rounded-3xl border-2 border-[#0D3B66] shadow-2xl max-h-[88vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h2 className="text-xl font-display font-black text-[#0D3B66]">
                  {inspectLoading ? 'Loading User Data...' : `User Data: ${inspectedUser.user.full_name} (#${inspectedUser.user.user_id})`}
                </h2>
                {inspectedUser && (
                  <p className="text-xs text-slate-500 font-semibold">
                    {inspectedUser.user.email} • Role: {inspectedUser.user.role} • Code: {inspectedUser.user.pairing_code || 'N/A'}
                  </p>
                )}
              </div>
              <button type="button" onClick={() => setInspectedUser(null)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {inspectedUser && (
              <div className="space-y-4 text-xs">
                <div>
                  <h3 className="font-black text-[#0D3B66] uppercase mb-1.5">Pairings ({inspectedUser.pairings.length})</h3>
                  {inspectedUser.pairings.length === 0 ? <p className="text-slate-500">None</p> : (
                    <ul className="space-y-1">
                      {inspectedUser.pairings.map((p) => (
                        <li key={p.pairing_id} className="p-2 rounded-lg bg-emerald-50 border border-emerald-200">
                          {p.caregiver_name} ({p.caregiver_email}) ↔ {p.senior_name} ({p.senior_email}) [{p.relation_type}]
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <h3 className="font-black text-[#0D3B66] uppercase mb-1.5">Prescriptions ({inspectedUser.prescriptions.length})</h3>
                  {inspectedUser.prescriptions.length === 0 ? <p className="text-slate-500">None</p> : (
                    <div className="space-y-2">
                      {inspectedUser.prescriptions.slice(0, 5).map((rx) => (
                        <div key={rx.prescription_id} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="font-bold text-[#0D3B66]">{rx.doctor_name} — {rx.clinic_or_hospital} ({rx.created_at})</div>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {(rx.medicines || []).map((m) => (
                              <span key={m.medicine_id} className="px-2 py-0.5 rounded bg-white border border-slate-200 font-semibold">
                                {m.medicine_name} ({m.timing})
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="font-black text-[#0D3B66] uppercase mb-1.5">Health Chat History ({inspectedUser.chat_sessions.length} sessions)</h3>
                  {inspectedUser.chat_sessions.length === 0 ? <p className="text-slate-500">None</p> : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {inspectedUser.chat_sessions.slice(0, 5).map((cs) => (
                        <div key={cs.session_id} className="p-3 rounded-xl bg-[#F0F5FA] border border-[#BAD0E6] space-y-1">
                          <div className="font-bold text-[#0D3B66]">{cs.session_title} ({cs.started_at})</div>
                          {(cs.messages || []).map((m) => (
                            <div key={m.message_id} className="text-slate-700">
                              <strong>{m.sender}:</strong> {m.message_text.slice(0, 180)}{m.message_text.length > 180 ? '...' : ''}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="font-black text-[#0D3B66] uppercase mb-1.5">Recent SOS &amp; Activity Logs ({inspectedUser.sos_events.length})</h3>
                  {inspectedUser.sos_events.length === 0 ? <p className="text-slate-500">None</p> : (
                    <div className="space-y-1 max-h-40 overflow-y-auto">
                      {inspectedUser.sos_events.slice(0, 8).map((ev) => (
                        <div key={ev.event_id} className="p-2 rounded-lg bg-slate-50 border border-slate-200 flex justify-between">
                          <span><strong>{ev.event_type}:</strong> {ev.note}</span>
                          <span className="font-bold">{ev.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* RESET PASSWORD MODAL */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-md w-full p-6 rounded-3xl border-2 border-[#0D3B66] shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-lg font-display font-black text-[#0D3B66]">Reset Password</h3>
              <button type="button" onClick={() => setResetTarget(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs font-semibold text-slate-600">
              Setting a new password for <strong>{resetTarget.full_name}</strong> ({resetTarget.email})
            </p>
            <form onSubmit={handleResetPassword} className="space-y-3 text-xs">
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 6 characters)"
                minLength={6}
                required
                className="w-full p-3 rounded-xl border border-slate-300 font-bold"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setResetTarget(null)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-[#D97706] text-white font-black">Save Password</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
