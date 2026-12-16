import React, { useEffect, useState } from 'react';
import {
  X,
  Database,
  LogIn,
  UserPlus,
  LogOut,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Cloud,
} from 'lucide-react';
import { SupabaseSettings } from '../types/orbit';
import { getOrbitAPI } from '../lib/api';
import { formatRelativeDate } from '../lib/format';

interface SupabaseModalProps {
  dark: boolean;
  open: boolean;
  supabase?: SupabaseSettings;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

export const SupabaseModal: React.FC<SupabaseModalProps> = ({
  dark,
  open,
  supabase,
  onClose,
  onRefresh,
}) => {
  const api = getOrbitAPI();
  const [url, setUrl] = useState('');
  const [anonKey, setAnonKey] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (open) {
      setUrl(supabase?.url || '');
      setAnonKey(supabase?.anonKey || '');
      setMsg(null);
      setPassword('');
    }
  }, [open, supabase]);

  if (!open) return null;

  const isConfigured = Boolean(supabase?.url && supabase?.anonKey);
  const isLoggedIn = Boolean(supabase?.userEmail && supabase?.workspaceId);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await api.configureSupabase(url, anonKey, true);
      setMsg({ ok: res.ok, text: res.message });
      if (res.ok) await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (authMode === 'login') {
        const res = await api.supabaseSignIn(email, password);
        if (res.ok) {
          setMsg({ ok: true, text: `Conectado como ${res.email} (${res.workspaceName})` });
          await onRefresh();
        } else {
          setMsg({ ok: false, text: res.error || 'Erro ao fazer login.' });
        }
      } else {
        const res = await api.supabaseSignUp(email, password, fullName);
        if (res.ok) {
          setMsg({ ok: true, text: res.message || 'Conta criada!' });
          await onRefresh();
        } else {
          setMsg({ ok: false, text: res.error || 'Erro ao criar conta.' });
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await api.supabaseSyncNow();
      setMsg({ ok: res.ok, text: res.message });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await api.supabaseSignOut();
      setMsg({ ok: true, text: 'Desconectado do Supabase.' });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const inputClass = `w-full px-3.5 py-2.5 rounded-xl text-[13.5px] outline-none border transition-colors ${
    dark
      ? 'bg-[#282A2C] border-[#3C4043] text-[#E3E3E3] focus:border-[#A8C7FA]'
      : 'bg-[#F8FAFD] border-[#D2D6DC] text-[#1F1F1F] focus:border-[#0B57D0] focus:bg-white'
  }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4">
      <div
        className={`w-full max-w-[540px] max-h-[90vh] flex flex-col rounded-[28px] shadow-2xl border overflow-hidden ${
          dark
            ? 'bg-[#1E1F20] border-[#3C4043] text-[#E3E3E3]'
            : 'bg-white border-[#E1E5EB] text-[#1F1F1F]'
        }`}
      >
        <div className="px-6 pt-6 pb-4 flex items-center justify-between border-b border-current/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#E6F4EA] text-[#1E8E3E] flex items-center justify-center">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-[18px]">
                Orbit Cloud (Supabase)
              </h2>
              <p className={`text-[12.5px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
                Login, sincronização de equipe, trava de sessão e Storage em nuvem
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Status when Logged In */}
          {isLoggedIn && (
            <div
              className={`rounded-2xl border p-4 space-y-3 ${
                dark ? 'bg-[#1E8E3E]/15 border-[#1E8E3E]/40' : 'bg-[#E6F4EA] border-[#CEEAD6]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[13.5px] font-semibold text-[#137333] dark:text-[#81C995] flex items-center gap-1.5">
                    <Cloud className="w-4 h-4" />
                    Conectado: {supabase?.userEmail}
                  </div>
                  <div className="text-[12px] opacity-80 mt-0.5">
                    Workspace: <strong>{supabase?.workspaceName}</strong> • Último sync:{' '}
                    {formatRelativeDate(supabase?.lastSyncedAt)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={handleSync}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12.5px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                  Sincronizar Agora
                </button>
                <button
                  onClick={handleSignOut}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12.5px] font-medium text-[#D93025] hover:bg-[#D93025]/10 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sair da Conta
                </button>
              </div>
            </div>
          )}

          {/* Auth Form (when configured but not logged in) */}
          {isConfigured && !isLoggedIn && (
            <form onSubmit={handleAuth} className="space-y-3.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className={`flex-1 py-2 rounded-full text-[13px] font-semibold cursor-pointer ${
                    authMode === 'login'
                      ? 'bg-[#D3E3FD] text-[#041E49] dark:bg-[#004A77] dark:text-[#C2E7FF]'
                      : 'opacity-65 hover:opacity-100'
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('signup')}
                  className={`flex-1 py-2 rounded-full text-[13px] font-semibold cursor-pointer ${
                    authMode === 'signup'
                      ? 'bg-[#D3E3FD] text-[#041E49] dark:bg-[#004A77] dark:text-[#C2E7FF]'
                      : 'opacity-65 hover:opacity-100'
                  }`}
                >
                  Criar Conta
                </button>
              </div>

              {authMode === 'signup' && (
                <div>
                  <label className="block text-[12px] font-medium mb-1 opacity-75">
                    Nome ou Empresa
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ex: Agência Alpha"
                    className={inputClass}
                  />
                </div>
              )}

              <div>
                <label className="block text-[12px] font-medium mb-1 opacity-75">E-mail</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@empresa.com"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium mb-1 opacity-75">Senha</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={inputClass}
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-full text-[13.5px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] disabled:opacity-50 cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : authMode === 'login' ? (
                  <LogIn className="w-4 h-4" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                <span>{authMode === 'login' ? 'Entrar na Nuvem' : 'Criar Conta Orbit'}</span>
              </button>
            </form>
          )}

          {/* Supabase Connection Config */}
          <form onSubmit={handleSaveConfig} className="space-y-3 pt-2 border-t border-current/10">
            <div className="text-[13px] font-semibold opacity-85">
              Configuração do Projeto Supabase
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1 opacity-75">
                Supabase Project URL
              </label>
              <input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://xxxxxxxxxxxx.supabase.co"
                className={`${inputClass} font-mono text-[12.5px]`}
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1 opacity-75">
                Supabase Anon / Publishable Key
              </label>
              <input
                type="password"
                required
                value={anonKey}
                onChange={(e) => setAnonKey(e.target.value)}
                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                className={`${inputClass} font-mono text-[12.5px]`}
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className={`px-5 py-2 rounded-full text-[13px] font-semibold border cursor-pointer ${
                  dark
                    ? 'border-[#3C4043] hover:bg-[#282A2C] text-[#A8C7FA]'
                    : 'border-[#D2D6DC] hover:bg-[#F0F4F9] text-[#0B57D0]'
                }`}
              >
                Salvar Conexão Supabase
              </button>
            </div>
          </form>

          {msg && (
            <div
              className={`flex items-center gap-2 text-[12.5px] font-medium p-3 rounded-xl ${
                msg.ok
                  ? 'bg-[#E6F4EA] text-[#137333] dark:bg-[#1E8E3E]/20 dark:text-[#81C995]'
                  : 'bg-[#FCE8E6] text-[#C5221F] dark:bg-[#D93025]/20 dark:text-[#F28B82]'
              }`}
            >
              {msg.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{msg.text}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
