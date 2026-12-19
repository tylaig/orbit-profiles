import React, { useEffect, useState } from 'react';
import {
  Bot,
  Terminal,
  Copy,
  Check,
  Play,
  Loader2,
  Clock,
  RefreshCw,
  ShieldCheck,
  Cookie,
} from 'lucide-react';
import { AppSettings, BrowserProfile } from '../types/orbit';
import { getOrbitAPI } from '../lib/api';
import { formatRelativeDate } from '../lib/format';
import { NativeSelect } from './NativeSelect';

interface AutomationViewProps {
  dark: boolean;
  profiles: BrowserProfile[];
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onToast: (type: 'success' | 'error', msg: string) => void;
}

const DEFAULT_WARMUP_URLS = [
  'https://www.google.com',
  'https://pt.wikipedia.org',
  'https://www.youtube.com',
  'https://g1.globo.com',
  'https://github.com',
].join('\n');

export const AutomationView: React.FC<AutomationViewProps> = ({
  dark,
  profiles,
  settings,
  onUpdateSettings,
  onToast,
}) => {
  const api = getOrbitAPI();
  const [apiStatus, setApiStatus] = useState<{
    running: boolean;
    port: number;
    url: string;
    token: string;
  }>({
    running: false,
    port: settings.localApiPort || 30325,
    url: `http://127.0.0.1:${settings.localApiPort || 30325}`,
    token: settings.localApiToken || '',
  });
  const [portInput, setPortInput] = useState(String(settings.localApiPort || 30325));
  const [enabled, setEnabled] = useState(settings.localApiEnabled !== false);
  const [restarting, setRestarting] = useState(false);
  const [snippetTab, setSnippetTab] = useState<'playwright' | 'puppeteer' | 'curl'>('playwright');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Cookie Robot
  const [selectedProfileId, setSelectedProfileId] = useState(profiles[0]?.id || '');
  const [warmupUrlsText, setWarmupUrlsText] = useState(DEFAULT_WARMUP_URLS);
  const [staySeconds, setStaySeconds] = useState(6);
  const [runningRobot, setRunningRobot] = useState(false);

  // Scheduled backup & idle close
  const [backupHours, setBackupHours] = useState(String(settings.scheduledBackupHours || 0));
  const [idleMinutes, setIdleMinutes] = useState(String(settings.autoCloseIdleMinutes || 0));

  useEffect(() => {
    api.getLocalApiStatus().then((st) => {
      setApiStatus(st);
      setPortInput(String(st.port));
      setEnabled(st.running);
    });
  }, [api]);

  const copy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleToggleApi = async () => {
    setRestarting(true);
    try {
      const nextEnabled = !enabled;
      const res = await api.restartLocalApi(nextEnabled, Number(portInput) || 30325);
      const st = await api.getLocalApiStatus();
      setApiStatus(st);
      setEnabled(res.running);
      if (res.ok) {
        onToast('success', nextEnabled ? `API Local ativa em ${res.url}` : 'API Local pausada.');
      } else {
        onToast('error', res.error || 'Não foi possível iniciar a API Local.');
      }
    } finally {
      setRestarting(false);
    }
  };

  const handleRunCookieRobot = async () => {
    if (!selectedProfileId) return;
    const urls = warmupUrlsText
      .split('\n')
      .map((u) => u.trim())
      .filter(Boolean);
    setRunningRobot(true);
    try {
      const res = await api.runCookieRobot(selectedProfileId, urls, staySeconds);
      onToast(res.ok ? 'success' : 'error', res.message);
    } finally {
      setRunningRobot(false);
    }
  };

  const sampleProfileId = selectedProfileId || profiles[0]?.id || 'prof_xxxx';
  const snippets: Record<typeof snippetTab, string> = {
    playwright: `import { chromium } from 'playwright';

const res = await fetch('${apiStatus.url}/api/v1/profiles/${sampleProfileId}/start', {
  method: 'POST',
  headers: { 'X-Orbit-Token': '${apiStatus.token}' },
});
const { wsEndpoint } = await res.json();

const browser = await chromium.connectOverCDP(wsEndpoint);
const page = browser.contexts()[0].pages()[0];
await page.goto('https://www.google.com');`,
    puppeteer: `import puppeteer from 'puppeteer';

const res = await fetch('${apiStatus.url}/api/v1/profiles/${sampleProfileId}/start', {
  method: 'POST',
  headers: { 'X-Orbit-Token': '${apiStatus.token}' },
});
const { wsEndpoint } = await res.json();

const browser = await puppeteer.connect({ browserWSEndpoint: wsEndpoint });
const page = (await browser.pages())[0];
await page.goto('https://www.google.com');`,
    curl: `# Listar perfis
curl -H "X-Orbit-Token: ${apiStatus.token}" ${apiStatus.url}/api/v1/profiles

# Iniciar perfil com CDP (retorna wsEndpoint)
curl -X POST -H "X-Orbit-Token: ${apiStatus.token}" \\
  ${apiStatus.url}/api/v1/profiles/${sampleProfileId}/start

# Parar perfil
curl -X POST -H "X-Orbit-Token: ${apiStatus.token}" \\
  ${apiStatus.url}/api/v1/profiles/${sampleProfileId}/stop`,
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
        <h1 className="font-display font-semibold text-[22px] tracking-tight">
          Automação, API Local & Cookie Robot
        </h1>
        <p className={`text-[13px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
          Controle perfis via Playwright, Puppeteer ou scripts locais, aqueça cookies automaticamente e agende backups.
        </p>
      </div>

      {/* Local REST API + CDP */}
      <div className={`${cardClass} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#E8F0FE] text-[#0B57D0] flex items-center justify-center">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-[16px] flex items-center gap-2">
                API Local REST & CDP
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                    apiStatus.running
                      ? 'bg-[#E6F4EA] text-[#137333]'
                      : dark
                        ? 'bg-[#282A2C] text-[#9AA0A6]'
                        : 'bg-[#F1F3F4] text-[#5F6368]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      apiStatus.running ? 'bg-[#1E8E3E]' : 'bg-[#9AA0A6]'
                    }`}
                  />
                  {apiStatus.running ? `Ativa em :${apiStatus.port}` : 'Pausada'}
                </span>
              </h2>
              <p className={`text-[12.5px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
                Escuta apenas em <code>127.0.0.1</code> com autenticação por token.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="number"
              value={portInput}
              onChange={(e) => setPortInput(e.target.value)}
              className={`w-24 px-3 py-2 rounded-full text-[13px] font-mono border outline-none ${
                dark
                  ? 'bg-[#282A2C] border-[#3C4043] text-[#E3E3E3]'
                  : 'bg-[#F8FAFD] border-[#D2D6DC]'
              }`}
              title="Porta HTTP local"
            />
            <button
              onClick={handleToggleApi}
              disabled={restarting}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-semibold cursor-pointer ${
                apiStatus.running
                  ? 'bg-[#FCE8E6] text-[#C5221F] hover:bg-[#FAD2CF]'
                  : 'bg-[#0B57D0] text-white hover:bg-[#0842A0]'
              }`}
            >
              {restarting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>{apiStatus.running ? 'Parar API' : 'Iniciar API'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div
            className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border ${
              dark ? 'bg-[#282A2C]/60 border-[#3C4043]' : 'bg-[#F8FAFD] border-[#E1E5EB]'
            }`}
          >
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wide opacity-60">Base URL</div>
              <code className="text-[13px] font-mono truncate block">{apiStatus.url}</code>
            </div>
            <button
              onClick={() => copy('url', apiStatus.url)}
              className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
            >
              {copiedKey === 'url' ? (
                <Check className="w-4 h-4 text-[#1E8E3E]" />
              ) : (
                <Copy className="w-4 h-4 opacity-70" />
              )}
            </button>
          </div>

          <div
            className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border ${
              dark ? 'bg-[#282A2C]/60 border-[#3C4043]' : 'bg-[#F8FAFD] border-[#E1E5EB]'
            }`}
          >
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wide opacity-60 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> Token (Header X-Orbit-Token)
              </div>
              <code className="text-[13px] font-mono truncate block">{apiStatus.token}</code>
            </div>
            <button
              onClick={() => copy('token', apiStatus.token)}
              className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
            >
              {copiedKey === 'token' ? (
                <Check className="w-4 h-4 text-[#1E8E3E]" />
              ) : (
                <Copy className="w-4 h-4 opacity-70" />
              )}
            </button>
          </div>
        </div>

        {/* Code Snippets */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(['playwright', 'puppeteer', 'curl'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setSnippetTab(t)}
                  className={`px-3 py-1 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${
                    snippetTab === t
                      ? dark
                        ? 'bg-[#004A77] text-[#C2E7FF]'
                        : 'bg-[#D3E3FD] text-[#041E49]'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  {t === 'curl' ? 'cURL' : t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>
            <button
              onClick={() => copy('code', snippets[snippetTab])}
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#0B57D0] dark:text-[#A8C7FA] cursor-pointer hover:underline"
            >
              {copiedKey === 'code' ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedKey === 'code' ? 'Copiado!' : 'Copiar exemplo'}</span>
            </button>
          </div>
          <pre
            className={`p-4 rounded-2xl text-[12px] font-mono overflow-x-auto leading-relaxed ${
              dark ? 'bg-[#131314] text-[#C4C7C5]' : 'bg-[#1E1F20] text-[#E3E3E3]'
            }`}
          >
            {snippets[snippetTab]}
          </pre>
        </div>
      </div>

      {/* Cookie Robot & Scheduled Backups */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Cookie Robot */}
        <div className={`${cardClass} space-y-4`}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#FEF7E0] text-[#B06000] flex items-center justify-center">
              <Cookie className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-[16px]">
                Cookie Robot (Aquecimento)
              </h2>
              <p className={`text-[12.5px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
                Visita sites naturais no perfil isolado, gera cookies/histórico e fecha automaticamente.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[12px] font-medium mb-1 opacity-80">Perfil</label>
              <NativeSelect
                dark={dark}
                value={selectedProfileId}
                onChange={setSelectedProfileId}
                placeholder="Selecione um perfil..."
                options={profiles.map((p) => ({
                  value: p.id,
                  label: p.name,
                  sublabel: p.accountEmail || undefined,
                  dotColor: p.color,
                }))}
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1 opacity-80">
                Seg. por site
              </label>
              <input
                type="number"
                min={3}
                max={30}
                value={staySeconds}
                onChange={(e) => setStaySeconds(Number(e.target.value) || 6)}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium mb-1 opacity-80">
              URLs para aquecimento (uma por linha)
            </label>
            <textarea
              rows={5}
              value={warmupUrlsText}
              onChange={(e) => setWarmupUrlsText(e.target.value)}
              className={`${inputClass} font-mono text-[12px]`}
            />
          </div>

          <button
            onClick={handleRunCookieRobot}
            disabled={runningRobot || !selectedProfileId}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-[13px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] disabled:opacity-50 cursor-pointer"
          >
            {runningRobot ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Aquecendo perfil...</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>Iniciar Aquecimento</span>
              </>
            )}
          </button>
        </div>

        {/* Scheduled Backup */}
        <div className={`${cardClass} space-y-4 flex flex-col justify-between`}>
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#E6F4EA] text-[#1E8E3E] flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-semibold text-[16px]">
                  Backup Automático Agendado
                </h2>
                <p className={`text-[12.5px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
                  Gera backups leves de todos os perfis fechados e envia ao Orbit Cloud se estiver logado.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
                Frequência do backup automático
              </label>
              <NativeSelect
                dark={dark}
                value={backupHours}
                onChange={async (val) => {
                  setBackupHours(val);
                  await onUpdateSettings({ scheduledBackupHours: Number(val) });
                  onToast(
                    'success',
                    Number(val) > 0
                      ? `Backup automático agendado a cada ${val} hora(s).`
                      : 'Backup automático agendado desativado.'
                  );
                }}
                options={[
                  { value: '0', label: 'Desativado', sublabel: 'Apenas manual ou ao fechar' },
                  { value: '6', label: 'A cada 6 horas', sublabel: 'Backup express incremental (mantém últimos 7)' },
                  { value: '12', label: 'A cada 12 horas', sublabel: 'Backup express incremental (mantém últimos 7)' },
                  { value: '24', label: 'Diário (24 horas)', sublabel: 'Backup express incremental (mantém últimos 7)' },
                ]}
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
                Auto-fechar perfis abertos após tempo limite (economia de RAM)
              </label>
              <NativeSelect
                dark={dark}
                value={idleMinutes}
                onChange={async (val) => {
                  setIdleMinutes(val);
                  await onUpdateSettings({ autoCloseIdleMinutes: Number(val) });
                  onToast(
                    'success',
                    Number(val) > 0
                      ? `Perfis abertos serão fechados automaticamente após ${val} minutos.`
                      : 'Fechamento automático desativado.'
                  );
                }}
                options={[
                  { value: '0', label: 'Desativado', sublabel: 'Manter navegadores abertos indefinidamente' },
                  { value: '30', label: '30 minutos', sublabel: 'Ideal para operações rápidas' },
                  { value: '60', label: '1 hora', sublabel: 'Libera RAM automaticamente' },
                  { value: '120', label: '2 horas', sublabel: 'Equilíbrio entre uso e memória' },
                  { value: '240', label: '4 horas', sublabel: 'Sessões longas' },
                ]}
              />
            </div>

            <div
              className={`p-4 rounded-2xl border text-[12.5px] space-y-1.5 ${
                dark ? 'bg-[#282A2C]/50 border-[#3C4043]' : 'bg-[#F8FAFD] border-[#E1E5EB]'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                <Bot className="w-4 h-4 text-[#0B57D0]" />
                <span>Status do agendamento</span>
              </div>
              <p className="opacity-75">
                Última execução:{' '}
                <strong>
                  {settings.lastScheduledBackupAt
                    ? formatRelativeDate(settings.lastScheduledBackupAt)
                    : 'Ainda não executado'}
                </strong>
              </p>
              <p className="opacity-70 text-[12px]">
                Perfis abertos no momento são ignorados com segurança e salvos na próxima rodada.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
