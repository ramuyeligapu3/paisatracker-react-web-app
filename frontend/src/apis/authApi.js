import api from './api';

export const signup = async (email, password, display_name) => {
  const res = await api.post('/auth/signup', { email, password, display_name });
  return res.data;
};

export const login = async (email, password) => {
  const res = await api.post('/auth/login', { email, password });
  return res.data;
};

export const forgotPassword = async (email) => {
  const res = await api.post('/auth/forgot-password', { email });
  return res.data;
};

export const resetPassword = async (token, newPassword) => {
  const res = await api.post('/auth/reset-password', { token, new_password: newPassword });
  return res.data;
};

export const googleLogin = async (credential) => {
  const res = await api.post('/auth/google', { credential });
  return res.data;
};

export const getApkUrl = async () => {
  const res = await api.get('/auth/apk-url');
  return res.data;
};

export const verify2FALogin = async (tempToken, code) => {
  const res = await api.post('/auth/2fa/verify-login', { temp_token: tempToken, code });
  return res.data;
};

