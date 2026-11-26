import axios from 'axios';
import { toast } from 'react-toastify';
import { getAccessToken, setAccessToken, clearAuthData } from '../utils/authUtils';
import { notifyApiLoading } from '../utils/apiLoading';
// Determine API Base URL dynamically for AWS EC2, Render, and Localhost
const getBaseUrl = () => {
  if (typeof window !== 'undefined') {
    // 1. If running on AWS EC2
    if (window.location.hostname === '3.107.157.45') {
      return 'http://3.107.157.45';
    }
    // 2. If running locally
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      return 'http://localhost:8000';
    }
    // 3. If running on Render
    if (window.location.hostname.includes('onrender.com')) {
      return 'https://paisaatracker.onrender.com';
    }
    // 4. Default to current window origin (works for custom domains / same-origin)
    if (window.location.origin && window.location.origin !== 'null') {
      return window.location.origin;
    }
  }
  return import.meta.env.VITE_API_BASE_URL || 'http://3.107.157.45';
};

export const BASE_URL = getBaseUrl();

const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

// Refresh lock & queue
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

api.interceptors.request.use((config) => {
  if (!config.skipGlobalLoader) notifyApiLoading(1);
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    if (!response.config.skipGlobalLoader) notifyApiLoading(-1);
    return response;
  },
  async (error) => {
    if (!error.config?.skipGlobalLoader) notifyApiLoading(-1);
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        // Push promise to queue and wait for refresh to finish
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then(token => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch(err => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const res = await axios.post(`${BASE_URL}/auth/refresh`, {}, { withCredentials: true });
        const newToken = res.data.data.accessToken;

        if (!newToken) throw new Error('No new token returned');

        setAccessToken(newToken);
        originalRequest.headers.Authorization = `Bearer ${newToken}`;

        processQueue(null, newToken);
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        clearAuthData();
        const msg = refreshError.response?.data?.message || 'Session expired. Please login again.';
        toast.error(msg);
        window.location.href = '/login';
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default api;
