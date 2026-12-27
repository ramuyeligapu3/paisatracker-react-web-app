"""
Lightweight Stdio-to-Streamable-HTTP MCP Bridge for Antigravity -> Render.

Why this exists:
Antigravity's `mcp_config.json` supports `command`/`args`/`env` for stdio servers,
while production `/mcp` on Render is protected by `X-MCP-API-Key` (or Bearer JWT).
This bridge runs locally over stdio and forwards all `list_tools` and `call_tool`
requests over Streamable HTTP to your Render `/mcp` endpoint with auth headers.
"""

import asyncio
import os
from typing import Any, Dict

from mcp import ClientSession, types
from mcp.client.streamable_http import streamablehttp_client
from mcp.server.lowlevel import Server
from mcp.server.models import InitializationOptions
from mcp.server.stdio import stdio_server
from mcp.types import CallToolResult, ServerCapabilities, ToolsCapability


def _build_headers() -> Dict[str, str]:
    headers: Dict[str, str] = {}
    api_key = os.getenv("MCP_API_KEY", "").strip()
    jwt_token = os.getenv("MCP_BEARER_TOKEN", "").strip()
    if api_key:
        headers["X-MCP-API-Key"] = api_key
    if jwt_token:
        headers["Authorization"] = f"Bearer {jwt_token}"
    return headers


def _remote_url() -> str:
    return os.getenv("MCP_REMOTE_URL", "https://paisaatracker.onrender.com/mcp").strip()


async def run_bridge() -> None:
    server = Server("paisatracker-render")
    remote_url = _remote_url()
    headers = _build_headers()

    @server.list_tools()
    async def handle_list_tools() -> list[types.Tool]:
        async with streamablehttp_client(remote_url, headers=headers, timeout=60.0) as (read, write, _):
            async with ClientSession(read, write) as session:
                await session.initialize()
                resp = await session.list_tools()
                return resp.tools

    @server.call_tool()
    async def handle_call_tool(name: str, arguments: Dict[str, Any] | None) -> CallToolResult:
        async with streamablehttp_client(remote_url, headers=headers, timeout=60.0) as (read, write, _):
            async with ClientSession(read, write) as session:
                await session.initialize()
                return await session.call_tool(name, arguments or {})

    async with stdio_server() as (read_stream, write_stream):
        await server.run(
            read_stream,
            write_stream,
            InitializationOptions(
                server_name="paisatracker-render",
                server_version="1.0.0",
                capabilities=ServerCapabilities(tools=ToolsCapability()),
            ),
        )


if __name__ == "__main__":
    asyncio.run(run_bridge())
