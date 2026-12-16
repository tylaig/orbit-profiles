import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Chrome,
  RefreshCw,
  Download,
  Loader2,
  CheckCircle2,
  Mail,
  HardDrive,
  Search,
  Sparkles,
  Building2,
  User,
  CheckSquare,
  Square,
  KeyRound,
  Bookmark,
  Puzzle,
  History,
  Image,
} from 'lucide-react';
import {
  ChromeAccountType,
  ChromeImportOptions,
  DetectedChromeProfile,
  Project,
} from '../types/orbit';
import { getOrbitAPI } from '../lib/api';
import { formatBytes, getInitials } from '../lib/format';

interface ImportChromeModalProps {
  dark: boolean;
  open: boolean;
  projects: Project[];
  defaultProjectId: string;
  onClose: () => void;
  onImported: (count: number) => Promise<void>;
}

const INITIAL_OPTIONS: ChromeImportOptions = {
  sessionsAndLogins: true,
  bookmarks: true,
  extensions: true,
  historyAndTabs: true,
  mediaAndCaches: false,
};

export const ImportChromeModal: React.FC<ImportChromeModalProps> = ({
  dark,
  open,
  projects,
  defaultProjectId,
  onClose,
  onImported,
}) => {
  const api = getOrbitAPI();
  const [scanning, setScanning] = useState(false);
  const [importing, setImporting] = useState(false);
  const [detected, setDetected] = useState<DetectedChromeProfile[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [targetProjectId, setTargetProjectId] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'pro' | 'workspace' | 'personal'>('all');
  const [importOpts, setImportOpts] = useState<ChromeImportOptions>(INITIAL_OPTIONS);

  const runScan = async () => {
    setScanning(true);
    try {
      const list = await api.scanChromeProfiles();
      setDetected(list);
      setSelectedIds(new Set());
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    if (open) {
      setTargetProjectId(defaultProjectId || projects[0]?.id || '');
      setSearch('');
      setTypeFilter('all');
      setImportOpts(INITIAL_OPTIONS);
      runScan();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return detected.filter((item) => {
      if (
        typeFilter === 'pro' &&
        item.accountType !== 'google_ai_pro' &&
        item.accountType !== 'google_ai_ultra' &&
        item.accountType !== 'google_ai_plus'
      ) {
        return false;
      }
      if (typeFilter === 'workspace' && item.accountType !== 'workspace') return false;
      if (typeFilter === 'personal' && item.accountType !== 'personal' && item.accountType !== 'local') {
        return false;
      }
      if (!q) return true;
      return (
        item.displayName.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.accountTypeLabel.toLowerCase().includes(q) ||
        item.profileDirName.toLowerCase().includes(q) ||
        item.browserName.toLowerCase().includes(q)
      );
    });
  }, [detected, search, typeFilter]);

  const changeAccountType = (id: string, nextType: ChromeAccountType) => {
    const labelMap: Record<ChromeAccountType, string> = {
      google_ai_ultra: 'Google AI Ultra',
      google_ai_pro: 'Google AI Pro',
      google_ai_plus: 'Google AI Plus',
      workspace: 'Google Workspace',
      personal: 'Google Pessoal',
      local: 'Perfil Local',
    };
    setDetected((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              accountType: nextType,
              accountTypeLabel:
                nextType === 'workspace' && item.hostedDomain
                  ? `Workspace (${item.hostedDomain})`
                  : labelMap[nextType],
            }
          : item
      )
    );
  };

  if (!open) return null;

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const item of filtered) next.add(item.id);
      return next;
    });
  };

  const deselectAll = () => {
    setSelectedIds(new Set());
  };

  const toggleOpt = (key: keyof ChromeImportOptions) => {
    setImportOpts((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const anyOptionSelected = Object.values(importOpts).some(Boolean);

  const handleImport = async () => {
    const chosen = detected.filter((d) => selectedIds.has(d.id));
    if (chosen.length === 0 || !targetProjectId || !anyOptionSelected) return;
    setImporting(true);
    try {
      const res = await api.importChromeProfiles(chosen, targetProjectId, importOpts);
      if (res.ok) {
        await onImported(res.importedCount);
        onClose();
      }
    } finally {
      setImporting(false);
    }
  };

  const renderAccountBadge = (type: ChromeAccountType, label: string) => {
    if (type === 'google_ai_ultra') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
          <Sparkles className="w-3 h-3" />
          {label}
        </span>
      );
    }
    if (type === 'google_ai_pro') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
          <Sparkles className="w-3 h-3" />
          {label}
        </span>
      );
    }
    if (type === 'google_ai_plus') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
          <Sparkles className="w-3 h-3" />
          {label}
        </span>
      );
    }
    if (type === 'workspace') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#E8F0FE] text-[#0B57D0] dark:bg-[#004A77] dark:text-[#C2E7FF]">
          <Building2 className="w-3 h-3" />
          {label}
        </span>
      );
    }
    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full ${
          dark ? 'bg-white/10 text-[#C4C7C5]' : 'bg-black/5 text-[#5F6368]'
        }`}
      >
        <User className="w-3 h-3" />
        {label}
      </span>
    );
  };

  const chipClass = (active: boolean) =>
    `px-3 py-1 rounded-full text-[12px] font-medium transition-colors cursor-pointer border ${
      active
        ? dark
          ? 'bg-[#004A77] border-[#004A77] text-[#C2E7FF]'
          : 'bg-[#D3E3FD] border-[#D3E3FD] text-[#041E49]'
        : dark
          ? 'border-[#3C4043] text-[#C4C7C5] hover:bg-[#282A2C]'
          : 'border-[#D2D6DC] text-[#444746] hover:bg-[#F0F4F9]'
    }`;

  const optPillClass = (checked: boolean) =>
    `flex items-center gap-2 px-3 py-2 rounded-xl text-[12px] font-medium border cursor-pointer transition-colors select-none ${
      checked
        ? dark
          ? 'bg-[#004A77]/45 border-[#A8C7FA] text-[#C2E7FF]'
          : 'bg-[#E8F0FE] border-[#0B57D0] text-[#041E49]'
        : dark
          ? 'bg-[#282A2C]/40 border-[#3C4043] text-[#9AA0A6]'
          : 'bg-[#F8FAFD] border-[#E1E5EB] text-[#5F6368]'
    }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4">
      <div
        className={`w-full max-w-[780px] max-h-[92vh] flex flex-col rounded-[28px] shadow-2xl border overflow-hidden ${
          dark
            ? 'bg-[#1E1F20] border-[#3C4043] text-[#E3E3E3]'
            : 'bg-white border-[#E1E5EB] text-[#1F1F1F]'
        }`}
      >
        {/* Header */}
        <div className="px-6 pt-5 pb-4 flex items-center justify-between border-b border-current/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#E8F0FE] text-[#0B57D0] flex items-center justify-center">
              <Chrome className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-[18px]">
                Importar Perfis do Chrome Existentes
              </h2>
              <p className={`text-[12.5px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
                {detected.length} perfil(is) detectado(s) • Escolha quais contas e quais dados importar
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search, Account Type Filter & Select/Deselect Controls */}
        <div className="px-6 py-3.5 space-y-3 border-b border-current/10">
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className={`flex items-center gap-2 flex-1 min-w-[220px] px-3.5 py-2 rounded-full ${
                dark ? 'bg-[#282A2C]' : 'bg-[#EEF3FC]'
              }`}
            >
              <Search className="w-4 h-4 opacity-60 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Pesquisar por nome, e-mail, domínio ou tipo de conta..."
                className="w-full bg-transparent outline-none text-[13px]"
              />
              {search && (
                <button onClick={() => setSearch('')} className="opacity-60 hover:opacity-100 cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[12px] font-medium opacity-70">Projeto:</span>
              <select
                value={targetProjectId}
                onChange={(e) => setTargetProjectId(e.target.value)}
                className={`px-3 py-1.5 rounded-full text-[12.5px] border outline-none ${
                  dark
                    ? 'bg-[#282A2C] border-[#3C4043] text-[#E3E3E3]'
                    : 'bg-[#F8FAFD] border-[#D2D6DC] text-[#1F1F1F]'
                }`}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button onClick={() => setTypeFilter('all')} className={chipClass(typeFilter === 'all')}>
                Todos ({detected.length})
              </button>
              <button onClick={() => setTypeFilter('pro')} className={chipClass(typeFilter === 'pro')}>
                Google AI Pro / Plus / Ultra
              </button>
              <button onClick={() => setTypeFilter('workspace')} className={chipClass(typeFilter === 'workspace')}>
                Workspace / Corporativa
              </button>
              <button onClick={() => setTypeFilter('personal')} className={chipClass(typeFilter === 'personal')}>
                Pessoal / Local
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={selectAllVisible}
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#0B57D0] dark:text-[#A8C7FA] hover:underline cursor-pointer"
              >
                <CheckSquare className="w-3.5 h-3.5" />
                Marcar visíveis ({filtered.length})
              </button>
              <span className="opacity-30">•</span>
              <button
                type="button"
                onClick={deselectAll}
                className="inline-flex items-center gap-1 text-[12px] font-medium opacity-75 hover:opacity-100 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                Desmarcar tudo
              </button>
              <span className="opacity-30">•</span>
              <button
                type="button"
                onClick={runScan}
                disabled={scanning}
                title="Reescanear perfis do PC"
                className="inline-flex items-center gap-1 text-[12px] font-medium opacity-75 hover:opacity-100 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </div>

        {/* Detected Profiles List */}
        <div className="flex-1 overflow-y-auto px-6 py-3.5 space-y-2">
          {scanning ? (
            <div className="py-12 text-center space-y-2">
              <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#0B57D0]" />
              <p className="text-[13px] opacity-70">Procurando perfis do Google Chrome / Brave / Edge...</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <Chrome className="w-9 h-9 mx-auto opacity-30" />
              <p className="font-medium text-[14px]">Nenhum perfil corresponde à busca</p>
              <p className="text-[12px] opacity-65">Tente limpar o filtro ou pesquisar por outro nome ou e-mail.</p>
            </div>
          ) : (
            filtered.map((item) => {
              const checked = selectedIds.has(item.id);
              return (
                <label
                  key={item.id}
                  className={`flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer transition-colors ${
                    checked
                      ? dark
                        ? 'bg-[#004A77]/30 border-[#A8C7FA]'
                        : 'bg-[#E8F0FE]/70 border-[#0B57D0]'
                      : dark
                        ? 'bg-[#282A2C]/50 border-[#3C4043] hover:border-[#5F6368]'
                        : 'bg-[#F8FAFD] border-[#E1E5EB] hover:border-[#C2D7FC]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(item.id)}
                      className="w-4 h-4 accent-[#0B57D0] shrink-0"
                    />
                    <div
                      className="w-9 h-9 rounded-full text-white font-display font-bold text-[12.5px] flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor:
                          item.accountType === 'google_ai_ultra'
                            ? '#F29900'
                            : item.accountType === 'google_ai_pro'
                              ? '#9334E6'
                              : item.accountType === 'google_ai_plus'
                                ? '#007B83'
                                : item.accountType === 'workspace'
                                  ? '#1A73E8'
                                  : '#1E8E3E',
                      }}
                    >
                      {getInitials(item.displayName)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-[13.5px] flex items-center gap-2 flex-wrap">
                        <span className="truncate">{item.displayName}</span>
                        {renderAccountBadge(item.accountType, item.accountTypeLabel)}
                      </div>
                      <div className="flex items-center gap-3 text-[12px] opacity-70 mt-0.5 flex-wrap">
                        {item.email && (
                          <span className="inline-flex items-center gap-1 truncate">
                            <Mail className="w-3 h-3 shrink-0" /> {item.email}
                          </span>
                        )}
                        <span className="opacity-75 font-mono text-[11px]">{item.profileDirName}</span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <HardDrive className="w-3 h-3" /> {formatBytes(item.diskSizeBytes)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div
                    className="flex items-center gap-2 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      value={item.accountType}
                      onChange={(e) =>
                        changeAccountType(item.id, e.target.value as ChromeAccountType)
                      }
                      title="Ajustar tipo/plano da conta"
                      className={`text-[11.5px] px-2.5 py-1 rounded-full border outline-none cursor-pointer ${
                        dark
                          ? 'bg-[#1E1F20] border-[#3C4043] text-[#E3E3E3]'
                          : 'bg-white border-[#D2D6DC] text-[#444746]'
                      }`}
                    >
                      <option value="google_ai_ultra">Google AI Ultra</option>
                      <option value="google_ai_pro">Google AI Pro</option>
                      <option value="google_ai_plus">Google AI Plus</option>
                      <option value="workspace">Workspace / Corp</option>
                      <option value="personal">Google Pessoal</option>
                      <option value="local">Perfil Local</option>
                    </select>
                    {checked && <CheckCircle2 className="w-4 h-4 text-[#0B57D0] shrink-0" />}
                  </div>
                </label>
              );
            })
          )}
        </div>

        {/* Granular "What to Import" Selector */}
        <div
          className={`px-6 py-3.5 border-t border-current/10 space-y-2 ${
            dark ? 'bg-[#171819]' : 'bg-[#F8FAFD]'
          }`}
        >
          <div className="text-[12px] font-semibold opacity-75">
            O que importar dos perfis selecionados:
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <label className={optPillClass(importOpts.sessionsAndLogins)}>
              <input
                type="checkbox"
                checked={importOpts.sessionsAndLogins}
                onChange={() => toggleOpt('sessionsAndLogins')}
                className="w-3.5 h-3.5 accent-[#0B57D0]"
              />
              <KeyRound className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Logins & Cookies</span>
            </label>

            <label className={optPillClass(importOpts.bookmarks)}>
              <input
                type="checkbox"
                checked={importOpts.bookmarks}
                onChange={() => toggleOpt('bookmarks')}
                className="w-3.5 h-3.5 accent-[#0B57D0]"
              />
              <Bookmark className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Favoritos</span>
            </label>

            <label className={optPillClass(importOpts.extensions)}>
              <input
                type="checkbox"
                checked={importOpts.extensions}
                onChange={() => toggleOpt('extensions')}
                className="w-3.5 h-3.5 accent-[#0B57D0]"
              />
              <Puzzle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Extensões</span>
            </label>

            <label className={optPillClass(importOpts.historyAndTabs)}>
              <input
                type="checkbox"
                checked={importOpts.historyAndTabs}
                onChange={() => toggleOpt('historyAndTabs')}
                className="w-3.5 h-3.5 accent-[#0B57D0]"
              />
              <History className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Histórico</span>
            </label>

            <label
              className={optPillClass(importOpts.mediaAndCaches)}
              title="Inclui Media Cache, Cache, GPUCache, Service Workers e File System (deixa a importação maior)"
            >
              <input
                type="checkbox"
                checked={importOpts.mediaAndCaches}
                onChange={() => toggleOpt('mediaAndCaches')}
                className="w-3.5 h-3.5 accent-[#0B57D0]"
              />
              <Image className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Mídias & Cache</span>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-current/10 flex items-center justify-between gap-3">
          <p className="text-[11.5px] opacity-65">
            Feche o Chrome antes de importar para copiar os cookies mais recentes sem bloqueio.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-full text-[13px] font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              onClick={handleImport}
              disabled={importing || selectedIds.size === 0 || !targetProjectId || !anyOptionSelected}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-[13px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] disabled:opacity-50 cursor-pointer"
            >
              {importing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                {importing ? 'Importando...' : `Importar ${selectedIds.size} Perfil(is)`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
