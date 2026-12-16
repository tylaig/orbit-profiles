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
  Download,
  Trash2,
  Cpu,
} from 'lucide-react';
import {
  AppSettings,
  AvailableChromeVersion,
  BrowserDownloadProgress,
  ChromeVersionInfo,
  UpdateCheckResult,
} from '../types/orbit';
import { LANGUAGE_OPTIONS, TIMEZONE_OPTIONS } from '../lib/format';
import { getOrbitAPI } from '../lib/api';

interface SettingsViewProps {
  dark: boolean;
  settings: AppSettings;
  isElectron: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSetAppLock: (enabled: boolean, pin?: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  dark,
  settings,
  isElectron,
  onUpdateSettings,
  onSetAppLock,
  onRefresh,
}) => {
  const api = getOrbitAPI();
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
  const [rescanning, setRescanning] = useState(false);

  const [downloadingEmbedded, setDownloadingEmbedded] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<BrowserDownloadProgress | null>(null);
  const [availableVersions, setAvailableVersions] = useState<AvailableChromeVersion[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [selectedVersion, setSelectedVersion] = useState('');

  const hasEmbeddedBrowser = settings.detectedBrowsers.some((b) =>
    b.name.toLowerCase().includes('embutido')
  );

  useEffect(() => {
    setChromePath(settings.chromeExecutablePath);
  }, [settings.chromeExecutablePath]);

  const loadChromeVersion = async () => {
    setCheckingChrome(true);
    try {
      const info = await api.getChromeVersionInfo();
      setChromeInfo(info);
    } finally {
      setCheckingChrome(false);
    }
  };

  const loadAvailableVersions = async () => {
    setLoadingVersions(true);
    try {
      const list = await api.listAvailableChromeVersions();
      setAvailableVersions(list);
      const stable = list.find((v) => v.channel === 'Stable') || list[0];
      if (stable) setSelectedVersion(stable.version);
    } finally {
      setLoadingVersions(false);
    }
  };

  useEffect(() => {
    loadChromeVersion();
    loadAvailableVersions();
    const unsub = api.onBrowserDownloadProgress((p) => {
      setDownloadProgress(p);
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCheckUpdates = async () => {
    setCheckingUpdate(true);
    try {
      const res = await api.checkForUpdates();
      setUpdateInfo(res);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleRescanBrowsers = async () => {
    setRescanning(true);
    try {
      await api.rescanBrowsers();
      await onRefresh();
      await loadChromeVersion();
    } finally {
      setRescanning(false);
    }
  };

  const handleDownloadEmbedded = async () => {
    const picked = availableVersions.find((v) => v.version === selectedVersion);
    setDownloadingEmbedded(true);
    setDownloadProgress({
      stage: 'fetching',
      percent: 2,
      version: picked?.version,
      message: picked
        ? `Iniciando download do Google Chrome ${picked.version}...`
        : 'Iniciando download do Motor Embutido...',
    });
    try {
      const res = await api.downloadEmbeddedBrowser(picked?.version, picked?.downloadUrl);
      if (res.ok && res.executablePath) {
        setChromePath(res.executablePath);
        await onRefresh();
        await loadChromeVersion();
      }
    } finally {
      setDownloadingEmbedded(false);
    }
  };

  const handleRemoveEmbedded = async () => {
    await api.removeEmbeddedBrowser();
    setDownloadProgress(null);
    await onRefresh();
    await loadChromeVersion();
  };

  const handleBrowse = async () => {
    const picked = await api.pickChromeExecutable();
    if (picked) setChromePath(picked);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateSettings({
      chromeExecutablePath: chromePath.trim(),
      defaultLanguage,
      defaultTimezone,
    });
    await loadChromeVersion();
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
    <div className="flex-1 overflow-y-auto px-7 py-6 space-y-6">
      <div>
        <h1 className="font-display font-semibold text-[22px] tracking-tight">Configurações</h1>
        <p className={`text-[13px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
          Configure o motor de navegador (Chrome, Brave, Edge, Vivaldi ou Motor Embutido), aparência, segurança e atualizações.
        </p>
      </div>

      {/* Full-Width Browser Engine & Embedded Downloader Card */}
      <form onSubmit={handleSave} className={`${cardClass} space-y-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Chrome className="w-5 h-5 text-[#0B57D0]" />
            <div>
              <h2 className="font-display font-semibold text-[16px]">
                Motor do Navegador (Multi-Navegador & Embutido)
              </h2>
              <p className={`text-[12px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
                Detecta Chrome, Chromium, Brave, Edge, Vivaldi, Opera, Flatpak/Snap ou usa o Motor Embutido oficial do Orbit.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleRescanBrowsers}
              disabled={rescanning}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12.5px] font-medium border cursor-pointer ${
                dark ? 'border-[#3C4043] hover:bg-[#282A2C]' : 'border-[#D2D6DC] hover:bg-[#F0F4F9]'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${rescanning ? 'animate-spin' : ''}`} />
              <span>Reescanear Navegadores</span>
            </button>

            <button
              type="button"
              onClick={loadChromeVersion}
              disabled={checkingChrome}
              className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#0B57D0] dark:text-[#A8C7FA] hover:underline cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingChrome ? 'animate-spin' : ''}`} />
              Verificar Versão
            </button>
          </div>
        </div>

        {/* Live Chrome Version & Update Status */}
        {chromeInfo && (
          <div
            className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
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
              <div className="flex items-center gap-2 text-[13.5px] font-semibold flex-wrap">
                {chromeInfo.hasUpdate ? (
                  <AlertTriangle className="w-4 h-4 text-[#F29900]" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-[#1E8E3E]" />
                )}
                <span>
                  Motor ativo:{' '}
                  <span className="font-mono">{chromeInfo.installedVersion || 'Não detectado'}</span>
                </span>
                {chromeInfo.latestVersion && (
                  <span className="text-[12px] font-normal opacity-80">
                    (Última estável Google: <span className="font-mono">{chromeInfo.latestVersion}</span>)
                  </span>
                )}
              </div>
              <p className="text-[12px] opacity-75">
                {chromeInfo.hasUpdate
                  ? chromeInfo.updateHint
                  : 'Seu motor de navegador está atualizado com a versão estável mais recente.'}
              </p>
            </div>

            {chromeInfo.hasUpdate && (
              <a
                href={chromeInfo.downloadUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Baixar Chrome Oficial
              </a>
            )}
          </div>
        )}

        {/* Embedded Browser Downloader (Zero-Dependency Official Chrome for Testing) */}
        <div
          className={`rounded-2xl border p-4 space-y-3 ${
            dark ? 'bg-[#282A2C]/50 border-[#3C4043]' : 'bg-[#F8FAFD] border-[#E1E5EB]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#E8F0FE] text-[#0B57D0] flex items-center justify-center shrink-0">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <div className="font-display font-semibold text-[14px] flex items-center gap-2">
                  <span>Motor Embutido Orbit (Google Chrome Oficial)</span>
                  {hasEmbeddedBrowser && (
                    <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E6F4EA] text-[#1E8E3E]">
                      Instalado
                    </span>
                  )}
                </div>
                <p className="text-[12px] opacity-70">
                  Baixa um Google Chrome dedicado e independente dentro do Orbit (funciona em qualquer Linux ou Windows mesmo sem Chrome instalado).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedVersion}
                onChange={(e) => setSelectedVersion(e.target.value)}
                disabled={loadingVersions || downloadingEmbedded || availableVersions.length === 0}
                className={`px-3.5 py-2 rounded-full text-[12.5px] font-mono border outline-none min-w-[230px] ${
                  dark
                    ? 'bg-[#1E1F20] border-[#3C4043] text-[#E3E3E3]'
                    : 'bg-white border-[#D2D6DC] text-[#1F1F1F]'
                }`}
                title="Escolha a versão oficial do Google Chrome para baixar"
              >
                {loadingVersions ? (
                  <option value="">Carregando versões...</option>
                ) : availableVersions.length === 0 ? (
                  <option value="">Última Estável (automático)</option>
                ) : (
                  availableVersions.map((v) => (
                    <option key={v.version} value={v.version}>
                      Chrome {v.milestone} ({v.version}){v.channel ? ` — ${v.channel}` : ''}
                    </option>
                  ))
                )}
              </select>

              {hasEmbeddedBrowser && !downloadingEmbedded && (
                <button
                  type="button"
                  onClick={handleRemoveEmbedded}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12px] font-medium text-[#D93025] hover:bg-[#D93025]/10 cursor-pointer"
                  title="Remover todos os motores embutidos baixados"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Limpar
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadEmbedded}
                disabled={downloadingEmbedded}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-[12.5px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {downloadingEmbedded ? 'Baixando...' : 'Baixar Versão Selecionada'}
                </span>
              </button>
            </div>
          </div>

          {downloadProgress && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[12px]">
                <span className={downloadProgress.stage === 'error' ? 'text-[#D93025] font-medium' : 'opacity-80'}>
                  {downloadProgress.message}
                  {downloadProgress.downloadedMb !== undefined && downloadProgress.totalMb
                    ? ` (${downloadProgress.downloadedMb} MB / ${downloadProgress.totalMb} MB)`
                    : ''}
                </span>
                <span className="font-mono font-semibold">{downloadProgress.percent}%</span>
              </div>
              <div className={`h-2 rounded-full overflow-hidden ${dark ? 'bg-[#1E1F20]' : 'bg-[#DCE4F0]'}`}>
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    downloadProgress.stage === 'error'
                      ? 'bg-[#D93025]'
                      : downloadProgress.stage === 'done'
                        ? 'bg-[#1E8E3E]'
                        : 'bg-[#0B57D0]'
                  }`}
                  style={{ width: `${downloadProgress.percent}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Detected Browsers Chips */}
        <div>
          <label className="block text-[12px] font-medium mb-1 opacity-75">
            Motor Padrão Global — Navegadores detectados neste computador ({settings.detectedBrowsers.length})
          </label>
          <p className="text-[11.5px] opacity-65 mb-2">
            Vale para todos os perfis sem motor personalizado. Perfis importados do Google Chrome mantêm automaticamente o <strong>Google Chrome oficial</strong> para preservar cookies e identidade (você pode ajustar por perfil na aba Identidade).
          </p>
          {settings.detectedBrowsers.length === 0 ? (
            <p className="text-[12.5px] opacity-65">
              Nenhum navegador Chromium detectado automaticamente. Clique em <strong>Baixar Motor Embutido</strong> acima ou selecione o executável manualmente abaixo.
            </p>
          ) : (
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
          )}
        </div>

        {/* Executable Path & Defaults */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6">
            <label className="block text-[12px] font-medium mb-1.5 opacity-75">
              Caminho do Executável Ativo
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

          <div className="lg:col-span-3">
            <label className="block text-[12px] font-medium mb-1.5 opacity-75">
              Idioma Padrão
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

          <div className="lg:col-span-3">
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

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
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
              <span>Salvar Configurações do Motor</span>
            )}
          </button>
        </div>
      </form>

      {/* Bottom 2-Column Responsive Grid: Appearance & Updates | App Lock */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="space-y-5">
          {/* Appearance Card */}
          <div className={cardClass}>
            <h2 className="font-display font-semibold text-[15.5px] mb-3">Aparência</h2>
            <div className="grid grid-cols-2 gap-3">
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
                <span>Tema Claro</span>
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

          {/* Orbit App Updates Card */}
          <div className={`${cardClass} space-y-2.5`}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display font-semibold text-[15.5px]">
                  Atualizações Automáticas do Orbit Profiles
                </h2>
                <p className={`text-[12.5px] mt-0.5 ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
                  {updateInfo?.message ||
                    'Verificação automática ao iniciar ativada • Notifica quando houver nova versão nas Releases.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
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
                  <span>Verificar Agora</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* App Lock Security Card */}
        <div className={`${cardClass} space-y-4 flex flex-col justify-between`}>
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Lock className="w-5 h-5 text-[#0B57D0]" />
                <div>
                  <h2 className="font-display font-semibold text-[15.5px]">
                    Bloqueio por PIN / Senha Mestra
                  </h2>
                  <p className={`text-[12px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
                    Exige senha ao abrir o Orbit Profiles para proteger perfis, senhas e 2FA.
                  </p>
                </div>
              </div>

              {settings.appLockEnabled && (
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold px-3 py-1 rounded-full bg-[#E6F4EA] text-[#1E8E3E] shrink-0">
                  <ShieldCheck className="w-4 h-4" /> Ativo
                </span>
              )}
            </div>

            <form onSubmit={handleEnableLock} className="space-y-3">
              <input
                type="password"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder={
                  settings.appLockEnabled
                    ? 'Digite um novo PIN para alterar (mín. 4 dígitos)'
                    : 'Defina um PIN ou senha mestra (mín. 4 dígitos)'
                }
                className={inputClass}
              />
              <div className="flex items-center gap-2">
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
              </div>
            </form>
          </div>

          {lockMsg && (
            <p className="text-[12.5px] font-medium text-[#0B57D0] dark:text-[#A8C7FA]">{lockMsg}</p>
          )}
        </div>
      </div>
    </div>
  );
};
