import React, { useState } from 'react';
import { X, Layers, Loader2 } from 'lucide-react';
import { ProfileAccountStatus, Project, SavedProxy } from '../types/orbit';
import { ACCOUNT_STATUSES } from '../lib/status';
import { NativeSelect } from './NativeSelect';

export interface BulkEditPatch {
  projectId?: string;
  accountStatus?: ProfileAccountStatus;
  savedProxyId?: string;
  proxyMode?: 'none' | 'saved';
  addTags?: string[];
  webrtcProtection?: boolean;
  autoGeoFromProxy?: boolean;
}

interface BulkEditModalProps {
  dark: boolean;
  open: boolean;
  count: number;
  projects: Project[];
  proxies: SavedProxy[];
  onClose: () => void;
  onApply: (patch: BulkEditPatch) => Promise<void>;
}

export const BulkEditModal: React.FC<BulkEditModalProps> = ({
  dark,
  open,
  count,
  projects,
  proxies,
  onClose,
  onApply,
}) => {
  const [projectId, setProjectId] = useState('');
  const [accountStatus, setAccountStatus] = useState('');
  const [proxyChoice, setProxyChoice] = useState('');
  const [addTagsText, setAddTagsText] = useState('');
  const [webrtcChoice, setWebrtcChoice] = useState('');
  const [autoGeoChoice, setAutoGeoChoice] = useState('');
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const inputClass = `w-full px-3.5 py-2.5 rounded-xl text-[13.5px] outline-none border transition-colors ${
    dark
      ? 'bg-[#282A2C] border-[#3C4043] text-[#E3E3E3] focus:border-[#A8C7FA]'
      : 'bg-[#F8FAFD] border-[#D2D6DC] text-[#1F1F1F] focus:border-[#0B57D0] focus:bg-white'
  }`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const patch: BulkEditPatch = {};
    if (projectId) patch.projectId = projectId;
    if (accountStatus) patch.accountStatus = accountStatus as ProfileAccountStatus;
    if (proxyChoice === '__none__') {
      patch.proxyMode = 'none';
      patch.savedProxyId = undefined;
    } else if (proxyChoice) {
      patch.proxyMode = 'saved';
      patch.savedProxyId = proxyChoice;
    }
    const tags = addTagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (tags.length > 0) patch.addTags = tags;
    if (webrtcChoice === 'on') patch.webrtcProtection = true;
    if (webrtcChoice === 'off') patch.webrtcProtection = false;
    if (autoGeoChoice === 'on') patch.autoGeoFromProxy = true;
    if (autoGeoChoice === 'off') patch.autoGeoFromProxy = false;

    if (Object.keys(patch).length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    try {
      await onApply(patch);
      setProjectId('');
      setAccountStatus('');
      setProxyChoice('');
      setAddTagsText('');
      setWebrtcChoice('');
      setAutoGeoChoice('');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4">
      <div
        className={`w-full max-w-[520px] rounded-[28px] shadow-2xl border overflow-hidden ${
          dark
            ? 'bg-[#1E1F20] border-[#3C4043] text-[#E3E3E3]'
            : 'bg-white border-[#E1E5EB] text-[#1F1F1F]'
        }`}
      >
        <div className="px-6 pt-5 pb-4 flex items-center justify-between border-b border-current/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#E8F0FE] text-[#0B57D0] flex items-center justify-center">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-[18px]">
                Editar {count} Perfil(is) em Lote
              </h2>
              <p className={`text-[12.5px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
                Apenas os campos preenchidos serão alterados.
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

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
                Mover para Projeto
              </label>
              <NativeSelect
                dark={dark}
                value={projectId}
                onChange={setProjectId}
                options={[
                  { value: '', label: '— Não alterar —' },
                  ...projects.map((p) => ({ value: p.id, label: p.name, dotColor: p.color })),
                ]}
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
                Status da Conta
              </label>
              <NativeSelect
                dark={dark}
                value={accountStatus}
                onChange={setAccountStatus}
                options={[
                  { value: '', label: '— Não alterar —' },
                  ...ACCOUNT_STATUSES.map((s) => ({
                    value: s.value,
                    label: s.label,
                    dotColor: s.dotColor,
                  })),
                ]}
              />
            </div>
          </div>

          <div>
            <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
              Proxy Salvo
            </label>
            <NativeSelect
              dark={dark}
              value={proxyChoice}
              onChange={setProxyChoice}
              options={[
                { value: '', label: '— Não alterar —' },
                { value: '__none__', label: 'Remover proxy', sublabel: 'Usar conexão direta' },
                ...proxies.map((prx) => ({
                  value: prx.id,
                  label: prx.name,
                  sublabel: `${prx.type.toUpperCase()} • ${prx.host}:${prx.port}`,
                })),
              ]}
            />
          </div>

          <div>
            <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
              Adicionar Tags (separadas por vírgula)
            </label>
            <input
              type="text"
              value={addTagsText}
              onChange={(e) => setAddTagsText(e.target.value)}
              placeholder="Ex: Aquecido, Cliente X, Google Ads"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
                Proteção WebRTC
              </label>
              <NativeSelect
                dark={dark}
                value={webrtcChoice}
                onChange={setWebrtcChoice}
                options={[
                  { value: '', label: '— Não alterar —' },
                  { value: 'on', label: 'Ativar', dotColor: '#1E8E3E' },
                  { value: 'off', label: 'Desativar', dotColor: '#5F6368' },
                ]}
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
                Fuso/Idioma pelo Proxy
              </label>
              <NativeSelect
                dark={dark}
                value={autoGeoChoice}
                onChange={setAutoGeoChoice}
                options={[
                  { value: '', label: '— Não alterar —' },
                  { value: 'on', label: 'Ativar automático', dotColor: '#0B57D0' },
                  { value: 'off', label: 'Usar manual', dotColor: '#5F6368' },
                ]}
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full text-[13px] font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-[13px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Aplicar em {count} Perfil(is)</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
