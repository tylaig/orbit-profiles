import React, { useEffect, useState } from 'react';
import {
  X,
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
import { OrbitLogo } from './OrbitLogo';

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
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (open) {
      setMsg(null);
      setPassword('');
    }
  }, [open]);

  if (!open) return null;

  const isLoggedIn = Boolean(supabase?.userEmail && supabase?.workspaceId);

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
          setMsg({ ok: false, text: res.error || 'E-mail ou senha incorretos.' });
        }
      } else {
        const res = await api.supabaseSignUp(email, password, fullName);
        if (res.ok) {
          setMsg({ ok: true, text: res.message || 'Conta criada com sucesso!' });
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
      setMsg({ ok: true, text: 'Você saiu da sua conta Orbit Cloud.' });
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
        className={`w-full max-w-[460px] flex flex-col rounded-[28px] shadow-2xl border overflow-hidden ${
          dark
            ? 'bg-[#1E1F20] border-[#3C4043] text-[#E3E3E3]'
            : 'bg-white border-[#E1E5EB] text-[#1F1F1F]'
        }`}
      >
        <div className="px-6 pt-6 pb-4 flex items-center justify-between border-b border-current/10">
          <div className="flex items-center gap-3">
            <OrbitLogo size={36} />
            <div>
              <h2 className="font-display font-semibold text-[18px]">
                Conta Orbit Cloud
              </h2>
              <p className={`text-[12.5px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
                Sincronize perfis, equipe e backups entre dispositivos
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

        <div className="px-6 py-5 space-y-4">
          {isLoggedIn ? (
            <div
              className={`rounded-2xl border p-4 space-y-3.5 ${
                dark ? 'bg-[#1E8E3E]/15 border-[#1E8E3E]/40' : 'bg-[#E6F4EA] border-[#CEEAD6]'
              }`}
            >
              <div>
                <div className="text-[14px] font-semibold text-[#137333] dark:text-[#81C995] flex items-center gap-2">
                  <Cloud className="w-4 h-4" />
                  <span>{supabase?.userEmail}</span>
                </div>
                <div className="text-[12px] opacity-80 mt-1">
                  Workspace: <strong>{supabase?.workspaceName}</strong>
                </div>
                <div className="text-[11.5px] opacity-70 mt-0.5">
                  Última sincronização: {formatRelativeDate(supabase?.lastSyncedAt)}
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
          ) : (
            <form onSubmit={handleAuth} className="space-y-3.5">
              <div
                className={`grid grid-cols-2 p-1 rounded-full ${
                  dark ? 'bg-[#282A2C]' : 'bg-[#F0F4F9]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setMsg(null);
                  }}
                  className={`py-2 rounded-full text-[13px] font-semibold transition-colors cursor-pointer ${
                    authMode === 'login'
                      ? dark
                        ? 'bg-[#004A77] text-[#C2E7FF]'
                        : 'bg-white text-[#0B57D0] shadow-xs'
                      : 'opacity-65 hover:opacity-100'
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup');
                    setMsg(null);
                  }}
                  className={`py-2 rounded-full text-[13px] font-semibold transition-colors cursor-pointer ${
                    authMode === 'signup'
                      ? dark
                        ? 'bg-[#004A77] text-[#C2E7FF]'
                        : 'bg-white text-[#0B57D0] shadow-xs'
                      : 'opacity-65 hover:opacity-100'
                  }`}
                >
                  Criar Conta
                </button>
              </div>

              {authMode === 'signup' && (
                <div>
                  <label className="block text-[12px] font-medium mb-1 opacity-75">
                    Seu Nome ou Empresa
                  </label>
                  <input
                    type="text"
                    autoFocus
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
                  autoFocus={authMode === 'login'}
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
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-full text-[13.5px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] disabled:opacity-50 cursor-pointer mt-1"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : authMode === 'login' ? (
                  <LogIn className="w-4 h-4" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                <span>{authMode === 'login' ? 'Entrar na Conta' : 'Criar Minha Conta'}</span>
              </button>
            </form>
          )}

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
