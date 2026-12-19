#!/usr/bin/env node
/**
 * Orbit Profiles CLI (zero dependencies)
 * Usage:
 *   ORBIT_API_TOKEN=orb_xxx node cli/orbit.mjs list
 *   ORBIT_API_TOKEN=orb_xxx node cli/orbit.mjs start <profileId> [url1 url2 ...]
 *   ORBIT_API_TOKEN=orb_xxx node cli/orbit.mjs stop <profileId>
 *   ORBIT_API_TOKEN=orb_xxx node cli/orbit.mjs backup <profileId>
 *   ORBIT_API_TOKEN=orb_xxx node cli/orbit.mjs warmup <profileId> [url1 url2 ...]
 */
const API_URL = (process.env.ORBIT_API_URL || 'http://127.0.0.1:30325').replace(/\/+$/, '');
const API_TOKEN = process.env.ORBIT_API_TOKEN || '';

const [, , cmd, targetId, ...rest] = process.argv;

async function callApi(path, method = 'GET', body) {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Orbit-Token': API_TOKEN,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) {
    console.error('Erro:', data.error || res.statusText);
    process.exit(1);
  }
  return data;
}

if (!cmd || cmd === '--help' || cmd === '-h') {
  console.log(`Orbit Profiles CLI v1.9.1
Comandos:
  list                          Lista todos os perfis e status CDP
  start <profileId> [urls...]   Abre perfil com CDP (retorna wsEndpoint)
  stop <profileId>              Encerra um perfil aberto
  backup <profileId>            Gera backup leve do perfil
  warmup <profileId> [urls...]  Executa Cookie Robot no perfil`);
  process.exit(0);
}

if (cmd === 'list') {
  const data = await callApi('/api/v1/profiles');
  for (const p of data.profiles || []) {
    console.log(`${p.running ? '●' : '○'} ${p.id}  ${p.name}  [${p.accountStatus}]${p.debugPort ? `  CDP:${p.debugPort}` : ''}`);
  }
} else if (cmd === 'start' && targetId) {
  const data = await callApi(`/api/v1/profiles/${encodeURIComponent(targetId)}/start`, 'POST', {
    urls: rest.length > 0 ? rest : undefined,
  });
  console.log(JSON.stringify(data, null, 2));
} else if (cmd === 'stop' && targetId) {
  const data = await callApi(`/api/v1/profiles/${encodeURIComponent(targetId)}/stop`, 'POST');
  console.log(JSON.stringify(data, null, 2));
} else if (cmd === 'backup' && targetId) {
  const data = await callApi(`/api/v1/profiles/${encodeURIComponent(targetId)}/backup`, 'POST');
  console.log(JSON.stringify(data, null, 2));
} else if (cmd === 'warmup' && targetId) {
  const data = await callApi(`/api/v1/profiles/${encodeURIComponent(targetId)}/warmup`, 'POST', {
    urls: rest.length > 0 ? rest : undefined,
  });
  console.log(JSON.stringify(data, null, 2));
} else {
  console.error('Comando inválido. Use --help para ver as opções.');
  process.exit(1);
}
