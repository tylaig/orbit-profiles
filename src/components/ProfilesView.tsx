import React, { useMemo, useState } from 'react';
import {
  Search,
  LayoutGrid,
  List,
  Play,
  Square,
  Download,
  Upload,
  MoreVertical,
  Pencil,
  Copy,
  FolderOpen,
  Trash2,
  Globe,
  Clock,
  HardDrive,
  Mail,
  Archive,
  Plus,
  Sparkles,
  KeyRound,
  Eraser,
  CheckSquare,
  X,
  Chrome,
  CloudDownload,
  Cookie,
  Lock,
  Star,
  ShieldCheck,
  Layers,
  History,
  ArrowRightLeft,
} from 'lucide-react';
import {
  BrowserProfile,
  ProfileAccountStatus,
  Project,
  RunningProfileInfo,
  SavedProxy,
} from '../types/orbit';
import { formatBytes, formatRelativeDate, getInitials } from '../lib/format';
import { ACCOUNT_STATUSES, getAccountStatusMeta } from '../lib/status';
import { BulkEditModal, BulkEditPatch } from './BulkEditModal';
import { NativeSelect } from './NativeSelect';

interface ProfilesViewProps {
  dark: boolean;
  title: string;
  subtitle: string;
  activeProject: Project | null;
  profiles: BrowserProfile[];
  projects: Project[];
  proxies: SavedProxy[];
  running: RunningProfileInfo[];
  isStarterRole?: boolean;
  onNewProfile: () => void;
  onEditProfile: (profile: BrowserProfile) => void;
  onDuplicateProfile: (profile: BrowserProfile) => void;
  onDeleteProfile: (profile: BrowserProfile) => void;
  onLaunchProfile: (profile: BrowserProfile) => void;
  onStopProfile: (profile: BrowserProfile) => void;
  onBackupProfile: (profile: BrowserProfile, saveAs?: boolean) => void;
  onBackupProject: (project: Project) => void;
  onImportBackup: (targetProjectId: string) => void;
  onOpenFolder: (profile: BrowserProfile) => void;
  onClearCache: (profile: BrowserProfile) => void;
  onOpenVault: (profile: BrowserProfile) => void;
  onOpenImportChrome: () => void;
  onPullCloudSession: (profile: BrowserProfile) => void;
  onExportCookies: (profile: BrowserProfile) => void;
  onImportCookies: (profile: BrowserProfile) => void;
  onTogglePin: (profile: BrowserProfile) => void;
  onCheckFingerprint: (profile: BrowserProfile) => void;
  onViewTimeline: (profile: BrowserProfile) => void;
  onTransferProfile: (profile: BrowserProfile) => void;
  onBulkEdit: (selectedIds: string[], patch: BulkEditPatch) => Promise<void>;
  onBulkAction: (
    action: 'launch' | 'stop' | 'backup' | 'clear_cache' | 'delete',
    selectedIds: string[]
  ) => Promise<void>;
}

