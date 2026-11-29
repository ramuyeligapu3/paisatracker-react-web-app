import api, { BASE_URL } from './api';
import { getAccessToken } from '../utils/authUtils';

/**
 * 1. Fast Transaction Parser (Phase 1 & 4)
 * Parses natural language descriptions into structured transactions.
 */
export const parseAiPrompt = async (prompt) => {
  const res = await api.post('/api/ai/parse', { prompt }, { skipGlobalLoader: true });
  return res.data;
};

/**
 * 2. Autonomous Action Agent (Phase 3)
 * Executes function calls: log_transaction, set_budget, create_savings_goal, query_expense_history.
 */
export const chatWithAgent = async (prompt) => {
  const res = await api.post('/api/ai/chat', { prompt }, { skipGlobalLoader: true });
  return res.data;
};

/**
 * 3. Real-Time Server-Sent Events (SSE) Streaming (Phase 2)
 * Streams conversational advice word-by-word with typewriter effect.
 */
export const streamAiChat = async (prompt, onChunk, onDone, onError) => {
  try {
    const token = getAccessToken();
    const response = await fetch(`${BASE_URL}/api/ai/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ prompt })
    });

    if (!response.ok) {
      throw new Error(`Streaming failed with status ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.chunk) {
              onChunk(data.chunk);
            }
            if (data.done) {
              if (onDone) onDone();
              return;
            }
          } catch (e) {
            // Ignore parse errors on partial chunks
          }
        }
      }
    }

    if (onDone) onDone();
  } catch (err) {
    if (onError) onError(err);
  }
};
