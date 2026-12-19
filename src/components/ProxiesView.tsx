import React, { useState } from 'react';
import {
  Globe,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  ListPlus,
  Activity,
  RefreshCw,
} from 'lucide-react';
import { ProxyConfig, ProxyTestResult, SavedProxy } from '../types/orbit';
import { getOrbitAPI } from '../lib/api';
import { NativeSelect } from './NativeSelect';

interface ProxiesViewProps {
  dark: boolean;
  proxies: SavedProxy[];
  onCreateProxy: (input: Omit<SavedProxy, 'id' | 'createdAt'>) => Promise<void>;
  onDeleteProxy: (id: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}

interface ParsedProxyLine {
  type: 'http' | 'https' | 'socks5';
  host: string;
  port: number;
  username?: string;
  password?: string;
}

function parseProxyLine(
  rawLine: string,
  defaultType: 'http' | 'https' | 'socks5'
): ParsedProxyLine | null {
  let line = rawLine.trim();
  if (!line || line.startsWith('#')) return null;

  let type: 'http' | 'https' | 'socks5' = defaultType;
  const protoMatch = line.match(/^(https?|socks5):\/\/(.+)$/i);
  if (protoMatch) {
    const p = protoMatch[1].toLowerCase();
    if (p === 'http' || p === 'https' || p === 'socks5') type = p;
    line = protoMatch[2];
  }

  // Format: user:pass@host:port
  if (line.includes('@')) {
    const [authPart, hostPart] = line.split('@');
    const [host, portStr] = hostPart.split(':');
    const port = Number(portStr);
    if (!host || !port || Number.isNaN(port)) return null;
    const colonIdx = authPart.indexOf(':');
    const username = colonIdx >= 0 ? authPart.slice(0, colonIdx) : authPart;
    const password = colonIdx >= 0 ? authPart.slice(colonIdx + 1) : undefined;
    return { type, host: host.trim(), port, username: username.trim() || undefined, password };
  }

  // Format: host:port or host:port:user:pass
  const parts = line.split(':');
  if (parts.length >= 2) {
    const host = parts[0].trim();
    const port = Number(parts[1].trim());
    if (!host || !port || Number.isNaN(port) || port <= 0 || port > 65535) return null;
    const username = parts[2]?.trim() || undefined;
    const password = parts.length >= 4 ? parts.slice(3).join(':').trim() : undefined;
    return { type, host, port, username, password };
  }

  return null;
}

export const ProxiesView: React.FC<ProxiesViewProps> = ({
  dark,
  proxies,
  onCreateProxy,
  onDeleteProxy,
  onRefresh,
}) => {
  const [mode, setMode] = useState<'single' | 'bulk'>('bulk');

  // Single proxy form state
  const [name, setName] = useState('');
  const [type, setType] = useState<'http' | 'https' | 'socks5'>('http');
  const [host, setHost] = useState('');
  const [port, setPort] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rotationUrl, setRotationUrl] = useState('');
  const [rotatingId, setRotatingId] = useState<string | null>(null);
  const [country, setCountry] = useState('BR');
  const [saving, setSaving] = useState(false);

  // Bulk proxylist state
  const [bulkText, setBulkText] = useState('');
  const [bulkType, setBulkType] = useState<'http' | 'https' | 'socks5'>('http');
  const [bulkPrefix, setBulkPrefix] = useState('Proxy');
  const [importingBulk, setImportingBulk] = useState(false);
  const [bulkFeedback, setBulkFeedback] = useState<string | null>(null);

  const [testingId, setTestingId] = useState<string | null>(null);
  const [testingAll, setTestingAll] = useState(false);
  const [testResults, setTestResults] = useState<Record<string, ProxyTestResult>>({});

  const parsedPreview = bulkText
    .split('\n')
    .map((l) => parseProxyLine(l, bulkType))
    .filter((p): p is ParsedProxyLine => p !== null);

