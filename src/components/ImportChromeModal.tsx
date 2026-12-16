import React, { useEffect, useState } from 'react';
import { X, Chrome, RefreshCw, Download, Loader2, CheckCircle2, Mail, HardDrive } from 'lucide-react';
import { DetectedChromeProfile, Project } from '../types/orbit';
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

  const runScan = async () => {
    setScanning(true);
    try {
      const list = await api.scanChromeProfiles();
      setDetected(list);
      setSelectedIds(new Set(list.map((i) => i.id)));
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    if (open) {
      setTargetProjectId(defaultProjectId || projects[0]?.id || '');
      runScan();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleImport = async () => {
    const chosen = detected.filter((d) => selectedIds.has(d.id));
    if (chosen.length === 0 || !targetProjectId) return;
    setImporting(true);
    try {
      const res = await api.importChromeProfiles(chosen, targetProjectId);
      if (res.ok) {
        await onImported(res.importedCount);
        onClose();
      }
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4">
      <div
        className={`w-full max-w-[620px] max-h-[88vh] flex flex-col rounded-[28px] shadow-2xl border overflow-hidden ${
          dark
            ? 'bg-[#1E1F20] border-[#3C4043] text-[#E3E3E3]'
            : 'bg-white border-[#E1E5EB] text-[#1F1F1F]'
        }`}
      >
        {/* Header */}
        <div className="px-6 pt-6 pb-4 flex items-center justify-between border-b border-current/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#E8F0FE] text-[#0B57D0] flex items-center justify-center">
              <Chrome className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-[18px]">
                Importar Perfis do Chrome Existentes
              </h2>
              <p className={`text-[12.5px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
                Detecta automaticamente perfis já instalados no seu PC (contas, favoritos e extensões)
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

        {/* Target Project & Rescan */}
        <div className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-current/10">
          <div className="flex items-center gap-2">
            <span className="text-[12.5px] font-medium opacity-75">Projeto de destino:</span>
            <select
              value={targetProjectId}
              onChange={(e) => setTargetProjectId(e.target.value)}
              className={`px-3 py-1.5 rounded-full text-[13px] border outline-none ${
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

          <button
            onClick={runScan}
            disabled={scanning}
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#0B57D0] dark:text-[#A8C7FA] hover:underline cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
            Reescanear PC
          </button>
        </div>

        {/* Detected List */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2.5">
          {scanning ? (
            <div className="py-12 text-center space-y-2">
              <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#0B57D0]" />
              <p className="text-[13px] opacity-70">Procurando perfis do Google Chrome / Brave / Edge...</p>
            </div>
          ) : detected.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Chrome className="w-10 h-10 mx-auto opacity-30" />
              <p className="font-medium text-[14.5px]">Nenhum perfil local encontrado</p>
              <p className="text-[12.5px] opacity-65 max-w-sm mx-auto">
                Certifique-se de que o Google Chrome já foi aberto pelo menos uma vez neste computador.
              </p>
            </div>
          ) : (
            detected.map((item) => {
              const checked = selectedIds.has(item.id);
              return (
                <label
                  key={item.id}
                  className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border cursor-pointer transition-colors ${
                    checked
                      ? dark
                        ? 'bg-[#004A77]/30 border-[#A8C7FA]'
                        : 'bg-[#E8F0FE]/70 border-[#0B57D0]'
                      : dark
                        ? 'bg-[#282A2C]/50 border-[#3C4043]'
                        : 'bg-[#F8FAFD] border-[#E1E5EB]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(item.id)}
                      className="w-4 h-4 accent-[#0B57D0]"
                    />
                    <div className="w-10 h-10 rounded-full bg-[#1A73E8] text-white font-display font-bold text-[13px] flex items-center justify-center shrink-0">
                      {getInitials(item.displayName)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-[13.5px] flex items-center gap-2">
                        <span className="truncate">{item.displayName}</span>
                        <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10">
                          {item.browserName} • {item.profileDirName}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[12px] opacity-70 mt-0.5">
                        {item.email && (
                          <span className="inline-flex items-center gap-1 truncate">
                            <Mail className="w-3 h-3" /> {item.email}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <HardDrive className="w-3 h-3" /> {formatBytes(item.diskSizeBytes)}
                        </span>
                      </div>
                    </div>
                  </div>
                  {checked && <CheckCircle2 className="w-4 h-4 text-[#0B57D0] shrink-0" />}
                </label>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-current/10 flex items-center justify-between gap-3">
          <p className="text-[11.5px] opacity-65">
            Dica: feche o Chrome antes de importar para copiar os cookies mais recentes.
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-full text-[13px] font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              onClick={handleImport}
              disabled={importing || selectedIds.size === 0 || !targetProjectId}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-[13px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] disabled:opacity-50 cursor-pointer"
            >
              {importing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                {importing
                  ? 'Importando...'
                  : `Importar ${selectedIds.size} Perfil(is)`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
