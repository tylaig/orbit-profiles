import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, AlertCircle, X, Sparkles, ExternalLink } from 'lucide-react';
import {
  AppSettings,
  BrowserProfile,
  CloudSyncConfig,
  OrbitDatabase,
  Project,
  RunningProfileInfo,
  SavedProxy,
  UpdateCheckResult,
} from './types/orbit';
import { getOrbitAPI } from './lib/api';
import { formatBytes } from './lib/format';
import { NavSection, Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { ProfilesView } from './components/ProfilesView';
import { ProxiesView } from './components/ProxiesView';
import { BackupsView } from './components/BackupsView';
import { SettingsView } from './components/SettingsView';
import { ProjectModal } from './components/ProjectModal';
import { ProfileModal } from './components/ProfileModal';
import { CommandPalette } from './components/CommandPalette';
import { VaultDrawer } from './components/VaultDrawer';
import { LockScreen } from './components/LockScreen';
import { SupabaseModal } from './components/SupabaseModal';
import { ImportChromeModal } from './components/ImportChromeModal';
import { BulkEditPatch } from './components/BulkEditModal';
import { AutomationView } from './components/AutomationView';
import { ProfileTimelineModal } from './components/ProfileTimelineModal';
import { ProfileTransferModal } from './components/ProfileTransferModal';
import { TeamView } from './components/TeamView';

interface ToastMessage {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

export const App: React.FC = () => {
  const api = useMemo(() => getOrbitAPI(), []);

  const [db, setDb] = useState<OrbitDatabase | null>(null);
  const [running, setRunning] = useState<RunningProfileInfo[]>([]);
  const [isElectron, setIsElectron] = useState(false);
  const [locked, setLocked] = useState(false);

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);

  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<BrowserProfile | null>(null);

  const [commandOpen, setCommandOpen] = useState(false);
  const [vaultProfile, setVaultProfile] = useState<BrowserProfile | null>(null);
  const [timelineProfile, setTimelineProfile] = useState<BrowserProfile | null>(null);
  const [transferProfile, setTransferProfile] = useState<BrowserProfile | null>(null);
  const [supabaseModalOpen, setSupabaseModalOpen] = useState(false);
  const [importChromeOpen, setImportChromeOpen] = useState(false);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [updateBanner, setUpdateBanner] = useState<UpdateCheckResult | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);

  const showToast = useCallback((kind: 'success' | 'error', text: string) => {
    const id = Date.now();
    setToast({ id, kind, text });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4200);
  }, []);

  const refreshState = useCallback(async () => {
    const state = await api.getState();
    setDb(state.db);
    setRunning(state.running);
    setIsElectron(state.isElectron);
    return state;
  }, [api]);

  useEffect(() => {
    refreshState().then((state) => {
      if (state.db.settings.appLockEnabled) {
        setLocked(true);
      }
    });
    const unsub = api.onRunningChanged((list) => {
      setRunning(list);
      api.getState().then((s) => setDb(s.db));
    });
    const unsubCloud = api.onCloudUpdated(() => {
      api.getState().then((s) => setDb(s.db));
    });
    const updateTimer = setTimeout(() => {
      api
        .checkForUpdates()
        .then((res) => {
          if (res.ok && res.hasUpdate) {
            setUpdateBanner(res);
          }
        })
        .catch(() => {});
    }, 3000);
    return () => {
      clearTimeout(updateTimer);
      unsub();
      unsubCloud();
    };
  }, [api, refreshState]);

  // Global shortcuts: Ctrl+K (Command Palette) & Ctrl+1..9 (quick-launch pinned/top profiles)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || locked) return;
      if (e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }
      if (/^[1-9]$/.test(e.key) && db && db.profiles.length > 0) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        const ordered = [...db.profiles].sort(
          (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))
        );
        const target = ordered[Number(e.key) - 1];
        if (target) {
          e.preventDefault();
          api.launchProfile(target.id).then((res) => {
            if (res.ok) {
              showToast('success', `Atalho Ctrl+${e.key}: "${target.name}" aberto.`);
              refreshState();
            } else {
              showToast('error', res.error || 'Falha ao abrir perfil.');
            }
          });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [locked, db, api, refreshState]);

  const dark = db?.settings.theme === 'dark';

  const activeProject = useMemo(() => {
    if (activeSection !== 'project' || !activeProjectId || !db) return null;
    return db.projects.find((p) => p.id === activeProjectId) || null;
  }, [activeSection, activeProjectId, db]);

  const visibleProfiles = useMemo(() => {
    if (!db) return [];
    if (activeSection === 'running') {
      const runningSet = new Set(running.map((r) => r.profileId));
      return db.profiles.filter((p) => runningSet.has(p.id));
    }
    if (activeSection === 'project' && activeProjectId) {
      return db.profiles.filter((p) => p.projectId === activeProjectId);
    }
    return db.profiles;
  }, [db, activeSection, activeProjectId, running]);

  // Handlers
  const handleSaveProject = async (data: {
    name: string;
    description: string;
    color: string;
    icon: string;
    extensionPaths: string[];
  }) => {
    if (editingProject) {
      await api.updateProject(editingProject.id, data);
      showToast('success', `Projeto "${data.name}" atualizado.`);
    } else {
      const created = await api.createProject(data);
      setActiveSection('project');
      setActiveProjectId(created.id);
      showToast('success', `Projeto "${created.name}" criado.`);
    }
    await refreshState();
  };

  const handleDeleteProject = async (project: Project) => {
    setConfirmState({
      title: 'Excluir Projeto',
      message: `Excluir o projeto "${project.name}" e todos os perfis dentro dele? Esta ação não pode ser desfeita.`,
      onConfirm: async () => {
        await api.deleteProject(project.id);
        if (activeProjectId === project.id) {
          setActiveSection('all');
          setActiveProjectId(null);
        }
        showToast('success', `Projeto "${project.name}" excluído.`);
        await refreshState();
      },
    });
  };

  const handleSaveProfile = async (
    data: Omit<BrowserProfile, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => {
    if (editingId) {
      await api.updateProfile(editingId, data);
      showToast('success', `Perfil "${data.name}" atualizado.`);
    } else {
      await api.createProfile(data);
      showToast('success', `Perfil "${data.name}" criado e isolado.`);
    }
    await refreshState();
  };

  const handleDuplicateProfile = async (profile: BrowserProfile) => {
    await api.duplicateProfile(profile.id);
    showToast('success', `Perfil "${profile.name}" duplicado com sucesso.`);
    await refreshState();
  };

  const handleDeleteProfile = async (profile: BrowserProfile) => {
    setConfirmState({
      title: 'Excluir Perfil',
      message: `Excluir o perfil "${profile.name}" e todos os seus dados de navegação isolados?`,
      onConfirm: async () => {
        await api.deleteProfile(profile.id);
        showToast('success', `Perfil "${profile.name}" removido.`);
        await refreshState();
      },
    });
  };

  const handleLaunchProfile = async (profile: BrowserProfile) => {
    const res = await api.launchProfile(profile.id);
    if (res.ok) {
      showToast('success', `Google Chrome iniciado para "${profile.name}".`);
      await refreshState();
    } else {
      showToast('error', res.error || 'Falha ao abrir o navegador.');
    }
  };

  const handleStopProfile = async (profile: BrowserProfile) => {
    const res = await api.stopProfile(profile.id);
    if (res.ok) {
      showToast('success', `Navegador de "${profile.name}" encerrado.`);
      await refreshState();
    } else {
      showToast('error', res.error || 'Falha ao encerrar navegador.');
    }
  };

  const handleClearCache = async (profile: BrowserProfile) => {
    const res = await api.clearProfileCache(profile.id);
    if (res.ok) {
      showToast(
        'success',
        `Cache limpo em "${profile.name}" (${formatBytes(res.freedBytes)} liberados, logins mantidos).`
      );
      await refreshState();
    } else {
      showToast('error', res.error || 'Não foi possível limpar o cache.');
    }
  };

  const handleBulkAction = async (
    action: 'launch' | 'stop' | 'backup' | 'clear_cache' | 'delete',
    selectedIds: string[]
  ) => {
    const execute = async () => {
      let okCount = 0;
      let totalFreed = 0;

      for (const id of selectedIds) {
        if (action === 'launch') {
          const r = await api.launchProfile(id);
          if (r.ok) okCount++;
        } else if (action === 'stop') {
          const r = await api.stopProfile(id);
          if (r.ok) okCount++;
        } else if (action === 'backup') {
          const r = await api.backupProfile(id, false);
          if (r.ok) okCount++;
        } else if (action === 'clear_cache') {
          const r = await api.clearProfileCache(id);
          if (r.ok) {
            okCount++;
            totalFreed += r.freedBytes;
          }
        } else if (action === 'delete') {
          await api.deleteProfile(id);
          okCount++;
        }
      }

      await refreshState();

      const labels: Record<typeof action, string> = {
        launch: `${okCount} navegador(es) aberto(s).`,
        stop: `${okCount} navegador(es) encerrado(s).`,
        backup: `${okCount} backup(s) salvo(s) no cofre.`,
        clear_cache: `Cache limpo em ${okCount} perfil(is) (${formatBytes(totalFreed)} liberados).`,
        delete: `${okCount} perfil(is) excluído(s).`,
      };
      showToast('success', labels[action]);
    };

    if (action === 'delete') {
      setConfirmState({
        title: 'Excluir Perfis Selecionados',
        message: `Excluir permanentemente ${selectedIds.length} perfil(is) selecionado(s)?`,
        onConfirm: execute,
      });
      return;
    }

    await execute();
  };

  const handleBackupProfile = async (profile: BrowserProfile, saveAs = false) => {
    const res = await api.backupProfile(profile.id, saveAs);
    if (res.ok && res.backup) {
      if (!saveAs && db?.settings.supabase?.workspaceId) {
        const up = await api.supabaseUploadBackup(res.backup.id);
        if (up.ok) {
          showToast(
            'success',
            `Backup de "${profile.name}" salvo e enviado para o Orbit Cloud${res.backup.encrypted ? ' (AES-256)' : ''}!`
          );
        } else {
          showToast(
            'error',
            `Backup de "${profile.name}" salvo localmente. Nuvem: ${up.message}`
          );
        }
      } else {
        showToast(
          'success',
          `Backup de "${profile.name}" salvo${res.backup.encrypted ? ' (criptografado AES-256)' : ''}.`
        );
      }
      await refreshState();
    } else if (res.error !== 'Exportação cancelada.') {
      showToast('error', res.error || 'Erro ao gerar backup.');
    }
  };

  const handleBackupProject = async (project: Project) => {
    const res = await api.backupProject(project.id);
    if (res.ok && res.backup) {
      if (db?.settings.supabase?.workspaceId) {
        const up = await api.supabaseUploadBackup(res.backup.id);
        if (up.ok) {
          showToast('success', `Backup do projeto "${project.name}" salvo e enviado para o Orbit Cloud!`);
        } else {
          showToast('error', `Backup do projeto "${project.name}" salvo localmente. Nuvem: ${up.message}`);
        }
      } else {
        showToast('success', `Backup completo do projeto "${project.name}" gerado.`);
      }
      await refreshState();
    } else {
      showToast('error', res.error || 'Erro ao gerar backup do projeto.');
    }
  };

  const handleImportBackup = async (targetProjectId: string) => {
    if (!targetProjectId) {
      showToast('error', 'Crie um projeto antes de importar um backup.');
      return;
    }
    const res = await api.importProfileBackup(targetProjectId);
    if (res.ok) {
      showToast('success', `Perfil "${res.profile?.name}" restaurado com sucesso!`);
      await refreshState();
    } else if (res.error !== 'Importação cancelada.') {
      showToast('error', res.error || 'Falha ao importar backup.');
    }
  };

  const handleRestoreBackup = async (backupId: string, targetProjectId: string) => {
    const res = await api.restoreBackupRecord(backupId, targetProjectId);
    if (res.ok) {
      showToast('success', `Perfil "${res.profile?.name}" restaurado no projeto selecionado.`);
      await refreshState();
    } else {
      showToast('error', res.error || 'Erro ao restaurar backup.');
    }
  };

  const handleDeleteBackup = async (backupId: string) => {
    await api.deleteBackupRecord(backupId);
    showToast('success', 'Backup removido.');
    await refreshState();
  };

  const handleUploadToCloud = async (backupId: string) => {
    const res = db?.settings.supabase?.workspaceId
      ? await api.supabaseUploadBackup(backupId)
      : await api.uploadBackupToCloud(backupId);
    showToast(res.ok ? 'success' : 'error', res.message);
    await refreshState();
  };

  const handleDownloadFromCloud = async (cloudKey: string, targetProjectId: string) => {
    const res = await api.downloadCloudBackup(cloudKey, targetProjectId);
    if (res.ok) {
      showToast('success', `Perfil "${res.profile?.name}" baixado da nuvem e restaurado!`);
      await refreshState();
    } else {
      showToast('error', res.error || 'Erro ao baixar backup da nuvem.');
    }
  };

  const handleCreateProxy = async (input: Omit<SavedProxy, 'id' | 'createdAt'>) => {
    await api.createProxy(input);
    showToast('success', `Proxy "${input.name}" salvo no pool.`);
    await refreshState();
  };

  const handleDeleteProxy = async (id: string) => {
    await api.deleteProxy(id);
    showToast('success', 'Proxy removido.');
    await refreshState();
  };

  const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
    await api.updateSettings(patch);
    await refreshState();
  };

  const handleSaveCloudConfig = async (cloudSync: CloudSyncConfig) => {
    await api.updateSettings({ cloudSync });
    await refreshState();
  };

  const handleSetAppLock = async (enabled: boolean, pin?: string) => {
    await api.setAppLock(enabled, pin);
    await refreshState();
  };

  if (!db) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#F8FAFD] text-[#444746]">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 rounded-full border-2 border-[#0B57D0] border-t-transparent animate-spin mx-auto" />
          <p className="text-[13.5px] font-medium">Carregando Orbit Profiles...</p>
        </div>
      </div>
    );
  }

  if (locked) {
    return (
      <LockScreen
        dark={dark}
        onUnlock={async (pin) => {
          const res = await api.verifyAppLock(pin);
          if (res.ok) setLocked(false);
          return res.ok;
        }}
      />
    );
  }

  const headerTitle =
    activeSection === 'running'
      ? 'Navegadores em Execução'
      : activeSection === 'project' && activeProject
        ? activeProject.name
        : 'Todos os Perfis';

  const headerSubtitle =
    activeSection === 'running'
      ? `${running.length} instância(s) isolada(s) do Chrome ativa(s) neste momento`
      : activeSection === 'project' && activeProject
        ? activeProject.description || 'Perfis isolados pertencentes a este projeto'
        : 'Gerencie projetos, contas Google e instâncias isoladas do Chrome em um só lugar';

  return (
    <div
      className={`h-screen w-screen flex overflow-hidden ${
        dark ? 'bg-[#131314] text-[#E3E3E3]' : 'bg-[#F8FAFD] text-[#1F1F1F]'
      }`}
    >
      <Sidebar
        dark={dark}
        activeSection={activeSection}
        activeProjectId={activeProjectId}
        projects={db.projects}
        profiles={db.profiles}
        running={running}
        appLockEnabled={db.settings.appLockEnabled}
        supabase={db.settings.supabase}
        onSelectSection={(sec, pid) => {
          setActiveSection(sec);
          setActiveProjectId(pid ?? null);
        }}
        onNewProfile={() => {
          if (db.projects.length === 0) {
            setEditingProject(null);
            setProjectModalOpen(true);
            showToast('error', 'Crie seu primeiro projeto antes de adicionar um perfil.');
            return;
          }
          setEditingProfile(null);
          setProfileModalOpen(true);
        }}
        onNewProject={() => {
          setEditingProject(null);
          setProjectModalOpen(true);
        }}
        onEditProject={(proj) => {
          setEditingProject(proj);
          setProjectModalOpen(true);
        }}
        onDeleteProject={handleDeleteProject}
        onOpenCommandPalette={() => setCommandOpen(true)}
        onLockNow={() => setLocked(true)}
        onOpenSupabase={() => setSupabaseModalOpen(true)}
      />

      <main className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {updateBanner?.hasUpdate && (
          <div
            className={`px-6 py-2.5 border-b flex items-center justify-between gap-3 text-[13px] ${
              dark
                ? 'bg-[#004A77]/50 border-[#004A77] text-[#C2E7FF]'
                : 'bg-[#E8F0FE] border-[#C2D7FC] text-[#041E49]'
            }`}
          >
            <div className="flex items-center gap-2 font-medium">
              <Sparkles className="w-4 h-4 text-[#0B57D0] dark:text-[#A8C7FA] shrink-0" />
              <span>
                Nova atualização disponível: <strong>Orbit Profiles v{updateBanner.latestVersion}</strong> (você está na v{updateBanner.currentVersion})
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {updateBanner.releaseUrl && (
                <a
                  href={updateBanner.releaseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-[12px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Baixar Atualização
                </a>
              )}
              <button
                onClick={() => setUpdateBanner(null)}
                className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                title="Dispensar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {activeSection === 'dashboard' && (
          <DashboardView
            dark={dark}
            projects={db.projects}
            profiles={db.profiles}
            backups={db.backups}
            running={running}
            activityLogs={db.activityLogs || []}
            onLaunchProfile={handleLaunchProfile}
            onStopProfile={handleStopProfile}
            onBackupProfile={(p) => handleBackupProfile(p, false)}
            onOpenProject={(pid) => {
              setActiveSection('project');
              setActiveProjectId(pid);
            }}
            onOpenCommandPalette={() => setCommandOpen(true)}
            onClearLogs={async () => {
              await api.clearActivityLogs();
              await refreshState();
              showToast('success', 'Histórico de atividades limpo.');
            }}
          />
        )}

        {(activeSection === 'all' ||
          activeSection === 'running' ||
          activeSection === 'project') && (
          <ProfilesView
            dark={dark}
            title={headerTitle}
            subtitle={headerSubtitle}
            activeProject={activeProject}
            profiles={visibleProfiles}
            projects={db.projects}
            proxies={db.proxies}
            running={running}
            isStarterRole={db.settings.supabase?.userRole === 'starter'}
            onNewProfile={() => {
              if (db.projects.length === 0) {
                setEditingProject(null);
                setProjectModalOpen(true);
                return;
              }
              setEditingProfile(null);
              setProfileModalOpen(true);
            }}
            onEditProfile={(p) => {
              setEditingProfile(p);
              setProfileModalOpen(true);
            }}
            onDuplicateProfile={handleDuplicateProfile}
            onDeleteProfile={handleDeleteProfile}
            onLaunchProfile={handleLaunchProfile}
            onStopProfile={handleStopProfile}
            onBackupProfile={handleBackupProfile}
            onBackupProject={handleBackupProject}
            onImportBackup={handleImportBackup}
            onOpenFolder={(p) => api.openProfileFolder(p.id)}
            onClearCache={handleClearCache}
            onOpenVault={(p) => setVaultProfile(p)}
            onOpenImportChrome={() => setImportChromeOpen(true)}
            onPullCloudSession={async (p) => {
              const res = await api.supabasePullProfileSession(p.id);
              showToast(res.ok ? 'success' : 'error', res.message);
              await refreshState();
            }}
            onExportCookies={async (p) => {
              const res = await api.exportProfileCookies(p.id);
              if (res.message !== 'Exportação cancelada.') {
                showToast(res.ok ? 'success' : 'error', res.message);
              }
            }}
            onImportCookies={async (p) => {
              const res = await api.importProfileCookies(p.id);
              if (res.message !== 'Importação cancelada.') {
                showToast(res.ok ? 'success' : 'error', res.message);
              }
            }}
            onTogglePin={async (p) => {
              await api.updateProfile(p.id, { pinned: !p.pinned });
              await refreshState();
            }}
            onCheckFingerprint={async (p) => {
              const res = await api.launchProfile(p.id, [
                'https://pixelscan.net/',
                'https://browserleaks.com/webrtc',
              ]);
              if (res.ok) {
                showToast('success', `Abrindo teste de fingerprint e WebRTC em "${p.name}".`);
                await refreshState();
              } else {
                showToast('error', res.error || 'Falha ao abrir verificação.');
              }
            }}
            onViewTimeline={(p) => setTimelineProfile(p)}
            onTransferProfile={(p) => setTransferProfile(p)}
            onBulkEdit={async (ids: string[], patch: BulkEditPatch) => {
              if (!db) return;
              let count = 0;
              for (const id of ids) {
                const existing = db.profiles.find((pr) => pr.id === id);
                if (!existing) continue;
                const next: Partial<BrowserProfile> = {};
                if (patch.projectId) next.projectId = patch.projectId;
                if (patch.accountStatus) next.accountStatus = patch.accountStatus;
                if (patch.proxyMode === 'none') {
                  next.proxyMode = 'none';
                  next.savedProxyId = undefined;
                } else if (patch.proxyMode === 'saved' && patch.savedProxyId) {
                  next.proxyMode = 'saved';
                  next.savedProxyId = patch.savedProxyId;
                }
                if (patch.addTags && patch.addTags.length > 0) {
                  next.tags = Array.from(new Set([...(existing.tags || []), ...patch.addTags]));
                }
                if (patch.webrtcProtection !== undefined) {
                  next.webrtcProtection = patch.webrtcProtection;
                }
                if (patch.autoGeoFromProxy !== undefined) {
                  next.autoGeoFromProxy = patch.autoGeoFromProxy;
                }
                await api.updateProfile(id, next);
                count++;
              }
              await refreshState();
              showToast('success', `${count} perfil(is) atualizado(s) em lote!`);
            }}
            onBulkAction={handleBulkAction}
          />
        )}

        {activeSection === 'automation' && (
          <AutomationView
            dark={dark}
            profiles={db.profiles}
            settings={db.settings}
            onUpdateSettings={async (patch) => {
              await api.updateSettings(patch);
              await refreshState();
            }}
            onToast={showToast}
          />
        )}

        {activeSection === 'team' && (
          <TeamView
            dark={dark}
            projects={db.projects}
            supabase={db.settings.supabase}
            onOpenSupabase={() => setSupabaseModalOpen(true)}
          />
        )}

        {activeSection === 'proxies' && (
          <ProxiesView
            dark={dark}
            proxies={db.proxies}
            onCreateProxy={handleCreateProxy}
            onDeleteProxy={handleDeleteProxy}
            onRefresh={async () => {
              await refreshState();
            }}
          />
        )}

        {activeSection === 'backups' && (
          <BackupsView
            dark={dark}
            backups={db.backups}
            projects={db.projects}
            settings={db.settings}
            onImportBackup={handleImportBackup}
            onRestoreBackup={handleRestoreBackup}
            onDeleteBackup={handleDeleteBackup}
            onRevealBackup={async (id) => {
              await api.revealBackupFile(id);
            }}
            onSaveCloudConfig={handleSaveCloudConfig}
            onUploadToCloud={handleUploadToCloud}
            onOpenAccount={() => setSupabaseModalOpen(true)}
            onSyncNow={async () => {
              const res = await api.supabaseSyncNow();
              showToast(res.ok ? 'success' : 'error', res.message);
              await refreshState();
            }}
          />
        )}

        {activeSection === 'settings' && (
          <SettingsView
            dark={dark}
            settings={db.settings}
            isElectron={isElectron}
            onUpdateSettings={handleUpdateSettings}
            onSetAppLock={handleSetAppLock}
            onRefresh={async () => {
              await refreshState();
            }}
          />
        )}
      </main>

      {/* Modals & Drawers */}
      <ProjectModal
        dark={dark}
        open={projectModalOpen}
        editing={editingProject}
        onClose={() => setProjectModalOpen(false)}
        onSave={handleSaveProject}
      />

      <ProfileModal
        dark={dark}
        open={profileModalOpen}
        editing={editingProfile}
        defaultProjectId={activeProjectId || db.projects[0]?.id || ''}
        projects={db.projects}
        proxies={db.proxies}
        detectedBrowsers={db.settings.detectedBrowsers || []}
        onClose={() => setProfileModalOpen(false)}
        onSave={handleSaveProfile}
      />

      <VaultDrawer
        dark={dark}
        profile={vaultProfile}
        onClose={() => setVaultProfile(null)}
        onEditProfile={(p) => {
          setEditingProfile(p);
          setProfileModalOpen(true);
        }}
      />

      <ProfileTimelineModal
        dark={dark}
        profile={timelineProfile}
        logs={db.activityLogs}
        onClose={() => setTimelineProfile(null)}
      />

      <ProfileTransferModal
        dark={dark}
        profile={transferProfile}
        projects={db.projects}
        onClose={() => setTransferProfile(null)}
        onMoveToProject={async (profileId, targetProjectId) => {
          await api.updateProfile(profileId, { projectId: targetProjectId });
          await refreshState();
          showToast('success', 'Perfil movido para o novo projeto!');
        }}
        onExportTransferBundle={async (prof) => {
          await handleBackupProfile(prof, true);
        }}
      />

      <SupabaseModal
        dark={dark}
        open={supabaseModalOpen}
        supabase={db.settings.supabase}
        onClose={() => setSupabaseModalOpen(false)}
        onRefresh={async () => {
          await refreshState();
        }}
      />

      <ImportChromeModal
        dark={dark}
        open={importChromeOpen}
        projects={db.projects}
        defaultProjectId={activeProjectId || db.projects[0]?.id || ''}
        onClose={() => setImportChromeOpen(false)}
        onImported={async (count) => {
          showToast('success', `${count} perfil(is) do Chrome importado(s) e sincronizado(s)!`);
          await refreshState();
        }}
      />

      <CommandPalette
        dark={dark}
        open={commandOpen}
        projects={db.projects}
        profiles={db.profiles}
        running={running}
        onClose={() => setCommandOpen(false)}
        onLaunchProfile={handleLaunchProfile}
        onStopProfile={handleStopProfile}
        onNavigate={(sec, pid) => {
          setActiveSection(sec);
          setActiveProjectId(pid ?? null);
        }}
        onNewProfile={() => {
          setEditingProfile(null);
          setProfileModalOpen(true);
        }}
        onNewProject={() => {
          setEditingProject(null);
          setProjectModalOpen(true);
        }}
        onToggleTheme={() =>
          handleUpdateSettings({ theme: dark ? 'light' : 'dark' })
        }
      />

      {/* Material 3 Confirmation Modal (avoids native window.confirm Electron focus bug) */}
      {confirmState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4">
          <div
            className={`w-full max-w-[420px] rounded-[28px] shadow-2xl border p-6 space-y-4 ${
              dark
                ? 'bg-[#1E1F20] border-[#3C4043] text-[#E3E3E3]'
                : 'bg-white border-[#E1E5EB] text-[#1F1F1F]'
            }`}
          >
            <h3 className="font-display font-semibold text-[18px]">{confirmState.title}</h3>
            <p className={`text-[13.5px] leading-relaxed ${dark ? 'text-[#C4C7C5]' : 'text-[#444746]'}`}>
              {confirmState.message}
            </p>
            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                onClick={() => setConfirmState(null)}
                className={`px-5 py-2 rounded-full text-[13.5px] font-medium cursor-pointer ${
                  dark ? 'hover:bg-[#282A2C] text-[#A8C7FA]' : 'hover:bg-[#F0F4F9] text-[#0B57D0]'
                }`}
              >
                Cancelar
              </button>
              <button
                onClick={async () => {
                  const fn = confirmState.onConfirm;
                  setConfirmState(null);
                  await fn();
                }}
                className="px-5 py-2 rounded-full text-[13.5px] font-semibold bg-[#D93025] text-white hover:bg-[#B3261E] cursor-pointer"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Google Material 3 Snackbar Toast */}
      {toast && (
        <div className="fixed bottom-5 right-6 z-50">
          <div
            className={`flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl text-[13.5px] font-medium border ${
              toast.kind === 'error'
                ? 'bg-[#B3261E] text-white border-[#F2B8B5]/20'
                : dark
                  ? 'bg-[#E3E3E3] text-[#1F1F1F] border-white/10'
                  : 'bg-[#303134] text-white border-black/10'
            }`}
          >
            {toast.kind === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#81C995]" />
            )}
            <span>{toast.text}</span>
            <button
              onClick={() => setToast(null)}
              className="ml-1 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
