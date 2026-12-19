import React from 'react';
import { X, History, Play, Square, Archive, Eraser, RotateCcw, CloudUpload, CloudDownload } from 'lucide-react';
import { ActivityLogEntry, BrowserProfile } from '../types/orbit';
import { formatRelativeDate } from '../lib/format';

interface ProfileTimelineModalProps {
  dark: boolean;
  profile: BrowserProfile | null;
  logs: ActivityLogEntry[];
  onClose: () => void;
}

const ACTION_META: Record<
  ActivityLogEntry['action'],
  { label: string; color: string; Icon: React.FC<{ className?: string }> }
> = {
  launch: { label: 'Iniciado', color: '#1E8E3E', Icon: Play },
  stop: { label: 'Encerrado', color: '#5F6368', Icon: Square },
  backup: { label: 'Backup', color: '#0B57D0', Icon: Archive },
  restore: { label: 'Restaurado / Importado', color: '#9334E6', Icon: RotateCcw },
  cloud_upload: { label: 'Enviado à Nuvem', color: '#007B83', Icon: CloudUpload },
  cloud_download: { label: 'Baixado da Nuvem', color: '#1A73E8', Icon: CloudDownload },
  cache_cleared: { label: 'Cache Limpo', color: '#F29900', Icon: Eraser },
  profile_created: { label: 'Perfil Criado', color: '#1E8E3E', Icon: History },
  project_created: { label: 'Projeto Criado', color: '#1A73E8', Icon: History },
};

export const ProfileTimelineModal: React.FC<ProfileTimelineModalProps> = ({
  dark,
  profile,
  logs,
  onClose,
}) => {
  if (!profile) return null;

  const profileLogs = logs.filter(
    (l) => l.targetName.toLowerCase() === profile.name.toLowerCase()
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4">
      <div
        className={`w-full max-w-[540px] max-h-[82vh] flex flex-col rounded-[28px] shadow-2xl border overflow-hidden ${
          dark
            ? 'bg-[#1E1F20] border-[#3C4043] text-[#E3E3E3]'
            : 'bg-white border-[#E1E5EB] text-[#1F1F1F]'
        }`}
      >
        <div className="px-6 pt-5 pb-4 flex items-center justify-between border-b border-current/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#E8F0FE] text-[#0B57D0] flex items-center justify-center shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-semibold text-[18px] truncate">
                Histórico de "{profile.name}"
              </h2>
              <p className={`text-[12.5px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
                {profileLogs.length} evento(s) registrado(s) neste perfil
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2.5">
          {profileLogs.length === 0 ? (
            <div className="py-10 text-center opacity-65 text-[13px]">
              Nenhum evento registrado ainda para este perfil.
            </div>
          ) : (
            profileLogs.map((entry) => {
              const meta = ACTION_META[entry.action] || {
                label: entry.action,
                color: '#5F6368',
                Icon: History,
              };
              const Icon = meta.Icon;
              return (
                <div
                  key={entry.id}
                  className={`flex items-start gap-3 p-3 rounded-2xl border ${
                    dark ? 'bg-[#282A2C]/50 border-[#3C4043]' : 'bg-[#F8FAFD] border-[#E1E5EB]'
                  }`}
                >
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0 mt-0.5"
                    style={{ backgroundColor: meta.color }}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[13px]">{meta.label}</span>
                      <span className="text-[11.5px] opacity-60 shrink-0">
                        {formatRelativeDate(entry.timestamp)}
                      </span>
                    </div>
                    {entry.details && (
                      <p className="text-[12px] opacity-75 mt-0.5 break-words">{entry.details}</p>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
