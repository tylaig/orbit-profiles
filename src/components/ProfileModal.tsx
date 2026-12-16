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
} from 'lucide-react';
import {
  BrowserProfile,
  ProfileCredential,
  Project,
  ProxyConfig,
  ProxyTestResult,
  ProxyType,
  SavedProxy,
} from '../types/orbit';
import {
  GOOGLE_COLORS,
  LANGUAGE_OPTIONS,
  TIMEZONE_OPTIONS,
  USER_AGENT_PRESETS,
  getInitials,
} from '../lib/format';
import { getOrbitAPI } from '../lib/api';

interface ProfileModalProps {
  dark: boolean;
  open: boolean;
  editing: BrowserProfile | null;
  defaultProjectId: string;
  projects: Project[];
  proxies: SavedProxy[];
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
  onClose,
  onSave,
}) => {
  const [tab, setTab] = useState<ModalTab>('general');
  const [name, setName] = useState('');
  const [projectId, setProjectId] = useState('');
  const [accountEmail, setAccountEmail] = useState('');
  const [color, setColor] = useState('#1A73E8');
  const [tagsText, setTagsText] = useState('');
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
      setCredentials(editing.credentials || []);
    } else {
      setName('');
      setProjectId(defaultProjectId || projects[0]?.id || '');
      setAccountEmail('');
      setColor('#1A73E8');
      setTagsText('');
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
          notes: notes.trim(),
          startupUrls,
          proxyMode,
          savedProxyId: proxyMode === 'saved' ? savedProxyId : undefined,
          proxy: proxyMode === 'custom' ? proxy : { type: 'none', host: '', port: '' },
          userAgent: userAgent.trim(),
          language,
          timezone,
          windowSize: windowSize.trim() || '1440,900',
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
              className="w-11 h-11 rounded-full flex items-center justify-center text-white font-display font-bold text-[15px] shadow-sm"
              style={{ backgroundColor: color }}
            >
              {getInitials(name || 'Novo Perfil')}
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
                        </option>
                      ))}
                    </select>
                  )}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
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
                  <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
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

              <div>
                <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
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

              <div>
                <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
                  User-Agent Customizado (vazio = padrão real do Chrome)
                </label>
                <input
                  type="text"
                  value={userAgent}
                  onChange={(e) => setUserAgent(e.target.value)}
                  placeholder="Mozilla/5.0 (X11; Linux x86_64)..."
                  className={`${inputClass} font-mono text-[12px]`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div>
                  <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
                    Tamanho inicial da janela
                  </label>
                  <input
                    type="text"
                    value={windowSize}
                    onChange={(e) => setWindowSize(e.target.value)}
                    placeholder="1440,900"
                    className={`${inputClass} font-mono`}
                  />
                </div>

                <label
                  className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer mt-4 sm:mt-0 ${
                    dark ? 'bg-[#282A2C]/60 border-[#3C4043]' : 'bg-[#F8FAFD] border-[#E1E5EB]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={webrtcProtection}
                    onChange={(e) => setWebrtcProtection(e.target.checked)}
                    className="mt-1 w-4 h-4 accent-[#0B57D0]"
                  />
                  <div>
                    <div className="text-[13px] font-semibold flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-[#1E8E3E]" />
                      Proteção contra vazamento WebRTC
                    </div>
                    <div className="text-[11.5px] opacity-65">
                      Impede vazamento do IP real em chamadas UDP fora do proxy.
                    </div>
                  </div>
                </label>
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
