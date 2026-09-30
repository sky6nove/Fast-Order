import React, { useState, useEffect, useCallback } from 'react';
import { useStore } from '../context/StoreContext';
import { TenantCompany, ServerPerformanceStats, SaasCentralSettings, SaasInvoiceRecord } from '../types';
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
  Settings,
  Wallet,
  QrCode,
  Receipt,
  Lock,
  Unlock,
  Send,
  Eye,
  EyeOff,
  Save,
  Sparkles,
} from 'lucide-react';

const INITIAL_SAAS_SETTINGS: SaasCentralSettings = {
  nomePlataforma: 'Central SaaS Multi-Empresas',
  whatsappSuporte: '',
  mercadoPagoAccessToken: '',
  mercadoPagoPublicKey: '',
  pixChave: '',
  pixFavorecido: '',
  pixBanco: '',
  valorMensalidadePadrao: 149.9,
  diaVencimentoPadrao: 10,
  bloqueioAutomaticoInadimplencia: false,
  diasToleranciaAtraso: 5,
  desbloqueioAutomaticoAposPagamento: true,
  permitirPagamentoNaTelaDeBloqueio: true,
  mensagemCobrancaWhatsapp:
    'Olá *{responsavel}*! Tudo bem?\n\nSegue a fatura da mensalidade do sistema *{plataforma}* referente à empresa *{empresa}*:\n💰 *Valor:* R$ {valor}\n📅 *Vencimento:* {vencimento}\n\nPara pagamento instantâneo via PIX (liberação automática), utilize o código Copia e Cola abaixo:\n\n{pix_copia_cola}',
};

