import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '';

export const api = axios.create({
  baseURL: `${API_BASE}/api`,
  timeout: 60000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('sv_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401 && !error.config?.url?.includes('/auth/login') && !error.config?.url?.includes('/shares/public')) {
      localStorage.removeItem('sv_token');
      if (window.location.pathname !== '/login' && window.location.pathname !== '/register' && !window.location.pathname.startsWith('/s/')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export function getFileContentUrl(fileId) {
  const token = localStorage.getItem('sv_token') || '';
  return `${API_BASE}/api/files/${fileId}/content?token=${encodeURIComponent(token)}`;
}

export function getFileDownloadUrl(fileId) {
  const token = localStorage.getItem('sv_token') || '';
  return `${API_BASE}/api/files/${fileId}/download?token=${encodeURIComponent(token)}`;
}

export function getPublicContentUrl(shareToken, accessToken = '') {
  const q = accessToken ? `?accessToken=${encodeURIComponent(accessToken)}` : '';
  return `${API_BASE}/api/shares/public/${shareToken}/content${q}`;
}

export function getPublicDownloadUrl(shareToken, accessToken = '') {
  const q = accessToken ? `?accessToken=${encodeURIComponent(accessToken)}` : '';
  return `${API_BASE}/api/shares/public/${shareToken}/download${q}`;
}

export function formatBytes(bytes = 0) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, i);
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[i]}`;
}

export function formatRelativeTime(dateInput) {
  if (!dateInput) return '—';
  const date = new Date(dateInput);
  const diff = Date.now() - date.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export const FOLDER_COLORS = {
  terracotta: { label: 'Terracotta', hex: '#D95D39', soft: 'rgba(217, 93, 57, 0.14)' },
  sage: { label: 'Sage', hex: '#2F6F5E', soft: 'rgba(47, 111, 94, 0.14)' },
  indigo: { label: 'Indigo', hex: '#4355B9', soft: 'rgba(67, 85, 185, 0.14)' },
  amber: { label: 'Amber', hex: '#C4841D', soft: 'rgba(196, 132, 29, 0.14)' },
  rose: { label: 'Rose', hex: '#B83B5E', soft: 'rgba(184, 59, 94, 0.14)' },
  slate: { label: 'Slate', hex: '#52606D', soft: 'rgba(82, 96, 109, 0.16)' },
};

export const CATEGORY_META = {
  image: { label: 'Visuals & Images', short: 'Image', color: '#D95D39' },
  video: { label: 'Video Streams', short: 'Video', color: '#B83B5E' },
  audio: { label: 'Audio & Sound', short: 'Audio', color: '#C4841D' },
  document: { label: 'Documents & PDFs', short: 'Doc', color: '#4355B9' },
  code: { label: 'Code & Text', short: 'Code', color: '#2F6F5E' },
  archive: { label: 'Archives & Bundles', short: 'Archive', color: '#7B61A6' },
  other: { label: 'Binary & Other', short: 'Other', color: '#6E7781' },
};
