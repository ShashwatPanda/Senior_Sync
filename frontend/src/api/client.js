const API_BASE = 'http://127.0.0.1:8000/api';
const TOKEN_KEY = 'senior_sync_token';
const USER_KEY = 'senior_sync_user';

export function getAuthToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function getStoredUser() {
  try {
    const raw = sessionStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setAuthSession(userData) {
  try {
    if (userData?.token) {
      sessionStorage.setItem(TOKEN_KEY, userData.token);
    }
    if (userData) {
      const { token, ...safeUser } = userData;
      sessionStorage.setItem(USER_KEY, JSON.stringify(safeUser));
    }
  } catch {}
}

export function clearAuthSession() {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {}
}

export async function request(endpoint, options = {}) {
  const token = getAuthToken();
  const authHeader = token ? { Authorization: `Bearer ${token}` } : {};

  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...authHeader,
        ...options.headers,
      },
    });
    if (res.status === 401 && !endpoint.startsWith('/auth/')) {
      clearAuthSession();
      window.dispatchEvent(new Event('seniorsync_unauthorized'));
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Server error' }));
      throw new Error(err.error || err.detail || 'API Request failed');
    }
    return await res.json();
  } catch (error) {
    console.error(`API Error on ${endpoint}:`, error);
    throw error;
  }
}

export const api = {
  // Auth
  login: (data) => request('/auth/login', { method: 'POST', body: JSON.stringify(data) }),
  register: (data) => request('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  demoLogin: () => request('/auth/demo-senior-login', { method: 'POST' }),

  // Tech Decoder
  getGuides: (category = '', search = '') => {
    let url = '/tech-decoder/guides';
    const params = new URLSearchParams();
    if (category) params.append('category', category);
    if (search) params.append('search', search);
    if (params.toString()) url += `?${params.toString()}`;
    return request(url);
  },
  autoSyncGuides: () => request('/tech-decoder/auto-sync'),
  addGuide: (data) => request('/tech-decoder/add-guide', { method: 'POST', body: JSON.stringify(data) }),

  // Bookmarks (Sign Language & Tech Guides)
  getBookmarks: (itemType = '') => {
    const qs = itemType ? `?item_type=${encodeURIComponent(itemType)}` : '';
    return request(`/bookmarks${qs}`);
  },
  toggleItemBookmark: (itemType, itemId) => request('/bookmarks/toggle', {
    method: 'POST',
    body: JSON.stringify({ item_type: itemType, item_id: itemId }),
  }),

  // Prescription Scanner (AI Vision Model)
  getUserPrescriptions: (userId) => request(`/prescriptions/user/${userId}`),
  scanPrescription: (userId, notes = '', image = '', apiKey = '') => request('/prescriptions/scan', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, notes, image, api_key: apiKey }),
  }),
  scanPrescriptionData: (payload) => request('/prescriptions/scan', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),
  markMedicineTaken: (payload) => request('/prescriptions/mark-taken', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),

  // AI Health Chat
  sendChatMessage: (userId, message, apiKey = '', image = '') => request('/health-chat/message', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, message, api_key: apiKey, image }),
  }),

  // Sign Language Directory
  getSignCategories: () => request('/sign-language/categories'),
  getSigns: (categoryId = '', isEmergency = null, search = '') => {
    let url = '/sign-language/signs';
    const params = new URLSearchParams();
    if (categoryId) params.append('category_id', categoryId);
    if (isEmergency !== null) params.append('is_emergency', isEmergency);
    if (search) params.append('search', search);
    if (params.toString()) url += `?${params.toString()}`;
    return request(url);
  },
  toggleBookmark: (userId, signId) => request('/sign-language/bookmark', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, sign_id: signId }),
  }),

  // Caregiver Portal & Pairing System
  getCaregiverSeniors: () => request('/caregiver/seniors'),
  getCaregiverSosLogs: () => request('/caregiver/sos-logs'),
  getCaregiverNotes: () => request('/caregiver/notes'),
  ackCaregiverNote: (noteId) => request('/caregiver/notes/ack', {
    method: 'POST',
    body: JSON.stringify({ note_id: noteId }),
  }),
  getSeniorPairingInfo: (userId) => request(`/pairing/senior-code/${userId}`),
  pairWithSenior: (data) => request('/pairing/connect', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  unpairSenior: (data) => request('/pairing/unpair', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  scheduleSeniorMed: (data) => request('/caregiver/schedule-med', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  sendCaregiverNote: (data) => request('/caregiver/send-note', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  triggerSos: (data) => request('/sos/trigger', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  // Super Admin Portal
  getAdminOverview: () => request('/admin/overview'),
  getAdminUserDetail: (userId) => request(`/admin/user/${userId}`),
  adminUpdateUserRole: (userId, role) => request('/admin/users/update-role', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, role }),
  }),
  adminResetUserPassword: (userId, newPassword) => request('/admin/users/reset-password', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, new_password: newPassword }),
  }),
  adminDeleteUser: (userId) => request('/admin/users/delete', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId }),
  }),
  adminResolveSos: (eventId) => request('/admin/sos/resolve', {
    method: 'POST',
    body: JSON.stringify({ event_id: eventId }),
  }),
  adminDeleteGuide: (guideId) => request('/admin/tech-decoder/delete', {
    method: 'POST',
    body: JSON.stringify({ guide_id: guideId }),
  }),
};
