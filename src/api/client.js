import axios from 'axios';
import { toast } from 'react-toastify';

const RATE_LIMIT_PATTERNS = ['429', 'too many requests', 'rate limit', 'resource_exhausted'];

export function extractErrorDetail(error) {
  const detail = error?.response?.data?.detail;
  if (!detail) return '';
  if (typeof detail === 'string') return detail;
  if (typeof detail === 'object') {
    if (typeof detail.message === 'string') return detail.message;
    try {
      return JSON.stringify(detail);
    } catch {
      return '';
    }
  }
  return String(detail);
}

export function isRateLimitError(errorOrMessage) {
  if (!errorOrMessage) return false;
  if (typeof errorOrMessage === 'string') {
    const lower = errorOrMessage.toLowerCase();
    return RATE_LIMIT_PATTERNS.some((pattern) => lower.includes(pattern));
  }
  if (errorOrMessage.isRateLimit || errorOrMessage.response?.status === 429) {
    return true;
  }
  const detailText = extractErrorDetail(errorOrMessage).toLowerCase();
  return RATE_LIMIT_PATTERNS.some((pattern) => detailText.includes(pattern));
}

function getCleanRateLimitMessage(rawDetail) {
  if (!rawDetail) return '';
  const trimmed = rawDetail.trim();
  // Avoid displaying raw JSON blobs in toast notifications
  if (trimmed.startsWith('{') || trimmed.startsWith('[') || trimmed.length > 220) {
    return 'API rate limit reached (429). Please wait a moment and try again.';
  }
  return trimmed;
}

// Create the Axios instance
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: attach JWT token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: handle 401 auth expiry and 429 rate limits
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('token');
      if (
        !window.location.pathname.startsWith('/login') &&
        !window.location.pathname.startsWith('/register')
      ) {
        window.location.pathname = '/login';
      }
    }

    if (isRateLimitError(error)) {
      error.isRateLimit = true;
      const detailMessage = getCleanRateLimitMessage(extractErrorDetail(error));
      toast.error(
        detailMessage || 'Too many requests. Please wait a moment and try again.',
        { toastId: 'rate-limit-429' }
      );
    }

    return Promise.reject(error);
  }
);

export default api;
