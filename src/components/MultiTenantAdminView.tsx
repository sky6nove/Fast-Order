import React, { useState, useEffect, useCallback } from 'react';
import { useStore } from '../context/StoreContext';
import { TenantCompany, ServerPerformanceStats } from '../types';
import { buildTenantUrl, sanitizeTenantSlug } from '../utils/tenantClient';
import { getOperationalUrl } from '../utils/securityTokens';
import {
  Building2,
  Plus,
  Search,
  ExternalLink,
  Copy,
  Check,
  Power,
  Trash2,
  Edit3,
  Cpu,
  Activity,
  Clock,
  MessageSquare,
  ShoppingBag,
  Package,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
  ArrowRightLeft,
  X,
  User,
  KeyRound,
  Phone,
  Calendar,
  DollarSign,
  Layers,
  Globe,
  CheckCircle2,
  Ban,
} from 'lucide-react';

export const MultiTenantAdminView: React.FC = () => {
  const { activeTenantSlug, isSuperAdmin, setActiveTab } = useStore();
  const [tenants, setTenants] = useState<TenantCompany[]>([]);
  const [performance, setPerformance] = useState<ServerPerformanceStats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Create / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingTenant, setEditingTenant] = useState<TenantCompany | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Form fields
  const [nome, setNome] = useState<string>('');
  const [slug, setSlug] = useState<string>('');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState<boolean>(false);
  const [responsavel, setResponsavel] = useState<string>('');
  const [whatsappContato, setWhatsappContato] = useState<string>('');
  const [documento, setDocumento] = useState<string>('');
  const [plano, setPlano] = useState<'mensal' | 'trimestral' | 'anual' | 'vitalicio' | 'teste'>('mensal');
  const [valorMensalidade, setValorMensalidade] = useState<string>('149.90');
  const [vencimento, setVencimento] = useState<string>('Todo dia 10');
  const [observacoes, setObservacoes] = useState<string>('');
  const [templateMode, setTemplateMode] = useState<'blank' | 'demo' | 'clone'>('blank');
  const [cloneFromSlug, setCloneFromSlug] = useState<string>('default');
  const [adminUsername, setAdminUsername] = useState<string>('admin');
  const [adminPassword, setAdminPassword] = useState<string>('admin');

  // Delete confirmation modal
  const [deletingTenant, setDeletingTenant] = useState<TenantCompany | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const fetchTenantsData = useCallback(async (quiet = false) => {
    if (!isSuperAdmin || activeTenantSlug !== 'default') {
      setLoading(false);
      return;
    }
    if (!quiet) setLoading(true);
    try {
      const res = await fetch('/api/tenants');
      if (res.ok) {
        const data = await res.json();
        if (data && data.success) {
          setTenants(Array.isArray(data.tenants) ? data.tenants : []);
          if (data.performance) {
            setPerformance(data.performance);
          }
        }
      }
    } catch (err) {
      console.error('Erro ao carregar empresas:', err);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTenantsData(false);
    const interval = setInterval(() => {
      fetchTenantsData(true);
    }, 8000);
    return () => clearInterval(interval);
  }, [fetchTenantsData]);

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2000);
  };

  const openCreateModal = () => {
    setEditingTenant(null);
    setNome('');
    setSlug('');
    setSlugManuallyEdited(false);
    setResponsavel('');
    setWhatsappContato('');
    setDocumento('');
    setPlano('mensal');
    setValorMensalidade('149.90');
    setVencimento('Todo dia 10');
    setObservacoes('');
    setTemplateMode('blank');
    setCloneFromSlug('default');
    setAdminUsername('admin');
    setAdminPassword('admin');
    setIsModalOpen(true);
  };

  const openEditModal = (t: TenantCompany) => {
    setEditingTenant(t);
    setNome(t.nome || '');
    setSlug(t.slug || '');
    setSlugManuallyEdited(true);
    setResponsavel(t.responsavel || '');
    setWhatsappContato(t.whatsappContato || '');
    setDocumento(t.documento || '');
    setPlano(t.plano || 'mensal');
    setValorMensalidade(t.valorMensalidade !== undefined ? String(t.valorMensalidade) : '0');
    setVencimento(t.vencimento || '');
    setObservacoes(t.observacoes || '');
    setIsModalOpen(true);
  };

  const handleNomeChange = (val: string) => {
    setNome(val);
    if (!editingTenant && !slugManuallyEdited) {
      const autoSlug = sanitizeTenantSlug(val);
      setSlug(autoSlug === 'default' ? '' : autoSlug);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) {
      showToast('error', 'Informe o nome da empresa.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingTenant) {
        const res = await fetch(`/api/tenants/${encodeURIComponent(editingTenant.slug)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nome: nome.trim(),
            responsavel: responsavel.trim(),
            whatsappContato: whatsappContato.trim(),
            documento: documento.trim(),
            plano,
            valorMensalidade: parseFloat(valorMensalidade.replace(',', '.')) || 0,
            vencimento: vencimento.trim(),
            observacoes: observacoes.trim(),
          }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setTenants(data.tenants || []);
          if (data.performance) setPerformance(data.performance);
          setIsModalOpen(false);
          showToast('success', `Dados da empresa "${nome.trim()}" atualizados com sucesso!`);
        } else {
          showToast('error', data.error || 'Erro ao atualizar empresa.');
        }
      } else {
        const cleanSlug = sanitizeTenantSlug(slug || nome);
        if (!cleanSlug || cleanSlug === 'default') {
          showToast('error', 'Escolha um identificador (URL) válido para a nova empresa.');
          setIsSubmitting(false);
          return;
        }

        const res = await fetch('/api/tenants', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nome: nome.trim(),
            slug: cleanSlug,
            responsavel: responsavel.trim(),
            whatsappContato: whatsappContato.trim(),
            documento: documento.trim(),
            plano,
            valorMensalidade: parseFloat(valorMensalidade.replace(',', '.')) || 0,
            vencimento: vencimento.trim(),
            observacoes: observacoes.trim(),
            templateMode,
            cloneFromSlug,
            adminUsername: adminUsername.trim() || 'admin',
            adminPassword: adminPassword.trim() || 'admin',
          }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setTenants(data.tenants || []);
          if (data.performance) setPerformance(data.performance);
          setIsModalOpen(false);
          showToast('success', `Empresa "${nome.trim()}" criada com sucesso no mesmo serviço PM2!`);
        } else {
          showToast('error', data.error || 'Erro ao criar empresa.');
        }
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Erro de comunicação com o servidor.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (t: TenantCompany) => {
    if (t.slug === 'default') return;
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(t.slug)}/toggle-status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ativo: !t.ativo }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTenants(data.tenants || []);
        if (data.performance) setPerformance(data.performance);
        showToast(
          'success',
          !t.ativo
            ? `Acesso da empresa "${t.nome}" foi REATIVADO!`
            : `Empresa "${t.nome}" foi SUSPENSA temporariamente.`
        );
      } else {
        showToast('error', data.error || 'Não foi possível alterar o status.');
      }
    } catch {
      showToast('error', 'Erro ao alterar status da empresa.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTenant || deletingTenant.slug === 'default') return;
    try {
      const target = deletingTenant;
      setDeletingTenant(null);
      const res = await fetch(`/api/tenants/${encodeURIComponent(target.slug)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTenants(data.tenants || []);
        if (data.performance) setPerformance(data.performance);
        showToast('success', `Empresa "${target.nome}" excluída permanentemente.`);
      } else {
        showToast('error', data.error || 'Erro ao excluir empresa.');
      }
    } catch {
      showToast('error', 'Erro ao excluir empresa.');
    }
  };

  const formatUptime = (seconds: number) => {
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (d > 0) return `${d}d ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m ${seconds % 60}s`;
  };

  const filteredTenants = tenants.filter((t) => {
    if (statusFilter === 'active' && !t.ativo) return false;
    if (statusFilter === 'suspended' && t.ativo) return false;
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      t.nome.toLowerCase().includes(q) ||
      t.slug.toLowerCase().includes(q) ||
      (t.responsavel || '').toLowerCase().includes(q) ||
      (t.documento || '').toLowerCase().includes(q)
    );
  });

  const totalMonthlyRevenue = tenants
    .filter((t) => t.ativo && !t.isDefault)
    .reduce((acc, t) => acc + (Number(t.valorMensalidade) || 0), 0);

  if (!isSuperAdmin || activeTenantSlug !== 'default') {
    return (
      <div className="p-12 text-center max-w-md mx-auto mt-16">
        <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 border border-red-200 flex items-center justify-center mx-auto mb-4">
          <AlertCircle size={28} />
        </div>
        <h3 className="text-xl font-serif font-bold text-stone-900 mb-1">Acesso Exclusivo do Super Admin</h3>
        <p className="text-xs text-stone-500 mb-6">
          A Central Multi-Empresas é restrita exclusivamente ao Super Administrador da Loja Matriz Principal.
        </p>
        <button
          onClick={() => setActiveTab('dashboard')}
          className="px-4 py-2 bg-stone-900 text-white rounded-xl text-xs font-bold hover:bg-stone-800 transition-colors cursor-pointer"
        >
          Voltar ao Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-stone-200/80 shadow-xs">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#D94B2B]/10 text-[#D94B2B] text-xs font-bold uppercase tracking-wider mb-2">
            <Building2 size={14} />
            <span>Arquitetura Multi-Tenant (Mesmo Processo PM2)</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-serif font-bold text-stone-900">
            Central Multi-Empresas & SaaS
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            Cadastre e gerencie múltiplos restaurantes de donos diferentes no mesmo servidor PM2 com isolamento total de dados, cardápio, caixa e WhatsApp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => fetchTenantsData(false)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 text-xs font-bold transition-colors cursor-pointer"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>Atualizar</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D94B2B] hover:bg-[#c23e20] text-white text-sm font-bold shadow-sm transition-all cursor-pointer"
          >
            <Plus size={18} />
            <span>Nova Empresa / Cliente</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-sm font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle size={18} className="text-red-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="text-stone-400 hover:text-stone-700 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* PM2 & Server Real-Time Performance Monitor */}
      {performance && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-stone-200/80 shadow-xs flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/60 flex items-center justify-center shrink-0">
              <Cpu size={22} />
            </div>
            <div>
              <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
                Memória RAM (1 Serviço PM2)
              </p>
              <p className="text-xl font-bold text-stone-900 mt-0.5">
                {performance.memoryRssMb} MB <span className="text-xs font-normal text-stone-500">(Heap: {performance.memoryHeapUsedMb} MB)</span>
              </p>
              <p className="text-[11px] text-emerald-600 font-semibold mt-1 flex items-center gap-1">
                <Activity size={12} />
                <span>Performance Excelente • Baixo Consumo</span>
              </p>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-stone-200/80 shadow-xs flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 border border-blue-200/60 flex items-center justify-center shrink-0">
              <Building2 size={22} />
            </div>
            <div>
              <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
                Empresas no Mesmo PM2
              </p>
              <p className="text-xl font-bold text-stone-900 mt-0.5">
                {performance.activeTenantsCount} Ativas{' '}
                <span className="text-xs font-normal text-stone-500">
                  / {performance.totalTenantsCount} total
                </span>
              </p>
              <p className="text-[11px] text-stone-500 mt-1">
                Loja aberta agora: <strong className="text-stone-800">{activeTenantSlug}</strong>
              </p>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-stone-200/80 shadow-xs flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/60 flex items-center justify-center shrink-0">
              <DollarSign size={22} />
            </div>
            <div>
              <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
                Receita Mensal Recorrente
              </p>
              <p className="text-xl font-bold text-stone-900 mt-0.5">
                R$ {totalMonthlyRevenue.toFixed(2).replace('.', ',')}
              </p>
              <p className="text-[11px] text-stone-500 mt-1">
                {performance.connectedWhatsappCount} WhatsApp(s) conectado(s)
              </p>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-stone-200/80 shadow-xs flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 border border-purple-200/60 flex items-center justify-center shrink-0">
              <Clock size={22} />
            </div>
            <div>
              <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
                Uptime do Servidor Node
              </p>
              <p className="text-xl font-bold text-stone-900 mt-0.5">
                {formatUptime(performance.uptimeSeconds)}
              </p>
              <p className="text-[11px] text-stone-500 mt-1">
                Node {performance.nodeVersion} • {performance.platform}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar empresa por nome, slug (URL), dono ou CNPJ/CPF..."
            className="w-full pl-10 pr-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm outline-none focus:border-[#D94B2B] focus:bg-white transition-all"
          />
        </div>

        <div className="flex items-center gap-1.5 bg-stone-100 p-1 rounded-xl">
          {[
            { id: 'all', label: `Todas (${tenants.length})` },
            { id: 'active', label: `Ativas (${tenants.filter((t) => t.ativo).length})` },
            { id: 'suspended', label: `Suspensas (${tenants.filter((t) => !t.ativo).length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Companies Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {filteredTenants.map((tenant) => {
          const isCurrent = activeTenantSlug === tenant.slug;
          const adminUrl = buildTenantUrl(tenant.slug, undefined, 'dashboard');
          const deliveryUrl = getOperationalUrl(
            'delivery',
            tenant.stats?.deliveryToken || 'dlv_6b4c8e2a0f1d9e5b7c3a1f4e5b8',
            tenant.slug
          );
          const totemUrl = getOperationalUrl(
            'totem',
            tenant.stats?.totemToken || 'ttm_8f93a7c2b5e1d4a0f6b3c9e2d5a8',
            tenant.slug
          );
          const cozinhaUrl = getOperationalUrl(
            'cozinha',
            tenant.stats?.cozinhaToken || 'kds_7e1b4c9a2f6d8b0c5e3f1a7b9c2',
            tenant.slug
          );

          return (
            <div
              key={tenant.id || tenant.slug}
              className={`bg-white rounded-2xl border transition-all p-6 flex flex-col justify-between gap-5 ${
                isCurrent
                  ? 'border-[#D94B2B] ring-2 ring-[#D94B2B]/15 shadow-md'
                  : !tenant.ativo
                  ? 'border-red-200 bg-red-50/20 opacity-90'
                  : 'border-stone-200/90 shadow-xs hover:border-stone-300'
              }`}
            >
              <div>
                {/* Top Badges & Actions */}
                <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                        tenant.ativo
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-red-100 text-red-800 border border-red-200'
                      }`}
                    >
                      {tenant.ativo ? <CheckCircle2 size={12} /> : <Ban size={12} />}
                      {tenant.ativo ? 'Ativa' : 'Suspensa'}
                    </span>

                    {tenant.isDefault && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-stone-900 text-white">
                        <ShieldCheck size={12} />
                        Matriz Principal
                      </span>
                    )}

                    {isCurrent && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[#D94B2B] text-white">
                        Loja Aberta Nesta Aba
                      </span>
                    )}

                    {tenant.plano && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-stone-100 text-stone-700 border border-stone-200 uppercase">
                        Plano {tenant.plano}
                        {tenant.valorMensalidade
                          ? ` • R$ ${Number(tenant.valorMensalidade).toFixed(2).replace('.', ',')}`
                          : ''}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(tenant)}
                      className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer"
                      title="Editar informações da empresa"
                    >
                      <Edit3 size={16} />
                    </button>

                    {!tenant.isDefault && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(tenant)}
                          className={`p-2 rounded-lg transition-colors cursor-pointer ${
                            tenant.ativo
                              ? 'text-amber-600 hover:bg-amber-50'
                              : 'text-emerald-600 hover:bg-emerald-50'
                          }`}
                          title={tenant.ativo ? 'Suspender / Bloquear acesso da empresa' : 'Reativar acesso da empresa'}
                        >
                          <Power size={16} />
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeletingTenant(tenant)}
                          className="p-2 rounded-lg text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
                          title="Excluir empresa"
                        >
                          <Trash2 size={16} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Company Name & Slug */}
                <div className="mb-4">
                  <h3 className="text-xl font-serif font-bold text-stone-900 flex items-center gap-2">
                    {tenant.nome}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500 mt-1">
                    <span className="inline-flex items-center gap-1 font-mono bg-stone-100 px-2 py-0.5 rounded text-stone-700">
                      <Globe size={12} className="text-[#D94B2B]" />
                      {tenant.slug === 'default' ? 'URL Raiz (/)' : `/${tenant.slug}`}
                    </span>
                    {tenant.responsavel && (
                      <span>
                        Dono: <strong className="text-stone-700">{tenant.responsavel}</strong>
                      </span>
                    )}
                    {tenant.whatsappContato && <span>WhatsApp: {tenant.whatsappContato}</span>}
                    {tenant.vencimento && <span>Vencimento: {tenant.vencimento}</span>}
                  </div>
                </div>

                {/* Live Operational Metrics */}
                <div className="grid grid-cols-3 gap-2.5 p-3 rounded-xl bg-stone-50 border border-stone-200/70 mb-4">
                  <div className="flex items-center gap-2">
                    <Package size={16} className="text-stone-400 shrink-0" />
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-stone-400">Produtos</p>
                      <p className="text-sm font-bold text-stone-800">{tenant.stats?.totalProducts ?? 0}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <ShoppingBag size={16} className="text-stone-400 shrink-0" />
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-stone-400">Pedidos (Hoje)</p>
                      <p className="text-sm font-bold text-stone-800">
                        {tenant.stats?.totalOrders ?? 0}{' '}
                        <span className="text-xs font-semibold text-[#D94B2B]">
                          ({tenant.stats?.ordersToday ?? 0} hoje)
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <MessageSquare
                      size={16}
                      className={
                        tenant.stats?.whatsappStatus === 'connected'
                          ? 'text-emerald-500 shrink-0'
                          : 'text-stone-400 shrink-0'
                      }
                    />
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-stone-400">WhatsApp</p>
                      <p
                        className={`text-xs font-bold ${
                          tenant.stats?.whatsappStatus === 'connected'
                            ? 'text-emerald-600'
                            : 'text-stone-600'
                        }`}
                      >
                        {tenant.stats?.whatsappStatus === 'connected' ? 'Conectado' : 'Desconectado'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Quick Copyable Links for this Tenant */}
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                    Links Exclusivos desta Empresa
                  </p>

                  {/* Admin / PDV Link */}
                  <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-stone-50 border border-stone-200/80 text-xs">
                    <div className="min-w-0 flex-1">
                      <span className="font-bold text-stone-700 block">Painel Admin & PDV:</span>
                      <span className="text-stone-500 truncate block font-mono text-[11px]">{adminUrl}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopy(adminUrl, `admin-${tenant.slug}`)}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 text-stone-700 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === `admin-${tenant.slug}` ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                        <span>{copiedKey === `admin-${tenant.slug}` ? 'Copiado' : 'Copiar'}</span>
                      </button>
                      <a
                        href={adminUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 text-stone-700"
                        title="Abrir Painel em nova aba"
                      >
                        <ExternalLink size={13} />
                      </a>
                    </div>
                  </div>

                  {/* Delivery Link */}
                  <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-stone-50 border border-stone-200/80 text-xs">
                    <div className="min-w-0 flex-1">
                      <span className="font-bold text-stone-700 block">Cardápio Delivery (Clientes):</span>
                      <span className="text-stone-500 truncate block font-mono text-[11px]">{deliveryUrl}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopy(deliveryUrl, `dlv-${tenant.slug}`)}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 text-stone-700 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === `dlv-${tenant.slug}` ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                        <span>{copiedKey === `dlv-${tenant.slug}` ? 'Copiado' : 'Copiar'}</span>
                      </button>
                      <a
                        href={deliveryUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 text-stone-700"
                        title="Abrir Cardápio Delivery em nova aba"
                      >
                        <ExternalLink size={13} />
                      </a>
                    </div>
                  </div>

                  {/* Totem & Cozinha Row */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(totemUrl, `ttm-${tenant.slug}`)}
                      className="px-3 py-1.5 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-200/80 text-stone-700 text-xs font-semibold flex items-center justify-between cursor-pointer"
                    >
                      <span>Link Totem</span>
                      {copiedKey === `ttm-${tenant.slug}` ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy(cozinhaUrl, `kds-${tenant.slug}`)}
                      className="px-3 py-1.5 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-200/80 text-stone-700 text-xs font-semibold flex items-center justify-between cursor-pointer"
                    >
                      <span>Link Cozinha (KDS)</span>
                      {copiedKey === `kds-${tenant.slug}` ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Open Store Panel Action */}
              <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
                {tenant.isDefault ? (
                  <div className="w-full py-2.5 px-4 rounded-xl bg-stone-100 text-stone-700 text-xs font-bold text-center">
                    ✓ Matriz Principal (Super Admin)
                  </div>
                ) : (
                  <a
                    href={adminUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-[#D94B2B] text-white text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ExternalLink size={15} />
                    <span>Abrir Painel de "{tenant.nome}" em Nova Aba</span>
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Company Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 md:p-7 shadow-2xl border border-stone-200 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-stone-100 mb-5">
              <div>
                <h2 className="text-xl font-serif font-bold text-stone-900">
                  {editingTenant ? `Editar Empresa: ${editingTenant.nome}` : 'Cadastrar Nova Empresa (Multi-Tenant)'}
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  {editingTenant
                    ? 'Atualize os dados contratuais e de identificação desta empresa.'
                    : 'Cria uma nova loja 100% isolada rodando no mesmo serviço PM2.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Nome da Loja / Restaurante *
                  </label>
                  <input
                    type="text"
                    required
                    value={nome}
                    onChange={(e) => handleNomeChange(e.target.value)}
                    placeholder="Ex: Pizzaria Dom João"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Identificador na URL (Slug) *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingTenant)}
                    value={slug}
                    onChange={(e) => {
                      setSlugManuallyEdited(true);
                      setSlug(sanitizeTenantSlug(e.target.value));
                    }}
                    placeholder="Ex: pizzaria-dom-joao"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm font-mono outline-none focus:border-[#D94B2B] disabled:bg-stone-100 disabled:text-stone-500"
                  />
                  <p className="text-[11px] text-stone-400 mt-1">
                    Link direto da empresa: <code className="text-stone-600">/{slug || 'nome-da-loja'}</code>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Nome do Dono / Responsável
                  </label>
                  <div className="relative">
                    <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                    <input
                      type="text"
                      value={responsavel}
                      onChange={(e) => setResponsavel(e.target.value)}
                      placeholder="Ex: João Silva"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    WhatsApp do Responsável
                  </label>
                  <div className="relative">
                    <Phone size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                    <input
                      type="text"
                      value={whatsappContato}
                      onChange={(e) => setWhatsappContato(e.target.value)}
                      placeholder="Ex: (13) 99999-9999"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    CNPJ / CPF (Opcional)
                  </label>
                  <input
                    type="text"
                    value={documento}
                    onChange={(e) => setDocumento(e.target.value)}
                    placeholder="00.000.000/0001-00"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Plano de Assinatura
                  </label>
                  <select
                    value={plano}
                    onChange={(e) => setPlano(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B] bg-white"
                  >
                    <option value="mensal">Mensal</option>
                    <option value="trimestral">Trimestral</option>
                    <option value="anual">Anual</option>
                    <option value="teste">Período de Teste</option>
                    <option value="vitalicio">Vitalício / Próprio</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Valor da Mensalidade (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={valorMensalidade}
                    onChange={(e) => setValorMensalidade(e.target.value)}
                    placeholder="149.90"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Vencimento
                  </label>
                  <div className="relative">
                    <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                    <input
                      type="text"
                      value={vencimento}
                      onChange={(e) => setVencimento(e.target.value)}
                      placeholder="Ex: Todo dia 10"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                    />
                  </div>
                </div>
              </div>

              {!editingTenant && (
                <>
                  {/* Cardápio Initial Template */}
                  <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
                    <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Layers size={14} className="text-[#D94B2B]" />
                      <span>Como deseja iniciar o cardápio desta nova empresa?</span>
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {[
                        {
                          id: 'blank',
                          title: 'Cardápio em Branco',
                          desc: 'Zero produtos, pronto para cadastrar do zero.',
                        },
                        {
                          id: 'demo',
                          title: 'Cardápio Demonstrativo',
                          desc: 'Inicia com produtos e categorias de exemplo.',
                        },
                        {
                          id: 'clone',
                          title: 'Clonar de Outra Loja',
                          desc: 'Copia produtos e categorias de uma loja existente.',
                        },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setTemplateMode(opt.id as any)}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                            templateMode === opt.id
                              ? 'border-[#D94B2B] bg-[#D94B2B]/5 ring-1 ring-[#D94B2B]'
                              : 'border-stone-200 bg-white hover:border-stone-300'
                          }`}
                        >
                          <p className="text-xs font-bold text-stone-900">{opt.title}</p>
                          <p className="text-[11px] text-stone-500 mt-0.5 leading-snug">{opt.desc}</p>
                        </button>
                      ))}
                    </div>

                    {templateMode === 'clone' && (
                      <div className="pt-2">
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Selecione a empresa de origem para copiar o cardápio:
                        </label>
                        <select
                          value={cloneFromSlug}
                          onChange={(e) => setCloneFromSlug(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                        >
                          {tenants.map((t) => (
                            <option key={t.slug} value={t.slug}>
                              {t.nome} ({t.slug}) — {t.stats?.totalProducts ?? 0} produtos
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Initial Admin Credentials for the New Company */}
                  <div className="p-4 rounded-xl bg-stone-50 border border-stone-200">
                    <p className="text-xs font-bold text-stone-800 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                      <KeyRound size={14} className="text-[#D94B2B]" />
                      <span>Login Inicial do Administrador da Nova Loja</span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-stone-600 mb-1">
                          Usuário Admin da Loja
                        </label>
                        <input
                          type="text"
                          required
                          value={adminUsername}
                          onChange={(e) => setAdminUsername(e.target.value)}
                          placeholder="admin"
                          className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-600 mb-1">
                          Senha Inicial
                        </label>
                        <input
                          type="text"
                          required
                          value={adminPassword}
                          onChange={(e) => setAdminPassword(e.target.value)}
                          placeholder="admin"
                          className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-stone-300 text-stone-700 text-xs font-bold hover:bg-stone-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-[#D94B2B] hover:bg-[#c23e20] text-white text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting
                    ? 'Salvando...'
                    : editingTenant
                    ? 'Salvar Alterações'
                    : 'Criar Empresa Agora'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingTenant && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 text-center">
            <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-3">
              <Trash2 size={24} />
            </div>
            <h3 className="text-lg font-serif font-bold text-stone-900">
              Excluir "{deletingTenant.nome}"?
            </h3>
            <p className="text-xs text-stone-500 mt-1 mb-5 leading-relaxed">
              Esta ação apagará a pasta isolada de dados (<code className="text-stone-700">data/tenants/{deletingTenant.slug}</code>), incluindo produtos, pedidos e sessão do WhatsApp desta empresa.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setDeletingTenant(null)}
                className="px-4 py-2.5 rounded-xl border border-stone-300 text-stone-700 text-xs font-bold hover:bg-stone-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                Sim, Excluir Empresa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
