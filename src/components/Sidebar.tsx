import React from 'react';
import {
  Plus,
  LayoutDashboard,
  LayoutGrid,
  Activity,
  Globe,
  CloudUpload,
  Settings,
  FolderKanban,
  FolderPlus,
  Pencil,
  Trash2,
  Search,
  Lock,
  Cloud,
  Users,
  Bot,
} from 'lucide-react';
import { BrowserProfile, Project, RunningProfileInfo, SupabaseSettings } from '../types/orbit';
import { OrbitLogo } from './OrbitLogo';

export type NavSection =
  | 'dashboard'
  | 'all'
  | 'running'
  | 'project'
  | 'proxies'
  | 'backups'
  | 'automation'
  | 'team'
  | 'settings';

interface SidebarProps {
  dark: boolean;
  activeSection: NavSection;
  activeProjectId: string | null;
  projects: Project[];
  profiles: BrowserProfile[];
  running: RunningProfileInfo[];
  appLockEnabled?: boolean;
  supabase?: SupabaseSettings;
  onSelectSection: (section: NavSection, projectId?: string | null) => void;
  onNewProfile: () => void;
  onNewProject: () => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (project: Project) => void;
  onOpenCommandPalette: () => void;
  onLockNow: () => void;
  onOpenSupabase: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  dark,
  activeSection,
  activeProjectId,
  projects,
  profiles,
  running,
  appLockEnabled,
  supabase,
  onSelectSection,
  onNewProfile,
  onNewProject,
  onEditProject,
  onDeleteProject,
  onOpenCommandPalette,
  onLockNow,
  onOpenSupabase,
}) => {
  const navItemClass = (active: boolean) =>
    `w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-full text-[13.5px] font-medium transition-colors cursor-pointer ${
      active
        ? dark
          ? 'bg-[#004A77] text-[#C2E7FF]'
          : 'bg-[#D3E3FD] text-[#041E49]'
        : dark
          ? 'text-[#C4C7C5] hover:bg-[#282A2C]'
          : 'text-[#444746] hover:bg-[#E8EDF5]'
    }`;

  return (
    <aside
      className={`w-[268px] shrink-0 h-screen flex flex-col border-r select-none ${
        dark
          ? 'bg-[#1B1C1D] border-[#2E3032] text-[#E3E3E3]'
          : 'bg-[#F0F4F9] border-[#E1E5EB] text-[#1F1F1F]'
      }`}
    >
      {/* Brand Header */}
      <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <OrbitLogo size={34} />
          <div className="min-w-0">
            <div className="font-display font-semibold text-[18px] leading-tight tracking-tight flex items-center gap-1.5">
              <span>Orbit</span>
              <span
                className={`text-[11px] font-medium px-1.5 py-0.5 rounded-md ${
                  dark ? 'bg-[#282A2C] text-[#A8C7FA]' : 'bg-[#D3E3FD] text-[#0B57D0]'
                }`}
              >
                v1.8
              </span>
            </div>
            <p className={`text-[11.5px] truncate ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
              Multilogin & Projetos
            </p>
          </div>
        </div>

        <button
          onClick={onOpenCommandPalette}
          title="Busca Rápida (Ctrl+K)"
          className={`p-2 rounded-full cursor-pointer transition-colors ${
            dark ? 'hover:bg-[#282A2C] text-[#C4C7C5]' : 'hover:bg-[#E1E7F0] text-[#444746]'
          }`}
        >
          <Search className="w-4 h-4" />
        </button>
      </div>

      {/* Google Drive style FAB */}
      <div className="px-4 py-2.5">
        <button
          onClick={onNewProfile}
          className={`w-full flex items-center justify-center gap-2.5 px-5 py-3 rounded-2xl text-[14px] font-semibold transition-all cursor-pointer shadow-sm hover:shadow-md active:scale-[0.99] ${
            dark
              ? 'bg-[#A8C7FA] text-[#062E6F] hover:bg-[#C2D7FC]'
              : 'bg-white text-[#1F1F1F] hover:bg-[#EDF2FA] border border-[#DCE1E8]'
          }`}
        >
          <Plus className={`w-5 h-5 ${dark ? 'text-[#062E6F]' : 'text-[#0B57D0]'}`} />
          <span>Novo Perfil</span>
        </button>
      </div>

      {/* Main Navigation */}
      <nav className="px-3 space-y-0.5">
        <button
          onClick={() => onSelectSection('dashboard', null)}
          className={navItemClass(activeSection === 'dashboard')}
        >
          <span className="flex items-center gap-3">
            <LayoutDashboard className="w-[18px] h-[18px]" />
            <span>Visão Geral</span>
          </span>
        </button>

        <button
          onClick={() => onSelectSection('all', null)}
          className={navItemClass(activeSection === 'all')}
        >
          <span className="flex items-center gap-3">
            <LayoutGrid className="w-[18px] h-[18px]" />
            <span>Todos os Perfis</span>
          </span>
          <span
            className={`text-[12px] px-2 py-0.5 rounded-full ${
              dark ? 'bg-[#282A2C] text-[#C4C7C5]' : 'bg-white/80 text-[#444746]'
            }`}
          >
            {profiles.length}
          </span>
        </button>

        <button
          onClick={() => onSelectSection('running', null)}
          className={navItemClass(activeSection === 'running')}
        >
          <span className="flex items-center gap-3">
            <Activity className="w-[18px] h-[18px]" />
            <span>Em Execução</span>
          </span>
          {running.length > 0 && (
            <span className="flex items-center gap-1.5 text-[11.5px] font-semibold px-2 py-0.5 rounded-full bg-[#1E8E3E]/15 text-[#1E8E3E]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1E8E3E] animate-pulse" />
              {running.length}
            </span>
          )}
        </button>

        <button
          onClick={() => onSelectSection('proxies', null)}
          className={navItemClass(activeSection === 'proxies')}
        >
          <span className="flex items-center gap-3">
            <Globe className="w-[18px] h-[18px]" />
            <span>Pool de Proxies</span>
          </span>
        </button>

        <button
          onClick={() => onSelectSection('backups', null)}
          className={navItemClass(activeSection === 'backups')}
        >
          <span className="flex items-center gap-3">
            <CloudUpload className="w-[18px] h-[18px]" />
            <span>Backups & Nuvem</span>
          </span>
        </button>

        <button
          onClick={() => onSelectSection('automation', null)}
          className={navItemClass(activeSection === 'automation')}
        >
          <span className="flex items-center gap-3">
            <Bot className="w-[18px] h-[18px]" />
            <span>Automação & API</span>
          </span>
        </button>

        <button
          onClick={() => onSelectSection('team', null)}
          className={navItemClass(activeSection === 'team')}
        >
          <span className="flex items-center gap-3">
            <Users className="w-[18px] h-[18px]" />
            <span>Equipe & Permissões</span>
          </span>
        </button>
      </nav>

      {/* Projects Divider & List */}
      <div className="mt-4 px-5 flex items-center justify-between">
        <span
          className={`text-[11.5px] font-semibold uppercase tracking-wider ${
            dark ? 'text-[#8E918F]' : 'text-[#5F6368]'
          }`}
        >
          Projetos ({projects.length})
        </span>
        <button
          onClick={onNewProject}
          title="Criar novo projeto"
          className={`p-1.5 rounded-full transition-colors cursor-pointer ${
            dark ? 'hover:bg-[#282A2C] text-[#A8C7FA]' : 'hover:bg-[#E1E7F0] text-[#0B57D0]'
          }`}
        >
          <FolderPlus className="w-4 h-4" />
        </button>
      </div>

      <div className="mt-1.5 px-3 flex-1 overflow-y-auto space-y-0.5">
        {projects.map((project) => {
          const count = profiles.filter((p) => p.projectId === project.id).length;
          const activeCount = profiles.filter(
            (p) => p.projectId === project.id && running.some((r) => r.profileId === p.id)
          ).length;
          const isSelected = activeSection === 'project' && activeProjectId === project.id;

          return (
            <div
              key={project.id}
              className={`group flex items-center justify-between rounded-full pr-1.5 transition-colors ${
                isSelected
                  ? dark
                    ? 'bg-[#004A77] text-[#C2E7FF]'
                    : 'bg-[#D3E3FD] text-[#041E49]'
                  : dark
                    ? 'text-[#C4C7C5] hover:bg-[#282A2C]'
                    : 'text-[#444746] hover:bg-[#E8EDF5]'
              }`}
            >
              <button
                onClick={() => onSelectSection('project', project.id)}
                className="flex-1 min-w-0 flex items-center gap-2.5 px-3.5 py-2 text-[13.5px] font-medium text-left cursor-pointer"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: project.color }}
                />
                <span className="truncate">{project.name}</span>
              </button>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditProject(project);
                  }}
                  title="Editar projeto"
                  className={`opacity-0 group-hover:opacity-100 p-1 rounded-full transition-opacity cursor-pointer ${
                    dark ? 'hover:bg-white/10' : 'hover:bg-black/10'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteProject(project);
                  }}
                  title="Excluir projeto"
                  className={`opacity-0 group-hover:opacity-100 p-1 rounded-full transition-opacity cursor-pointer text-[#D93025] ${
                    dark ? 'hover:bg-white/10' : 'hover:bg-black/10'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <span
                  className={`text-[11.5px] px-2 py-0.5 rounded-full font-medium ${
                    activeCount > 0
                      ? 'bg-[#1E8E3E]/15 text-[#1E8E3E]'
                      : dark
                        ? 'text-[#8E918F]'
                        : 'text-[#5F6368]'
                  }`}
                >
                  {count}
                </span>
              </div>
            </div>
          );
        })}

        {projects.length === 0 && (
          <div className="px-3 py-4 text-center">
            <FolderKanban className="w-7 h-7 mx-auto mb-1.5 opacity-40" />
            <p className="text-[12px] opacity-60">Nenhum projeto ainda</p>
          </div>
        )}
      </div>

      {/* Footer Cloud Account, Lock & Settings */}
      <div className={`p-3 border-t space-y-1 ${dark ? 'border-[#2E3032]' : 'border-[#E1E5EB]'}`}>
        <button
          onClick={onOpenSupabase}
          className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl text-[12.5px] font-medium transition-colors cursor-pointer border ${
            supabase?.userEmail
              ? dark
                ? 'bg-[#1E8E3E]/15 border-[#1E8E3E]/35 text-[#81C995]'
                : 'bg-[#E6F4EA] border-[#CEEAD6] text-[#137333]'
              : dark
                ? 'bg-[#282A2C] border-[#3C4043] text-[#C4C7C5] hover:border-[#A8C7FA]'
                : 'bg-white border-[#DCE1E8] text-[#444746] hover:border-[#0B57D0]'
          }`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Cloud className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {supabase?.userEmail ? supabase.userEmail : 'Entrar na Nuvem'}
            </span>
          </span>
          {supabase?.userEmail && (
            <span className="w-2 h-2 rounded-full bg-[#1E8E3E] shrink-0" />
          )}
        </button>

        {appLockEnabled && (
          <button onClick={onLockNow} className={navItemClass(false)}>
            <span className="flex items-center gap-3">
              <Lock className="w-[18px] h-[18px]" />
              <span>Bloquear App</span>
            </span>
          </button>
        )}
        <button
          onClick={() => onSelectSection('settings', null)}
          className={navItemClass(activeSection === 'settings')}
        >
          <span className="flex items-center gap-3">
            <Settings className="w-[18px] h-[18px]" />
            <span>Configurações</span>
          </span>
        </button>
      </div>
    </aside>
  );
};
