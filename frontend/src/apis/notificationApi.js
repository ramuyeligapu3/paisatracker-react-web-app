import api from './api';

export const getNotifications = async () => {
  const res = await api.get('/api/notifications', { skipGlobalLoader: true });
  return res.data;
};

export const markAsRead = async (id) => {
  const res = await api.patch(`/api/notifications/${id}/read`, {}, { skipGlobalLoader: true });
  return res.data;
};

export const deleteNotification = async (id) => {
  const res = await api.delete(`/api/notifications/${id}`, { skipGlobalLoader: true });
  return res.data;
};
