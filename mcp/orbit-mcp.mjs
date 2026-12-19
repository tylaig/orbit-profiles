#!/usr/bin/env node
/**
 * Orbit Profiles MCP Server (stdio JSON-RPC 2.0, zero dependencies)
 * Connects Claude Desktop, Claude Code, Cursor, Codex, and Antigravity
 * directly to Orbit Profiles Local REST API + CDP.
 *
 * Env vars:
 *   ORBIT_API_URL   (default: http://127.0.0.1:30325)
 *   ORBIT_API_TOKEN (required: copy from Automation & API view)
 */
import readline from 'readline';

const API_URL = (process.env.ORBIT_API_URL || 'http://127.0.0.1:30325').replace(/\/+$/, '');
const API_TOKEN = process.env.ORBIT_API_TOKEN || '';

const TOOLS = [
  {
    name: 'orbit_list_profiles',
    description: 'List all isolated browser profiles in Orbit Profiles with status, email, proxy mode, and CDP debugPort if running.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'orbit_start_profile',
    description: 'Launch an isolated Chrome profile with CDP remote debugging enabled. Returns wsEndpoint and httpEndpoint.',
    inputSchema: {
      type: 'object',
      properties: {
        profileId: { type: 'string', description: 'Orbit profile ID (e.g. prof_xxxx)' },
        urls: { type: 'array', items: { type: 'string' }, description: 'Optional initial URLs to open' },
      },
      required: ['profileId'],
    },
  },
  {
    name: 'orbit_stop_profile',
    description: 'Gracefully stop a running Orbit Profiles browser instance.',
    inputSchema: {
      type: 'object',
      properties: {
        profileId: { type: 'string', description: 'Orbit profile ID' },
      },
      required: ['profileId'],
    },
  },
  {
    name: 'orbit_backup_profile',
    description: 'Create a lightweight backup (.orbit.zip / .orbit.enc) of a browser profile.',
    inputSchema: {
      type: 'object',
      properties: {
        profileId: { type: 'string', description: 'Orbit profile ID' },
      },
      required: ['profileId'],
    },
  },
  {
    name: 'orbit_warmup_profile',
    description: 'Run the Cookie Robot warmup on a stopped profile to build natural cookies/history.',
    inputSchema: {
      type: 'object',
      properties: {
        profileId: { type: 'string', description: 'Orbit profile ID' },
        urls: { type: 'array', items: { type: 'string' }, description: 'Optional URLs to visit' },
        staySecondsPerSite: { type: 'number', description: 'Seconds per site (3-30)' },
      },
      required: ['profileId'],
    },
  },
];

async function callOrbit(pathname, method = 'GET', body) {
  const res = await fetch(`${API_URL}${pathname}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Orbit-Token': API_TOKEN,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.json();
}

async function handleToolCall(name, args = {}) {
  if (name === 'orbit_list_profiles') return callOrbit('/api/v1/profiles');
  if (name === 'orbit_start_profile') {
    return callOrbit(`/api/v1/profiles/${encodeURIComponent(args.profileId)}/start`, 'POST', {
      urls: args.urls,
    });
  }
  if (name === 'orbit_stop_profile') {
    return callOrbit(`/api/v1/profiles/${encodeURIComponent(args.profileId)}/stop`, 'POST');
  }
  if (name === 'orbit_backup_profile') {
    return callOrbit(`/api/v1/profiles/${encodeURIComponent(args.profileId)}/backup`, 'POST');
  }
  if (name === 'orbit_warmup_profile') {
    return callOrbit(`/api/v1/profiles/${encodeURIComponent(args.profileId)}/warmup`, 'POST', {
      urls: args.urls,
      staySecondsPerSite: args.staySecondsPerSite,
    });
  }
  throw new Error(`Unknown tool: ${name}`);
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });

rl.on('line', async (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return;
  }

  const send = (payload) => process.stdout.write(JSON.stringify(payload) + '\n');

  if (msg.method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id: msg.id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'orbit-profiles-mcp', version: '1.9.0' },
      },
    });
    return;
  }

  if (msg.method === 'notifications/initialized') return;

  if (msg.method === 'tools/list') {
    send({ jsonrpc: '2.0', id: msg.id, result: { tools: TOOLS } });
    return;
  }

  if (msg.method === 'tools/call') {
    try {
      const data = await handleToolCall(msg.params?.name, msg.params?.arguments || {});
      send({
        jsonrpc: '2.0',
        id: msg.id,
        result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] },
      });
    } catch (err) {
      send({
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          isError: true,
          content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
        },
      });
    }
  }
});
