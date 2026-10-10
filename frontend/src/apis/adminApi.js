// frontend/src/apis/adminApi.js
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

