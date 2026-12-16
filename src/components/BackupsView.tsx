import React, { useState } from 'react';
import {
  CloudUpload,
  Cloud,
  Upload,
  RotateCcw,
  FolderOpen,
  Trash2,
  HardDrive,
  CheckCircle2,
  Loader2,
  Archive,
  Lock,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import {
  AppSettings,
  BackupRecord,
  CloudSyncConfig,
  Project,
} from '../types/orbit';
import { formatBytes, formatRelativeDate } from '../lib/format';

interface BackupsViewProps {
  dark: boolean;
  backups: BackupRecord[];
  projects: Project[];
  settings: AppSettings;
  onImportBackup: (targetProjectId: string) => Promise<void>;
  onRestoreBackup: (backupId: string, targetProjectId: string) => Promise<void>;
  onDeleteBackup: (backupId: string) => Promise<void>;
  onRevealBackup: (backupId: string) => Promise<void>;
  onSaveCloudConfig: (cloudSync: CloudSyncConfig) => Promise<void>;
  onUploadToCloud: (backupId: string) => Promise<void>;
  onOpenAccount: () => void;
  onSyncNow: () => Promise<void>;
}

export const BackupsView: React.FC<BackupsViewProps> = ({
  dark,
  backups,
  projects,
  settings,
  onImportBackup,
  onRestoreBackup,
  onDeleteBackup,
  onRevealBackup,
  onSaveCloudConfig,
  onUploadToCloud,
  onOpenAccount,
  onSyncNow,
}) => {
  const [targetProjectId, setTargetProjectId] = useState(projects[0]?.id || '');
  const [autoBackupOnClose, setAutoBackupOnClose] = useState(settings.cloudSync.autoBackupOnClose);
  const [encryptionPassword, setEncryptionPassword] = useState(
    settings.cloudSync.encryptionPassword || ''
  );
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSaved, setPrefsSaved] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const isCloudLoggedIn = Boolean(
    settings.supabase?.userEmail && settings.supabase?.workspaceId
  );

  const totalBytes = backups.reduce((acc, b) => acc + (b.sizeBytes || 0), 0);
  const syncedCount = backups.filter((b) => b.cloudStatus === 'synced').length;
  const encryptedCount = backups.filter((b) => b.encrypted).length;

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      await onSaveCloudConfig({
        ...settings.cloudSync,
        autoBackupOnClose,
        encryptionPassword: encryptionPassword.trim(),
      });
      setPrefsSaved(true);
      setTimeout(() => setPrefsSaved(false), 2500);
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSyncClick = async () => {
    setSyncing(true);
    try {
      await onSyncNow();
    } finally {
      setSyncing(false);
    }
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
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-semibold text-[22px] tracking-tight">
            Backups & Nuvem Orbit
          </h1>
          <p className={`text-[13px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
            Salve, criptografe e restaure perfis completos (contas Google, cookies, favoritos e extensões) sem configuração manual.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {projects.length > 0 && (
            <select
              value={targetProjectId || projects[0]?.id || ''}
              onChange={(e) => setTargetProjectId(e.target.value)}
              className={`px-3.5 py-2 rounded-full text-[13px] border outline-none ${
                dark
                  ? 'bg-[#282A2C] border-[#3C4043] text-[#E3E3E3]'
                  : 'bg-white border-[#D2D6DC] text-[#1F1F1F]'
              }`}
              title="Projeto de destino para importação/restauração"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  Destino: {p.name}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={() => onImportBackup(targetProjectId || projects[0]?.id || '')}
            disabled={projects.length === 0}
            className="flex items-center gap-2 px-5 py-2.5 rounded-full text-[13px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] disabled:opacity-50 cursor-pointer shadow-sm"
          >
            <Upload className="w-4 h-4" />
            <span>Importar Arquivo (.zip / .enc)</span>
          </button>
        </div>
      </div>

      {/* Orbit Cloud Account Status Banner */}
      <div
        className={`rounded-[24px] border p-5 flex flex-wrap items-center justify-between gap-4 ${
          isCloudLoggedIn
            ? dark
              ? 'bg-[#1E8E3E]/12 border-[#1E8E3E]/35'
              : 'bg-[#E6F4EA] border-[#CEEAD6]'
            : dark
              ? 'bg-[#1E1F20] border-[#2E3032]'
              : 'bg-white border-[#E1E5EB]'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
              isCloudLoggedIn
                ? 'bg-[#1E8E3E] text-white'
                : 'bg-[#E8F0FE] text-[#0B57D0]'
            }`}
          >
            <Cloud className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-semibold text-[15.5px] flex items-center gap-2 flex-wrap">
              <span>
                {isCloudLoggedIn
                  ? `Orbit Cloud Conectado — ${settings.supabase?.userEmail}`
                  : 'Orbit Cloud Pronto para Sincronizar'}
              </span>
              {isCloudLoggedIn && (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#1E8E3E]/20 text-[#137333] dark:text-[#81C995]">
                  Online
                </span>
              )}
            </div>
            <p className="text-[12.5px] opacity-80 mt-0.5">
              {isCloudLoggedIn
                ? `Workspace: ${settings.supabase?.workspaceName} • Último sync: ${formatRelativeDate(settings.supabase?.lastSyncedAt)}`
                : 'Entre na sua conta Orbit Cloud para enviar backups para a nuvem e restaurar suas sessões em qualquer PC.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isCloudLoggedIn ? (
            <button
              onClick={handleSyncClick}
              disabled={syncing}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-[13px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Sincronizando...' : 'Sincronizar Agora'}</span>
            </button>
          ) : (
            <button
              onClick={onOpenAccount}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-[13px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer"
            >
              <Cloud className="w-4 h-4" />
              <span>Entrar na Conta Orbit</span>
            </button>
          )}
        </div>
      </div>

      {/* Essential Summary KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className={cardClass}>
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#E8F0FE] text-[#0B57D0] flex items-center justify-center">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[12px] opacity-65">Backups Salvos</div>
              <div className="font-display font-bold text-[21px] leading-tight">
                {backups.length}{' '}
                <span className="text-[12.5px] font-medium opacity-65">
                  ({syncedCount} na nuvem)
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className={cardClass}>
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#E6F4EA] text-[#1E8E3E] flex items-center justify-center">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[12px] opacity-65">Espaço Total no Cofre</div>
              <div className="font-display font-bold text-[21px] leading-tight">
                {formatBytes(totalBytes)}
              </div>
              <div className="text-[11px] opacity-60">Caches pesados removidos automaticamente</div>
            </div>
          </div>
        </div>

        <div className={cardClass}>
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#F3E8FD] text-[#9334E6] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[12px] opacity-65">Proteção & Automação</div>
              <div className="font-display font-bold text-[15.5px] leading-tight mt-0.5">
                {settings.cloudSync.encryptionPassword ? 'AES-256 Ativo' : 'ZIP Padrão'} •{' '}
                {settings.cloudSync.autoBackupOnClose ? 'Auto-backup ON' : 'Manual'}
              </div>
              <div className="text-[11px] opacity-60">
                {encryptedCount} backup(s) criptografado(s)
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Essential Backup Preferences (Zero technical configuration) */}
      <form onSubmit={handleSavePreferences} className={`${cardClass} space-y-4`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-[15.5px]">
              Preferências de Backup & Segurança
            </h2>
            <p className={`text-[12px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
              Defina automação ao fechar o navegador e senha opcional de criptografia ponta a ponta.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <label
            className={`flex items-start gap-3 p-4 rounded-2xl border cursor-pointer ${
              dark ? 'bg-[#282A2C]/50 border-[#3C4043]' : 'bg-[#F8FAFD] border-[#E1E5EB]'
            }`}
          >
            <input
              type="checkbox"
              checked={autoBackupOnClose}
              onChange={(e) => setAutoBackupOnClose(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#0B57D0]"
            />
            <div>
              <div className="text-[13.5px] font-semibold">
                Backup automático ao fechar o Chrome
              </div>
              <div className="text-[12px] opacity-65 mt-0.5">
                Sempre que você encerrar um perfil, um backup atualizado é salvo e enviado para o Orbit Cloud automaticamente.
              </div>
            </div>
          </label>

          <div
            className={`p-4 rounded-2xl border space-y-1.5 ${
              dark ? 'bg-[#282A2C]/50 border-[#3C4043]' : 'bg-[#F8FAFD] border-[#E1E5EB]'
            }`}
          >
            <label className="flex items-center gap-1.5 text-[12.5px] font-semibold">
              <Lock className="w-3.5 h-3.5 text-[#1E8E3E]" />
              Senha de Criptografia AES-256 (opcional)
            </label>
            <input
              type="password"
              value={encryptionPassword}
              onChange={(e) => setEncryptionPassword(e.target.value)}
              placeholder="Deixe vazio para .zip padrão, ou defina uma senha forte"
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          {prefsSaved && (
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#1E8E3E]">
              <CheckCircle2 className="w-4 h-4" />
              Preferências salvas!
            </span>
          )}
          <button
            type="submit"
            disabled={savingPrefs}
            className="px-6 py-2.5 rounded-full text-[13px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] disabled:opacity-50 cursor-pointer"
          >
            {savingPrefs ? 'Salvando...' : 'Salvar Preferências'}
          </button>
        </div>
      </form>

      {/* Expanded Backup Vault Table */}
      <div
        className={`rounded-[24px] border overflow-hidden ${
          dark ? 'bg-[#1E1F20] border-[#2E3032]' : 'bg-white border-[#E1E5EB]'
        }`}
      >
        <div className="px-5 py-4 border-b border-current/10 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-[15.5px]">Cofre de Backups</h2>
            <p className="text-[12px] opacity-60">
              Todos os snapshots de perfis e projetos salvos localmente e no Orbit Cloud
            </p>
          </div>
          <span className="text-[12px] opacity-60 font-mono">
            {backups.length} registro(s) • {formatBytes(totalBytes)}
          </span>
        </div>

        {backups.length === 0 ? (
          <div className="p-12 text-center">
            <Archive className="w-10 h-10 mx-auto mb-2.5 opacity-30" />
            <p className="font-medium text-[14.5px]">Nenhum backup realizado ainda</p>
            <p className="text-[12.5px] opacity-65 mt-1 max-w-md mx-auto">
              Clique no ícone de arquivo em qualquer perfil ou projeto para gerar um backup completo — ou ative o backup automático ao fechar o Chrome acima.
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr
                className={`text-[12px] font-semibold border-b ${
                  dark
                    ? 'bg-[#282A2C]/60 border-[#2E3032] text-[#9AA0A6]'
                    : 'bg-[#F8FAFD] border-[#E1E5EB] text-[#5F6368]'
                }`}
              >
                <th className="py-3 px-5">Perfil / Projeto</th>
                <th className="py-3 px-4">Arquivo</th>
                <th className="py-3 px-4">Proteção</th>
                <th className="py-3 px-4">Tamanho</th>
                <th className="py-3 px-4">Criado</th>
                <th className="py-3 px-4">Nuvem</th>
                <th className="py-3 px-5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-current/10 text-[13px]">
              {backups.map((b) => (
                <tr key={b.id} className={dark ? 'hover:bg-[#282A2C]/50' : 'hover:bg-[#F8FAFD]'}>
                  <td className="py-3.5 px-5">
                    <div className="font-semibold flex items-center gap-2">
                      <span
                        className={`text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-md ${
                          b.kind === 'project'
                            ? 'bg-[#F3E8FD] text-[#9334E6]'
                            : 'bg-[#E8F0FE] text-[#0B57D0]'
                        }`}
                      >
                        {b.kind === 'project' ? 'Projeto' : 'Perfil'}
                      </span>
                      <span>{b.targetName}</span>
                    </div>
                    {b.projectName && b.kind === 'profile' && (
                      <div className="text-[11.5px] opacity-60 mt-0.5">Projeto: {b.projectName}</div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-[12px] opacity-80 max-w-[210px] truncate" title={b.filePath}>
                    {b.fileName}
                  </td>
                  <td className="py-3.5 px-4">
                    {b.encrypted ? (
                      <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full bg-[#E6F4EA] text-[#1E8E3E]">
                        <Lock className="w-3 h-3" /> AES-256
                      </span>
                    ) : (
                      <span className="text-[11.5px] opacity-65">ZIP</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-[12.5px]">{formatBytes(b.sizeBytes)}</td>
                  <td className="py-3.5 px-4 text-[12.5px] opacity-75">
                    {formatRelativeDate(b.createdAt)}
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11.5px] font-medium px-2.5 py-0.5 rounded-full ${
                        b.cloudStatus === 'synced'
                          ? 'bg-[#E6F4EA] text-[#1E8E3E]'
                          : dark
                            ? 'bg-[#282A2C] text-[#C4C7C5]'
                            : 'bg-[#F0F4F9] text-[#444746]'
                      }`}
                    >
                      {b.cloudStatus === 'synced' ? 'Na Nuvem' : 'Apenas Local'}
                    </span>
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {isCloudLoggedIn && b.cloudStatus !== 'synced' && (
                        <button
                          onClick={async () => {
                            setUploadingId(b.id);
                            try {
                              await onUploadToCloud(b.id);
                            } finally {
                              setUploadingId(null);
                            }
                          }}
                          disabled={uploadingId === b.id}
                          title="Enviar backup para o Orbit Cloud"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[12px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer disabled:opacity-50"
                        >
                          {uploadingId === b.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CloudUpload className="w-3.5 h-3.5" />
                          )}
                          <span>Subir</span>
                        </button>
                      )}
                      {b.kind === 'profile' && (
                        <button
                          onClick={() =>
                            onRestoreBackup(b.id, targetProjectId || projects[0]?.id || '')
                          }
                          title="Restaurar como novo perfil"
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-medium border cursor-pointer ${
                            dark
                              ? 'border-[#3C4043] hover:bg-[#282A2C] text-[#A8C7FA]'
                              : 'border-[#D2D6DC] hover:bg-[#F0F4F9] text-[#0B57D0]'
                          }`}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restaurar</span>
                        </button>
                      )}
                      <button
                        onClick={() => onRevealBackup(b.id)}
                        title="Mostrar arquivo na pasta"
                        className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <FolderOpen className="w-4 h-4 opacity-70" />
                      </button>
                      <button
                        onClick={() => onDeleteBackup(b.id)}
                        title="Excluir backup"
                        className="p-1.5 rounded-full text-[#D93025] hover:bg-[#D93025]/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
