import React, { useEffect, useState } from 'react';
import {
  X,
  User,
  Globe,
  SlidersHorizontal,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Plus,
  Trash2,
  Shield,
  Shuffle,
  AlertTriangle,
  Chrome,
  Star,
} from 'lucide-react';
import {
  BrowserProfile,
  ProfileAccountStatus,
  ProfileCredential,
  ProfileFingerprint,
  Project,
  ProxyConfig,
  ProxyTestResult,
  ProxyType,
  SavedProxy,
} from '../types/orbit';
import { ACCOUNT_STATUSES } from '../lib/status';
import {
  GOOGLE_COLORS,
  LANGUAGE_OPTIONS,
  TIMEZONE_OPTIONS,
  USER_AGENT_PRESETS,
  getInitials,
} from '../lib/format';
import {
  DEFAULT_FINGERPRINT,
  GPU_PRESETS,
  SCREEN_PRESETS,
  generateRandomIdentity,
} from '../lib/fingerprint';
import { getOrbitAPI } from '../lib/api';

interface ProfileModalProps {
  dark: boolean;
  open: boolean;
  editing: BrowserProfile | null;
  defaultProjectId: string;
  projects: Project[];
  proxies: SavedProxy[];
  detectedBrowsers: Array<{ name: string; path: string }>;
  onClose: () => void;
  onSave: (
    data: Omit<BrowserProfile, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => Promise<void>;
}

type ModalTab = 'general' | 'proxy' | 'identity' | 'vault';

export const ProfileModal: React.FC<ProfileModalProps> = ({
  dark,
  open,
  editing,
  defaultProjectId,
  projects,
  proxies,
  detectedBrowsers,
  onClose,
  onSave,
}) => {
  const [tab, setTab] = useState<ModalTab>('general');
  const [name, setName] = useState('');
  const [projectId, setProjectId] = useState('');
  const [accountEmail, setAccountEmail] = useState('');
  const [color, setColor] = useState('#1A73E8');
  const [tagsText, setTagsText] = useState('');
  const [accountStatus, setAccountStatus] = useState<ProfileAccountStatus>('active');
  const [pinned, setPinned] = useState(false);
  const [autoGeoFromProxy, setAutoGeoFromProxy] = useState(true);
  const [notes, setNotes] = useState('');
  const [startupUrlsText, setStartupUrlsText] = useState('');

  const [proxyMode, setProxyMode] = useState<'none' | 'saved' | 'custom'>('none');
  const [savedProxyId, setSavedProxyId] = useState('');
  const [proxy, setProxy] = useState<ProxyConfig>({
    type: 'http',
    host: '',
    port: '',
    username: '',
    password: '',
  });
  const [testingProxy, setTestingProxy] = useState(false);
  const [proxyTestRes, setProxyTestRes] = useState<ProxyTestResult | null>(null);

  const [userAgent, setUserAgent] = useState('');
  const [language, setLanguage] = useState('pt-BR');
  const [timezone, setTimezone] = useState('America/Sao_Paulo');
  const [windowSize, setWindowSize] = useState('1440,900');
  const [webrtcProtection, setWebrtcProtection] = useState(true);
  const [browserExecutablePath, setBrowserExecutablePath] = useState('');
  const [initialBrowserPath, setInitialBrowserPath] = useState('');
  const [fingerprint, setFingerprint] = useState<ProfileFingerprint>(DEFAULT_FINGERPRINT);
  const [randomizeProxyPool, setRandomizeProxyPool] = useState(true);
  const [randomIdentityMsg, setRandomIdentityMsg] = useState<string | null>(null);

  const [credentials, setCredentials] = useState<ProfileCredential[]>([]);
  const [newCred, setNewCred] = useState({ service: '', username: '', password: '', totpSecret: '' });

  const [saving, setSaving] = useState(false);

  const editingId = editing?.id || null;

  useEffect(() => {
    if (!open) return;
    setTab('general');
    setProxyTestRes(null);
    setNewCred({ service: '', username: '', password: '', totpSecret: '' });
    if (editing) {
      setName(editing.name);
      setProjectId(editing.projectId);
      setAccountEmail(editing.accountEmail || '');
      setColor(editing.color || '#1A73E8');
      setTagsText((editing.tags || []).join(', '));
      setAccountStatus(editing.accountStatus || 'active');
      setPinned(Boolean(editing.pinned));
      setAutoGeoFromProxy(editing.autoGeoFromProxy !== false);
      setNotes(editing.notes || '');
      setStartupUrlsText((editing.startupUrls || []).join('\n'));
      setProxyMode(editing.proxyMode || 'none');
      setSavedProxyId(editing.savedProxyId || '');
      setProxy(
        editing.proxy?.type && editing.proxy.type !== 'none'
          ? editing.proxy
          : { type: 'http', host: '', port: '', username: '', password: '' }
      );
      setUserAgent(editing.userAgent || '');
      setLanguage(editing.language || 'pt-BR');
      setTimezone(editing.timezone || 'America/Sao_Paulo');
      setWindowSize(editing.windowSize || '1440,900');
      setWebrtcProtection(Boolean(editing.webrtcProtection));
      setBrowserExecutablePath(editing.browserExecutablePath || '');
      setInitialBrowserPath(editing.browserExecutablePath || '');
      setFingerprint(editing.fingerprint || DEFAULT_FINGERPRINT);
      setRandomIdentityMsg(null);
      setCredentials(editing.credentials || []);
    } else {
      setName('');
      setProjectId(defaultProjectId || projects[0]?.id || '');
      setAccountEmail('');
      setColor('#1A73E8');
      setTagsText('');
      setAccountStatus('active');
      setPinned(false);
      setAutoGeoFromProxy(true);
      setNotes('');
      setStartupUrlsText('https://mail.google.com');
      setProxyMode('none');
      setSavedProxyId(proxies[0]?.id || '');
      setProxy({ type: 'http', host: '', port: '', username: '', password: '' });
      setUserAgent('');
      setLanguage('pt-BR');
      setTimezone('America/Sao_Paulo');
      setWindowSize('1440,900');
      setWebrtcProtection(true);
      setBrowserExecutablePath('');
      setInitialBrowserPath('');
      setFingerprint(DEFAULT_FINGERPRINT);
      setRandomIdentityMsg(null);
      setCredentials([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingId]);

  if (!open) return null;

  const handleTestProxy = async () => {
    setTestingProxy(true);
    setProxyTestRes(null);
    try {
      let target: ProxyConfig = proxy;
      if (proxyMode === 'saved') {
        const found = proxies.find((p) => p.id === savedProxyId);
        if (!found) {
          setProxyTestRes({ ok: false, error: 'Selecione um proxy salvo primeiro.' });
          return;
        }
        target = {
          type: found.type,
          host: found.host,
          port: found.port,
          username: found.username,
          password: found.password,
        };
      }
      const res = await getOrbitAPI().testProxy(target);
      setProxyTestRes(res);
    } finally {
      setTestingProxy(false);
    }
  };

  const handleAddCredential = () => {
    if (!newCred.service.trim() || !newCred.username.trim()) return;
    setCredentials((prev) => [
      ...prev,
      {
        id: 'cred_' + Math.random().toString(36).slice(2, 9),
        service: newCred.service.trim(),
        username: newCred.username.trim(),
        password: newCred.password,
        totpSecret: newCred.totpSecret.trim() || undefined,
      },
    ]);
    setNewCred({ service: '', username: '', password: '', totpSecret: '' });
  };

  const handleGenerateRandomIdentity = () => {
    const generated = generateRandomIdentity();
    setFingerprint(generated.fingerprint);
    setUserAgent(generated.userAgent);
    setWindowSize(generated.windowSize);
    setWebrtcProtection(true);

    let proxyNote = '';
    if (randomizeProxyPool && proxies.length > 0) {
      const candidates = proxies.filter((p) => p.id !== savedProxyId);
      const pool = candidates.length > 0 ? candidates : proxies;
      const picked = pool[Math.floor(Math.random() * pool.length)];
      setProxyMode('saved');
      setSavedProxyId(picked.id);
      if (picked.timezone) {
        setTimezone(picked.timezone);
      }
      proxyNote = ` + Proxy sorteado: ${picked.name} (${picked.host}:${picked.port})`;
    }

    setRandomIdentityMsg(
      `Nova identidade gerada: ${generated.fingerprint.os} • ${generated.fingerprint.hardwareConcurrency} cores • ${generated.fingerprint.deviceMemory}GB RAM • ${generated.fingerprint.screenWidth}×${generated.fingerprint.screenHeight}${proxyNote}`
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !projectId) return;
    setSaving(true);
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const startupUrls = startupUrlsText
        .split('\n')
        .map((u) => u.trim())
        .filter(Boolean);

      await onSave(
        {
          projectId,
          name: name.trim(),
          accountEmail: accountEmail.trim(),
          color,
          tags,
          accountStatus,
          pinned,
          autoGeoFromProxy,
          notes: notes.trim(),
          startupUrls,
          proxyMode,
          savedProxyId: proxyMode === 'saved' ? savedProxyId : undefined,
          proxy: proxyMode === 'custom' ? proxy : { type: 'none', host: '', port: '' },
          userAgent: userAgent.trim(),
          language,
          timezone,
          windowSize: windowSize.trim() || '1440,900',
          browserExecutablePath: browserExecutablePath.trim() || undefined,
          fingerprint,
          webrtcProtection,
          credentials,
        },
        editing?.id
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const inputClass = `w-full px-3.5 py-2.5 rounded-xl text-[13.5px] outline-none border transition-colors ${
    dark
      ? 'bg-[#282A2C] border-[#3C4043] text-[#E3E3E3] focus:border-[#A8C7FA]'
      : 'bg-[#F8FAFD] border-[#D2D6DC] text-[#1F1F1F] focus:border-[#0B57D0] focus:bg-white'
  }`;

  const tabClass = (active: boolean) =>
    `flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-medium transition-colors cursor-pointer ${
      active
        ? dark
          ? 'bg-[#004A77] text-[#C2E7FF]'
          : 'bg-[#D3E3FD] text-[#041E49]'
        : dark
          ? 'text-[#C4C7C5] hover:bg-[#282A2C]'
          : 'text-[#444746] hover:bg-[#F0F4F9]'
    }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4">
      <div
        className={`w-full max-w-[680px] max-h-[90vh] flex flex-col rounded-[28px] shadow-2xl border overflow-hidden ${
          dark
            ? 'bg-[#1E1F20] border-[#3C4043] text-[#E3E3E3]'
            : 'bg-white border-[#E1E3E1] text-[#1F1F1F]'
        }`}
      >
        {/* Header */}
        <div className="px-6 pt-6 pb-4 flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div
              className="w-11 h-11 rounded-full overflow-hidden flex items-center justify-center text-white font-display font-bold text-[15px] shadow-sm"
              style={{ backgroundColor: color }}
            >
              {editing?.avatarDataUrl ? (
                <img
                  src={editing.avatarDataUrl}
                  alt={name || 'Perfil'}
                  className="w-full h-full object-cover"
                />
              ) : (
                getInitials(name || 'Novo Perfil')
              )}
            </div>
            <div>
              <h2 className="font-display font-semibold text-[18px]">
                {editing ? 'Editar Perfil de Navegador' : 'Novo Perfil de Navegador'}
              </h2>
              <p className={`text-[12.5px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
                Instância Chrome 100% isolada com proxy, contas, 2FA e proteção WebRTC
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`p-2 rounded-full cursor-pointer ${
              dark ? 'hover:bg-[#282A2C]' : 'hover:bg-[#F0F4F9]'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pb-3 flex items-center gap-1.5 flex-wrap border-b border-inherit">
          <button type="button" onClick={() => setTab('general')} className={tabClass(tab === 'general')}>
            <User className="w-4 h-4" />
            <span>Geral</span>
          </button>
          <button type="button" onClick={() => setTab('proxy')} className={tabClass(tab === 'proxy')}>
            <Globe className="w-4 h-4" />
            <span>Proxy & Rede</span>
          </button>
          <button type="button" onClick={() => setTab('identity')} className={tabClass(tab === 'identity')}>
            <SlidersHorizontal className="w-4 h-4" />
            <span>Identidade</span>
          </button>
          <button type="button" onClick={() => setTab('vault')} className={tabClass(tab === 'vault')}>
            <KeyRound className="w-4 h-4" />
            <span>Contas & 2FA ({credentials.length})</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {tab === 'general' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
                    Nome do Perfil *
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Google Ads — Conta 01"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
                    Projeto *
                  </label>
                  <select
                    required
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className={inputClass}
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
                    E-mail / Conta Google (etiqueta)
                  </label>
                  <input
                    type="text"
                    value={accountEmail}
                    onChange={(e) => setAccountEmail(e.target.value)}
                    placeholder="conta@empresa.com"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
                    Tags (separadas por vírgula)
                  </label>
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="Google Ads, Gmail, Produção"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
                    Status da Conta
                  </label>
                  <select
                    value={accountStatus}
                    onChange={(e) => setAccountStatus(e.target.value as ProfileAccountStatus)}
                    className={inputClass}
                  >
                    {ACCOUNT_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <label
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border cursor-pointer text-[13px] font-medium select-none ${
                    pinned
                      ? dark
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                        : 'bg-amber-50 border-amber-300 text-amber-800'
                      : dark
                        ? 'bg-[#282A2C] border-[#3C4043] text-[#C4C7C5]'
                        : 'bg-[#F8FAFD] border-[#D2D6DC] text-[#444746]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={pinned}
                    onChange={(e) => setPinned(e.target.checked)}
                    className="w-4 h-4 accent-amber-500"
                  />
                  <Star className={`w-4 h-4 ${pinned ? 'fill-amber-400 text-amber-500' : 'opacity-60'}`} />
                  <span>Fixar nos Favoritos</span>
                </label>
              </div>

              <div>
                <label className="block text-[12.5px] font-medium mb-2 opacity-80">
                  Cor do Avatar
                </label>
                <div className="flex items-center gap-2.5 flex-wrap">
                  {GOOGLE_COLORS.map((c) => (
                    <button
                      type="button"
                      key={c.value}
                      onClick={() => setColor(c.value)}
                      title={c.name}
                      className={`w-7 h-7 rounded-full transition-transform cursor-pointer ${
                        color === c.value ? 'scale-110 ring-2 ring-offset-2 ring-[#0B57D0]' : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.value }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
                  URLs iniciais ao abrir o navegador (uma por linha)
                </label>
                <textarea
                  rows={2}
                  value={startupUrlsText}
                  onChange={(e) => setStartupUrlsText(e.target.value)}
                  placeholder="https://mail.google.com&#10;https://ads.google.com"
                  className={`${inputClass} font-mono text-[12.5px]`}
                />
              </div>

              <div>
                <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
                  Notas internas
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Observações sobre esta conta, cliente responsável..."
                  className={inputClass}
                />
              </div>
            </>
          )}

          {tab === 'proxy' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { id: 'none', label: 'Sem Proxy (Direto)' },
                  { id: 'saved', label: 'Usar do Pool Salvo' },
                  { id: 'custom', label: 'Proxy Customizado' },
                ].map((opt) => (
                  <button
                    type="button"
                    key={opt.id}
                    onClick={() => {
                      setProxyMode(opt.id as 'none' | 'saved' | 'custom');
                      setProxyTestRes(null);
                    }}
                    className={`px-3 py-2.5 rounded-2xl text-[13px] font-medium border transition-colors cursor-pointer ${
                      proxyMode === opt.id
                        ? dark
                          ? 'bg-[#004A77] border-[#A8C7FA] text-[#C2E7FF]'
                          : 'bg-[#E8F0FE] border-[#0B57D0] text-[#0B57D0]'
                        : dark
                          ? 'bg-[#282A2C] border-[#3C4043] text-[#C4C7C5]'
                          : 'bg-[#F8FAFD] border-[#E1E3E1] text-[#444746]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {proxyMode === 'saved' && (
                <div>
                  <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
                    Selecionar Proxy do Pool
                  </label>
                  {proxies.length === 0 ? (
                    <p className="text-[13px] opacity-70 p-3 rounded-xl border border-dashed border-current/25">
                      Você ainda não salvou nenhum proxy no Pool. Adicione um na aba "Pool de Proxies" ou use "Proxy Customizado".
                    </p>
                  ) : (
                    <select
                      value={savedProxyId}
                      onChange={(e) => setSavedProxyId(e.target.value)}
                      className={inputClass}
                    >
                      {proxies.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — {p.type.toUpperCase()}://{p.host}:{p.port}
                          {p.country ? ` (${p.country})` : ''}
                        </option>
                      ))}
                    </select>
                  )}

                  <label className="mt-3 flex items-center gap-2.5 text-[12.5px] cursor-pointer select-none opacity-85">
                    <input
                      type="checkbox"
                      checked={autoGeoFromProxy}
                      onChange={(e) => setAutoGeoFromProxy(e.target.checked)}
                      className="w-4 h-4 accent-[#0B57D0]"
                    />
                    <span>
                      Ajustar fuso horário e idioma automaticamente pelo país do proxy ao abrir
                    </span>
                  </label>
                </div>
              )}

              {proxyMode === 'custom' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-12 gap-3">
                    <div className="col-span-3">
                      <label className="block text-[12px] font-medium mb-1 opacity-80">Protocolo</label>
                      <select
                        value={proxy.type === 'none' ? 'http' : proxy.type}
                        onChange={(e) => setProxy({ ...proxy, type: e.target.value as ProxyType })}
                        className={inputClass}
                      >
                        <option value="http">HTTP</option>
                        <option value="https">HTTPS</option>
                        <option value="socks5">SOCKS5</option>
                      </select>
                    </div>
                    <div className="col-span-6">
                      <label className="block text-[12px] font-medium mb-1 opacity-80">Host / IP</label>
                      <input
                        type="text"
                        value={proxy.host}
                        onChange={(e) => setProxy({ ...proxy, host: e.target.value })}
                        placeholder="192.168.1.10 ou br.proxy.com"
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                    <div className="col-span-3">
                      <label className="block text-[12px] font-medium mb-1 opacity-80">Porta</label>
                      <input
                        type="text"
                        value={proxy.port}
                        onChange={(e) => setProxy({ ...proxy, port: e.target.value })}
                        placeholder="8080"
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[12px] font-medium mb-1 opacity-80">
                        Usuário (opcional)
                      </label>
                      <input
                        type="text"
                        value={proxy.username || ''}
                        onChange={(e) => setProxy({ ...proxy, username: e.target.value })}
                        placeholder="user_proxy"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] font-medium mb-1 opacity-80">
                        Senha (opcional)
                      </label>
                      <input
                        type="password"
                        value={proxy.password || ''}
                        onChange={(e) => setProxy({ ...proxy, password: e.target.value })}
                        placeholder="••••••••"
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>
              )}

              {proxyMode !== 'none' && (
                <div className="space-y-2.5 pt-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleTestProxy}
                      disabled={testingProxy}
                      className={`flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-medium border cursor-pointer ${
                        dark
                          ? 'border-[#3C4043] hover:bg-[#282A2C] text-[#A8C7FA]'
                          : 'border-[#D2D6DC] hover:bg-[#F0F4F9] text-[#0B57D0]'
                      }`}
                    >
                      {testingProxy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Globe className="w-4 h-4" />
                      )}
                      <span>Testar Proxy & Detectar IP/Local</span>
                    </button>

                    {proxyTestRes && (
                      <span
                        className={`flex items-center gap-1.5 text-[12.5px] font-medium ${
                          proxyTestRes.ok ? 'text-[#1E8E3E]' : 'text-[#D93025]'
                        }`}
                      >
                        {proxyTestRes.ok ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : (
                          <AlertCircle className="w-4 h-4" />
                        )}
                        {proxyTestRes.ok
                          ? `Online (${proxyTestRes.latencyMs} ms)${
                              proxyTestRes.ip
                                ? ` • ${proxyTestRes.ip} (${proxyTestRes.city || ''}, ${proxyTestRes.countryCode || ''})`
                                : ''
                            }`
                          : proxyTestRes.error || 'Falha na conexão'}
                      </span>
                    )}
                  </div>

                  {proxyTestRes?.ok && proxyTestRes.timezone && (
                    <div
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[12.5px] border ${
                        dark
                          ? 'bg-[#004A77]/30 border-[#004A77]'
                          : 'bg-[#E8F0FE] border-[#C2D7FC]'
                      }`}
                    >
                      <span>
                        Fuso horário detectado no proxy: <strong>{proxyTestRes.timezone}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setTimezone(proxyTestRes.timezone!)}
                        className="px-3 py-1 rounded-full text-[12px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer"
                      >
                        Sincronizar TZ
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'identity' && (
            <div className="space-y-4">
              {/* Random Identity Generator Banner */}
              <div
                className={`rounded-2xl border p-4 space-y-3 ${
                  dark ? 'bg-[#004A77]/25 border-[#004A77]' : 'bg-[#EEF3FC] border-[#C2D7FC]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[13.5px] font-semibold flex items-center gap-1.5">
                      <Shuffle className="w-4 h-4 text-[#0B57D0] dark:text-[#A8C7FA]" />
                      <span>Gerador de Identidade & Fingerprint</span>
                    </div>
                    <p className="text-[12px] opacity-75">
                      Gera uma identidade coerente (SO, User-Agent, GPU/WebGL, CPU, RAM, Tela e ruído Canvas/Audio).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateRandomIdentity}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-[12.5px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer shadow-xs"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Gerar Nova Identidade</span>
                  </button>
                </div>

                <label className="inline-flex items-center gap-2 text-[12.5px] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={randomizeProxyPool}
                    onChange={(e) => setRandomizeProxyPool(e.target.checked)}
                    className="w-4 h-4 accent-[#0B57D0]"
                  />
                  <span>
                    Sortear também um novo IP do Pool de Proxies{' '}
                    <span className="opacity-65">({proxies.length} disponível(is))</span>
                  </span>
                </label>

                {randomIdentityMsg && (
                  <div className="text-[12px] font-medium text-[#137333] dark:text-[#81C995] flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{randomIdentityMsg}</span>
                  </div>
                )}
              </div>

              {/* Per-Profile Browser Engine Override with Keyring Warning */}
              <div
                className={`rounded-2xl border p-3.5 space-y-2.5 ${
                  dark ? 'bg-[#282A2C]/50 border-[#3C4043]' : 'bg-[#F8FAFD] border-[#E1E5EB]'
                }`}
              >
                <label className="flex items-center gap-1.5 text-[12.5px] font-semibold">
                  <Chrome className="w-4 h-4 text-[#0B57D0]" />
                  <span>Motor do Navegador deste Perfil</span>
                </label>
                <select
                  value={browserExecutablePath}
                  onChange={(e) => setBrowserExecutablePath(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Usar Padrão Global (definido em Configurações)</option>
                  {detectedBrowsers.map((b) => (
                    <option key={b.path} value={b.path}>
                      {b.name} — {b.path}
                    </option>
                  ))}
                </select>
                {editing && browserExecutablePath !== initialBrowserPath && (
                  <div className="flex items-start gap-2 text-[12px] p-2.5 rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/30">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#F29900]" />
                    <span>
                      <strong>Atenção:</strong> Trocar o motor entre Google Chrome oficial e Motor Embutido/Chromium altera o chaveiro de cookies do sistema e pode fazer o Google pedir confirmação de identidade uma vez. Para contas Google importadas, o <strong>Google Chrome oficial</strong> é o mais recomendado.
                    </span>
                  </div>
                )}
              </div>

              {/* Fingerprint Enable Toggle */}
              <label className="flex items-center justify-between p-3.5 rounded-2xl border border-current/15 cursor-pointer">
                <div>
                  <div className="text-[13px] font-semibold">
                    Ativar Proteção de Fingerprint Personalizado (Seed #{fingerprint.seed})
                  </div>
                  <div className="text-[11.5px] opacity-65">
                    Injeta SO, Hardware, WebGL, Tela e ruído determinístico de Canvas/Audio diretamente no Chrome.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={fingerprint.enabled}
                  onChange={(e) => setFingerprint({ ...fingerprint, enabled: e.target.checked })}
                  className="w-4 h-4 accent-[#0B57D0]"
                />
              </label>

              {/* Hardware & OS Controls */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[12px] font-medium mb-1 opacity-80">Sistema (SO)</label>
                  <select
                    value={fingerprint.os}
                    onChange={(e) => {
                      const nextOs = e.target.value as ProfileFingerprint['os'];
                      const plat =
                        nextOs === 'Windows' ? 'Win32' : nextOs === 'macOS' ? 'MacIntel' : 'Linux x86_64';
                      const gpu = GPU_PRESETS.find((g) => g.os === nextOs) || GPU_PRESETS[0];
                      setFingerprint({
                        ...fingerprint,
                        enabled: true,
                        os: nextOs,
                        platform: plat,
                        webglVendor: gpu.vendor,
                        webglRenderer: gpu.renderer,
                      });
                    }}
                    className={inputClass}
                  >
                    <option value="Windows">Windows</option>
                    <option value="macOS">macOS</option>
                    <option value="Linux">Linux</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[12px] font-medium mb-1 opacity-80">CPU Cores</label>
                  <select
                    value={fingerprint.hardwareConcurrency}
                    onChange={(e) =>
                      setFingerprint({
                        ...fingerprint,
                        enabled: true,
                        hardwareConcurrency: Number(e.target.value),
                      })
                    }
                    className={inputClass}
                  >
                    {[2, 4, 6, 8, 12, 16].map((c) => (
                      <option key={c} value={c}>
                        {c} núcleos
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[12px] font-medium mb-1 opacity-80">Memória RAM</label>
                  <select
                    value={fingerprint.deviceMemory}
                    onChange={(e) =>
                      setFingerprint({
                        ...fingerprint,
                        enabled: true,
                        deviceMemory: Number(e.target.value),
                      })
                    }
                    className={inputClass}
                  >
                    {[4, 8, 16, 32].map((r) => (
                      <option key={r} value={r}>
                        {r} GB
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[12px] font-medium mb-1 opacity-80">Resolução</label>
                  <select
                    value={`${fingerprint.screenWidth}x${fingerprint.screenHeight}`}
                    onChange={(e) => {
                      const found = SCREEN_PRESETS.find(
                        (s) => `${s.width}x${s.height}` === e.target.value
                      );
                      if (found) {
                        setFingerprint({
                          ...fingerprint,
                          enabled: true,
                          screenWidth: found.width,
                          screenHeight: found.height,
                          devicePixelRatio: found.dpr,
                        });
                        setWindowSize(`${Math.min(found.width, 1440)},${Math.min(found.height, 900)}`);
                      }
                    }}
                    className={inputClass}
                  >
                    {SCREEN_PRESETS.map((s) => (
                      <option key={s.label} value={`${s.width}x${s.height}`}>
                        {s.width}×{s.height}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* WebGL GPU Preset & Renderer */}
              <div>
                <label className="block text-[12px] font-medium mb-1 opacity-80">
                  Placa de Vídeo (WebGL Renderer)
                </label>
                <select
                  value={fingerprint.webglRenderer}
                  onChange={(e) => {
                    const found = GPU_PRESETS.find((g) => g.renderer === e.target.value);
                    if (found) {
                      setFingerprint({
                        ...fingerprint,
                        enabled: true,
                        webglVendor: found.vendor,
                        webglRenderer: found.renderer,
                      });
                    }
                  }}
                  className={inputClass}
                >
                  {GPU_PRESETS.map((g) => (
                    <option key={g.renderer} value={g.renderer}>
                      [{g.os}] {g.renderer}
                    </option>
                  ))}
                </select>
              </div>

              {/* Noise & Privacy Toggles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[12px] font-medium mb-1 opacity-80">Canvas</label>
                  <select
                    value={fingerprint.canvasNoise}
                    onChange={(e) =>
                      setFingerprint({
                        ...fingerprint,
                        enabled: true,
                        canvasNoise: e.target.value as 'off' | 'noise',
                      })
                    }
                    className={inputClass}
                  >
                    <option value="noise">Ruído (Protegido)</option>
                    <option value="off">Real (Desativado)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[12px] font-medium mb-1 opacity-80">AudioContext</label>
                  <select
                    value={fingerprint.audioNoise}
                    onChange={(e) =>
                      setFingerprint({
                        ...fingerprint,
                        enabled: true,
                        audioNoise: e.target.value as 'off' | 'noise',
                      })
                    }
                    className={inputClass}
                  >
                    <option value="noise">Ruído (Protegido)</option>
                    <option value="off">Real (Desativado)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[12px] font-medium mb-1 opacity-80">Do Not Track</label>
                  <select
                    value={fingerprint.doNotTrack}
                    onChange={(e) =>
                      setFingerprint({
                        ...fingerprint,
                        enabled: true,
                        doNotTrack: e.target.value as 'unset' | '1' | '0',
                      })
                    }
                    className={inputClass}
                  >
                    <option value="unset">Padrão</option>
                    <option value="1">Ativado (1)</option>
                    <option value="0">Desativado (0)</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 pt-5 cursor-pointer text-[12.5px] font-medium">
                  <input
                    type="checkbox"
                    checked={webrtcProtection}
                    onChange={(e) => setWebrtcProtection(e.target.checked)}
                    className="w-4 h-4 accent-[#0B57D0]"
                  />
                  <span className="inline-flex items-center gap-1">
                    <Shield className="w-3.5 h-3.5 text-[#1E8E3E]" /> WebRTC Guard
                  </span>
                </label>
              </div>

              {/* Language, Timezone & User-Agent */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-medium mb-1 opacity-80">
                    Idioma do Navegador
                  </label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className={inputClass}
                  >
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label} ({opt.value})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[12px] font-medium mb-1 opacity-80">
                    Fuso Horário (TZ isolado)
                  </label>
                  <input
                    list="orbit-timezones"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className={inputClass}
                  />
                  <datalist id="orbit-timezones">
                    {TIMEZONE_OPTIONS.map((tz) => (
                      <option key={tz} value={tz} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label className="block text-[12px] font-medium mb-1 opacity-80">
                    Preset de User-Agent
                  </label>
                  <select
                    value={
                      USER_AGENT_PRESETS.some((p) => p.value === userAgent) ? userAgent : '__custom__'
                    }
                    onChange={(e) => {
                      if (e.target.value !== '__custom__') setUserAgent(e.target.value);
                    }}
                    className={inputClass}
                  >
                    {USER_AGENT_PRESETS.map((p) => (
                      <option key={p.label} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                    {!USER_AGENT_PRESETS.some((p) => p.value === userAgent) && (
                      <option value="__custom__">Personalizado</option>
                    )}
                  </select>
                </div>
                <div className="sm:col-span-7">
                  <label className="block text-[12px] font-medium mb-1 opacity-80">
                    User-Agent Customizado
                  </label>
                  <input
                    type="text"
                    value={userAgent}
                    onChange={(e) => setUserAgent(e.target.value)}
                    placeholder="Vazio = padrão real do navegador"
                    className={`${inputClass} font-mono text-[12px]`}
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'vault' && (
            <div className="space-y-4">
              <div
                className={`rounded-2xl border p-4 space-y-3 ${
                  dark ? 'bg-[#282A2C]/50 border-[#3C4043]' : 'bg-[#F8FAFD] border-[#E1E5EB]'
                }`}
              >
                <div className="text-[13px] font-semibold">Adicionar Conta / Autenticador 2FA</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={newCred.service}
                    onChange={(e) => setNewCred({ ...newCred, service: e.target.value })}
                    placeholder="Serviço (ex: Google, Meta Ads)"
                    className={inputClass}
                  />
                  <input
                    type="text"
                    value={newCred.username}
                    onChange={(e) => setNewCred({ ...newCred, username: e.target.value })}
                    placeholder="E-mail ou usuário"
                    className={inputClass}
                  />
                  <input
                    type="password"
                    value={newCred.password}
                    onChange={(e) => setNewCred({ ...newCred, password: e.target.value })}
                    placeholder="Senha (opcional)"
                    className={inputClass}
                  />
                  <input
                    type="text"
                    value={newCred.totpSecret}
                    onChange={(e) => setNewCred({ ...newCred, totpSecret: e.target.value })}
                    placeholder="Chave 2FA Base32 (ex: JBSWY3DPEHPK3PXP)"
                    className={`${inputClass} font-mono text-[12px]`}
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAddCredential}
                    disabled={!newCred.service.trim() || !newCred.username.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12.5px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] disabled:opacity-45 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Adicionar ao Cofre
                  </button>
                </div>
              </div>

              {credentials.length === 0 ? (
                <p className="text-[12.5px] opacity-60 text-center py-4">
                  Nenhuma credencial salva neste perfil ainda.
                </p>
              ) : (
                <div className="space-y-2">
                  {credentials.map((c) => (
                    <div
                      key={c.id}
                      className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl border ${
                        dark ? 'bg-[#282A2C] border-[#3C4043]' : 'bg-white border-[#E1E5EB]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-semibold flex items-center gap-2">
                          <span>{c.service}</span>
                          {c.totpSecret && (
                            <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E6F4EA] text-[#1E8E3E]">
                              2FA Ativo
                            </span>
                          )}
                        </div>
                        <div className="text-[12px] font-mono opacity-70 truncate">{c.username}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCredentials((prev) => prev.filter((item) => item.id !== c.id))}
                        className="p-1.5 rounded-full text-[#D93025] hover:bg-[#D93025]/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Footer Buttons */}
          <div className="pt-4 border-t border-inherit flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className={`px-5 py-2.5 rounded-full text-[13.5px] font-medium cursor-pointer ${
                dark ? 'hover:bg-[#282A2C] text-[#A8C7FA]' : 'hover:bg-[#F0F4F9] text-[#0B57D0]'
              }`}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim() || !projectId}
              className="px-6 py-2.5 rounded-full text-[13.5px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] disabled:opacity-50 cursor-pointer transition-colors"
            >
              {saving ? 'Salvando...' : editing ? 'Salvar Perfil' : 'Criar Perfil'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
