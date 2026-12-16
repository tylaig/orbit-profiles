import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Play,
  Square,
  FolderKanban,
  Plus,
  Moon,
  Sun,
  CloudUpload,
  Globe,
  Settings,
  LayoutDashboard,
} from 'lucide-react';
import { BrowserProfile, Project, RunningProfileInfo } from '../types/orbit';
import { NavSection } from './Sidebar';

interface CommandPaletteProps {
  dark: boolean;
  open: boolean;
  projects: Project[];
  profiles: BrowserProfile[];
  running: RunningProfileInfo[];
  onClose: () => void;
  onLaunchProfile: (profile: BrowserProfile) => void;
  onStopProfile: (profile: BrowserProfile) => void;
  onNavigate: (section: NavSection, projectId?: string | null) => void;
  onNewProfile: () => void;
  onNewProject: () => void;
  onToggleTheme: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  dark,
  open,
  projects,
  profiles,
  running,
  onClose,
  onLaunchProfile,
  onStopProfile,
  onNavigate,
  onNewProfile,
  onNewProject,
  onToggleTheme,
}) => {
  const [query, setQuery] = useState('');
  const runningSet = useMemo(() => new Set(running.map((r) => r.profileId)), [running]);

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const q = query.trim().toLowerCase();

  const matchedProfiles = profiles
    .filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.accountEmail || '').toLowerCase().includes(q) ||
        (p.tags || []).some((t) => t.toLowerCase().includes(q))
    )
    .slice(0, 6);

  const matchedProjects = projects
    .filter((p) => !q || p.name.toLowerCase().includes(q))
    .slice(0, 4);

  const quickActions = [
    {
      id: 'new-profile',
      label: 'Criar Novo Perfil de Navegador',
      icon: Plus,
      run: () => onNewProfile(),
    },
    {
      id: 'new-project',
      label: 'Criar Novo Projeto',
      icon: FolderKanban,
      run: () => onNewProject(),
    },
    {
      id: 'nav-dashboard',
      label: 'Ir para Visão Geral (Dashboard)',
      icon: LayoutDashboard,
      run: () => onNavigate('dashboard', null),
    },
    {
      id: 'nav-backups',
      label: 'Ir para Backups & Nuvem',
      icon: CloudUpload,
      run: () => onNavigate('backups', null),
    },
    {
      id: 'nav-proxies',
      label: 'Ir para Pool de Proxies',
      icon: Globe,
      run: () => onNavigate('proxies', null),
    },
    {
      id: 'nav-settings',
      label: 'Abrir Configurações',
      icon: Settings,
      run: () => onNavigate('settings', null),
    },
    {
      id: 'toggle-theme',
      label: dark ? 'Alternar para Tema Claro' : 'Alternar para Tema Escuro',
      icon: dark ? Sun : Moon,
      run: () => onToggleTheme(),
    },
  ].filter((a) => !q || a.label.toLowerCase().includes(q));

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-black/45 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[580px] rounded-[28px] shadow-2xl border overflow-hidden ${
          dark
            ? 'bg-[#1E1F20] border-[#3C4043] text-[#E3E3E3]'
            : 'bg-white border-[#E1E5EB] text-[#1F1F1F]'
        }`}
      >
        <div className="flex items-center gap-3 px-5 py-4 border-b border-current/10">
          <Search className="w-5 h-5 opacity-60 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar perfil para abrir, projeto ou comando..."
            className="w-full bg-transparent outline-none text-[15px]"
          />
          <kbd
            className={`text-[11px] font-mono px-2 py-0.5 rounded-md ${
              dark ? 'bg-[#282A2C] text-[#9AA0A6]' : 'bg-[#F0F4F9] text-[#5F6368]'
            }`}
          >
            ESC
          </kbd>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-2.5 space-y-3">
          {matchedProfiles.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider opacity-55">
                Perfis de Navegador
              </div>
              {matchedProfiles.map((p) => {
                const isRunning = runningSet.has(p.id);
                return (
                  <button
                    key={p.id}
                    onClick={() => {
                      if (isRunning) onStopProfile(p);
                      else onLaunchProfile(p);
                      onClose();
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl text-left transition-colors cursor-pointer ${
                      dark ? 'hover:bg-[#282A2C]' : 'hover:bg-[#F0F4F9]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: p.color }}
                      />
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-medium truncate">{p.name}</div>
                        {p.accountEmail && (
                          <div className="text-[11.5px] opacity-60 truncate">{p.accountEmail}</div>
                        )}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-3 py-1 rounded-full ${
                        isRunning
                          ? 'bg-[#FCE8E6] text-[#C5221F]'
                          : 'bg-[#E8F0FE] text-[#0B57D0]'
                      }`}
                    >
                      {isRunning ? (
                        <>
                          <Square className="w-3 h-3 fill-current" /> Parar
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3 fill-current" /> Abrir
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {matchedProjects.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider opacity-55">
                Projetos
              </div>
              {matchedProjects.map((proj) => (
                <button
                  key={proj.id}
                  onClick={() => {
                    onNavigate('project', proj.id);
                    onClose();
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-2xl text-left text-[13.5px] cursor-pointer ${
                    dark ? 'hover:bg-[#282A2C]' : 'hover:bg-[#F0F4F9]'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: proj.color }}
                  />
                  <span>{proj.name}</span>
                </button>
              ))}
            </div>
          )}

          {quickActions.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider opacity-55">
                Comandos Rápidos
              </div>
              {quickActions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    onClick={() => {
                      act.run();
                      onClose();
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-2xl text-left text-[13.5px] cursor-pointer ${
                      dark ? 'hover:bg-[#282A2C]' : 'hover:bg-[#F0F4F9]'
                    }`}
                  >
                    <Icon className="w-4 h-4 opacity-70" />
                    <span>{act.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