  const handleAddSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !host.trim() || !port.trim()) return;
    setSaving(true);
    try {
      await onCreateProxy({
        name: name.trim(),
        type,
        host: host.trim(),
        port: Number(port),
        username: username.trim() || undefined,
        password: password.trim() || undefined,
        rotationUrl: rotationUrl.trim() || undefined,
        country: country.trim() || undefined,
        lastStatus: 'unknown',
      });
      setName('');
      setHost('');
      setPort('');
      setUsername('');
      setPassword('');
      setRotationUrl('');
    } finally {
      setSaving(false);
    }
  };

  const handleImportBulk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedPreview.length === 0) return;
    setImportingBulk(true);
    setBulkFeedback(null);
    try {
      const baseIndex = proxies.length + 1;
      const prefix = bulkPrefix.trim() || 'Proxy';
      const api = getOrbitAPI();
      for (let i = 0; i < parsedPreview.length; i++) {
        const item = parsedPreview[i];
        const num = String(baseIndex + i).padStart(2, '0');
        await api.createProxy({
          name: `${prefix} ${num}`,
          type: item.type,
          host: item.host,
          port: item.port,
          username: item.username,
          password: item.password,
          lastStatus: 'unknown',
        });
      }
      await onRefresh();
      setBulkFeedback(`${parsedPreview.length} proxy(ies) importado(s) com sucesso para o Pool!`);
      setBulkText('');
    } finally {
      setImportingBulk(false);
    }
  };

  const handleTest = async (proxy: SavedProxy) => {
    setTestingId(proxy.id);
    try {
      const cfg: ProxyConfig = {
        type: proxy.type,
        host: proxy.host,
        port: proxy.port,
        username: proxy.username,
        password: proxy.password,
      };
      const res = await getOrbitAPI().testProxy(cfg);
      setTestResults((prev) => ({ ...prev, [proxy.id]: res }));
      await getOrbitAPI().updateProxy(proxy.id, {
        lastTestedAt: new Date().toISOString(),
        lastStatus: res.ok ? 'ok' : 'error',
        latencyMs: res.latencyMs,
        publicIp: res.ip || proxy.publicIp,
        country: res.countryCode || proxy.country,
        city: res.city || proxy.city,
        timezone: res.timezone || proxy.timezone,
      });
      await onRefresh();
    } finally {
      setTestingId(null);
    }
  };

  const handleTestAll = async () => {
    if (proxies.length === 0) return;
    setTestingAll(true);
    try {
      for (const p of proxies) {
        await handleTest(p);
      }
    } finally {
      setTestingAll(false);
    }
  };

  const inputClass = `w-full px-3.5 py-2.5 rounded-xl text-[13.5px] outline-none border transition-colors ${
    dark
      ? 'bg-[#282A2C] border-[#3C4043] text-[#E3E3E3] focus:border-[#A8C7FA]'
      : 'bg-[#F8FAFD] border-[#D2D6DC] text-[#1F1F1F] focus:border-[#0B57D0] focus:bg-white'
  }`;

  return (
    <div className="flex-1 overflow-y-auto px-7 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-semibold text-[22px] tracking-tight">Pool de Proxies</h1>
          <p className={`text-[13px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
            Importe uma lista de proxies em lote (um por linha) ou cadastre individualmente, com teste de latência e detecção de IP/país.
          </p>
        </div>

        {proxies.length > 0 && (
          <button
            onClick={handleTestAll}
            disabled={testingAll}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-medium border cursor-pointer disabled:opacity-50 ${
              dark
                ? 'border-[#3C4043] hover:bg-[#282A2C] text-[#A8C7FA]'
                : 'border-[#D2D6DC] bg-white hover:bg-[#F0F4F9] text-[#0B57D0]'
            }`}
          >
            {testingAll ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Activity className="w-4 h-4" />
            )}
            <span>{testingAll ? 'Testando Pool...' : `Testar Todos (${proxies.length})`}</span>
          </button>
        )}
      </div>

      {/* Add / Bulk Import Card */}
      <div
        className={`rounded-[24px] border p-5 space-y-4 ${
          dark ? 'bg-[#1E1F20] border-[#2E3032]' : 'bg-white border-[#E1E5EB]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-display font-semibold text-[15px]">
            {mode === 'bulk' ? (
              <ListPlus className="w-5 h-5 text-[#0B57D0]" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-[#0B57D0]" />
            )}
            <span>
              {mode === 'bulk' ? 'Importar Lista de Proxies (1 por linha)' : 'Adicionar Proxy Individual'}
            </span>
          </div>

          <div
            className={`inline-flex p-1 rounded-full ${
              dark ? 'bg-[#282A2C]' : 'bg-[#F0F4F9]'
            }`}
          >
            <button
              type="button"
              onClick={() => setMode('bulk')}
              className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold cursor-pointer transition-colors ${
                mode === 'bulk'
                  ? dark
                    ? 'bg-[#004A77] text-[#C2E7FF]'
                    : 'bg-white text-[#0B57D0] shadow-xs'
                  : 'opacity-65 hover:opacity-100'
              }`}
            >
              Lista em Lote
            </button>
            <button
              type="button"
              onClick={() => setMode('single')}
              className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold cursor-pointer transition-colors ${
                mode === 'single'
                  ? dark
                    ? 'bg-[#004A77] text-[#C2E7FF]'
                    : 'bg-white text-[#0B57D0] shadow-xs'
                  : 'opacity-65 hover:opacity-100'
              }`}
            >
              Individual
            </button>
          </div>
        </div>

        {mode === 'bulk' ? (
          <form onSubmit={handleImportBulk} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-4">
                <label className="block text-[12px] font-medium mb-1 opacity-75">
                  Protocolo Padrão (quando não informado na linha)
                </label>
                <NativeSelect
                  dark={dark}
                  value={bulkType}
                  onChange={(v) => setBulkType(v as 'http' | 'https' | 'socks5')}
                  options={[
                    { value: 'http', label: 'HTTP' },
                    { value: 'https', label: 'HTTPS' },
                    { value: 'socks5', label: 'SOCKS5' },
                  ]}
                />
              </div>
              <div className="sm:col-span-8">
                <label className="block text-[12px] font-medium mb-1 opacity-75">
                  Prefixo do Nome (ex.: Proxy → Proxy 01, Proxy 02...)
                </label>
                <input
                  type="text"
                  value={bulkPrefix}
                  onChange={(e) => setBulkPrefix(e.target.value)}
                  placeholder="Proxy"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-medium mb-1 opacity-75">
                Cole sua Proxylist (aceita <code className="font-mono">ip:porta:usuario:senha</code>,{' '}
                <code className="font-mono">ip:porta</code> ou{' '}
                <code className="font-mono">socks5://user:pass@ip:porta</code>)
              </label>
              <textarea
                rows={5}
                value={bulkText}
                onChange={(e) => {
                  setBulkText(e.target.value);
                  setBulkFeedback(null);
                }}
                placeholder={'45.38.107.97:6014:usuario:senha\n198.23.243.226:6361:usuario:senha\nsocks5://104.164.49.38:7693'}
                className={`${inputClass} font-mono text-[12.5px] leading-relaxed`}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-[12.5px]">
                {bulkFeedback ? (
                  <span className="inline-flex items-center gap-1.5 text-[#1E8E3E] font-medium">
                    <CheckCircle2 className="w-4 h-4" />
                    {bulkFeedback}
                  </span>
                ) : (
                  <span className="opacity-70">
                    {parsedPreview.length > 0
                      ? `${parsedPreview.length} proxy(ies) válido(s) detectado(s) pronto(s) para importar.`
                      : 'Cole uma ou mais linhas acima para importar em lote.'}
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={importingBulk || parsedPreview.length === 0}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-[13.5px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] disabled:opacity-50 cursor-pointer transition-colors"
              >
                {importingBulk ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ListPlus className="w-4 h-4" />
                )}
                <span>
                  {importingBulk
                    ? 'Importando...'
                    : `Importar ${parsedPreview.length} Proxy(ies)`}
                </span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleAddSingle} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-3">
                <label className="block text-[12px] font-medium mb-1 opacity-75">Nome / Rótulo *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Residencial SP 01"
                  className={inputClass}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[12px] font-medium mb-1 opacity-75">Tipo</label>
                <NativeSelect
                  dark={dark}
                  value={type}
                  onChange={(v) => setType(v as 'http' | 'https' | 'socks5')}
                  options={[
                    { value: 'http', label: 'HTTP' },
                    { value: 'https', label: 'HTTPS' },
                    { value: 'socks5', label: 'SOCKS5' },
                  ]}
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-[12px] font-medium mb-1 opacity-75">Host / IP *</label>
                <input
                  type="text"
                  required
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                  placeholder="185.22.10.4"
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[12px] font-medium mb-1 opacity-75">Porta *</label>
                <input
                  type="number"
                  required
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                  placeholder="8080"
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div className="md:col-span-1">
                <label className="block text-[12px] font-medium mb-1 opacity-75">País</label>
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value.toUpperCase())}
                  maxLength={3}
                  placeholder="BR"
                  className={`${inputClass} text-center uppercase`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-3">
                <label className="block text-[12px] font-medium mb-1 opacity-75">Usuário (opcional)</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="proxy_user"
                  className={inputClass}
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-[12px] font-medium mb-1 opacity-75">Senha (opcional)</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={inputClass}
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-[12px] font-medium mb-1 opacity-75">
                  Link de Rotação de IP (opcional)
                </label>
                <input
                  type="url"
                  value={rotationUrl}
                  onChange={(e) => setRotationUrl(e.target.value)}
                  placeholder="https://api.proxy.com/rotate?key=..."
                  className={`${inputClass} font-mono text-[12px]`}
                />
              </div>
              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-[13.5px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>{saving ? 'Salvando...' : 'Salvar'}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Saved Proxies List */}
      <div
        className={`rounded-[24px] border overflow-hidden ${
          dark ? 'bg-[#1E1F20] border-[#2E3032]' : 'bg-white border-[#E1E5EB]'
        }`}
      >
        {proxies.length === 0 ? (
          <div className="p-10 text-center">
            <Globe className="w-10 h-10 mx-auto mb-2.5 opacity-30" />
            <p className="font-medium text-[14.5px]">Nenhum proxy salvo ainda</p>
            <p className="text-[12.5px] opacity-65 mt-1">
              Cole sua proxylist acima ou adicione um proxy individual para reutilizá-lo nos seus perfis.
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr
                className={`text-[12px] font-semibold border-b ${
                  dark
                    ? 'bg-[#282A2C]/60 border-[#2E3032] text-[#9AA0A6]'
                    : 'bg-[#F8FAFD] border-[#E1E5EB] text-[#5F6368]'
                }`}
              >
                <th className="py-3 px-5">Nome</th>
                <th className="py-3 px-4">Endpoint</th>
                <th className="py-3 px-4">IP / Localização</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-current/10 text-[13px]">
              {proxies.map((proxy) => {
                const res = testResults[proxy.id];
                const isOk = res ? res.ok : proxy.lastStatus === 'ok';
                const isErr = res ? !res.ok : proxy.lastStatus === 'error';
                const latency = res?.latencyMs ?? proxy.latencyMs;

                return (
                  <tr key={proxy.id} className={dark ? 'hover:bg-[#282A2C]/50' : 'hover:bg-[#F8FAFD]'}>
                    <td className="py-3.5 px-5 font-medium">
                      <span className="mr-2 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#E8F0FE] text-[#0B57D0] dark:bg-[#004A77] dark:text-[#C2E7FA]">
                        {proxy.country || 'IP'}
                      </span>
                      {proxy.name}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[12.5px]">
                      {proxy.type.toUpperCase()}://{proxy.host}:{proxy.port}
                      {proxy.username && (
                        <span className="ml-2 text-[11px] font-sans opacity-60">
                          (auth: {proxy.username})
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-[12px]">
                      {proxy.publicIp ? (
                        <div>
                          <div className="font-mono">{proxy.publicIp}</div>
                          <div className="opacity-65">
                            {[proxy.city, proxy.country, proxy.timezone].filter(Boolean).join(' • ')}
                          </div>
                        </div>
                      ) : (
                        <span className="opacity-55">Teste para detectar IP/Local</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      {testingId === proxy.id ? (
                        <span className="inline-flex items-center gap-1.5 text-[12px] text-[#0B57D0]">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Testando...
                        </span>
                      ) : isOk ? (
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#1E8E3E]">
                          <CheckCircle2 className="w-4 h-4" /> Online{latency ? ` (${latency} ms)` : ''}
                        </span>
                      ) : isErr ? (
                        <span
                          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#D93025]"
                          title={res?.error}
                        >
                          <AlertCircle className="w-4 h-4" /> Falha
                        </span>
                      ) : (
                        <span className="text-[12px] opacity-55">Não testado</span>
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-2">
                        {proxy.rotationUrl && (
                          <button
                            onClick={async () => {
                              setRotatingId(proxy.id);
                              try {
                                const res = await getOrbitAPI().rotateProxyIp(proxy.id);
                                setBulkFeedback(res.message);
                                await onRefresh();
                              } finally {
                                setRotatingId(null);
                              }
                            }}
                            disabled={rotatingId === proxy.id}
                            title="Acionar URL de rotação e atualizar IP"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[12px] font-semibold bg-[#E8F0FE] text-[#0B57D0] hover:bg-[#D3E3FD] dark:bg-[#004A77] dark:text-[#C2E7FF] cursor-pointer disabled:opacity-50"
                          >
                            {rotatingId === proxy.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3.5 h-3.5" />
                            )}
                            <span>Trocar IP</span>
                          </button>
                        )}
                        <button
                          onClick={() => handleTest(proxy)}
                          className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium border cursor-pointer ${
                            dark
                              ? 'border-[#3C4043] hover:bg-[#282A2C] text-[#A8C7FA]'
                              : 'border-[#D2D6DC] hover:bg-[#F0F4F9] text-[#0B57D0]'
                          }`}
                        >
                          Testar
                        </button>
                        <button
                          onClick={() => onDeleteProxy(proxy.id)}
                          className="p-1.5 rounded-full text-[#D93025] hover:bg-[#D93025]/10 cursor-pointer"
                          title="Remover proxy"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