export const MultiTenantAdminView: React.FC = () => {
  const { activeTenantSlug, isSuperAdmin, setActiveTab } = useStore();
  const [activeSubTab, setActiveSubTab] = useState<'empresas' | 'financeiro' | 'configuracoes'>('empresas');
  const [tenants, setTenants] = useState<TenantCompany[]>([]);
  const [performance, setPerformance] = useState<ServerPerformanceStats | null>(null);
  const [saasSettings, setSaasSettings] = useState<SaasCentralSettings>(INITIAL_SAAS_SETTINGS);
  const [saasSettingsLoaded, setSaasSettingsLoaded] = useState<boolean>(false);
  const [saasInvoices, setSaasInvoices] = useState<SaasInvoiceRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [finFilter, setFinFilter] = useState<'all' | 'pendente' | 'atrasado' | 'em_dia' | 'bloqueadas'>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // SaaS Settings form state
  const [showMpToken, setShowMpToken] = useState<boolean>(false);
  const [isSavingSettings, setIsSavingSettings] = useState<boolean>(false);
  const [isTestingMp, setIsTestingMp] = useState<boolean>(false);
  const [mpTestInfo, setMpTestInfo] = useState<{ ok: boolean; text: string } | null>(null);

  // PIX Charge Modal state
  const [pixModalTenant, setPixModalTenant] = useState<TenantCompany | null>(null);
  const [pixChargeData, setPixChargeData] = useState<{
    qrCode: string;
    qrCodeBase64: string;
    paymentId: string;
    valor: number;
    referencia: string;
    provider: 'mercadopago' | 'manual';
  } | null>(null);
  const [isGeneratingPix, setIsGeneratingPix] = useState<boolean>(false);
  const [isCheckingPix, setIsCheckingPix] = useState<boolean>(false);

  // Manual Payment ("Dar Baixa") Modal state
  const [baixaModalTenant, setBaixaModalTenant] = useState<TenantCompany | null>(null);
  const [baixaValor, setBaixaValor] = useState<string>('');
  const [baixaReferencia, setBaixaReferencia] = useState<string>('');
  const [baixaMetodo, setBaixaMetodo] = useState<'pix_manual' | 'pix_mercadopago' | 'dinheiro' | 'transferencia' | 'cartao'>('pix_manual');
  const [baixaProximoVencimento, setBaixaProximoVencimento] = useState<string>('');
  const [baixaDesbloquear, setBaixaDesbloquear] = useState<boolean>(true);
  const [baixaObservacao, setBaixaObservacao] = useState<string>('');
  const [isSubmittingBaixa, setIsSubmittingBaixa] = useState<boolean>(false);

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
  const [proximoVencimentoField, setProximoVencimentoField] = useState<string>('');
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

  const safeJson = async (res: Response): Promise<any> => {
    try {
      const text = await res.text();
      if (!text) return null;
      const trimmed = text.trim();
      if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
        return null;
      }
      return JSON.parse(trimmed);
    } catch {
      return null;
    }
  };

  const fetchTenantsData = useCallback(async (quiet = false) => {
    if (!isSuperAdmin || activeTenantSlug !== 'default') {
      setLoading(false);
      return;
    }
    if (!quiet) setLoading(true);
    try {
      const res = await fetch('/api/tenants', {
        headers: { Accept: 'application/json' },
      });
      const data = await safeJson(res);
      if (res.ok && data && data.success) {
        setTenants(Array.isArray(data.tenants) ? data.tenants : []);
        if (data.performance) {
          setPerformance(data.performance);
        }
        if (data.saasSettings && (!quiet || !saasSettingsLoaded)) {
          setSaasSettings((prev) => ({ ...prev, ...data.saasSettings }));
          setSaasSettingsLoaded(true);
        }
        if (Array.isArray(data.saasInvoices)) {
          setSaasInvoices(data.saasInvoices);
        }
      }
    } catch {
      // Ignore transient network/reload errors during polling
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [isSuperAdmin, activeTenantSlug, saasSettingsLoaded]);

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
    setValorMensalidade(String(saasSettings.valorMensalidadePadrao || 149.9));
    setVencimento(`Todo dia ${saasSettings.diaVencimentoPadrao || 10}`);
    setProximoVencimentoField('');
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
    setProximoVencimentoField(t.proximoVencimento || '');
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
            proximoVencimento: proximoVencimentoField.trim() || undefined,
            observacoes: observacoes.trim(),
          }),
        });
        const data = await safeJson(res);
        if (res.ok && data?.success) {
          setTenants(data.tenants || []);
          if (data.performance) setPerformance(data.performance);
          setIsModalOpen(false);
          showToast('success', `Dados da empresa "${nome.trim()}" atualizados com sucesso!`);
        } else {
          showToast('error', data?.error || 'Erro ao atualizar empresa.');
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
            proximoVencimento: proximoVencimentoField.trim() || undefined,
            observacoes: observacoes.trim(),
            templateMode,
            cloneFromSlug,
            adminUsername: adminUsername.trim() || 'admin',
            adminPassword: adminPassword.trim() || 'admin',
          }),
        });
        const data = await safeJson(res);
        if (res.ok && data?.success) {
          setTenants(data.tenants || []);
          if (data.performance) setPerformance(data.performance);
          setIsModalOpen(false);
          showToast('success', `Empresa "${nome.trim()}" criada com sucesso no mesmo serviço PM2!`);
        } else {
          showToast('error', data?.error || 'Erro ao criar empresa.');
        }
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Erro de comunicação com o servidor.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (t: TenantCompany, motivoBloqueio?: string) => {
    if (t.slug === 'default') return;
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(t.slug)}/toggle-status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ativo: !t.ativo,
          motivoBloqueio: !t.ativo ? '' : motivoBloqueio || 'Bloqueio financeiro / administrativo',
        }),
      });
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        setTenants(data.tenants || []);
        if (data.performance) setPerformance(data.performance);
        showToast(
          'success',
          !t.ativo
            ? `Acesso da empresa "${t.nome}" foi DESBLOQUEADO e reativado!`
            : `Empresa "${t.nome}" foi BLOQUEADA / SUSPENSA.`
        );
      } else {
        showToast('error', data?.error || 'Não foi possível alterar o status.');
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
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        setTenants(data.tenants || []);
        if (data.performance) setPerformance(data.performance);
        showToast('success', `Empresa "${target.nome}" excluída permanentemente.`);
      } else {
        showToast('error', data?.error || 'Erro ao excluir empresa.');
      }
    } catch {
      showToast('error', 'Erro ao excluir empresa.');
    }
  };

  const formatDateBr = (isoOrDate?: string) => {
    if (!isoOrDate) return '—';
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) {
      const [y, m, d] = isoOrDate.split('-');
      return `${d}/${m}/${y}`;
    }
    return isoOrDate;
  };

  const handleGeneratePixCharge = async (t: TenantCompany) => {
    setPixModalTenant(t);
    setPixChargeData(null);
    setIsGeneratingPix(true);
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(t.slug)}/generate-pix`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          valor: Number(t.valorMensalidade) || saasSettings.valorMensalidadePadrao || 149.9,
        }),
      });
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        setPixChargeData({
          qrCode: data.qrCode,
          qrCodeBase64: data.qrCodeBase64,
          paymentId: data.paymentId,
          valor: data.valor,
          referencia: data.referencia,
          provider: data.provider,
        });
        fetchTenantsData(true);
      } else {
        showToast('error', data?.error || 'Erro ao gerar cobrança PIX.');
        setPixModalTenant(null);
      }
    } catch {
      showToast('error', 'Erro de conexão ao gerar cobrança PIX.');
      setPixModalTenant(null);
    } finally {
      setIsGeneratingPix(false);
    }
  };

  const handleCheckPixStatus = async () => {
    if (!pixModalTenant || !pixChargeData) return;
    setIsCheckingPix(true);
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(pixModalTenant.slug)}/check-pix-status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentId: pixChargeData.paymentId }),
      });
      const data = await safeJson(res);
      if (res.ok && data?.approved) {
        if (data.tenants) setTenants(data.tenants);
        if (data.saasInvoices) setSaasInvoices(data.saasInvoices);
        showToast('success', `Pagamento aprovado no Mercado Pago! Empresa "${pixModalTenant.nome}" liberada e em dia.`);
        setPixModalTenant(null);
        setPixChargeData(null);
      } else {
        showToast('error', 'Pagamento ainda aguarda confirmação no Mercado Pago (ou use Dar Baixa Manual).');
      }
    } catch {
      showToast('error', 'Erro ao consultar status no Mercado Pago.');
    } finally {
      setIsCheckingPix(false);
    }
  };

  const handleSendPixWhatsapp = async (t: TenantCompany, pixCode?: string, customValor?: number) => {
    const rawPhone = (t.whatsappContato || '').replace(/\D/g, '');
    if (!rawPhone) {
      showToast('error', `Cadastre o WhatsApp do responsável da empresa "${t.nome}" para enviar cobrança.`);
      return;
    }

    const valFormatted = Number(customValor ?? t.valorMensalidade ?? saasSettings.valorMensalidadePadrao ?? 0)
      .toFixed(2)
      .replace('.', ',');
    const vencFormatted = t.proximoVencimento ? formatDateBr(t.proximoVencimento) : t.vencimento || 'Todo dia 10';
    const copyPaste = pixCode || saasSettings.pixChave || 'Solicite a chave PIX ao suporte';

    const template =
      saasSettings.mensagemCobrancaWhatsapp || INITIAL_SAAS_SETTINGS.mensagemCobrancaWhatsapp;
    const message = template
      .replace(/\{responsavel\}/g, t.responsavel || t.nome)
      .replace(/\{empresa\}/g, t.nome)
      .replace(/\{plataforma\}/g, saasSettings.nomePlataforma || 'Central SaaS')
      .replace(/\{valor\}/g, valFormatted)
      .replace(/\{vencimento\}/g, vencFormatted)
      .replace(/\{pix_copia_cola\}/g, copyPaste);

    try {
      const res = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: rawPhone, message }),
      });
      const data = await safeJson(res);
      if (res.ok && data?.success && data.method === 'baileys') {
        showToast('success', `Cobrança enviada automaticamente no WhatsApp de ${t.responsavel || t.nome}!`);
      } else if (data?.waLink) {
        window.open(data.waLink, '_blank', 'noopener,noreferrer');
      } else {
        const clean = rawPhone.length <= 11 ? `55${rawPhone}` : rawPhone;
        window.open(`https://wa.me/${clean}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
      }
    } catch {
      const clean = rawPhone.length <= 11 ? `55${rawPhone}` : rawPhone;
      window.open(`https://wa.me/${clean}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
    }
  };

  const openBaixaModal = (t: TenantCompany) => {
    const monthNames = [
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
      'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
    ];
    const now = new Date();
    setBaixaModalTenant(t);
    setBaixaValor(String(Number(t.valorMensalidade) || saasSettings.valorMensalidadePadrao || 149.9));
    setBaixaReferencia(`Mensalidade ${monthNames[now.getMonth()]}/${now.getFullYear()}`);
    setBaixaMetodo('pix_manual');
    setBaixaProximoVencimento('');
    setBaixaDesbloquear(true);
    setBaixaObservacao('');
  };

  const handleConfirmBaixa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!baixaModalTenant) return;
    setIsSubmittingBaixa(true);
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(baixaModalTenant.slug)}/confirm-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          valor: parseFloat(baixaValor.replace(',', '.')) || 0,
          referencia: baixaReferencia.trim(),
          metodoPagamento: baixaMetodo,
          proximoVencimentoCustom: baixaProximoVencimento.trim() || undefined,
          desbloquearEmpresa: baixaDesbloquear,
          observacao: baixaObservacao.trim() || undefined,
        }),
      });
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        setTenants(data.tenants || []);
        if (data.saasInvoices) setSaasInvoices(data.saasInvoices);
        if (data.performance) setPerformance(data.performance);
        showToast(
          'success',
          `Recebimento confirmado para "${baixaModalTenant.nome}"! Próximo vencimento atualizado.`
        );
        setBaixaModalTenant(null);
        if (pixModalTenant?.slug === baixaModalTenant.slug) {
          setPixModalTenant(null);
        }
      } else {
        showToast('error', data?.error || 'Erro ao registrar recebimento.');
      }
    } catch {
      showToast('error', 'Erro de conexão ao registrar recebimento.');
    } finally {
      setIsSubmittingBaixa(false);
    }
  };

  const handleDeleteInvoice = async (invoiceId: string) => {
    try {
      const res = await fetch(`/api/tenants/invoices/${encodeURIComponent(invoiceId)}`, {
        method: 'DELETE',
      });
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        if (data.saasInvoices) setSaasInvoices(data.saasInvoices);
        showToast('success', 'Registro financeiro removido.');
      }
    } catch {
      showToast('error', 'Erro ao remover registro.');
    }
  };

  const handleSaveSaasSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    try {
      const res = await fetch('/api/tenants/saas-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(saasSettings),
      });
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        if (data.saasSettings) setSaasSettings(data.saasSettings);
        if (data.tenants) setTenants(data.tenants);
        showToast('success', 'Configurações da Central Multi-Empresas e API Mercado Pago salvas com sucesso!');
      } else {
        showToast('error', data?.error || 'Erro ao salvar configurações SaaS.');
      }
    } catch {
      showToast('error', 'Erro de comunicação ao salvar configurações SaaS.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleTestSaasMpConnection = async () => {
    setIsTestingMp(true);
    setMpTestInfo(null);
    try {
      const res = await fetch('/api/tenants/saas-mp/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mercadoPagoAccessToken: saasSettings.mercadoPagoAccessToken,
        }),
      });
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        setMpTestInfo({
          ok: true,
          text: `Conectado à conta Mercado Pago: ${data.accountName} (${data.email || `ID ${data.accountId}`})`,
        });
        showToast('success', `API Mercado Pago SaaS validada: ${data.accountName}`);
      } else {
        setMpTestInfo({
          ok: false,
          text: data?.error || 'Não foi possível validar o Access Token no Mercado Pago.',
        });
        showToast('error', data?.error || 'Falha ao validar token do Mercado Pago.');
      }
    } catch {
      setMpTestInfo({ ok: false, text: 'Erro de conexão ao testar token do Mercado Pago.' });
    } finally {
      setIsTestingMp(false);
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

  const clientTenants = tenants.filter((t) => !t.isDefault);
  const filteredFinancialTenants = clientTenants.filter((t) => {
    if (finFilter === 'bloqueadas' && t.ativo) return false;
    if (finFilter === 'atrasado' && t.statusFinanceiro !== 'atrasado') return false;
    if (finFilter === 'pendente' && t.statusFinanceiro !== 'pendente' && t.statusFinanceiro !== 'atrasado') return false;
    if (finFilter === 'em_dia' && t.statusFinanceiro !== 'em_dia') return false;
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      t.nome.toLowerCase().includes(q) ||
      t.slug.toLowerCase().includes(q) ||
      (t.responsavel || '').toLowerCase().includes(q) ||
      (t.documento || '').toLowerCase().includes(q)
    );
  });

  const totalMonthlyRevenue = clientTenants
    .filter((t) => t.ativo)
    .reduce((acc, t) => acc + (Number(t.valorMensalidade) || 0), 0);

  const totalReceivablePending = clientTenants
    .filter((t) => t.statusFinanceiro === 'pendente' || t.statusFinanceiro === 'atrasado')
    .reduce((acc, t) => acc + (Number(t.valorMensalidade) || 0), 0);

  const totalOverdueAmount = clientTenants
    .filter((t) => t.statusFinanceiro === 'atrasado')
    .reduce((acc, t) => acc + (Number(t.valorMensalidade) || 0), 0);

  const totalReceivedHistory = saasInvoices
    .filter((inv) => inv.status === 'pago')
    .reduce((acc, inv) => acc + (Number(inv.valor) || 0), 0);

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

      {/* Main Sub-Navigation Tabs (Empresas | Controle Financeiro | Configurações da Central SaaS) */}
      <div className="bg-white p-2 rounded-2xl border border-stone-200/80 shadow-xs flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveSubTab('empresas')}
          className={`flex-1 min-w-[200px] py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeSubTab === 'empresas'
              ? 'bg-stone-900 text-white shadow-sm'
              : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
          }`}
        >
          <Building2 size={17} />
          <span>Empresas & Operação ({tenants.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('financeiro')}
          className={`flex-1 min-w-[220px] py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeSubTab === 'financeiro'
              ? 'bg-[#D94B2B] text-white shadow-sm'
              : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
          }`}
        >
          <Wallet size={17} />
          <span>Controle Financeiro & Bloqueios</span>
          {clientTenants.filter((t) => t.statusFinanceiro === 'atrasado' || !t.ativo).length > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                activeSubTab === 'financeiro'
                  ? 'bg-white text-[#D94B2B]'
                  : 'bg-red-100 text-red-700'
              }`}
            >
              {clientTenants.filter((t) => t.statusFinanceiro === 'atrasado' || !t.ativo).length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('configuracoes')}
          className={`flex-1 min-w-[220px] py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeSubTab === 'configuracoes'
              ? 'bg-stone-900 text-white shadow-sm'
              : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
          }`}
        >
          <Settings size={17} />
          <span>Configurações da Central (API Mercado Pago)</span>
        </button>
      </div>

      {activeSubTab === 'empresas' && (
        <>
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
        </>
      )}

      {/* =========================================================
          ABA 2: CONTROLE FINANCEIRO (VALORES A RECEBER, COBRANÇAS PIX & BLOQUEIOS)
         ========================================================= */}
      {activeSubTab === 'financeiro' && (
        <div className="space-y-6">
          {/* Financial KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-stone-200/80 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-400">
                  Receita Mensal Ativa (MRR)
                </span>
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <DollarSign size={18} />
                </div>
              </div>
              <p className="text-2xl font-bold text-stone-900">
                R$ {totalMonthlyRevenue.toFixed(2).replace('.', ',')}
              </p>
              <p className="text-xs text-stone-500 mt-1">
                {clientTenants.filter((t) => t.ativo).length} empresa(s) ativa(s) pagante(s)
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-stone-200/80 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-400">
                  Valores a Receber (Em Aberto)
                </span>
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Wallet size={18} />
                </div>
              </div>
              <p className="text-2xl font-bold text-amber-700">
                R$ {totalReceivablePending.toFixed(2).replace('.', ',')}
              </p>
              <p className="text-xs text-stone-500 mt-1">
                {
                  clientTenants.filter(
                    (t) => t.statusFinanceiro === 'pendente' || t.statusFinanceiro === 'atrasado'
                  ).length
                }{' '}
                empresa(s) pendente(s)/vencida(s)
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-stone-200/80 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-400">
                  Em Atraso / Inadimplência
                </span>
                <div className="w-9 h-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
                  <AlertCircle size={18} />
                </div>
              </div>
              <p className="text-2xl font-bold text-red-600">
                R$ {totalOverdueAmount.toFixed(2).replace('.', ',')}
              </p>
              <p className="text-xs text-stone-500 mt-1">
                {clientTenants.filter((t) => t.statusFinanceiro === 'atrasado').length} vencida(s) •{' '}
                {clientTenants.filter((t) => !t.ativo).length} bloqueada(s)
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-stone-200/80 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-400">
                  Total Já Recebido (Histórico)
                </span>
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Receipt size={18} />
                </div>
              </div>
              <p className="text-2xl font-bold text-stone-900">
                R$ {totalReceivedHistory.toFixed(2).replace('.', ',')}
              </p>
              <p className="text-xs text-stone-500 mt-1">
                {saasInvoices.filter((inv) => inv.status === 'pago').length} mensalidade(s) paga(s)
              </p>
            </div>
          </div>

          {/* Search & Financial Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filtrar empresa no financeiro por nome, responsável, documento ou slug..."
                className="w-full pl-10 pr-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm outline-none focus:border-[#D94B2B] focus:bg-white transition-all"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 bg-stone-100 p-1 rounded-xl">
              {[
                { id: 'all', label: `Todas (${clientTenants.length})` },
                {
                  id: 'pendente',
                  label: `A Receber (${
                    clientTenants.filter(
                      (t) => t.statusFinanceiro === 'pendente' || t.statusFinanceiro === 'atrasado'
                    ).length
                  })`,
                },
                {
                  id: 'atrasado',
                  label: `Em Atraso (${
                    clientTenants.filter((t) => t.statusFinanceiro === 'atrasado').length
                  })`,
                },
                {
                  id: 'em_dia',
                  label: `Em Dia (${
                    clientTenants.filter((t) => t.statusFinanceiro === 'em_dia').length
                  })`,
                },
                {
                  id: 'bloqueadas',
                  label: `Bloqueadas (${clientTenants.filter((t) => !t.ativo).length})`,
                },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFinFilter(f.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    finFilter === f.id
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Companies Financial Control Table */}
          <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-serif font-bold text-stone-900">
                  Controle de Mensalidades, Cobranças PIX e Bloqueios
                </h3>
                <p className="text-xs text-stone-500">
                  Gere cobranças PIX via Mercado Pago SaaS, envie lembretes no WhatsApp, dê baixa em pagamentos e bloqueie ou desbloqueie o acesso das empresas em 1 clique.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSubTab('configuracoes')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold transition-colors cursor-pointer shrink-0"
              >
                <Settings size={14} />
                <span>Configurar API Mercado Pago SaaS</span>
              </button>
            </div>

            {filteredFinancialTenants.length === 0 ? (
              <div className="p-10 text-center text-stone-500 text-sm">
                Nenhuma empresa cliente encontrada neste filtro financeiro.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200/80 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                      <th className="py-3.5 px-4">Empresa / Responsável</th>
                      <th className="py-3.5 px-4">Plano & Valor</th>
                      <th className="py-3.5 px-4">Próx. Vencimento</th>
                      <th className="py-3.5 px-4">Situação Financeira</th>
                      <th className="py-3.5 px-4">Status de Acesso</th>
                      <th className="py-3.5 px-4 text-right">Ações Financeiras & Bloqueio</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-sm">
                    {filteredFinancialTenants.map((t) => {
                      const val = Number(t.valorMensalidade) || 0;
                      const finStatus = t.statusFinanceiro || 'pendente';
                      return (
                        <tr
                          key={t.slug}
                          className={`hover:bg-stone-50/80 transition-colors ${
                            !t.ativo ? 'bg-red-50/30' : ''
                          }`}
                        >
                          <td className="py-4 px-4">
                            <div className="font-bold text-stone-900">{t.nome}</div>
                            <div className="text-xs text-stone-500 flex flex-wrap items-center gap-2 mt-0.5">
                              <span className="font-mono text-[11px] bg-stone-100 px-1.5 py-0.5 rounded">
                                /{t.slug}
                              </span>
                              {t.responsavel && <span>• {t.responsavel}</span>}
                              {t.whatsappContato && <span>• {t.whatsappContato}</span>}
                            </div>
                            {t.ultimoPagamentoEm && (
                              <div className="text-[11px] text-emerald-700 font-medium mt-1">
                                Último pgto: {t.ultimoPagamentoEm}
                                {t.ultimoValorPago
                                  ? ` (R$ ${Number(t.ultimoValorPago).toFixed(2).replace('.', ',')})`
                                  : ''}
                              </div>
                            )}
                          </td>

                          <td className="py-4 px-4">
                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-stone-100 text-stone-700 mb-1">
                              {t.plano || 'mensal'}
                            </span>
                            <div className="font-bold text-stone-900 text-base">
                              R$ {val.toFixed(2).replace('.', ',')}
                            </div>
                          </td>

                          <td className="py-4 px-4">
                            <div className="font-semibold text-stone-800">
                              {formatDateBr(t.proximoVencimento)}
                            </div>
                            <div className="text-[11px] text-stone-400">
                              {t.vencimento || `Dia ${t.diaVencimento || 10}`}
                            </div>
                          </td>

                          <td className="py-4 px-4">
                            {finStatus === 'em_dia' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                <CheckCircle2 size={13} />
                                Em Dia
                              </span>
                            )}
                            {finStatus === 'pendente' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                <Clock size={13} />
                                A Receber
                              </span>
                            )}
                            {finStatus === 'atrasado' && (
                              <div>
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800 border border-red-200">
                                  <AlertCircle size={13} />
                                  Vencido ({t.diasAtraso || 1}d)
                                </span>
                              </div>
                            )}
                            {finStatus === 'isento' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-stone-100 text-stone-600 border border-stone-200">
                                Isento / Vitalício
                              </span>
                            )}
                          </td>

                          <td className="py-4 px-4">
                            {t.ativo ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <Unlock size={13} />
                                Liberada
                              </span>
                            ) : (
                              <div>
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800 border border-red-300">
                                  <Lock size={13} />
                                  Bloqueada
                                </span>
                                {t.motivoBloqueio && (
                                  <p className="text-[11px] text-red-600 mt-1 max-w-[180px] leading-tight">
                                    {t.motivoBloqueio}
                                  </p>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="py-4 px-4 text-right">
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              {/* Generate PIX Charge via Dedicated SaaS Mercado Pago */}
                              <button
                                type="button"
                                onClick={() => handleGeneratePixCharge(t)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                                title="Gerar QR Code PIX da mensalidade pela API Mercado Pago da Central SaaS"
                              >
                                <QrCode size={14} />
                                <span>Cobrar PIX</span>
                              </button>

                              {/* Send WhatsApp Reminder */}
                              <button
                                type="button"
                                onClick={() => handleSendPixWhatsapp(t)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
                                title="Enviar cobrança/lembrete no WhatsApp do responsável"
                              >
                                <Send size={13} />
                                <span>WhatsApp</span>
                              </button>

                              {/* Manual Payment Confirmation ("Dar Baixa") */}
                              <button
                                type="button"
                                onClick={() => openBaixaModal(t)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-colors cursor-pointer"
                                title="Confirmar recebimento da mensalidade e renovar vencimento"
                              >
                                <Check size={14} />
                                <span>Dar Baixa</span>
                              </button>

                              {/* Block / Unblock Button */}
                              <button
                                type="button"
                                onClick={() =>
                                  handleToggleStatus(
                                    t,
                                    t.ativo ? 'Bloqueio financeiro por mensalidade pendente' : ''
                                  )
                                }
                                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                                  t.ativo
                                    ? 'bg-red-50 hover:bg-red-100 text-red-700 border-red-200'
                                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                                }`}
                                title={
                                  t.ativo
                                    ? 'Bloquear acesso desta empresa imediatamente'
                                    : 'Desbloquear e liberar acesso desta empresa imediatamente'
                                }
                              >
                                {t.ativo ? <Lock size={13} /> : <Unlock size={13} />}
                                <span>{t.ativo ? 'Bloquear' : 'Desbloquear'}</span>
                              </button>

                              {/* Edit Financial Info */}
                              <button
                                type="button"
                                onClick={() => openEditModal(t)}
                                className="p-1.5 rounded-xl border border-stone-200 hover:bg-stone-100 text-stone-600 cursor-pointer"
                                title="Editar valor, plano ou data de vencimento"
                              >
                                <Edit3 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* SaaS Invoices & Payment History */}
          <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-stone-100 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-serif font-bold text-stone-900">
                  Histórico de Faturas & Mensalidades Recebidas
                </h3>
                <p className="text-xs text-stone-500">
                  Registro de todas as cobranças geradas via Mercado Pago SaaS e baixas de mensalidades realizadas.
                </p>
              </div>
            </div>

            {saasInvoices.length === 0 ? (
              <div className="p-8 text-center text-stone-400 text-xs">
                Nenhuma fatura ou recebimento registrado ainda. Use os botões "Cobrar PIX" ou "Dar Baixa" acima.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200/80 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                      <th className="py-3 px-4">Data / Criação</th>
                      <th className="py-3 px-4">Empresa</th>
                      <th className="py-3 px-4">Referência</th>
                      <th className="py-3 px-4">Valor</th>
                      <th className="py-3 px-4">Método / Transação</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-xs">
                    {saasInvoices.slice(0, 50).map((inv) => (
                      <tr key={inv.id} className="hover:bg-stone-50/70">
                        <td className="py-3 px-4 text-stone-600">
                          <div>{inv.criadoEm}</div>
                          {inv.pagoEm && (
                            <div className="text-[11px] text-emerald-600 font-semibold">
                              Pago: {inv.pagoEm}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-bold text-stone-900">{inv.tenantNome}</td>
                        <td className="py-3 px-4 text-stone-700">
                          <div>{inv.referencia}</div>
                          {inv.observacao && (
                            <div className="text-[11px] text-stone-400">{inv.observacao}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-bold text-stone-900">
                          R$ {Number(inv.valor || 0).toFixed(2).replace('.', ',')}
                        </td>
                        <td className="py-3 px-4 text-stone-600">
                          <span className="uppercase font-semibold text-[11px]">
                            {inv.metodoPagamento === 'pix_mercadopago'
                              ? 'PIX Mercado Pago SaaS'
                              : inv.metodoPagamento === 'pix_manual'
                              ? 'PIX Manual'
                              : inv.metodoPagamento || 'Manual'}
                          </span>
                          {inv.mpPaymentId && (
                            <div className="font-mono text-[10px] text-stone-400">
                              ID: {inv.mpPaymentId}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {inv.status === 'pago' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                              <CheckCircle2 size={12} />
                              Pago
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                              <Clock size={12} />
                              Pendente
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteInvoice(inv.id)}
                            className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Excluir registro do histórico"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================
          ABA 3: CONFIGURAÇÕES DA CENTRAL MULTI-EMPRESAS (API MERCADO PAGO DEDICADA)
         ========================================================= */}
      {activeSubTab === 'configuracoes' && (
        <form onSubmit={handleSaveSaasSettings} className="space-y-6">
          {/* Dedicated Mercado Pago API for SaaS Subscriptions */}
          <div className="bg-white p-6 rounded-2xl border border-stone-200/80 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-100">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[11px] font-bold uppercase tracking-wider mb-1.5">
                  <Sparkles size={12} />
                  <span>API Dedicada Exclusiva do Super Admin</span>
                </div>
                <h3 className="text-xl font-serif font-bold text-stone-900">
                  Integração Mercado Pago Dedicada (Recebimento de Mensalidades SaaS)
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Esta chave é exclusiva da sua Central Multi-Empresas para receber as mensalidades das lojas clientes. Ela é 100% separada do Mercado Pago de vendas de cada restaurante.
                </p>
              </div>

              <button
                type="button"
                onClick={handleTestSaasMpConnection}
                disabled={isTestingMp}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <RefreshCw size={14} className={isTestingMp ? 'animate-spin' : ''} />
                <span>{isTestingMp ? 'Validando Token...' : 'Testar Conexão Mercado Pago'}</span>
              </button>
            </div>

            {mpTestInfo && (
              <div
                className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                  mpTestInfo.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {mpTestInfo.ok ? (
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle size={16} className="text-red-600 shrink-0" />
                )}
                <span>{mpTestInfo.text}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Access Token de Produção do Mercado Pago (Exclusivo Mensalidades SaaS)
                </label>
                <div className="relative">
                  <input
                    type={showMpToken ? 'text' : 'password'}
                    value={saasSettings.mercadoPagoAccessToken || ''}
                    onChange={(e) =>
                      setSaasSettings((prev) => ({
                        ...prev,
                        mercadoPagoAccessToken: e.target.value,
                      }))
                    }
                    placeholder="APP_USR-0000000000000000-000000-00000000000000000000000000000000-000000000"
                    className="w-full pl-3.5 pr-11 py-2.5 rounded-xl border border-stone-300 text-sm font-mono outline-none focus:border-[#D94B2B]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowMpToken((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                  >
                    {showMpToken ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <p className="text-[11px] text-stone-400 mt-1">
                  Obtenha em: Mercado Pago Developers &gt; Suas Integrações &gt; Credenciais de Produção &gt; Access Token.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Public Key (Opcional)
                </label>
                <input
                  type="text"
                  value={saasSettings.mercadoPagoPublicKey || ''}
                  onChange={(e) =>
                    setSaasSettings((prev) => ({
                      ...prev,
                      mercadoPagoPublicKey: e.target.value,
                    }))
                  }
                  placeholder="APP_USR-..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm font-mono outline-none focus:border-[#D94B2B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Nome da Plataforma SaaS (Exibido nas Faturas)
                </label>
                <input
                  type="text"
                  value={saasSettings.nomePlataforma || ''}
                  onChange={(e) =>
                    setSaasSettings((prev) => ({
                      ...prev,
                      nomePlataforma: e.target.value,
                    }))
                  }
                  placeholder="Ex: FastOrder SaaS"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                />
              </div>
            </div>

            {/* Fallback / Direct PIX Key */}
            <div className="pt-4 border-t border-stone-100">
              <p className="text-xs font-bold uppercase tracking-wider text-stone-700 mb-3">
                Chave PIX Direta / Contingência (Caso não use API ou para envio manual)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Chave PIX da Central SaaS
                  </label>
                  <input
                    type="text"
                    value={saasSettings.pixChave || ''}
                    onChange={(e) =>
                      setSaasSettings((prev) => ({ ...prev, pixChave: e.target.value }))
                    }
                    placeholder="CNPJ, E-mail, Celular ou Aleatória"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Nome do Favorecido / Empresa SaaS
                  </label>
                  <input
                    type="text"
                    value={saasSettings.pixFavorecido || ''}
                    onChange={(e) =>
                      setSaasSettings((prev) => ({ ...prev, pixFavorecido: e.target.value }))
                    }
                    placeholder="Nome que aparece no PIX"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    WhatsApp do Financeiro / Suporte SaaS
                  </label>
                  <input
                    type="text"
                    value={saasSettings.whatsappSuporte || ''}
                    onChange={(e) =>
                      setSaasSettings((prev) => ({ ...prev, whatsappSuporte: e.target.value }))
                    }
                    placeholder="Ex: (13) 99999-9999"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Automation Rules (Auto-Block, Auto-Unblock, Defaults, WhatsApp Template) */}
          <div className="bg-white p-6 rounded-2xl border border-stone-200/80 shadow-xs space-y-5">
            <div>
              <h3 className="text-lg font-serif font-bold text-stone-900">
                Regras de Bloqueio Automático, Desbloqueio & Cobrança
              </h3>
              <p className="text-xs text-stone-500">
                Configure como o sistema deve agir em caso de atraso de mensalidades e confirmação de pagamentos.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Mensalidade Padrão (Novas Lojas)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={saasSettings.valorMensalidadePadrao ?? 149.9}
                  onChange={(e) =>
                    setSaasSettings((prev) => ({
                      ...prev,
                      valorMensalidadePadrao: parseFloat(e.target.value) || 0,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Dia de Vencimento Padrão
                </label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={saasSettings.diaVencimentoPadrao ?? 10}
                  onChange={(e) =>
                    setSaasSettings((prev) => ({
                      ...prev,
                      diaVencimentoPadrao: parseInt(e.target.value, 10) || 10,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Dias de Tolerância antes de Bloquear
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={saasSettings.diasToleranciaAtraso ?? 5}
                  onChange={(e) =>
                    setSaasSettings((prev) => ({
                      ...prev,
                      diasToleranciaAtraso: parseInt(e.target.value, 10) || 0,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <label className="flex items-start gap-3 p-4 rounded-xl border border-stone-200 bg-stone-50/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(saasSettings.bloqueioAutomaticoInadimplencia)}
                  onChange={(e) =>
                    setSaasSettings((prev) => ({
                      ...prev,
                      bloqueioAutomaticoInadimplencia: e.target.checked,
                    }))
                  }
                  className="mt-1 accent-[#D94B2B] w-4 h-4"
                />
                <div>
                  <span className="block text-xs font-bold text-stone-900">
                    Bloqueio Automático por Atraso
                  </span>
                  <span className="block text-[11px] text-stone-500 mt-0.5">
                    Suspende automaticamente empresas que ultrapassarem os dias de tolerância após o vencimento.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 p-4 rounded-xl border border-stone-200 bg-stone-50/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(saasSettings.desbloqueioAutomaticoAposPagamento)}
                  onChange={(e) =>
                    setSaasSettings((prev) => ({
                      ...prev,
                      desbloqueioAutomaticoAposPagamento: e.target.checked,
                    }))
                  }
                  className="mt-1 accent-[#D94B2B] w-4 h-4"
                />
                <div>
                  <span className="block text-xs font-bold text-stone-900">
                    Desbloqueio Automático ao Pagar
                  </span>
                  <span className="block text-[11px] text-stone-500 mt-0.5">
                    Reativa a empresa imediatamente assim que o PIX no Mercado Pago for aprovado ou baixado.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 p-4 rounded-xl border border-stone-200 bg-stone-50/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(saasSettings.permitirPagamentoNaTelaDeBloqueio)}
                  onChange={(e) =>
                    setSaasSettings((prev) => ({
                      ...prev,
                      permitirPagamentoNaTelaDeBloqueio: e.target.checked,
                    }))
                  }
                  className="mt-1 accent-[#D94B2B] w-4 h-4"
                />
                <div>
                  <span className="block text-xs font-bold text-stone-900">
                    Autoatendimento na Tela de Bloqueio
                  </span>
                  <span className="block text-[11px] text-stone-500 mt-0.5">
                    Permite que a loja bloqueada gere o QR Code PIX da mensalidade e seja desbloqueada na hora ao pagar.
                  </span>
                </div>
              </label>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                Mensagem Padrão de Cobrança para WhatsApp
              </label>
              <textarea
                rows={5}
                value={saasSettings.mensagemCobrancaWhatsapp || ''}
                onChange={(e) =>
                  setSaasSettings((prev) => ({
                    ...prev,
                    mensagemCobrancaWhatsapp: e.target.value,
                  }))
                }
                className="w-full p-3 rounded-xl border border-stone-300 text-xs font-mono outline-none focus:border-[#D94B2B]"
              />
              <p className="text-[11px] text-stone-400 mt-1">
                Variáveis disponíveis: <code>{'{responsavel}'}</code>, <code>{'{empresa}'}</code>,{' '}
                <code>{'{plataforma}'}</code>, <code>{'{valor}'}</code>, <code>{'{vencimento}'}</code>,{' '}
                <code>{'{pix_copia_cola}'}</code>
              </p>
            </div>

            <div className="flex justify-end pt-3 border-t border-stone-100">
              <button
                type="submit"
                disabled={isSavingSettings}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#D94B2B] hover:bg-[#c23e20] text-white text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                <Save size={16} />
                <span>
                  {isSavingSettings ? 'Salvando Configurações...' : 'Salvar Configurações da Central SaaS'}
                </span>
              </button>
            </div>
          </div>
        </form>
      )}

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
                    Dia de Vencimento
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

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Próximo Vencimento (Data Exata para Controle Financeiro)
                </label>
                <input
                  type="date"
                  value={proximoVencimentoField}
                  onChange={(e) => setProximoVencimentoField(e.target.value)}
                  className="w-full sm:w-64 px-3 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                />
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

      {/* PIX Charge Modal (Dedicated SaaS Mercado Pago) */}
      {pixModalTenant && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-stone-100 mb-4">
              <div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-sky-100 text-sky-800 mb-1">
                  <QrCode size={11} />
                  Cobrança PIX Mensalidade SaaS
                </span>
                <h3 className="text-lg font-serif font-bold text-stone-900">
                  {pixModalTenant.nome}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPixModalTenant(null);
                  setPixChargeData(null);
                }}
                className="p-2 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {isGeneratingPix ? (
              <div className="py-12 text-center space-y-3">
                <RefreshCw size={28} className="animate-spin text-sky-600 mx-auto" />
                <p className="text-sm font-semibold text-stone-700">
                  Gerando QR Code PIX na API Mercado Pago da Central SaaS...
                </p>
              </div>
            ) : pixChargeData ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase text-stone-400">
                      {pixChargeData.referencia}
                    </p>
                    <p className="text-xs text-stone-600 mt-0.5">
                      Provedor:{' '}
                      <strong>
                        {pixChargeData.provider === 'mercadopago'
                          ? 'API Mercado Pago SaaS (Oficial)'
                          : 'PIX Chave Direta / Contingência'}
                      </strong>
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-lg font-extrabold text-stone-900">
                      R$ {Number(pixChargeData.valor || 0).toFixed(2).replace('.', ',')}
                    </span>
                  </div>
                </div>

                {pixChargeData.qrCodeBase64 && (
                  <div className="flex flex-col items-center justify-center p-4 bg-white rounded-2xl border border-stone-200">
                    <img
                      src={pixChargeData.qrCodeBase64}
                      alt="QR Code PIX Mensalidade"
                      className="w-48 h-48 object-contain"
                    />
                    <span className="text-[11px] text-stone-400 mt-2">
                      Escaneie o QR Code ou copie o código abaixo
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    PIX Copia e Cola
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={pixChargeData.qrCode}
                      className="flex-1 px-3 py-2 rounded-xl bg-stone-50 border border-stone-200 text-xs font-mono text-stone-700 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleCopy(pixChargeData.qrCode, 'modal-pix-code')}
                      className="px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      {copiedKey === 'modal-pix-code' ? (
                        <>
                          <Check size={14} className="text-emerald-400" />
                          <span>Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy size={14} />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleSendPixWhatsapp(
                        pixModalTenant,
                        pixChargeData.qrCode,
                        pixChargeData.valor
                      )
                    }
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Send size={14} />
                    <span>Enviar PIX no WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCheckPixStatus}
                    disabled={isCheckingPix}
                    className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw size={14} className={isCheckingPix ? 'animate-spin' : ''} />
                    <span>{isCheckingPix ? 'Consultando...' : 'Verificar no Mercado Pago'}</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-stone-100 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => openBaixaModal(pixModalTenant)}
                    className="text-xs font-bold text-[#D94B2B] hover:underline cursor-pointer"
                  >
                    Confirmar Recebimento Manualmente (Dar Baixa)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPixModalTenant(null);
                      setPixChargeData(null);
                    }}
                    className="px-4 py-2 rounded-xl border border-stone-200 text-stone-600 text-xs font-bold hover:bg-stone-50 cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Manual Payment Confirmation ("Dar Baixa") Modal */}
      {baixaModalTenant && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-stone-100 mb-4">
              <div>
                <h3 className="text-lg font-serif font-bold text-stone-900">
                  Dar Baixa / Confirmar Mensalidade
                </h3>
                <p className="text-xs text-stone-500">
                  Empresa: <strong className="text-stone-800">{baixaModalTenant.nome}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBaixaModalTenant(null)}
                className="p-2 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmBaixa} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Valor Recebido (R$) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={baixaValor}
                    onChange={(e) => setBaixaValor(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Forma de Recebimento
                  </label>
                  <select
                    value={baixaMetodo}
                    onChange={(e) => setBaixaMetodo(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white outline-none focus:border-[#D94B2B]"
                  >
                    <option value="pix_manual">PIX Direto / Transferência</option>
                    <option value="pix_mercadopago">PIX Mercado Pago SaaS</option>
                    <option value="dinheiro">Dinheiro</option>
                    <option value="cartao">Cartão</option>
                    <option value="transferencia">Boleto / TED</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Referência / Competência
                </label>
                <input
                  type="text"
                  required
                  value={baixaReferencia}
                  onChange={(e) => setBaixaReferencia(e.target.value)}
                  placeholder="Ex: Mensalidade Outubro/2026"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Próximo Vencimento (Deixe em branco para avançar automático)
                </label>
                <input
                  type="date"
                  value={baixaProximoVencimento}
                  onChange={(e) => setBaixaProximoVencimento(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Observação (Opcional)
                </label>
                <input
                  type="text"
                  value={baixaObservacao}
                  onChange={(e) => setBaixaObservacao(e.target.value)}
                  placeholder="Ex: Comprovante enviado via WhatsApp"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:border-[#D94B2B]"
                />
              </div>

              {!baixaModalTenant.ativo && (
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={baixaDesbloquear}
                    onChange={(e) => setBaixaDesbloquear(e.target.checked)}
                    className="accent-emerald-600 w-4 h-4"
                  />
                  <span className="text-xs font-bold text-emerald-900">
                    Desbloquear e liberar o acesso desta empresa imediatamente
                  </span>
                </label>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setBaixaModalTenant(null)}
                  className="px-4 py-2.5 rounded-xl border border-stone-300 text-stone-700 text-xs font-bold hover:bg-stone-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingBaixa}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  <CheckCircle2 size={15} />
                  <span>{isSubmittingBaixa ? 'Confirmando...' : 'Confirmar Recebimento'}</span>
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
