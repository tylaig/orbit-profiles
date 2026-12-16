import React, { useEffect, useState } from 'react';
import {
  Chrome,
  FolderSearch,
  Sun,
  Moon,
  Check,
  HardDrive,
  Lock,
  ShieldCheck,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';
import { AppSettings, ChromeVersionInfo, UpdateCheckResult } from '../types/orbit';
import { LANGUAGE_OPTIONS, TIMEZONE_OPTIONS } from '../lib/format';
import { getOrbitAPI } from '../lib/api';

interface SettingsViewProps {
  dark: boolean;
  settings: AppSettings;
  isElectron: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSetAppLock: (enabled: boolean, pin?: string) => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  dark,
  settings,
  isElectron,
  onUpdateSettings,
  onSetAppLock,
}) => {
  const [chromePath, setChromePath] = useState(settings.chromeExecutablePath);
  const [defaultLanguage, setDefaultLanguage] = useState(settings.defaultLanguage);
  const [defaultTimezone, setDefaultTimezone] = useState(settings.defaultTimezone);
  const [saved, setSaved] = useState(false);

  const [pinInput, setPinInput] = useState('');
  const [lockMsg, setLockMsg] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [chromeInfo, setChromeInfo] = useState<ChromeVersionInfo | null>(null);
  const [checkingChrome, setCheckingChrome] = useState(false);

  const loadChromeVersion = async () => {
    setCheckingChrome(true);
    try {
      const info = await getOrbitAPI().getChromeVersionInfo();
      setChromeInfo(info);
    } finally {
      setCheckingChrome(false);
    }
  };

  useEffect(() => {
    loadChromeVersion();
  }, []);

  const handleCheckUpdates = async () => {
    setCheckingUpdate(true);
    try {
      const res = await getOrbitAPI().checkForUpdates();
      setUpdateInfo(res);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleBrowse = async () => {
    const picked = await getOrbitAPI().pickChromeExecutable();
    if (picked) setChromePath(picked);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateSettings({
      chromeExecutablePath: chromePath.trim(),
      defaultLanguage,
      defaultTimezone,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const handleEnableLock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim().length < 4) {
      setLockMsg('Use pelo menos 4 caracteres para o PIN ou senha mestra.');
      return;
    }
    await onSetAppLock(true, pinInput.trim());
    setPinInput('');
    setLockMsg('Bloqueio do aplicativo ativado com sucesso!');
  };

  const handleDisableLock = async () => {
    await onSetAppLock(false);
    setLockMsg('Bloqueio desativado.');
  };

  const cardClass = `rounded-[24px] border p-5 ${
    dark ? 'bg-[#1E1F20] border-[#2E3032]' : 'bg-white border-[#E1E5EB]'
  }`;

  const inputClass = `w-full px-3.5 py-2.5 rounded-xl text-[13.5px] outline-none border transition-colors ${
    dark
      ? 'bg-[#282A2C] border-[#3C4043] text-[#E3E3E3] focus:border-[#A8C7FA]'
      : 'bg-[#F8FAFD] border-[#D2D6DC] text-[#1F1F1F] focus:border-[#0B57D0] focus:bg-white'
  }`;

  return (
    <div className="flex-1 overflow-y-auto px-7 py-6 space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display font-semibold text-[22px] tracking-tight">Configurações</h1>
        <p className={`text-[13px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
          Personalize o motor do Google Chrome, segurança local, tema da interface e padrões para novos perfis.
        </p>
      </div>

      {/* Appearance Card */}
      <div className={cardClass}>
        <h2 className="font-display font-semibold text-[15.5px] mb-3">Aparência</h2>
        <div className="grid grid-cols-2 gap-3 max-w-md">
          <button
            type="button"
            onClick={() => onUpdateSettings({ theme: 'light' })}
            className={`flex items-center justify-center gap-2.5 py-3 px-4 rounded-2xl border text-[13.5px] font-medium cursor-pointer transition-colors ${
              !dark
                ? 'bg-[#E8F0FE] border-[#0B57D0] text-[#0B57D0]'
                : 'bg-[#282A2C] border-[#3C4043] text-[#C4C7C5]'
            }`}
          >
            <Sun className="w-4 h-4" />
            <span>Tema Claro (Google)</span>
          </button>
          <button
            type="button"
            onClick={() => onUpdateSettings({ theme: 'dark' })}
            className={`flex items-center justify-center gap-2.5 py-3 px-4 rounded-2xl border text-[13.5px] font-medium cursor-pointer transition-colors ${
              dark
                ? 'bg-[#004A77] border-[#A8C7FA] text-[#C2E7FF]'
                : 'bg-[#F8FAFD] border-[#D2D6DC] text-[#444746]'
            }`}
          >
            <Moon className="w-4 h-4" />
            <span>Tema Escuro</span>
          </button>
        </div>
      </div>

      {/* App Lock Security Card */}
      <div className={`${cardClass} space-y-4`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Lock className="w-5 h-5 text-[#0B57D0]" />
            <div>
              <h2 className="font-display font-semibold text-[15.5px]">
                Bloqueio do Aplicativo (PIN / Senha Mestra)
              </h2>
              <p className={`text-[12px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
                Exige senha ao abrir o Orbit Profiles para proteger seus perfis, senhas e códigos 2FA.
              </p>
            </div>
          </div>

          {settings.appLockEnabled && (
            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold px-3 py-1 rounded-full bg-[#E6F4EA] text-[#1E8E3E]">
              <ShieldCheck className="w-4 h-4" /> Ativo
            </span>
          )}
        </div>

        <form onSubmit={handleEnableLock} className="flex flex-wrap items-center gap-2.5 max-w-xl">
          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder={
              settings.appLockEnabled
                ? 'Digite um novo PIN para alterar (mín. 4 dígitos)'
                : 'Defina um PIN ou senha mestra (mín. 4 dígitos)'
            }
            className={`${inputClass} flex-1 min-w-[240px]`}
          />
          <button
            type="submit"
            className="px-5 py-2.5 rounded-full text-[13px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer"
          >
            {settings.appLockEnabled ? 'Atualizar PIN' : 'Ativar Bloqueio'}
          </button>
          {settings.appLockEnabled && (
            <button
              type="button"
              onClick={handleDisableLock}
              className="px-4 py-2.5 rounded-full text-[13px] font-medium text-[#D93025] hover:bg-[#D93025]/10 cursor-pointer"
            >
              Desativar
            </button>
          )}
        </form>

        {lockMsg && <p className="text-[12.5px] font-medium text-[#0B57D0] dark:text-[#A8C7FA]">{lockMsg}</p>}
      </div>

      {/* Browser Engine Form */}
      <form onSubmit={handleSave} className={`${cardClass} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Chrome className="w-5 h-5 text-[#0B57D0]" />
            <h2 className="font-display font-semibold text-[15.5px]">
              Motor do Navegador (Google Chrome / Chromium)
            </h2>
          </div>

          <button
            type="button"
            onClick={loadChromeVersion}
            disabled={checkingChrome}
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#0B57D0] dark:text-[#A8C7FA] hover:underline cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingChrome ? 'animate-spin' : ''}`} />
            Verificar versão do Chrome
          </button>
        </div>

        {/* Live Chrome Version & Update Status */}
        {chromeInfo && (
          <div
            className={`rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
              chromeInfo.hasUpdate
                ? dark
                  ? 'bg-amber-500/10 border-amber-500/35'
                  : 'bg-[#FFFDF7] border-[#F6E2B3]'
                : dark
                  ? 'bg-[#1E8E3E]/15 border-[#1E8E3E]/35'
                  : 'bg-[#E6F4EA] border-[#CEEAD6]'
            }`}
          >
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-[13px] font-semibold">
                {chromeInfo.hasUpdate ? (
                  <AlertTriangle className="w-4 h-4 text-[#F29900]" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-[#1E8E3E]" />
                )}
                <span>
                  Chrome instalado:{' '}
                  <span className="font-mono">{chromeInfo.installedVersion || 'Não detectado'}</span>
                </span>
                {chromeInfo.latestVersion && (
                  <span className="text-[11.5px] font-normal opacity-80">
                    (Última estável Google: <span className="font-mono">{chromeInfo.latestVersion}</span>)
                  </span>
                )}
              </div>
              <p className="text-[12px] opacity-75">
                {chromeInfo.hasUpdate
                  ? chromeInfo.updateHint
                  : 'Seu Google Chrome está atualizado com a versão mais recente.'}
              </p>
            </div>

            {chromeInfo.hasUpdate && (
              <a
                href={chromeInfo.downloadUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Atualizar Chrome
              </a>
            )}
          </div>
        )}

        {settings.detectedBrowsers.length > 0 && (
          <div>
            <label className="block text-[12px] font-medium mb-1.5 opacity-75">
              Navegadores detectados no seu Linux
            </label>
            <div className="flex flex-wrap gap-2">
              {settings.detectedBrowsers.map((b) => (
                <button
                  type="button"
                  key={b.path}
                  onClick={() => setChromePath(b.path)}
                  className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium border cursor-pointer transition-colors ${
                    chromePath === b.path
                      ? dark
                        ? 'bg-[#004A77] border-[#A8C7FA] text-[#C2E7FF]'
                        : 'bg-[#D3E3FD] border-[#0B57D0] text-[#041E49]'
                      : dark
                        ? 'border-[#3C4043] hover:bg-[#282A2C]'
                        : 'border-[#D2D6DC] hover:bg-[#F0F4F9]'
                  }`}
                >
                  {b.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-[12px] font-medium mb-1.5 opacity-75">
            Caminho do Executável
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={chromePath}
              onChange={(e) => setChromePath(e.target.value)}
              className={`${inputClass} font-mono text-[12.5px]`}
            />
            <button
              type="button"
              onClick={handleBrowse}
              className={`shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-xl border text-[13px] font-medium cursor-pointer ${
                dark
                  ? 'border-[#3C4043] hover:bg-[#282A2C]'
                  : 'border-[#D2D6DC] hover:bg-[#F0F4F9]'
              }`}
            >
              <FolderSearch className="w-4 h-4" />
              <span>Procurar</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[12px] font-medium mb-1.5 opacity-75">
              Idioma Padrão de Novos Perfis
            </label>
            <select
              value={defaultLanguage}
              onChange={(e) => setDefaultLanguage(e.target.value)}
              className={inputClass}
            >
              {LANGUAGE_OPTIONS.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label} ({l.value})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[12px] font-medium mb-1.5 opacity-75">
              Fuso Horário Padrão
            </label>
            <select
              value={defaultTimezone}
              onChange={(e) => setDefaultTimezone(e.target.value)}
              className={inputClass}
            >
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="pt-2 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[12px] opacity-65">
            <HardDrive className="w-4 h-4" />
            <span className="font-mono">{settings.dataDirectory}</span>
            {!isElectron && (
              <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-600 font-sans font-medium">
                Modo Preview Web
              </span>
            )}
          </div>

          <button
            type="submit"
            className="flex items-center gap-2 px-6 py-2.5 rounded-full text-[13px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer"
          >
            {saved ? (
              <>
                <Check className="w-4 h-4" />
                <span>Salvo!</span>
              </>
            ) : (
              <span>Salvar Configurações</span>
            )}
          </button>
        </div>
      </form>

      {/* Auto-Updater Card */}
      <div className={`${cardClass} flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <h2 className="font-display font-semibold text-[15.5px]">Atualizações do Orbit Profiles</h2>
          <p className={`text-[12.5px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
            {updateInfo?.message || 'Verifique se há novas versões disponíveis nas Releases do GitHub.'}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {updateInfo?.hasUpdate && updateInfo.releaseUrl && (
            <a
              href={updateInfo.releaseUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12.5px] font-semibold bg-[#1E8E3E] text-white hover:bg-[#137333]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Baixar v{updateInfo.latestVersion}
            </a>
          )}
          <button
            type="button"
            onClick={handleCheckUpdates}
            disabled={checkingUpdate}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-medium border cursor-pointer ${
              dark ? 'border-[#3C4043] hover:bg-[#282A2C]' : 'border-[#D2D6DC] hover:bg-[#F0F4F9]'
            }`}
          >
            <RefreshCw className={`w-4 h-4 ${checkingUpdate ? 'animate-spin' : ''}`} />
            <span>Verificar Atualizações</span>
          </button>
        </div>
      </div>
    </div>
  );
};
