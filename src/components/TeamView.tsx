import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  UserPlus,
  Trash2,
  Shield,
  Mail,
  RefreshCw,
  Cloud,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { Project, SupabaseSettings, WorkspaceInvite, WorkspaceMember } from '../types/orbit';
import { getOrbitAPI } from '../lib/api';
import { formatRelativeDate } from '../lib/format';
import { NativeSelect } from './NativeSelect';

interface TeamViewProps {
  dark: boolean;
  projects: Project[];
  supabase?: SupabaseSettings;
  onOpenSupabase: () => void;
}

export const TeamView: React.FC<TeamViewProps> = ({
  dark,
  projects,
  supabase,
  onOpenSupabase,
}) => {
  const api = getOrbitAPI();
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [invites, setInvites] = useState<WorkspaceInvite[]>([]);
  const [loading, setLoading] = useState(false);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'member' | 'starter'>('member');
  const [allProjectsAccess, setAllProjectsAccess] = useState(true);
  const [selectedProjIds, setSelectedProjIds] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const isLoggedIn = Boolean(supabase?.userEmail && supabase?.workspaceId);

  const loadTeam = useCallback(async () => {
    if (!isLoggedIn) return;
    setLoading(true);
    try {
      const res = await api.listTeamMembers();
      if (res.ok) {
        setMembers(res.members);
        setInvites(res.invites);
      }
    } finally {
      setLoading(false);
    }
  }, [api, isLoggedIn]);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setMsg(null);
    const allowed = allProjectsAccess ? null : Array.from(selectedProjIds);
    const res = await api.inviteTeamMember(inviteEmail.trim(), inviteRole, allowed);
    setMsg({ ok: res.ok, text: res.message });
    if (res.ok) {
      setInviteEmail('');
      await loadTeam();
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

  if (!isLoggedIn) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className={`${cardClass} max-w-md text-center space-y-4 p-8`}>
          <div className="w-14 h-14 rounded-2xl bg-[#E8F0FE] text-[#0B57D0] flex items-center justify-center mx-auto">
            <Users className="w-7 h-7" />
          </div>
          <h2 className="font-display font-semibold text-[19px]">Equipe & Permissões (RBAC)</h2>
          <p className={`text-[13.5px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
            Entre na sua conta Orbit Cloud para convidar colaboradores, controlar acesso por projeto e ativar a trava de sessão em tempo real.
          </p>
          <button
            onClick={onOpenSupabase}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-[13.5px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer"
          >
            <Cloud className="w-4 h-4" />
            Entrar na Conta Orbit
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-7 py-6 space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-semibold text-[22px] tracking-tight">
            Equipe & Permissões
          </h1>
          <p className={`text-[13px] ${dark ? 'text-[#8E918F]' : 'text-[#5F6368]'}`}>
            Workspace: <strong>{supabase?.workspaceName}</strong> • Convide membros e defina o acesso por projeto.
          </p>
        </div>
        <button
          onClick={loadTeam}
          disabled={loading}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-medium border cursor-pointer ${
            dark ? 'border-[#3C4043] hover:bg-[#282A2C]' : 'border-[#D2D6DC] bg-white hover:bg-[#F0F4F9]'
          }`}
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {/* Role Permissions Matrix */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            role: 'Proprietário (Owner)',
            color: '#F29900',
            desc: 'Controle total do workspace, equipe, nuvem e exclusão.',
          },
          {
            role: 'Administrador (Admin)',
            color: '#0B57D0',
            desc: 'Gerencia membros, projetos, proxies, backups e perfis.',
          },
          {
            role: 'Operador (Member)',
            color: '#1E8E3E',
            desc: 'Cria, edita, faz backup e abre perfis nos projetos liberados.',
          },
          {
            role: 'Somente Abrir (Starter)',
            color: '#9334E6',
            desc: 'Acesso restrito para abrir perfis atribuídos sem alterar configs.',
          },
        ].map((item) => (
          <div
            key={item.role}
            className={`rounded-2xl border p-3.5 space-y-1 ${
              dark ? 'bg-[#1E1F20] border-[#2E3032]' : 'bg-white border-[#E1E5EB]'
            }`}
          >
            <div className="flex items-center gap-2 text-[12.5px] font-semibold">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span>{item.role}</span>
            </div>
            <p className="text-[11.5px] opacity-70 leading-snug">{item.desc}</p>
          </div>
        ))}
      </div>

      {/* Invite Form */}
      <form onSubmit={handleInvite} className={`${cardClass} space-y-4`}>
        <div className="flex items-center gap-2 font-display font-semibold text-[15px]">
          <UserPlus className="w-5 h-5 text-[#0B57D0]" />
          <span>Convidar Novo Membro</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6">
            <label className="block text-[12px] font-medium mb-1 opacity-75">E-mail do Colaborador *</label>
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colaborador@empresa.com"
              className={inputClass}
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[12px] font-medium mb-1 opacity-75">Função</label>
            <NativeSelect
              dark={dark}
              value={inviteRole}
              onChange={(val) => setInviteRole(val as 'admin' | 'member' | 'starter')}
              options={[
                { value: 'starter', label: 'Somente Abrir', sublabel: 'Apenas abre perfis atribuídos', dotColor: '#9334E6' },
                { value: 'member', label: 'Operador', sublabel: 'Cria, edita e abre perfis', dotColor: '#1E8E3E' },
                { value: 'admin', label: 'Administrador', sublabel: 'Gerencia equipe e projetos', dotColor: '#0B57D0' },
              ]}
            />
          </div>
          <div className="md:col-span-3 flex items-end">
            <button
              type="submit"
              className="w-full py-2.5 rounded-full text-[13.5px] font-semibold bg-[#0B57D0] text-white hover:bg-[#0842A0] cursor-pointer"
            >
              Enviar Convite
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <label className="inline-flex items-center gap-2 text-[13px] cursor-pointer">
            <input
              type="checkbox"
              checked={allProjectsAccess}
              onChange={(e) => setAllProjectsAccess(e.target.checked)}
              className="w-4 h-4 accent-[#0B57D0]"
            />
            <span>Acesso a todos os projetos do workspace</span>
          </label>

          {!allProjectsAccess && (
            <div className="flex flex-wrap gap-2 pt-1">
              {projects.map((p) => {
                const active = selectedProjIds.has(p.id);
                return (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() =>
                      setSelectedProjIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(p.id)) next.delete(p.id);
                        else next.add(p.id);
                        return next;
                      })
                    }
                    className={`px-3 py-1 rounded-full text-[12px] font-medium border cursor-pointer ${
                      active
                        ? 'bg-[#D3E3FD] border-[#0B57D0] text-[#041E49]'
                        : dark
                          ? 'border-[#3C4043] text-[#C4C7C5]'
                          : 'border-[#D2D6DC] text-[#444746]'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {msg && (
          <div
            className={`flex items-center gap-2 text-[12.5px] font-medium ${
              msg.ok ? 'text-[#1E8E3E]' : 'text-[#D93025]'
            }`}
          >
            {msg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {msg.text}
          </div>
        )}
      </form>

      {/* Active Members */}
      <div className={cardClass}>
        <h2 className="font-display font-semibold text-[15.5px] mb-3.5">
          Membros Ativos ({members.length})
        </h2>
        <div className="divide-y divide-current/10">
          {members.map((m) => (
            <div key={m.id} className="py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[#0B57D0] text-white flex items-center justify-center font-bold text-[13px] shrink-0">
                  {(m.userEmail || 'U')[0].toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="font-medium text-[13.5px] truncate">{m.userEmail}</div>
                  <div className="text-[11.5px] opacity-65">
                    {m.allowedProjectIds ? `${m.allowedProjectIds.length} projeto(s)` : 'Todos os projetos'} • Desde{' '}
                    {formatRelativeDate(m.createdAt)}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold px-2.5 py-1 rounded-full bg-[#E8F0FE] text-[#0B57D0] dark:bg-[#004A77] dark:text-[#C2E7FF] uppercase">
                  <Shield className="w-3 h-3" />
                  {m.role}
                </span>
                {m.role !== 'owner' && (
                  <button
                    onClick={async () => {
                      await api.removeTeamMember(m.id);
                      await loadTeam();
                    }}
                    className="p-1.5 rounded-full text-[#D93025] hover:bg-[#D93025]/10 cursor-pointer"
                    title="Remover membro"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Pending Invites */}
      {invites.length > 0 && (
        <div className={cardClass}>
          <h2 className="font-display font-semibold text-[15.5px] mb-3">
            Convites Pendentes ({invites.length})
          </h2>
          <div className="divide-y divide-current/10">
            {invites.map((inv) => (
              <div key={inv.id} className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                <div className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 opacity-60" />
                  <span>{inv.email}</span>
                  <span className="text-[11px] uppercase font-semibold px-2 py-0.5 rounded-full bg-[#FEF7E0] text-[#B06000]">
                    {inv.role}
                  </span>
                </div>
                <button
                  onClick={async () => {
                    await api.revokeTeamInvite(inv.id);
                    await loadTeam();
                  }}
                  className="text-[12px] text-[#D93025] hover:underline cursor-pointer"
                >
                  Revogar
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
