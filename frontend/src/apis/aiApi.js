import api from './api';

export const parseAiPrompt = async (prompt) => {
  const res = await api.post('/api/ai/parse', { prompt }, { skipGlobalLoader: true });
  return res.data;
};
