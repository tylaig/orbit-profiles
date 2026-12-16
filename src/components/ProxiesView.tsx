import React, { useState } from 'react';
import {
  Globe,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { ProxyConfig, ProxyTestResult, SavedProxy } from '../types/orbit';
import { getOrbitAPI } from '../lib/api';

interface ProxiesViewProps {
  dark: boolean;
  proxies: SavedProxy[];
  onCreateProxy: (input: Omit<SavedProxy, 'id' | 'createdAt'>) => Promise<void>;
  onDeleteProxy: (id: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}

export const ProxiesView: React.FC<ProxiesViewProps> = ({
  dark,
  proxies,
  onCreateProxy,
  onDeleteProxy,
  onRefresh,
}) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<'http' | 'https' | 'socks5'>('http');
  const [host, setHost] = useState('');
  const [port, setPort] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [country, setCountry] = useState('BR');
  const [saving, setSaving] = useState(false);

  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, ProxyTestResult>>({});

  const handleAdd = async (e: React.FormEvent) => {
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
        country: country.trim() || undefined,
        lastStatus: 'unknown',
      });
      setName('');
      setHost('');
      setPort('');
      setUsername('');
      setPassword('');
    } finally {
      setSaving(false);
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

  const inputClass = `w-full px-3.5 py-2.5 rounded-xl text-[13.5px] outline-none border transition-colors ${
    dark
      ? 'bg-[#282A2C] border-[#3C4043] text-[#E3E3E3] focus:border-[#A8C7FA]'
      : 'bg-[#F8FAFD] border-[#D2D6DC] text-[#1F1F1F] focus:border-[#0B57D0] focus:bg-white'
  }`;

  return (
    <div className="flex-1 overflow-y-auto px-7 py-6 space-y-6">
      <div>
        <h1 className="font-display font-semibold text-[22px] tracking-tight">Pool de Proxies</h1>
        <p className={`text-[13px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
          Cadastre proxies HTTP, HTTPS ou SOCKS5 reutilizáveis, teste latência e detecte IP, país e cidade automaticamente.
        </p>
      </div>

      {/* Add Proxy Form Card */}
      <form
        onSubmit={handleAdd}
        className={`rounded-[24px] border p-5 space-y-4 ${
          dark ? 'bg-[#1E1F20] border-[#2E3032]' : 'bg-white border-[#E1E5EB]'
        }`}
      >
        <div className="flex items-center gap-2 font-display font-semibold text-[15px]">
          <ShieldCheck className="w-5 h-5 text-[#0B57D0]" />
          <span>Adicionar Novo Proxy</span>
        </div>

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
            <select
              value={type}
              onChange={(e) => setType(e.target.value as 'http' | 'https' | 'socks5')}
              className={inputClass}
            >
              <option value="http">HTTP</option>
              <option value="https">HTTPS</option>
              <option value="socks5">SOCKS5</option>
            </select>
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
          <div className="md:col-span-4">
            <label className="block text-[12px] font-medium mb-1 opacity-75">Usuário (opcional)</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="proxy_user"
              className={inputClass}
            />
          </div>
          <div className="md:col-span-4">
            <label className="block text-[12px] font-medium mb-1 opacity-75">Senha (opcional)</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className={inputClass}
            />
          </div>
          <div className="md:col-span-4 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-6 py-2.5 rounded-full text-[13.5px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{saving ? 'Salvando...' : 'Salvar Proxy'}</span>
            </button>
          </div>
        </div>
      </form>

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
              Adicione um proxy acima para reutilizá-lo facilmente nos seus perfis.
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
