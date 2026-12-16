import React, { useState } from 'react';
import { Lock, AlertCircle } from 'lucide-react';
import { OrbitLogo } from './OrbitLogo';

interface LockScreenProps {
  dark: boolean;
  onUnlock: (pin: string) => Promise<boolean>;
}

export const LockScreen: React.FC<LockScreenProps> = ({ dark, onUnlock }) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [checking, setChecking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) return;
    setChecking(true);
    setError(false);
    try {
      const ok = await onUnlock(pin);
      if (!ok) {
        setError(true);
        setPin('');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      className={`h-screen w-screen flex items-center justify-center p-6 ${
        dark ? 'bg-[#131314] text-[#E3E3E3]' : 'bg-[#F0F4F9] text-[#1F1F1F]'
      }`}
    >
      <form
        onSubmit={handleSubmit}
        className={`w-full max-w-[380px] rounded-[28px] border p-8 shadow-xl text-center space-y-5 ${
          dark ? 'bg-[#1E1F20] border-[#3C4043]' : 'bg-white border-[#E1E5EB]'
        }`}
      >
        <div className="flex justify-center">
          <OrbitLogo size={52} />
        </div>
        <div>
          <h1 className="font-display font-semibold text-[20px]">Orbit Profiles Bloqueado</h1>
          <p className={`text-[13px] mt-1 ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
            Digite seu PIN ou senha mestra para acessar seus perfis e contas.
          </p>
        </div>

        <div className="space-y-2 text-left">
          <div className="relative">
            <Lock className="w-4 h-4 opacity-50 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              autoFocus
              value={pin}
              onChange={(e) => {
                setPin(e.target.value);
                setError(false);
              }}
              placeholder="PIN / Senha Mestra"
              className={`w-full pl-10 pr-4 py-3 rounded-2xl border outline-none text-[14px] ${
                dark
                  ? 'bg-[#282A2C] border-[#3C4043] focus:border-[#A8C7FA]'
                  : 'bg-[#F8FAFD] border-[#D2D6DC] focus:border-[#0B57D0] focus:bg-white'
              }`}
            />
          </div>
          {error && (
            <p className="flex items-center gap-1.5 text-[12.5px] text-[#D93025] font-medium">
              <AlertCircle className="w-4 h-4" />
              PIN incorreto. Tente novamente.
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={checking || !pin.trim()}
          className="w-full py-3 rounded-full text-[14px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] disabled:opacity-50 cursor-pointer"
        >
          {checking ? 'Verificando...' : 'Desbloquear'}
        </button>
      </form>
    </div>
  );
};
