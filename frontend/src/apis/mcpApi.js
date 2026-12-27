import api from './api';

const MCP_RPC_HEADERS = {
  Accept: 'application/json, text/event-stream',
};

let rpcCounter = 1;

const parseRpcPayload = (data) => {
  if (!data) return {};
  if (typeof data === 'object') return data;

  if (typeof data === 'string') {
    const trimmed = data.trim();
    try {
      return JSON.parse(trimmed);
    } catch {
      // Handle SSE-framed JSON-RPC fallback ("event: message\ndata: {...}")
      const dataLines = trimmed
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trim())
        .filter(Boolean);
      for (let i = dataLines.length - 1; i >= 0; i -= 1) {
        try {
          return JSON.parse(dataLines[i]);
        } catch {
          // continue searching
        }
      }
    }
  }
  return {};
};

const mcpRpc = async (method, params = {}) => {
  const id = rpcCounter++;
  const res = await api.post(
    '/mcp',
    {
      jsonrpc: '2.0',
      id,
      method,
      params,
    },
    {
      headers: MCP_RPC_HEADERS,
      skipGlobalLoader: true,
    }
  );

  const payload = parseRpcPayload(res.data);
  if (payload?.error) {
    throw new Error(payload.error.message || `MCP ${method} failed`);
  }
  return payload?.result ?? payload;
};

/**
 * Connects directly to the PaisaTracker MCP endpoint (/mcp), runs the
 * MCP initialize handshake, and lists all available tools for the user.
 */
export const connectMcpServer = async () => {
  const initResult = await mcpRpc('initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'paisatracker-web', version: '1.0.0' },
  });

  const listResult = await mcpRpc('tools/list', {});

  return {
    connected: true,
    protocolVersion: initResult?.protocolVersion || '2025-03-26',
    serverInfo: initResult?.serverInfo || { name: 'PaisaTracker', version: '1.0.0' },
    tools: Array.isArray(listResult?.tools) ? listResult.tools : [],
  };
};

/**
 * Lists tools from the mounted /mcp JSON-RPC endpoint.
 */
export const listMcpTools = async () => {
  const result = await mcpRpc('tools/list', {});
  return Array.isArray(result?.tools) ? result.tools : [];
};

/**
 * Invokes a specific MCP tool directly on /mcp using JSON-RPC tools/call.
 */
export const callMcpTool = async (name, args = {}) => {
  const result = await mcpRpc('tools/call', {
    name,
    arguments: args,
  });

  let parsed = result?.structuredContent ?? null;
  if (
    parsed &&
    typeof parsed === 'object' &&
    !Array.isArray(parsed) &&
    Object.keys(parsed).length === 1 &&
    parsed.result &&
    typeof parsed.result === 'object'
  ) {
    parsed = parsed.result;
  }
  if (!parsed && Array.isArray(result?.content)) {
    const firstText = result.content.find((c) => c?.type === 'text' && c?.text)?.text;
    if (firstText) {
      try {
        parsed = JSON.parse(firstText);
      } catch {
        parsed = { text: firstText };
      }
    }
  }

  return {
    tool_called: name,
    tool_result: parsed,
    raw: result,
  };
};

/**
 * Natural-language AI + MCP chat via /api/ai/mcp-chat.
 * Backend dynamically discovers FastMCP tools, chooses the right tool,
 * executes it strictly scoped to the authenticated user, and summarizes the result.
 */
export const chatWithMcp = async (prompt) => {
  const res = await api.post('/api/ai/mcp-chat', { prompt }, { skipGlobalLoader: true });
  return res.data;
};
