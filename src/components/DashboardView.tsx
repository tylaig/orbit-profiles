import React, { useEffect, useState } from 'react';
import {
  LayoutGrid,
  Activity,
  Archive,
  HardDrive,
  Play,
  Square,
  AlertTriangle,
  Clock,
  FolderKanban,
  Trash2,
  ShieldCheck,
  Search,
  Chrome,
} from 'lucide-react';
import {
  ActivityLogEntry,
  BackupRecord,
  BrowserProfile,
  ChromeVersionInfo,
  Project,
  RunningProfileInfo,
} from '../types/orbit';
import { formatBytes, formatRelativeDate, getInitials } from '../lib/format';
import { getOrbitAPI } from '../lib/api';

interface DashboardViewProps {
  dark: boolean;
  projects: Project[];
  profiles: BrowserProfile[];
  backups: BackupRecord[];
  running: RunningProfileInfo[];
  activityLogs: ActivityLogEntry[];
  onLaunchProfile: (profile: BrowserProfile) => void;
  onStopProfile: (profile: BrowserProfile) => void;
  onBackupProfile: (profile: BrowserProfile) => void;
  onOpenProject: (projectId: string) => void;
  onOpenCommandPalette: () => void;
  onClearLogs: () => void;
}

const ACTION_LABELS: Record<ActivityLogEntry['action'], string> = {
  launch: 'Navegador aberto',
  stop: 'Navegador encerrado',
  backup: 'Backup gerado',
  restore: 'Perfil restaurado',
  cloud_upload: 'Enviado para nuvem',
  cloud_download: 'Baixado da nuvem',
  cache_cleared: 'Cache limpo',
  profile_created: 'Perfil criado',
  project_created: 'Projeto criado',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  dark,
  projects,
  profiles,
  backups,
  running,
  activityLogs,
  onLaunchProfile,
  onStopProfile,
  onBackupProfile,
  onOpenProject,
  onOpenCommandPalette,
  onClearLogs,
}) => {
  const [chromeInfo, setChromeInfo] = useState<ChromeVersionInfo | null>(null);

  useEffect(() => {
    getOrbitAPI()
      .getChromeVersionInfo()
      .then(setChromeInfo)
      .catch(() => {});
  }, []);

  const runningSet = new Set(running.map((r) => r.profileId));
  const totalDisk = profiles.reduce((acc, p) => acc + (p.diskSizeBytes || 0), 0);
  const profilesWithoutBackup = profiles.filter((p) => !p.lastBackupAt);
  const recentProfiles = [...profiles]
    .sort((a, b) => (b.lastLaunchedAt || b.createdAt).localeCompare(a.lastLaunchedAt || a.createdAt))
    .slice(0, 6);

  const cardClass = `rounded-[24px] border p-5 ${
    dark ? 'bg-[#1E1F20] border-[#2E3032]' : 'bg-white border-[#E1E5EB]'
  }`;

  return (
    <div className="flex-1 overflow-y-auto px-7 py-6 space-y-6">
      {/* Header + Ctrl+K Quick Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-display font-semibold text-[22px] tracking-tight">Visão Geral</h1>
            {chromeInfo?.installedVersion && (
              <span
                title={
                  chromeInfo.hasUpdate
                    ? `Nova versão estável do Chrome disponível: ${chromeInfo.latestVersion}`
                    : 'Google Chrome atualizado'
                }
                className={`inline-flex items-center gap-1.5 text-[11.5px] font-medium px-3 py-1 rounded-full border ${
                  chromeInfo.hasUpdate
                    ? dark
                      ? 'bg-[#F29900]/18 border-[#F29900]/40 text-[#FDD663]'
                      : 'bg-[#FEF7E0] border-[#F9AB00]/50 text-[#9A5B00]'
                    : dark
                      ? 'bg-[#282A2C] border-[#3C4043] text-[#C4C7C5]'
                      : 'bg-white border-[#D2D6DC] text-[#444746]'
                }`}
              >
                <Chrome className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#A8C7FA]" />
                <span className="font-mono">Chrome {chromeInfo.installedVersion}</span>
                {chromeInfo.hasUpdate && chromeInfo.latestVersion && (
                  <span className="font-sans font-semibold">
                    • Update {chromeInfo.latestVersion}
                  </span>
                )}
              </span>
            )}
          </div>
          <p className={`text-[13px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
            Resumo operacional dos seus projetos, navegadores isolados e backups.
          </p>
        </div>

        <button
          onClick={onOpenCommandPalette}
          className={`flex items-center gap-3 px-4 py-2.5 rounded-full border text-[13px] cursor-pointer transition-colors ${
            dark
              ? 'bg-[#282A2C] border-[#3C4043] text-[#C4C7C5] hover:border-[#A8C7FA]'
              : 'bg-white border-[#D2D6DC] text-[#5F6368] hover:border-[#0B57D0] shadow-xs'
          }`}
        >
          <Search className="w-4 h-4" />
          <span>Busca rápida de perfis e comandos...</span>
          <kbd
            className={`text-[11px] font-mono px-2 py-0.5 rounded-md ${
              dark ? 'bg-[#1E1F20] text-[#A8C7FA]' : 'bg-[#F0F4F9] text-[#444746]'
            }`}
          >
            Ctrl+K
          </kbd>
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={cardClass}>
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#E8F0FE] text-[#0B57D0] flex items-center justify-center">
              <LayoutGrid className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[12px] opacity-65">Total de Perfis</div>
              <div className="font-display font-bold text-[22px]">{profiles.length}</div>
            </div>
          </div>
        </div>

        <div className={cardClass}>
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#E6F4EA] text-[#1E8E3E] flex items-center justify-center">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[12px] opacity-65">Em Execução Agora</div>
              <div className="font-display font-bold text-[22px] flex items-center gap-2">
                <span>{running.length}</span>
                {running.length > 0 && (
                  <span className="w-2.5 h-2.5 rounded-full bg-[#1E8E3E] animate-pulse" />
                )}
              </div>
            </div>
          </div>
        </div>

        <div className={cardClass}>
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#F3E8FD] text-[#9334E6] flex items-center justify-center">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[12px] opacity-65">Backups no Cofre</div>
              <div className="font-display font-bold text-[22px]">{backups.length}</div>
            </div>
          </div>
        </div>

        <div className={cardClass}>
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#FEF7E0] text-[#B06000] flex items-center justify-center">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[12px] opacity-65">Espaço em Perfis</div>
              <div className="font-display font-bold text-[22px]">{formatBytes(totalDisk)}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Launch Recent Profiles */}
      <div className={cardClass}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-semibold text-[15.5px]">Acesso Rápido</h2>
          <span className="text-[12px] opacity-60">Perfis usados recentemente</span>
        </div>

        {recentProfiles.length === 0 ? (
          <p className="text-[13px] opacity-60">Nenhum perfil cadastrado ainda.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {recentProfiles.map((profile) => {
              const isRunning = runningSet.has(profile.id);
              return (
                <div
                  key={profile.id}
                  className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border ${
                    dark ? 'bg-[#282A2C]/60 border-[#3C4043]' : 'bg-[#F8FAFD] border-[#E1E5EB]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full overflow-hidden flex items-center justify-center text-white text-[12.5px] font-bold shrink-0 ${
                        isRunning ? 'ring-2 ring-offset-2 ring-[#1E8E3E]' : ''
                      }`}
                      style={{ backgroundColor: profile.color }}
                    >
                      {profile.avatarDataUrl ? (
                        <img
                          src={profile.avatarDataUrl}
                          alt={profile.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        getInitials(profile.name)
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-[13.5px] truncate">{profile.name}</div>
                      <div className="text-[11.5px] opacity-65 truncate">
                        {profile.accountEmail || formatRelativeDate(profile.lastLaunchedAt)}
                      </div>
                    </div>
                  </div>

                  {isRunning ? (
                    <button
                      onClick={() => onStopProfile(profile)}
                      className="shrink-0 p-2 rounded-full bg-[#FCE8E6] text-[#C5221F] hover:bg-[#FAD2CF] cursor-pointer"
                      title="Encerrar navegador"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                    </button>
                  ) : (
                    <button
                      onClick={() => onLaunchProfile(profile)}
                      className="shrink-0 p-2 rounded-full bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer"
                      title="Abrir Chrome"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom 2-Column Grid: Projects & Alerts | Activity Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-5">
          {/* Backup Alerts */}
          <div className={cardClass}>
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                {profilesWithoutBackup.length > 0 ? (
                  <AlertTriangle className="w-4 h-4 text-[#F29900]" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-[#1E8E3E]" />
                )}
                <h2 className="font-display font-semibold text-[15px]">
                  Saúde dos Backups
                </h2>
              </div>
              <span className="text-[12px] opacity-65">
                {profilesWithoutBackup.length === 0
                  ? 'Todos os perfis protegidos'
                  : `${profilesWithoutBackup.length} perfil(is) sem backup`}
              </span>
            </div>

            {profilesWithoutBackup.length === 0 ? (
              <p className="text-[13px] text-[#1E8E3E] font-medium">
                Excelente! Todos os seus perfis possuem pelo menos um backup salvo.
              </p>
            ) : (
              <div className="space-y-2">
                {profilesWithoutBackup.slice(0, 4).map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border ${
                      dark ? 'bg-[#282A2C]/40 border-[#3C4043]' : 'bg-[#FFFDF7] border-[#F6E2B3]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium truncate">{p.name}</div>
                      <div className="text-[11.5px] opacity-65">Nenhum backup realizado ainda</div>
                    </div>
                    <button
                      onClick={() => onBackupProfile(p)}
                      className="shrink-0 px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer"
                    >
                      Fazer Backup
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Projects Breakdown */}
          <div className={cardClass}>
            <div className="flex items-center gap-2 mb-3.5">
              <FolderKanban className="w-4 h-4 text-[#0B57D0]" />
              <h2 className="font-display font-semibold text-[15px]">Projetos & Armazenamento</h2>
            </div>

            <div className="space-y-2.5">
              {projects.map((proj) => {
                const projProfiles = profiles.filter((p) => p.projectId === proj.id);
                const projDisk = projProfiles.reduce((a, b) => a + (b.diskSizeBytes || 0), 0);
                const pct = totalDisk > 0 ? Math.max(4, Math.round((projDisk / totalDisk) * 100)) : 0;

                return (
                  <button
                    key={proj.id}
                    onClick={() => onOpenProject(proj.id)}
                    className={`w-full text-left p-3 rounded-2xl border transition-colors cursor-pointer ${
                      dark
                        ? 'border-[#2E3032] hover:bg-[#282A2C]/70'
                        : 'border-[#E1E5EB] hover:bg-[#F8FAFD]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[13px] font-medium mb-1.5">
                      <span className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: proj.color }}
                        />
                        {proj.name}
                      </span>
                      <span className="text-[12px] opacity-70">
                        {projProfiles.length} perfis • {formatBytes(projDisk)}
                      </span>
                    </div>
                    <div className={`h-1.5 rounded-full overflow-hidden ${dark ? 'bg-[#282A2C]' : 'bg-[#EEF3FC]'}`}>
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: proj.color }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Activity Timeline (Audit Log) */}
        <div className={`lg:col-span-5 ${cardClass} flex flex-col`}>
          <div className="flex items-center justify-between mb-3.5">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#0B57D0]" />
              <h2 className="font-display font-semibold text-[15px]">Histórico de Atividades</h2>
            </div>
            {activityLogs.length > 0 && (
              <button
                onClick={onClearLogs}
                className="text-[12px] opacity-60 hover:opacity-100 flex items-center gap-1 cursor-pointer"
                title="Limpar histórico"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Limpar
              </button>
            )}
          </div>

          {activityLogs.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-10 text-center opacity-55 text-[13px]">
              As ações de abrir perfis, backups e nuvem aparecerão aqui.
            </div>
          ) : (
            <div className="space-y-3 overflow-y-auto max-h-[380px] pr-1">
              {activityLogs.slice(0, 20).map((log) => (
                <div key={log.id} className="flex items-start gap-3 text-[12.5px]">
                  <span className="mt-1.5 w-2 h-2 rounded-full bg-[#0B57D0] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium leading-snug">
                      <span>{ACTION_LABELS[log.action]}: </span>
                      <span className="font-semibold">{log.targetName}</span>
                    </div>
                    {log.details && <div className="text-[11.5px] opacity-65">{log.details}</div>}
                  </div>
                  <span className="text-[11px] opacity-55 shrink-0">
                    {formatRelativeDate(log.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
