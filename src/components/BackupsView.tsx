import React, { useState } from 'react';
import {
  CloudUpload,
  CloudDownload,
  Upload,
  RotateCcw,
  FolderOpen,
  Trash2,
  HardDrive,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Archive,
  Server,
  Lock,
  RefreshCw,
} from 'lucide-react';
import {
  AppSettings,
  BackupRecord,
  CloudBackupItem,
  CloudSyncConfig,
  Project,
} from '../types/orbit';
import { formatBytes, formatRelativeDate } from '../lib/format';
import { getOrbitAPI } from '../lib/api';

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
  onDownloadFromCloud: (cloudKey: string, targetProjectId: string) => Promise<void>;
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
  onDownloadFromCloud,
}) => {
  const [targetProjectId, setTargetProjectId] = useState(projects[0]?.id || '');
  const [cloud, setCloud] = useState<CloudSyncConfig>(settings.cloudSync);
  const [savingCloud, setSavingCloud] = useState(false);
  const [testingCloud, setTestingCloud] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [cloudMsg, setCloudMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [remoteItems, setRemoteItems] = useState<CloudBackupItem[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const totalBytes = backups.reduce((acc, b) => acc + (b.sizeBytes || 0), 0);

  const handleSaveCloud = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCloud(true);
    try {
      await onSaveCloudConfig(cloud);
      setCloudMsg({ ok: true, text: 'Configurações de nuvem e criptografia salvas!' });
    } finally {
      setSavingCloud(false);
    }
  };

  const handleTestCloud = async () => {
    setTestingCloud(true);
    setCloudMsg(null);
    try {
      const res = await getOrbitAPI().testCloudConnection(cloud);
      setCloudMsg({ ok: res.ok, text: res.message });
    } finally {
      setTestingCloud(false);
    }
  };

  const handleRefreshRemote = async () => {
    setLoadingRemote(true);
    try {
      const res = await getOrbitAPI().listCloudBackups();
      if (res.ok) {
        setRemoteItems(res.items);
      } else {
        setCloudMsg({ ok: false, text: res.error || 'Não foi possível listar a nuvem.' });
      }
    } finally {
      setLoadingRemote(false);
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-semibold text-[22px] tracking-tight">
            Backups, Criptografia & Nuvem
          </h1>
          <p className={`text-[13px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
            Exporte perfis completos (opcionalmente criptografados com AES-256) e sincronize com S3, Cloudflare R2 ou servidor próprio.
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
              title="Projeto de destino para importação"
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
            <span>Importar Backup (.zip / .enc)</span>
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className={cardClass}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#E8F0FE] text-[#0B57D0] flex items-center justify-center">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[12px] opacity-65">Backups no Cofre Local</div>
              <div className="font-display font-bold text-[20px]">{backups.length}</div>
            </div>
          </div>
        </div>

        <div className={cardClass}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#E6F4EA] text-[#1E8E3E] flex items-center justify-center">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[12px] opacity-65">Espaço Total em Backups</div>
              <div className="font-display font-bold text-[20px]">{formatBytes(totalBytes)}</div>
            </div>
          </div>
        </div>

        <div className={cardClass}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#F3E8FD] text-[#9334E6] flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[12px] opacity-65">Criptografia & Nuvem</div>
              <div className="font-display font-bold text-[15px]">
                {settings.cloudSync.encryptionPassword ? 'AES-256 Ativo' : 'Sem Criptografia'} •{' '}
                {settings.cloudSync.enabled ? 'Nuvem ON' : 'Local'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Local Vault Table */}
      <div
        className={`rounded-[24px] border overflow-hidden ${
          dark ? 'bg-[#1E1F20] border-[#2E3032]' : 'bg-white border-[#E1E5EB]'
        }`}
      >
        <div className="px-5 py-4 border-b border-current/10 flex items-center justify-between">
          <h2 className="font-display font-semibold text-[15.5px]">Cofre Local de Backups</h2>
          <span className="text-[12px] opacity-60">
            Caches temporários do Chrome são excluídos automaticamente
          </span>
        </div>

        {backups.length === 0 ? (
          <div className="p-10 text-center">
            <Archive className="w-10 h-10 mx-auto mb-2.5 opacity-30" />
            <p className="font-medium text-[14.5px]">Nenhum backup realizado ainda</p>
            <p className="text-[12.5px] opacity-65 mt-1">
              Clique no ícone de arquivo em qualquer perfil ou projeto para gerar um backup portátil.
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
                <th className="py-3 px-5">Origem</th>
                <th className="py-3 px-4">Arquivo</th>
                <th className="py-3 px-4">Tamanho</th>
                <th className="py-3 px-4">Criado</th>
                <th className="py-3 px-4">Status</th>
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
                      {b.encrypted && (
                        <span title="Criptografado com AES-256">
                          <Lock className="w-3.5 h-3.5 text-[#1E8E3E]" />
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-[12px] opacity-80 max-w-[220px] truncate">
                    {b.fileName}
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
                          : b.cloudStatus === 'pending'
                            ? 'bg-[#FEF7E0] text-[#B06000]'
                            : dark
                              ? 'bg-[#282A2C] text-[#C4C7C5]'
                              : 'bg-[#F0F4F9] text-[#444746]'
                      }`}
                    >
                      {b.cloudStatus === 'synced'
                        ? 'Nuvem + Local'
                        : b.cloudStatus === 'pending'
                          ? 'Pronto p/ Upload'
                          : 'Local'}
                    </span>
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {settings.cloudSync.enabled && b.cloudStatus !== 'synced' && (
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
                          title="Subir para Nuvem"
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

      {/* Remote Cloud Backups List (S3 / R2) */}
      {settings.cloudSync.enabled && (settings.cloudSync.provider === 's3' || settings.cloudSync.provider === 'r2') && (
        <div className={cardClass}>
          <div className="flex items-center justify-between mb-3.5">
            <div className="flex items-center gap-2">
              <CloudDownload className="w-5 h-5 text-[#0B57D0]" />
              <h2 className="font-display font-semibold text-[15.5px]">
                Backups na Nuvem ({settings.cloudSync.bucket})
              </h2>
            </div>
            <button
              onClick={handleRefreshRemote}
              disabled={loadingRemote}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12.5px] font-medium border cursor-pointer ${
                dark ? 'border-[#3C4043] hover:bg-[#282A2C]' : 'border-[#D2D6DC] hover:bg-[#F0F4F9]'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRemote ? 'animate-spin' : ''}`} />
              <span>Listar da Nuvem</span>
            </button>
          </div>

          {remoteItems.length === 0 ? (
            <p className="text-[12.5px] opacity-65">
              Clique em "Listar da Nuvem" para ver e restaurar backups salvos no seu bucket S3/R2.
            </p>
          ) : (
            <div className="space-y-2">
              {remoteItems.map((item) => (
                <div
                  key={item.key}
                  className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl border ${
                    dark ? 'bg-[#282A2C]/50 border-[#3C4043]' : 'bg-[#F8FAFD] border-[#E1E5EB]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[12.5px] font-medium truncate">{item.fileName}</div>
                    <div className="text-[11.5px] opacity-65">
                      {formatBytes(item.sizeBytes)} • {formatRelativeDate(item.lastModified)}
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      setDownloadingKey(item.key);
                      try {
                        await onDownloadFromCloud(item.key, targetProjectId || projects[0]?.id || '');
                      } finally {
                        setDownloadingKey(null);
                      }
                    }}
                    disabled={downloadingKey === item.key}
                    className="shrink-0 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer disabled:opacity-50"
                  >
                    {downloadingKey === item.key ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CloudDownload className="w-3.5 h-3.5" />
                    )}
                    <span>Baixar & Restaurar</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Cloud Sync & Encryption Configuration */}
      <form onSubmit={handleSaveCloud} className={`${cardClass} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Server className="w-5 h-5 text-[#0B57D0]" />
            <div>
              <h2 className="font-display font-semibold text-[15.5px]">
                Sincronização em Nuvem (S3 / Cloudflare R2 / HTTP) & Criptografia AES-256
              </h2>
              <p className={`text-[12px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
                Suba e restaure perfis automaticamente entre computadores da sua equipe com proteção ponta a ponta.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={cloud.enabled}
              onChange={(e) => setCloud({ ...cloud, enabled: e.target.checked })}
              className="w-4 h-4 accent-[#0B57D0]"
            />
            <span className="text-[13px] font-medium">Ativar nuvem</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-[12px] font-medium mb-1 opacity-75">Provedor</label>
            <select
              value={cloud.provider}
              onChange={(e) =>
                setCloud({ ...cloud, provider: e.target.value as CloudSyncConfig['provider'] })
              }
              className={inputClass}
            >
              <option value="s3">Amazon S3 / MinIO</option>
              <option value="r2">Cloudflare R2</option>
              <option value="custom_http">API / Servidor Próprio (HTTP PUT)</option>
            </select>
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1 opacity-75">Endpoint URL</label>
            <input
              type="text"
              value={cloud.endpoint}
              onChange={(e) => setCloud({ ...cloud, endpoint: e.target.value })}
              placeholder="https://<account>.r2.cloudflarestorage.com"
              className={`${inputClass} font-mono text-[12.5px]`}
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1 opacity-75">Bucket</label>
            <input
              type="text"
              value={cloud.bucket}
              onChange={(e) => setCloud({ ...cloud, bucket: e.target.value })}
              placeholder="orbit-profiles-backups"
              className={`${inputClass} font-mono text-[12.5px]`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-[12px] font-medium mb-1 opacity-75">Região</label>
            <input
              type="text"
              value={cloud.region}
              onChange={(e) => setCloud({ ...cloud, region: e.target.value })}
              placeholder="auto ou us-east-1"
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1 opacity-75">Access Key / Token</label>
            <input
              type="text"
              value={cloud.accessKey}
              onChange={(e) => setCloud({ ...cloud, accessKey: e.target.value })}
              placeholder="AKIA..."
              className={`${inputClass} font-mono text-[12.5px]`}
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1 opacity-75">Secret Key</label>
            <input
              type="password"
              value={cloud.secretKey}
              onChange={(e) => setCloud({ ...cloud, secretKey: e.target.value })}
              placeholder="••••••••••••"
              className={inputClass}
            />
          </div>
        </div>

        {/* Encryption & Auto-Backup on Close */}
        <div
          className={`grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-2xl border ${
            dark ? 'bg-[#282A2C]/50 border-[#3C4043]' : 'bg-[#F8FAFD] border-[#E1E5EB]'
          }`}
        >
          <div>
            <label className="flex items-center gap-1.5 text-[12px] font-semibold mb-1">
              <Lock className="w-3.5 h-3.5 text-[#1E8E3E]" />
              Senha de Criptografia AES-256 (opcional)
            </label>
            <input
              type="password"
              value={cloud.encryptionPassword || ''}
              onChange={(e) => setCloud({ ...cloud, encryptionPassword: e.target.value })}
              placeholder="Deixe vazio para .zip padrão, ou defina uma senha forte"
              className={inputClass}
            />
          </div>

          <label className="flex items-start gap-3 cursor-pointer self-center">
            <input
              type="checkbox"
              checked={cloud.autoBackupOnClose}
              onChange={(e) => setCloud({ ...cloud, autoBackupOnClose: e.target.checked })}
              className="mt-1 w-4 h-4 accent-[#0B57D0]"
            />
            <div>
              <div className="text-[13px] font-semibold">Backup automático ao fechar o Chrome</div>
              <div className="text-[11.5px] opacity-65">
                Sempre que você encerrar um perfil, salva um snapshot novo no cofre (e envia para a nuvem se ativada).
              </div>
            </div>
          </label>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleTestCloud}
              disabled={testingCloud}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-medium border cursor-pointer ${
                dark
                  ? 'border-[#3C4043] hover:bg-[#282A2C] text-[#A8C7FA]'
                  : 'border-[#D2D6DC] hover:bg-[#F0F4F9] text-[#0B57D0]'
              }`}
            >
              {testingCloud ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CloudUpload className="w-4 h-4" />
              )}
              <span>Testar Conexão</span>
            </button>

            {cloudMsg && (
              <span
                className={`flex items-center gap-1.5 text-[12.5px] font-medium ${
                  cloudMsg.ok ? 'text-[#1E8E3E]' : 'text-[#D93025]'
                }`}
              >
                {cloudMsg.ok ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <AlertCircle className="w-4 h-4" />
                )}
                {cloudMsg.text}
              </span>
            )}
          </div>

          <button
            type="submit"
            disabled={savingCloud}
            className="px-6 py-2.5 rounded-full text-[13px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer"
          >
            {savingCloud ? 'Salvando...' : 'Salvar Configurações'}
          </button>
        </div>
      </form>
    </div>
  );
};