export const ProfilesView: React.FC<ProfilesViewProps> = ({
  dark,
  title,
  subtitle,
  activeProject,
  profiles,
  projects,
  proxies,
  running,
  isStarterRole = false,
  onNewProfile,
  onEditProfile,
  onDuplicateProfile,
  onDeleteProfile,
  onLaunchProfile,
  onStopProfile,
  onBackupProfile,
  onBackupProject,
  onImportBackup,
  onOpenFolder,
  onClearCache,
  onOpenVault,
  onOpenImportChrome,
  onPullCloudSession,
  onExportCookies,
  onImportCookies,
  onTogglePin,
  onCheckFingerprint,
  onViewTimeline,
  onTransferProfile,
  onBulkEdit,
  onBulkAction,
}) => {
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [filterChip, setFilterChip] = useState<'all' | 'pinned' | 'running' | 'proxy' | 'backedup'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ProfileAccountStatus>('all');
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const runningSet = useMemo(() => new Set(running.map((r) => r.profileId)), [running]);
  const runningMap = useMemo(() => new Map(running.map((r) => [r.profileId, r])), [running]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const proxyMap = useMemo(() => new Map(proxies.map((p) => [p.id, p])), [proxies]);

  const getProxyLabel = (profile: BrowserProfile): string | null => {
    if (profile.proxyMode === 'saved' && profile.savedProxyId) {
      const p = proxyMap.get(profile.savedProxyId);
      return p ? `${p.type.toUpperCase()} • ${p.host}:${p.port}` : null;
    }
    if (profile.proxyMode === 'custom' && profile.proxy?.host && profile.proxy?.port) {
      return `${profile.proxy.type.toUpperCase()} • ${profile.proxy.host}:${profile.proxy.port}`;
    }
    return null;
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return profiles
      .filter((p) => {
        if (filterChip === 'pinned' && !p.pinned) return false;
        if (filterChip === 'running' && !runningSet.has(p.id)) return false;
        if (filterChip === 'proxy' && p.proxyMode === 'none') return false;
        if (filterChip === 'backedup' && !p.lastBackupAt) return false;
        if (statusFilter !== 'all' && (p.accountStatus || 'active') !== statusFilter) return false;
        if (!q) return true;
        const proj = projectMap.get(p.projectId);
        return (
          p.name.toLowerCase().includes(q) ||
          (p.accountEmail || '').toLowerCase().includes(q) ||
          (p.notes || '').toLowerCase().includes(q) ||
          (p.tags || []).some((t) => t.toLowerCase().includes(q)) ||
          (proj?.name || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [profiles, search, filterChip, statusFilter, runningSet, projectMap]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filtered.length && filtered.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((p) => p.id)));
    }
  };

  const runBulk = async (action: 'launch' | 'stop' | 'backup' | 'clear_cache' | 'delete') => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    await onBulkAction(action, ids);
    setSelectedIds(new Set());
  };

  const cardBg = dark
    ? 'bg-[#1E1F20] border-[#2E3032] hover:border-[#444746]'
    : 'bg-white border-[#E1E5EB] hover:border-[#C2D7FC] hover:shadow-md';

  const chipClass = (active: boolean) =>
    `px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors cursor-pointer border ${
      active
        ? dark
          ? 'bg-[#004A77] border-[#004A77] text-[#C2E7FF]'
          : 'bg-[#D3E3FD] border-[#D3E3FD] text-[#041E49]'
        : dark
          ? 'bg-transparent border-[#3C4043] text-[#C4C7C5] hover:bg-[#282A2C]'
          : 'bg-white border-[#D2D6DC] text-[#444746] hover:bg-[#F0F4F9]'
    }`;

  return (
    <div
      className="flex-1 flex flex-col h-full overflow-hidden relative"
      onClick={() => openMenuId && setOpenMenuId(null)}
    >
      {/* Top Header */}
      <div className="px-7 pt-6 pb-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          {activeProject && (
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-white font-display font-bold text-[17px] shadow-sm shrink-0"
              style={{ backgroundColor: activeProject.color }}
            >
              {getInitials(activeProject.name)}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="font-display font-semibold text-[22px] tracking-tight truncate">
              {title}
            </h1>
            <p className={`text-[13px] truncate ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
              {subtitle}
            </p>
          </div>
        </div>

        {!isStarterRole && (
          <div className="flex items-center gap-2.5">
            {activeProject && (
              <button
                onClick={() => onBackupProject(activeProject)}
                className={`flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-medium border cursor-pointer transition-colors ${
                  dark
                    ? 'border-[#3C4043] hover:bg-[#282A2C] text-[#E3E3E3]'
                    : 'border-[#D2D6DC] bg-white hover:bg-[#F0F4F9] text-[#1F1F1F]'
                }`}
              >
                <Archive className="w-4 h-4 text-[#0B57D0]" />
                <span>Backup do Projeto</span>
              </button>
            )}

            <button
              onClick={onOpenImportChrome}
              disabled={projects.length === 0}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-medium border cursor-pointer transition-colors disabled:opacity-50 ${
                dark
                  ? 'border-[#3C4043] hover:bg-[#282A2C] text-[#E3E3E3]'
                  : 'border-[#D2D6DC] bg-white hover:bg-[#F0F4F9] text-[#1F1F1F]'
              }`}
            >
              <Chrome className="w-4 h-4 text-[#0B57D0]" />
              <span>Importar do Chrome</span>
            </button>

            <button
              onClick={() => onImportBackup(activeProject?.id || projects[0]?.id || '')}
              disabled={projects.length === 0}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-medium border cursor-pointer transition-colors disabled:opacity-50 ${
                dark
                  ? 'border-[#3C4043] hover:bg-[#282A2C] text-[#E3E3E3]'
                  : 'border-[#D2D6DC] bg-white hover:bg-[#F0F4F9] text-[#1F1F1F]'
              }`}
            >
              <Upload className="w-4 h-4 text-[#1E8E3E]" />
              <span>Importar Backup</span>
            </button>

            <button
              onClick={onNewProfile}
              className="flex items-center gap-2 px-5 py-2 rounded-full text-[13px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] transition-colors cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Criar Perfil</span>
            </button>
          </div>
        )}
      </div>

      {/* Google Search Pill & Filter Bar */}
      <div className="px-7 pb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          className={`flex items-center gap-2.5 flex-1 min-w-[260px] max-w-[520px] px-4 py-2.5 rounded-full transition-shadow ${
            dark
              ? 'bg-[#282A2C] focus-within:ring-2 focus-within:ring-[#A8C7FA]/40'
              : 'bg-[#E9EEF6] focus-within:bg-white focus-within:shadow-md focus-within:ring-1 focus-within:ring-[#0B57D0]/30'
          }`}
        >
          <Search className={`w-4 h-4 shrink-0 ${dark ? 'text-[#9AA0A6]' : 'text-[#5F6368]'}`} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar perfis, contas Google, tags ou projetos..."
            className="w-full bg-transparent outline-none text-[13.5px] placeholder:opacity-65"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {filtered.length > 0 && (
            <button
              onClick={toggleSelectAll}
              className={chipClass(selectedIds.size > 0 && selectedIds.size === filtered.length)}
              title="Selecionar todos para ações em lote"
            >
              <span className="inline-flex items-center gap-1.5">
                <CheckSquare className="w-3.5 h-3.5" />
                {selectedIds.size > 0 ? `${selectedIds.size} selecionados` : 'Selecionar'}
              </span>
            </button>
          )}
          <button onClick={() => setFilterChip('all')} className={chipClass(filterChip === 'all')}>
            Todos ({profiles.length})
          </button>
          <button onClick={() => setFilterChip('pinned')} className={chipClass(filterChip === 'pinned')}>
            <span className="inline-flex items-center gap-1">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
              Favoritos
            </span>
          </button>
          <button onClick={() => setFilterChip('running')} className={chipClass(filterChip === 'running')}>
            Ativos
          </button>
          <button onClick={() => setFilterChip('proxy')} className={chipClass(filterChip === 'proxy')}>
            Com Proxy
          </button>
          <button onClick={() => setFilterChip('backedup')} className={chipClass(filterChip === 'backedup')}>
            Com Backup
          </button>
          <NativeSelect
            dark={dark}
            pill
            value={statusFilter}
            onChange={(val) => setStatusFilter(val as 'all' | ProfileAccountStatus)}
            title="Filtrar por status da conta"
            className="min-w-[155px]"
            options={[
              { value: 'all', label: 'Status: Todos' },
              ...ACCOUNT_STATUSES.map((s) => ({
                value: s.value,
                label: s.label,
                dotColor: s.dotColor,
              })),
            ]}
          />

          <div
            className={`ml-1 flex items-center p-1 rounded-full border ${
              dark ? 'bg-[#1E1F20] border-[#3C4043]' : 'bg-white border-[#D2D6DC]'
            }`}
          >
            <button
              onClick={() => setViewMode('grid')}
              title="Visualização em Cartões"
              className={`p-1.5 rounded-full cursor-pointer transition-colors ${
                viewMode === 'grid'
                  ? dark
                    ? 'bg-[#004A77] text-[#C2E7FF]'
                    : 'bg-[#D3E3FD] text-[#041E49]'
                  : 'opacity-60 hover:opacity-100'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('table')}
              title="Visualização em Tabela"
              className={`p-1.5 rounded-full cursor-pointer transition-colors ${
                viewMode === 'table'
                  ? dark
                    ? 'bg-[#004A77] text-[#C2E7FF]'
                    : 'bg-[#D3E3FD] text-[#041E49]'
                  : 'opacity-60 hover:opacity-100'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Profiles Content */}
      <div className="flex-1 overflow-y-auto px-7 pt-2 pb-24">
        {filtered.length === 0 ? (
          <div
            className={`mt-8 rounded-[28px] border border-dashed p-12 text-center max-w-lg mx-auto ${
              dark ? 'border-[#3C4043] bg-[#1E1F20]/50' : 'border-[#D2D6DC] bg-white/70'
            }`}
          >
            <div className="w-14 h-14 rounded-2xl bg-[#D3E3FD] text-[#0B57D0] flex items-center justify-center mx-auto mb-4">
              <Sparkles className="w-7 h-7" />
            </div>
            <h3 className="font-display font-semibold text-[17px] mb-1.5">
              Nenhum perfil encontrado
            </h3>
            <p className={`text-[13.5px] mb-5 ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
              Crie um novo perfil isolado do Google Chrome ou importe um backup existente para começar.
            </p>
            <button
              onClick={onNewProfile}
              className="px-6 py-2.5 rounded-full text-[13.5px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer"
            >
              + Criar Primeiro Perfil
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((profile) => {
              const isRunning = runningSet.has(profile.id);
              const isSelected = selectedIds.has(profile.id);
              const project = projectMap.get(profile.projectId);
              const proxyLabel = getProxyLabel(profile);
              const credCount = profile.credentials?.length || 0;

              return (
                <div
                  key={profile.id}
                  className={`relative rounded-[24px] border p-5 transition-all flex flex-col justify-between ${cardBg} ${
                    isSelected ? 'ring-2 ring-[#0B57D0]' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(profile.id)}
                          className="w-4 h-4 accent-[#0B57D0] cursor-pointer shrink-0"
                          title="Selecionar para ação em lote"
                        />
                        <div className="relative shrink-0">
                          <div
                            className={`w-11 h-11 rounded-full overflow-hidden flex items-center justify-center text-white font-display font-bold text-[14.5px] shadow-sm ${
                              isRunning ? 'ring-2 ring-offset-2 ring-[#1E8E3E] pulse-running' : ''
                            }`}
                            style={{ backgroundColor: profile.color || '#1A73E8' }}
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
                          {isRunning && (
                            <span
                              title="Navegador aberto"
                              className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#1E8E3E] border-2 border-white"
                            />
                          )}
                        </div>

                        <div className="min-w-0">
                          <h3 className="font-display font-semibold text-[15px] leading-snug truncate">
                            {profile.name}
                          </h3>
                          {profile.accountEmail ? (
                            <p
                              className={`flex items-center gap-1.5 text-[12.5px] truncate mt-0.5 ${
                                dark ? 'text-[#9AA0A6]' : 'text-[#5F6368]'
                              }`}
                            >
                              <Mail className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{profile.accountEmail}</span>
                            </p>
                          ) : (
                            <p className={`text-[12px] mt-0.5 ${dark ? 'text-[#8E918F]' : 'text-[#747775]'}`}>
                              Perfil Chrome isolado
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Context Menu Trigger */}
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onTogglePin(profile);
                          }}
                          title={profile.pinned ? 'Remover dos favoritos' : 'Fixar nos favoritos'}
                          className={`p-1.5 rounded-full cursor-pointer transition-colors ${
                            dark ? 'hover:bg-[#282A2C]' : 'hover:bg-[#F0F4F9]'
                          }`}
                        >
                          <Star
                            className={`w-4 h-4 ${
                              profile.pinned
                                ? 'fill-amber-400 text-amber-500'
                                : 'opacity-35 hover:opacity-80'
                            }`}
                          />
                        </button>
                        {!isStarterRole && (
                          <div className="relative">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuId(openMenuId === profile.id ? null : profile.id);
                              }}
                              className={`p-1.5 rounded-full cursor-pointer transition-colors ${
                                dark ? 'hover:bg-[#282A2C]' : 'hover:bg-[#F0F4F9]'
                              }`}
                            >
                              <MoreVertical className="w-4 h-4 opacity-70" />
                            </button>

                        {openMenuId === profile.id && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className={`absolute right-0 mt-1 w-56 rounded-2xl shadow-xl border py-1.5 z-30 ${
                              dark
                                ? 'bg-[#282A2C] border-[#3C4043] text-[#E3E3E3]'
                                : 'bg-white border-[#E1E5EB] text-[#1F1F1F]'
                            }`}
                          >
                            <button
                              onClick={() => {
                                setOpenMenuId(null);
                                onEditProfile(profile);
                              }}
                              className="w-full px-3.5 py-2 text-left text-[13px] flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                            >
                              <Pencil className="w-4 h-4 opacity-70" />
                              Editar Perfil
                            </button>
                            <button
                              onClick={() => {
                                setOpenMenuId(null);
                                onOpenVault(profile);
                              }}
                              className="w-full px-3.5 py-2 text-left text-[13px] flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                            >
                              <KeyRound className="w-4 h-4 opacity-70" />
                              Cofre de Contas & 2FA
                            </button>
                            <button
                              onClick={() => {
                                setOpenMenuId(null);
                                onCheckFingerprint(profile);
                              }}
                              className="w-full px-3.5 py-2 text-left text-[13px] flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                            >
                              <ShieldCheck className="w-4 h-4 text-[#1E8E3E]" />
                              Checar Fingerprint (1 clique)
                            </button>
                            <button
                              onClick={() => {
                                setOpenMenuId(null);
                                onViewTimeline(profile);
                              }}
                              className="w-full px-3.5 py-2 text-left text-[13px] flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                            >
                              <History className="w-4 h-4 opacity-70" />
                              Histórico do Perfil
                            </button>
                            <button
                              onClick={() => {
                                setOpenMenuId(null);
                                onTransferProfile(profile);
                              }}
                              className="w-full px-3.5 py-2 text-left text-[13px] flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                            >
                              <ArrowRightLeft className="w-4 h-4 opacity-70" />
                              Transferir Perfil
                            </button>
                            <button
                              onClick={() => {
                                setOpenMenuId(null);
                                onBackupProfile(profile, false);
                              }}
                              className="w-full px-3.5 py-2 text-left text-[13px] flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                            >
                              <Archive className="w-4 h-4 opacity-70" />
                              Backup Rápido no Cofre
                            </button>
                            <button
                              onClick={() => {
                                setOpenMenuId(null);
                                onBackupProfile(profile, true);
                              }}
                              className="w-full px-3.5 py-2 text-left text-[13px] flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                            >
                              <Download className="w-4 h-4 opacity-70" />
                              Exportar Arquivo (.zip/.enc)
                            </button>
                            <button
                              onClick={() => {
                                setOpenMenuId(null);
                                onPullCloudSession(profile);
                              }}
                              className="w-full px-3.5 py-2 text-left text-[13px] flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                            >
                              <CloudDownload className="w-4 h-4 opacity-70" />
                              Baixar Sessão da Nuvem
                            </button>
                            <button
                              onClick={() => {
                                setOpenMenuId(null);
                                onExportCookies(profile);
                              }}
                              className="w-full px-3.5 py-2 text-left text-[13px] flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                            >
                              <Cookie className="w-4 h-4 opacity-70" />
                              Exportar Cookies (JSON)
                            </button>
                            <button
                              onClick={() => {
                                setOpenMenuId(null);
                                onImportCookies(profile);
                              }}
                              className="w-full px-3.5 py-2 text-left text-[13px] flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                            >
                              <Upload className="w-4 h-4 opacity-70" />
                              Importar Cookies (JSON/TXT)
                            </button>
                            <button
                              onClick={() => {
                                setOpenMenuId(null);
                                onClearCache(profile);
                              }}
                              className="w-full px-3.5 py-2 text-left text-[13px] flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                            >
                              <Eraser className="w-4 h-4 opacity-70" />
                              Limpar Cache (manter logins)
                            </button>
                            <button
                              onClick={() => {
                                setOpenMenuId(null);
                                onDuplicateProfile(profile);
                              }}
                              className="w-full px-3.5 py-2 text-left text-[13px] flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                            >
                              <Copy className="w-4 h-4 opacity-70" />
                              Duplicar Perfil
                            </button>
                            <button
                              onClick={() => {
                                setOpenMenuId(null);
                                onOpenFolder(profile);
                              }}
                              className="w-full px-3.5 py-2 text-left text-[13px] flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                            >
                              <FolderOpen className="w-4 h-4 opacity-70" />
                              Abrir Pasta do Perfil
                            </button>
                            <div className="my-1 border-t border-current/10" />
                            <button
                              onClick={() => {
                                setOpenMenuId(null);
                                onDeleteProfile(profile);
                              }}
                              className="w-full px-3.5 py-2 text-left text-[13px] flex items-center gap-2.5 text-[#D93025] hover:bg-[#D93025]/10 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                              Excluir Perfil
                            </button>
                          </div>
                        )}
                        </div>
                        )}
                      </div>
                    </div>

                    {/* Metadata Pills */}
                    <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                      {(() => {
                        const st = getAccountStatusMeta(profile.accountStatus);
                        return (
                          <span
                            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${st.badgeClass}`}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: st.dotColor }}
                            />
                            {st.label}
                          </span>
                        );
                      })()}

                      {profile.activeLockEmail && !isRunning && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#FEF7E0] text-[#B06000]">
                          <Lock className="w-3 h-3" />
                          Em uso: {profile.activeLockEmail}
                          {profile.activeLockMachine ? ` (${profile.activeLockMachine})` : ''}
                        </span>
                      )}

                      {project && (
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11.5px] font-medium px-2.5 py-1 rounded-full ${
                            dark ? 'bg-[#282A2C] text-[#E3E3E3]' : 'bg-[#F0F4F9] text-[#444746]'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: project.color }}
                          />
                          {project.name}
                        </span>
                      )}

                      {proxyLabel && (
                        <span className="inline-flex items-center gap-1 text-[11.5px] font-mono px-2.5 py-1 rounded-full bg-[#E8F0FE] text-[#0B57D0] dark:bg-[#004A77]/60 dark:text-[#A8C7FA]">
                          <Globe className="w-3 h-3" />
                          {proxyLabel}
                        </span>
                      )}

                      {(profile.tags || []).slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className={`text-[11px] px-2.5 py-0.5 rounded-full border ${
                            dark
                              ? 'border-[#3C4043] text-[#9AA0A6]'
                              : 'border-[#E1E5EB] text-[#5F6368]'
                          }`}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    {profile.notes && (
                      <p
                        className={`mt-3 text-[12.5px] line-clamp-2 leading-relaxed ${
                          dark ? 'text-[#9AA0A6]' : 'text-[#5F6368]'
                        }`}
                      >
                        {profile.notes}
                      </p>
                    )}
                  </div>

                  {/* Footer: Stats + Vault + Launch CTA */}
                  <div className="mt-5 pt-3.5 border-t border-current/10 flex items-center justify-between gap-2">
                    <div
                      className={`flex items-center gap-3 text-[11.5px] ${
                        dark ? 'text-[#8E918F]' : 'text-[#5F6368]'
                      }`}
                    >
                      <span className="flex items-center gap-1" title="Último acesso">
                        <Clock className="w-3.5 h-3.5" />
                        {formatRelativeDate(profile.lastLaunchedAt)}
                      </span>
                      <span className="flex items-center gap-1" title="Espaço em disco">
                        <HardDrive className="w-3.5 h-3.5" />
                        {formatBytes(profile.diskSizeBytes)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => onOpenVault(profile)}
                        title={`Cofre de Contas & 2FA (${credCount})`}
                        className={`relative p-2 rounded-full cursor-pointer transition-colors ${
                          credCount > 0
                            ? 'text-[#0B57D0] dark:text-[#A8C7FA] hover:bg-[#E8F0FE] dark:hover:bg-[#282A2C]'
                            : dark
                              ? 'hover:bg-[#282A2C] text-[#9AA0A6]'
                              : 'hover:bg-[#F0F4F9] text-[#5F6368]'
                        }`}
                      >
                        <KeyRound className="w-4 h-4" />
                        {credCount > 0 && (
                          <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-[#1E8E3E]" />
                        )}
                      </button>

                      <button
                        onClick={() => onBackupProfile(profile, false)}
                        title="Fazer backup rápido"
                        className={`p-2 rounded-full cursor-pointer transition-colors ${
                          dark
                            ? 'hover:bg-[#282A2C] text-[#9AA0A6]'
                            : 'hover:bg-[#F0F4F9] text-[#5F6368]'
                        }`}
                      >
                        <Archive className="w-4 h-4" />
                      </button>

                      {isRunning ? (
                        <button
                          onClick={() => onStopProfile(profile)}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-full text-[12.5px] font-semibold bg-[#FCE8E6] text-[#C5221F] hover:bg-[#FAD2CF] transition-colors cursor-pointer"
                        >
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>Parar</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => onLaunchProfile(profile)}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-full text-[12.5px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] transition-colors cursor-pointer shadow-sm"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Abrir</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Table View */
          <div
            className={`rounded-[24px] border overflow-hidden ${
              dark ? 'bg-[#1E1F20] border-[#2E3032]' : 'bg-white border-[#E1E5EB]'
            }`}
          >
            <table className="w-full text-left border-collapse">
              <thead>
                <tr
                  className={`text-[12px] font-semibold border-b ${
                    dark
                      ? 'bg-[#282A2C]/60 border-[#2E3032] text-[#9AA0A6]'
                      : 'bg-[#F8FAFD] border-[#E1E5EB] text-[#5F6368]'
                  }`}
                >
                  <th className="py-3 px-4 w-8">
                    <input
                      type="checkbox"
                      checked={selectedIds.size > 0 && selectedIds.size === filtered.length}
                      onChange={toggleSelectAll}
                      className="w-4 h-4 accent-[#0B57D0] cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-3">Perfil / Conta</th>
                  <th className="py-3 px-4">Projeto</th>
                  <th className="py-3 px-4">Proxy & Ambiente</th>
                  <th className="py-3 px-4">Último Uso</th>
                  <th className="py-3 px-4">Tamanho</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-current/10 text-[13px]">
                {filtered.map((profile) => {
                  const isRunning = runningSet.has(profile.id);
                  const isSelected = selectedIds.has(profile.id);
                  const project = projectMap.get(profile.projectId);
                  const proxyLabel = getProxyLabel(profile);

                  return (
                    <tr
                      key={profile.id}
                      className={`${dark ? 'hover:bg-[#282A2C]/50' : 'hover:bg-[#F8FAFD]'} ${
                        isSelected ? 'bg-[#D3E3FD]/20' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(profile.id)}
                          className="w-4 h-4 accent-[#0B57D0] cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-full overflow-hidden flex items-center justify-center text-white text-[12px] font-bold shrink-0 ${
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
                            <div className="font-semibold flex items-center gap-2 flex-wrap">
                              <button
                                onClick={() => onTogglePin(profile)}
                                title={profile.pinned ? 'Remover dos favoritos' : 'Fixar nos favoritos'}
                                className="cursor-pointer shrink-0"
                              >
                                <Star
                                  className={`w-3.5 h-3.5 ${
                                    profile.pinned
                                      ? 'fill-amber-400 text-amber-500'
                                      : 'opacity-25 hover:opacity-75'
                                  }`}
                                />
                              </button>
                              <span>{profile.name}</span>
                              {(() => {
                                const st = getAccountStatusMeta(profile.accountStatus);
                                return (
                                  <span
                                    className={`inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${st.badgeClass}`}
                                  >
                                    <span
                                      className="w-1.5 h-1.5 rounded-full"
                                      style={{ backgroundColor: st.dotColor }}
                                    />
                                    {st.label}
                                  </span>
                                );
                              })()}
                              {isRunning && (
                                <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#1E8E3E]/15 text-[#1E8E3E]">
                                  Aberto{runningMap.get(profile.id)?.memoryMb ? ` • ${runningMap.get(profile.id)?.memoryMb} MB` : ''}
                                </span>
                              )}
                            </div>
                            <div className="text-[12px] opacity-65 truncate">
                              {profile.accountEmail || 'Sem e-mail cadastrado'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {project && (
                          <span className="inline-flex items-center gap-1.5 text-[12px]">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: project.color }}
                            />
                            {project.name}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-[12px] font-mono">
                          {proxyLabel || <span className="opacity-50 font-sans">Conexão Direta</span>}
                        </div>
                        <div className="text-[11px] opacity-60">
                          {profile.language} • {profile.timezone}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[12.5px] opacity-75">
                        {formatRelativeDate(profile.lastLaunchedAt)}
                      </td>
                      <td className="py-3 px-4 text-[12.5px] opacity-75">
                        {formatBytes(profile.diskSizeBytes)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          {isRunning ? (
                            <button
                              onClick={() => onStopProfile(profile)}
                              className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-[#FCE8E6] text-[#C5221F] hover:bg-[#FAD2CF] cursor-pointer"
                            >
                              Parar
                            </button>
                          ) : (
                            <button
                              onClick={() => onLaunchProfile(profile)}
                              className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer"
                            >
                              Abrir
                            </button>
                          )}
                          <button
                            onClick={() => onOpenVault(profile)}
                            title="Cofre & 2FA"
                            className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                          >
                            <KeyRound className="w-4 h-4 opacity-70" />
                          </button>
                          <button
                            onClick={() => onClearCache(profile)}
                            title="Limpar Cache"
                            className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                          >
                            <Eraser className="w-4 h-4 opacity-70" />
                          </button>
                          <button
                            onClick={() => onBackupProfile(profile, false)}
                            title="Fazer Backup"
                            className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                          >
                            <Archive className="w-4 h-4 opacity-70" />
                          </button>
                          <button
                            onClick={() => onEditProfile(profile)}
                            title="Editar"
                            className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4 opacity-70" />
                          </button>
                          <button
                            onClick={() => onDeleteProfile(profile)}
                            title="Excluir"
                            className="p-1.5 rounded-full text-[#D93025] hover:bg-[#D93025]/10 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Floating Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-40">
          <div
            className={`flex items-center gap-2 px-4 py-2.5 rounded-full shadow-2xl border ${
              dark
                ? 'bg-[#282A2C] border-[#444746] text-[#E3E3E3]'
                : 'bg-[#1F1F1F] border-black/15 text-white'
            }`}
          >
            <span className="text-[13px] font-semibold px-2">
              {selectedIds.size} selecionado{selectedIds.size > 1 ? 's' : ''}
            </span>
            <div className="w-px h-5 bg-white/20" />
            <button
              onClick={() => runBulk('launch')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium hover:bg-white/15 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current text-[#81C995]" />
              Abrir
            </button>
            <button
              onClick={() => runBulk('stop')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium hover:bg-white/15 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current text-[#F28B82]" />
              Parar
            </button>
            <button
              onClick={() => setBulkEditOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium hover:bg-white/15 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-[#C2E7FF]" />
              Editar
            </button>
            <button
              onClick={() => runBulk('backup')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium hover:bg-white/15 cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5 text-[#A8C7FA]" />
              Backup
            </button>
            <button
              onClick={() => runBulk('clear_cache')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium hover:bg-white/15 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5 text-[#FDD663]" />
              Limpar Cache
            </button>
            <button
              onClick={() => runBulk('delete')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium text-[#F28B82] hover:bg-[#D93025]/25 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Excluir
            </button>
            <button
              onClick={() => setSelectedIds(new Set())}
              className="p-1.5 rounded-full hover:bg-white/15 cursor-pointer ml-1"
              title="Limpar seleção"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
      <BulkEditModal
        dark={dark}
        open={bulkEditOpen}
        count={selectedIds.size}
        projects={projects}
        proxies={proxies}
        onClose={() => setBulkEditOpen(false)}
        onApply={async (patch) => {
          await onBulkEdit(Array.from(selectedIds), patch);
          setSelectedIds(new Set());
        }}
      />
    </div>
  );
};
