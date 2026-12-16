import React, { useEffect, useState } from 'react';
import { X, KeyRound, Copy, Eye, EyeOff, Shield, Check, Pencil } from 'lucide-react';
import { BrowserProfile } from '../types/orbit';
import { generateTotpCode } from '../lib/totp';

interface VaultDrawerProps {
  dark: boolean;
  profile: BrowserProfile | null;
  onClose: () => void;
  onEditProfile: (profile: BrowserProfile) => void;
}

export const VaultDrawer: React.FC<VaultDrawerProps> = ({
  dark,
  profile,
  onClose,
  onEditProfile,
}) => {
  const [codes, setCodes] = useState<Record<string, { code: string; secondsRemaining: number }>>({});
  const [visiblePwd, setVisiblePwd] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    let active = true;

    const tick = async () => {
      const creds = profile.credentials || [];
      const next: Record<string, { code: string; secondsRemaining: number }> = {};
      for (const c of creds) {
        if (c.totpSecret?.trim()) {
          next[c.id] = await generateTotpCode(c.totpSecret.trim());
        }
      }
      if (active) setCodes(next);
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [profile]);

  if (!profile) return null;

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(key);
    setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
  };

  const creds = profile.credentials || [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[440px] h-full shadow-2xl border-l flex flex-col ${
          dark
            ? 'bg-[#1E1F20] border-[#3C4043] text-[#E3E3E3]'
            : 'bg-white border-[#E1E5EB] text-[#1F1F1F]'
        }`}
      >
        <div className="px-6 py-5 border-b border-current/10 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#E8F0FE] text-[#0B57D0] flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-semibold text-[16.5px] truncate">
                Cofre & 2FA — {profile.name}
              </h2>
              <p className="text-[12px] opacity-65">Credenciais e autenticador TOTP em tempo real</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
          {creds.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <Shield className="w-10 h-10 mx-auto opacity-30" />
              <p className="font-medium text-[14px]">Nenhuma credencial cadastrada</p>
              <p className="text-[12.5px] opacity-65 max-w-xs mx-auto">
                Adicione logins, senhas e chaves secretas 2FA (TOTP) na aba "Contas & 2FA" ao editar este perfil.
              </p>
              <button
                onClick={() => {
                  onClose();
                  onEditProfile(profile);
                }}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-[13px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                Adicionar Credenciais
              </button>
            </div>
          ) : (
            creds.map((c) => {
              const totp = codes[c.id];
              const isPwdVisible = Boolean(visiblePwd[c.id]);

              return (
                <div
                  key={c.id}
                  className={`rounded-2xl border p-4 space-y-3 ${
                    dark ? 'bg-[#282A2C]/60 border-[#3C4043]' : 'bg-[#F8FAFD] border-[#E1E5EB]'
                  }`}
                >
                  <div className="font-display font-semibold text-[14.5px]">{c.service}</div>

                  {/* Username */}
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    <div className="min-w-0">
                      <div className="text-[11px] opacity-60">Usuário / E-mail</div>
                      <div className="font-mono truncate">{c.username}</div>
                    </div>
                    <button
                      onClick={() => copyText(`${c.id}-u`, c.username)}
                      className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                      title="Copiar usuário"
                    >
                      {copiedId === `${c.id}-u` ? (
                        <Check className="w-4 h-4 text-[#1E8E3E]" />
                      ) : (
                        <Copy className="w-4 h-4 opacity-70" />
                      )}
                    </button>
                  </div>

                  {/* Password */}
                  {c.password && (
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <div className="min-w-0">
                        <div className="text-[11px] opacity-60">Senha</div>
                        <div className="font-mono truncate">
                          {isPwdVisible ? c.password : '••••••••••••'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() =>
                            setVisiblePwd((prev) => ({ ...prev, [c.id]: !prev[c.id] }))
                          }
                          className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                          title={isPwdVisible ? 'Ocultar' : 'Mostrar'}
                        >
                          {isPwdVisible ? (
                            <EyeOff className="w-4 h-4 opacity-70" />
                          ) : (
                            <Eye className="w-4 h-4 opacity-70" />
                          )}
                        </button>
                        <button
                          onClick={() => copyText(`${c.id}-p`, c.password)}
                          className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                          title="Copiar senha"
                        >
                          {copiedId === `${c.id}-p` ? (
                            <Check className="w-4 h-4 text-[#1E8E3E]" />
                          ) : (
                            <Copy className="w-4 h-4 opacity-70" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Live 2FA TOTP Code */}
                  {totp && (
                    <div
                      className={`flex items-center justify-between p-3 rounded-xl border ${
                        dark
                          ? 'bg-[#004A77]/35 border-[#004A77]'
                          : 'bg-[#E8F0FE] border-[#C2D7FC]'
                      }`}
                    >
                      <div>
                        <div className="text-[11px] font-medium opacity-75">
                          Código 2FA (expira em {totp.secondsRemaining}s)
                        </div>
                        <div className="font-mono font-bold text-[20px] tracking-[0.2em] text-[#0B57D0] dark:text-[#A8C7FA]">
                          {totp.code.slice(0, 3)} {totp.code.slice(3)}
                        </div>
                      </div>
                      <button
                        onClick={() => copyText(`${c.id}-t`, totp.code)}
                        className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer"
                      >
                        {copiedId === `${c.id}-t` ? 'Copiado!' : 'Copiar'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="p-4 border-t border-current/10 flex justify-end">
          <button
            onClick={() => {
              onClose();
              onEditProfile(profile);
            }}
            className="px-5 py-2 rounded-full text-[13px] font-medium bg-[#F0F4F9] dark:bg-[#282A2C] hover:opacity-90 cursor-pointer"
          >
            Gerenciar Contas deste Perfil
          </button>
        </div>
      </div>
    </div>
  );
};
