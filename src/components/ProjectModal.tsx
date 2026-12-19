import React, { useEffect, useState } from 'react';
import { X, FolderKanban, Puzzle, Plus, Trash2, ExternalLink } from 'lucide-react';
import { Project } from '../types/orbit';
import { GOOGLE_COLORS } from '../lib/format';
import { getOrbitAPI } from '../lib/api';

interface ProjectModalProps {
  dark: boolean;
  open: boolean;
  editing: Project | null;
  onClose: () => void;
  onSave: (data: {
    name: string;
    description: string;
    color: string;
    icon: string;
    extensionPaths: string[];
  }) => Promise<void>;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  dark,
  open,
  editing,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#1A73E8');
  const [extensionPaths, setExtensionPaths] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const editingId = editing?.id || null;

  useEffect(() => {
    if (open) {
      setName(editing?.name || '');
      setDescription(editing?.description || '');
      setColor(editing?.color || '#1A73E8');
      setExtensionPaths(editing?.extensionPaths || []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingId]);

  if (!open) return null;

  const handleAddExtension = async () => {
    const picked = await getOrbitAPI().pickExtensionFolder();
    if (picked && !extensionPaths.includes(picked)) {
      setExtensionPaths((prev) => [...prev, picked]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        description: description.trim(),
        color,
        icon: 'folder',
        extensionPaths,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const inputClass = `w-full px-3.5 py-2.5 rounded-xl text-[14px] outline-none border transition-colors ${
    dark
      ? 'bg-[#282A2C] border-[#3C4043] text-[#E3E3E3] focus:border-[#A8C7FA]'
      : 'bg-[#F8FAFD] border-[#D2D6DC] text-[#1F1F1F] focus:border-[#0B57D0] focus:bg-white'
  }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4">
      <div
        className={`w-full max-w-[500px] rounded-[28px] shadow-2xl border overflow-hidden ${
          dark
            ? 'bg-[#1E1F20] border-[#3C4043] text-[#E3E3E3]'
            : 'bg-white border-[#E1E3E1] text-[#1F1F1F]'
        }`}
      >
        <div className="px-6 pt-6 pb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shadow-sm"
              style={{ backgroundColor: color }}
            >
              <FolderKanban className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-[18px]">
                {editing ? 'Editar Projeto' : 'Novo Projeto'}
              </h2>
              <p className={`text-[12.5px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
                Organize perfis, contas e extensões por cliente ou operação
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`p-2 rounded-full cursor-pointer ${
              dark ? 'hover:bg-[#282A2C]' : 'hover:bg-[#F0F4F9]'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 pb-6 space-y-4">
          <div>
            <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
              Nome do Projeto *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: E-commerce Brasil, Agência Clientes..."
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-[12.5px] font-medium mb-1.5 opacity-80">
              Descrição
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Objetivo deste projeto e contas agrupadas nele"
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-[12.5px] font-medium mb-2 opacity-80">
              Cor de Identificação
            </label>
            <div className="flex items-center gap-2.5 flex-wrap">
              {GOOGLE_COLORS.map((c) => (
                <button
                  type="button"
                  key={c.value}
                  onClick={() => setColor(c.value)}
                  title={c.name}
                  className={`w-8 h-8 rounded-full transition-transform cursor-pointer ${
                    color === c.value ? 'scale-110 ring-2 ring-offset-2 ring-[#0B57D0]' : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
          </div>

          {/* Project-level Extensions */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="flex items-center gap-1.5 text-[12.5px] font-medium opacity-80">
                <Puzzle className="w-3.5 h-3.5" />
                <span>Extensões Padrão do Projeto (opcional)</span>
              </label>
              <button
                type="button"
                onClick={handleAddExtension}
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#0B57D0] dark:text-[#A8C7FA] hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Adicionar pasta
              </button>
            </div>

            {extensionPaths.length === 0 ? (
              <p className="text-[12px] opacity-60">
                Extensões descompactadas adicionadas aqui são carregadas em todos os perfis deste projeto.
              </p>
            ) : (
              <div className="space-y-1.5">
                {extensionPaths.map((ext) => (
                  <div
                    key={ext}
                    className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl text-[12px] font-mono border ${
                      dark ? 'bg-[#282A2C] border-[#3C4043]' : 'bg-[#F8FAFD] border-[#E1E5EB]'
                    }`}
                  >
                    <span className="truncate">{ext}</span>
                    <button
                      type="button"
                      onClick={() => setExtensionPaths((prev) => prev.filter((p) => p !== ext))}
                      className="text-[#D93025] p-1 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Quick Recommended Chrome Web Store Library */}
            <div className="mt-3 pt-2.5 border-t border-current/10 space-y-1.5">
              <div className="text-[11.5px] font-medium opacity-65">
                Biblioteca Rápida (Chrome Web Store):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { name: 'Cookie-Editor', url: 'https://chromewebstore.google.com/detail/cookie-editor/hlkenndednhfkekhgcdicdfddnkalmdm' },
                  { name: 'Bitwarden', url: 'https://chromewebstore.google.com/detail/bitwarden-password-manage/nngceckbapebfimnlniiiahkandclblb' },
                  { name: 'uBlock Lite', url: 'https://chromewebstore.google.com/detail/ublock-origin-lite/ddkjiahejlhfcafbddmgiahcphecmpfh' },
                  { name: 'MetaMask', url: 'https://chromewebstore.google.com/detail/metamask/nkbihfbeogaeaoehlefnkodbefgpgknn' },
                  { name: 'Tag Assistant', url: 'https://chromewebstore.google.com/detail/tag-assistant/kejbdjndbnbjgmefkgdddjlbokphdefk' },
                ].map((ext) => (
                  <a
                    key={ext.name}
                    href={ext.url}
                    target="_blank"
                    rel="noreferrer"
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                      dark
                        ? 'border-[#3C4043] text-[#C4C7C5] hover:bg-[#282A2C]'
                        : 'border-[#D2D6DC] text-[#444746] hover:bg-[#F0F4F9]'
                    }`}
                  >
                    <span>{ext.name}</span>
                    <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                  </a>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-3 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className={`px-5 py-2.5 rounded-full text-[13.5px] font-medium cursor-pointer ${
                dark ? 'hover:bg-[#282A2C] text-[#A8C7FA]' : 'hover:bg-[#F0F4F9] text-[#0B57D0]'
              }`}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="px-6 py-2.5 rounded-full text-[13.5px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] disabled:opacity-50 cursor-pointer transition-colors"
            >
              {saving ? 'Salvando...' : editing ? 'Salvar Alterações' : 'Criar Projeto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
