import React, { useState } from 'react';
import { X, ArrowRightLeft, FolderKanban, Download, Loader2 } from 'lucide-react';
import { BrowserProfile, Project } from '../types/orbit';
import { NativeSelect } from './NativeSelect';

interface ProfileTransferModalProps {
  dark: boolean;
  profile: BrowserProfile | null;
  projects: Project[];
  onClose: () => void;
  onMoveToProject: (profileId: string, targetProjectId: string) => Promise<void>;
  onExportTransferBundle: (profile: BrowserProfile) => Promise<void>;
}

export const ProfileTransferModal: React.FC<ProfileTransferModalProps> = ({
  dark,
  profile,
  projects,
  onClose,
  onMoveToProject,
  onExportTransferBundle,
}) => {
  const [targetProjectId, setTargetProjectId] = useState('');
  const [busy, setBusy] = useState(false);

  if (!profile) return null;

  const otherProjects = projects.filter((p) => p.id !== profile.projectId);
  const effectiveTarget = targetProjectId || otherProjects[0]?.id || '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4">
      <div
        className={`w-full max-w-[500px] rounded-[28px] shadow-2xl border overflow-hidden ${
          dark
            ? 'bg-[#1E1F20] border-[#3C4043] text-[#E3E3E3]'
            : 'bg-white border-[#E1E5EB] text-[#1F1F1F]'
        }`}
      >
        <div className="px-6 pt-5 pb-4 flex items-center justify-between border-b border-current/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#E8F0FE] text-[#0B57D0] flex items-center justify-center shrink-0">
              <ArrowRightLeft className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-semibold text-[18px] truncate">
                Transferir "{profile.name}"
              </h2>
              <p className={`text-[12.5px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
                Mova para outro projeto ou gere um pacote completo para outro workspace.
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

        <div className="px-6 py-5 space-y-5">
          {/* Option 1: Move between Projects */}
          <div
            className={`p-4 rounded-2xl border space-y-3 ${
              dark ? 'bg-[#282A2C]/50 border-[#3C4043]' : 'bg-[#F8FAFD] border-[#E1E5EB]'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-[14px]">
              <FolderKanban className="w-4 h-4 text-[#0B57D0]" />
              <span>Mover para outro Projeto</span>
            </div>
            {otherProjects.length === 0 ? (
              <p className="text-[12.5px] opacity-65">
                Crie outro projeto na barra lateral para mover este perfil.
              </p>
            ) : (
              <>
                <NativeSelect
                  dark={dark}
                  value={effectiveTarget}
                  onChange={setTargetProjectId}
                  options={otherProjects.map((p) => ({
                    value: p.id,
                    label: p.name,
                    dotColor: p.color,
                  }))}
                />
                <button
                  type="button"
                  disabled={busy || !effectiveTarget}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onMoveToProject(profile.id, effectiveTarget);
                      onClose();
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-[13px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] disabled:opacity-50 cursor-pointer"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Mover Perfil Agora</span>
                </button>
              </>
            )}
          </div>

          {/* Option 2: Export Handoff Bundle */}
          <div
            className={`p-4 rounded-2xl border space-y-3 ${
              dark ? 'bg-[#282A2C]/50 border-[#3C4043]' : 'bg-[#F8FAFD] border-[#E1E5EB]'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-[14px]">
              <Download className="w-4 h-4 text-[#1E8E3E]" />
              <span>Enviar para outra Conta / Workspace</span>
            </div>
            <p className="text-[12.5px] opacity-70 leading-relaxed">
              Exporta um pacote portátil com cookies, logins, proxy, fingerprint, notas e tags. O destinatário só precisa clicar em <strong>Importar Backup</strong> no Orbit Profiles dele.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onExportTransferBundle(profile);
                  onClose();
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-[13px] font-semibold border border-[#1E8E3E]/40 text-[#137333] dark:text-[#81C995] hover:bg-[#1E8E3E]/10 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Gerar Pacote de Transferência (.orbit.zip)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
