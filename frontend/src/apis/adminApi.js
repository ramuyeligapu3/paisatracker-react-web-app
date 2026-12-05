// frontend/src/apis/adminApi.js
import axios from 'axios';
import api from './api';

export const getAdminStats = async () => {
  const res = await api.get('/admin/stats');
  return res.data;
};

export const getAdminUsers = async (page = 1, limit = 10) => {
  const res = await api.get(`/admin/users?page=${page}&limit=${limit}`);
  return res.data;
};

export const promoteUser = async (userId) => {
  const res = await api.post(`/admin/promote/${userId}`);
  return res.data;
};

export const demoteUser = async (userId) => {
  const res = await api.post(`/admin/demote/${userId}`);
  return res.data;
};

export const sendPushNotification = async (payload) => {
  const res = await api.post('/admin/send-push', payload);
  return res.data;
};

export const getAdminIntegrations = async () => {
  const res = await api.get('/admin/integrations');
  return res.data;
};

export const saveAdminIntegration = async (payload) => {
  const res = await api.post('/admin/integrations', payload);
  return res.data;
};

export const deleteAdminIntegration = async (provider) => {
  const res = await api.delete(`/admin/integrations/${provider}`);
  return res.data;
};

export const getApkUrl = async () => {
  const res = await api.get('/auth/apk-url');
  return res.data;
};

export const updateApkUrl = async (apkUrl) => {
  const res = await api.post('/admin/apk-url', { apkUrl });
  return res.data;
};

export const uploadApkFile = async (formData) => {
  const res = await api.post('/admin/upload-apk', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return res.data;
};

export const getAdminPlans = async () => {
  const res = await api.get('/admin/plans');
  return res.data;
};

export const saveAdminPlan = async (payload) => {
  const res = await api.post('/admin/plans', payload);
  return res.data;
};

export const deleteAdminPlan = async (planId) => {
  const res = await api.delete(`/admin/plans/${planId}`);
  return res.data;
};

export const getAdminPayments = async (page = 1, limit = 20, statusFilter = '') => {
  const query = statusFilter ? `&status_filter=${statusFilter}` : '';
  const res = await api.get(`/api/payments/admin/all?page=${page}&limit=${limit}${query}`);
  return res.data;
};

export const verifyPaymentAdmin = async (paymentId) => {
  const res = await api.get(`/api/payments/${paymentId}/verify`);
  return res.data;
};

export const refundPaymentAdmin = async (paymentId, amount, reason = "Admin manual refund test") => {
  const res = await api.post(`/api/payments/${paymentId}/refund`, { amount, reason });
  return res.data;
};

export const runPaymentBenchmark = async (numUsers = 10, sandbox = true) => {
  const res = await api.post('/api/payments/admin/benchmark', { num_users: parseInt(numUsers, 10), sandbox });
  return res.data;
};

export const getAdminGatewayLogs = async (params = {}) => {
  const query = new URLSearchParams();
  if (params.page) query.append('page', params.page);
  if (params.limit) query.append('limit', params.limit);
  if (params.logKind) query.append('log_kind', params.logKind);
  if (params.gateway) query.append('gateway', params.gateway);
  if (params.eventType) query.append('event_type', params.eventType);
  if (params.eventStatus) query.append('event_status', params.eventStatus);
  if (params.paymentId) query.append('payment_id', params.paymentId);
  if (params.search) query.append('search', params.search);
  if (params.dateFrom) query.append('date_from', params.dateFrom);
  if (params.dateTo) query.append('date_to', params.dateTo);

  const res = await api.get(`/api/payments/admin/gateway-logs?${query.toString()}`);
  return res.data;
};

// ── Two-Factor Authentication (Microsoft / Google Authenticator) ──────────────

export const getAdmin2FAStatus = async () => {
  const res = await api.get('/admin/2fa/status');
  return res.data;
};

export const setupAdmin2FA = async () => {
  const res = await api.post('/admin/2fa/setup');
  return res.data;
};

export const enableAdmin2FA = async (secret, code) => {
  const res = await api.post('/admin/2fa/enable', { secret, code });
  return res.data;
};

export const disableAdmin2FA = async (password, code) => {
  const res = await api.post('/admin/2fa/disable', { password, code });
  return res.data;
};

export const regenerateAdminBackupCodes = async (code) => {
  const res = await api.post('/admin/2fa/regenerate-backup-codes', { code });
  return res.data;
};

// ── Banners Management (Option B: Direct Presigned S3 Upload) ────────────────

export const getBannerStorageStatus = async () => {
  const res = await api.get('/admin/banners/storage-status');
  return res.data;
};

export const presignBannerUpload = async ({ filename, content_type, file_size_bytes }) => {
  const res = await api.post('/admin/banners/presign-upload', {
    filename,
    content_type,
    file_size_bytes,
  });
  return res.data;
};

export const uploadFileDirectToS3 = async (uploadUrl, file, requiredHeaders = {}, onProgress) => {
  await axios.put(uploadUrl, file, {
    headers: requiredHeaders,
    withCredentials: false,
    onUploadProgress: (progressEvent) => {
      if (onProgress && progressEvent.total) {
        const pct = Math.round((progressEvent.loaded * 100) / progressEvent.total);
        onProgress(pct);
      }
    },
  });
};

export const getAdminBanners = async (platform = '', search = '') => {
  const params = new URLSearchParams();
  if (platform) params.append('platform', platform);
  if (search) params.append('search', search);
  const qs = params.toString();
  const res = await api.get(`/admin/banners${qs ? `?${qs}` : ''}`);
  return res.data;
};

export const createAdminBanner = async (payload) => {
  const res = await api.post('/admin/banners', payload);
  return res.data;
};

export const updateAdminBanner = async (bannerId, payload) => {
  const res = await api.put(`/admin/banners/${bannerId}`, payload);
  return res.data;
};

export const toggleAdminBanner = async (bannerId) => {
  const res = await api.patch(`/admin/banners/${bannerId}/toggle`);
  return res.data;
};

export const reorderAdminBanners = async (items) => {
  const res = await api.patch('/admin/banners/reorder', { items });
  return res.data;
};

export const deleteAdminBanner = async (bannerId) => {
  const res = await api.delete(`/admin/banners/${bannerId}`);
  return res.data;
};

export const getPublicBanners = async (platform = 'web', placement = '') => {
  const params = new URLSearchParams({ platform });
  if (placement) params.append('placement', placement);
  const res = await api.get(`/api/banners?${params.toString()}`, { skipGlobalLoader: true });
  return res.data;
};



