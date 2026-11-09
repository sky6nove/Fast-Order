import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import {
  testIfoodConnection,
  pollIfoodEvents,
  acknowledgeIfoodEvents,
  getIfoodOrderDetails,
  confirmIfoodOrder,
  dispatchIfoodOrder,
  cancelIfoodOrder,
  mapIfoodOrderToAppOrder,
  createSimulatedIfoodOrder,
} from './src/utils/ifoodHandler';
import {
  TENANTS_DIR,
  TenantRuntimeContext,
  sanitizeTenantSlug,
  resolveRequestTenantSlug,
  loadTenantsRegistry,
  saveTenantsRegistry,
  isTenantBlocked,
  getTenantContext,
  loadTenantStateFromDisk,
  saveTenantStateToDisk,
  hasSavedTenantWhatsAppSession,
  startTenantWhatsAppSession,
  disconnectTenantWhatsAppSession,
  createNewTenantStore,
  getAllTenantsWithStats,
  loadSaasConfig,
  saveSaasConfig,
  extractDueDay,
  registerTenantSubscriptionPayment,
  SaasInvoiceItem,
} from './src/utils/tenantServerManager';
import qrcodeLib from 'qrcode';

// Load default tenant on startup
getTenantContext('default');
loadTenantsRegistry();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Support JSON payloads with images/base64 up to 50MB
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // CORS support for Chrome Extension and external integrations
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, x-tenant-slug, x-tenant-id, x-tenant, x-store-slug');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(200);
    }
    next();
  });

  // Helper to resolve current tenant context from request
  const getReqTenant = (req: express.Request): TenantRuntimeContext => {
    const slug = resolveRequestTenantSlug(req);
    const ctx = getTenantContext(slug);
    loadTenantStateFromDisk(ctx);
    return ctx;
  };

  // ==========================================
  // MULTI-TENANT SAAS MANAGEMENT ENDPOINTS (SUPER ADMIN / DEFAULT TENANT ONLY)
  // ==========================================
  const requireSuperAdminTenant = (req: express.Request, res: express.Response): boolean => {
    const reqSlug = resolveRequestTenantSlug(req);
    if (reqSlug !== 'default') {
      res.status(403).json({
        success: false,
        error: 'Acesso negado: A Central Multi-Empresas é restrita ao Super Admin (Matriz).',
      });
      return false;
    }
    return true;
  };

  app.get('/api/tenants', (req, res) => {
    if (!requireSuperAdminTenant(req, res)) return;
    try {
      const data = getAllTenantsWithStats();
      res.json({
        success: true,
        ...data,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Erro ao listar empresas.' });
    }
  });

  app.post('/api/tenants', async (req, res) => {
    if (!requireSuperAdminTenant(req, res)) return;
    try {
      const result = await createNewTenantStore(req.body || {});
      if (!result.success) {
        return res.status(400).json(result);
      }
      const data = getAllTenantsWithStats();
      return res.json({
        success: true,
        tenant: result.tenant,
        ...data,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Erro ao criar nova empresa.' });
    }
  });

  // ==========================================
  // SAAS CENTRAL SETTINGS & FINANCIAL CONTROL ENDPOINTS
  // ==========================================
  app.put('/api/tenants/saas-settings', (req, res) => {
    if (!requireSuperAdminTenant(req, res)) return;
    try {
      const incoming = req.body || {};
      const saasConfig = loadSaasConfig();

      const currentToken = saasConfig.settings.mercadoPagoAccessToken || '';
      const nextToken =
        incoming.mercadoPagoAccessToken !== undefined &&
        !String(incoming.mercadoPagoAccessToken).includes('•••')
          ? String(incoming.mercadoPagoAccessToken).trim()
          : currentToken;

      saasConfig.settings = {
        ...saasConfig.settings,
        nomePlataforma:
          incoming.nomePlataforma !== undefined
            ? String(incoming.nomePlataforma).trim()
            : saasConfig.settings.nomePlataforma,
        whatsappSuporte:
          incoming.whatsappSuporte !== undefined
            ? String(incoming.whatsappSuporte).trim()
            : saasConfig.settings.whatsappSuporte,
        mercadoPagoAccessToken: nextToken,
        mercadoPagoPublicKey:
          incoming.mercadoPagoPublicKey !== undefined
            ? String(incoming.mercadoPagoPublicKey).trim()
            : saasConfig.settings.mercadoPagoPublicKey,
        pixChave:
          incoming.pixChave !== undefined
            ? String(incoming.pixChave).trim()
            : saasConfig.settings.pixChave,
        pixFavorecido:
          incoming.pixFavorecido !== undefined
            ? String(incoming.pixFavorecido).trim()
            : saasConfig.settings.pixFavorecido,
        pixBanco:
          incoming.pixBanco !== undefined
            ? String(incoming.pixBanco).trim()
            : saasConfig.settings.pixBanco,
        valorMensalidadePadrao:
          incoming.valorMensalidadePadrao !== undefined
            ? Number(incoming.valorMensalidadePadrao) || 0
            : saasConfig.settings.valorMensalidadePadrao,
        diaVencimentoPadrao:
          incoming.diaVencimentoPadrao !== undefined
            ? Math.min(Math.max(Number(incoming.diaVencimentoPadrao) || 10, 1), 28)
            : saasConfig.settings.diaVencimentoPadrao,
        bloqueioAutomaticoInadimplencia:
          incoming.bloqueioAutomaticoInadimplencia !== undefined
            ? Boolean(incoming.bloqueioAutomaticoInadimplencia)
            : saasConfig.settings.bloqueioAutomaticoInadimplencia,
        diasToleranciaAtraso:
          incoming.diasToleranciaAtraso !== undefined
            ? Math.max(Number(incoming.diasToleranciaAtraso) || 0, 0)
            : saasConfig.settings.diasToleranciaAtraso,
        desbloqueioAutomaticoAposPagamento:
          incoming.desbloqueioAutomaticoAposPagamento !== undefined
            ? Boolean(incoming.desbloqueioAutomaticoAposPagamento)
            : saasConfig.settings.desbloqueioAutomaticoAposPagamento,
        permitirPagamentoNaTelaDeBloqueio:
          incoming.permitirPagamentoNaTelaDeBloqueio !== undefined
            ? Boolean(incoming.permitirPagamentoNaTelaDeBloqueio)
            : saasConfig.settings.permitirPagamentoNaTelaDeBloqueio,
        mensagemCobrancaWhatsapp:
          incoming.mensagemCobrancaWhatsapp !== undefined
            ? String(incoming.mensagemCobrancaWhatsapp)
            : saasConfig.settings.mensagemCobrancaWhatsapp,
      };

      saveSaasConfig(saasConfig);
      const data = getAllTenantsWithStats();
      return res.json({
        success: true,
        ...data,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Erro ao salvar configurações da Central SaaS.',
      });
    }
  });

  app.post('/api/tenants/saas-mp/test', async (req, res) => {
    if (!requireSuperAdminTenant(req, res)) return;
    try {
      const saasConfig = loadSaasConfig();
      const rawToken = req.body?.mercadoPagoAccessToken;
      const activeToken =
        rawToken && !String(rawToken).includes('•••')
          ? String(rawToken).trim()
          : (saasConfig.settings.mercadoPagoAccessToken || '').trim();

      if (!activeToken || activeToken.length < 10) {
        return res.status(400).json({
          success: false,
          error: 'Informe um Access Token válido do Mercado Pago (ex: APP_USR-...).',
        });
      }

      const mpRes = await fetch('https://api.mercadopago.com/users/me', {
        headers: {
          Authorization: `Bearer ${activeToken}`,
        },
      });

      const mpData = await mpRes.json().catch(() => ({}));
      if (!mpRes.ok) {
        return res.status(400).json({
          success: false,
          error:
            mpData?.message ||
            'Token recusado pelo Mercado Pago. Verifique se copiou o Access Token de Produção corretamente.',
        });
      }

      return res.json({
        success: true,
        accountId: mpData.id,
        accountName:
          [mpData.first_name, mpData.last_name].filter(Boolean).join(' ') ||
          mpData.nickname ||
          'Conta Mercado Pago',
        email: mpData.email || '',
        nickname: mpData.nickname || '',
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Erro ao testar conexão com Mercado Pago.',
      });
    }
  });

  app.delete('/api/tenants/invoices/:invoiceId', (req, res) => {
    if (!requireSuperAdminTenant(req, res)) return;
    try {
      const { invoiceId } = req.params;
      const saasConfig = loadSaasConfig();
      saasConfig.invoices = saasConfig.invoices.filter((inv) => inv.id !== invoiceId);
      saveSaasConfig(saasConfig);
      const data = getAllTenantsWithStats();
      return res.json({
        success: true,
        ...data,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Erro ao remover registro financeiro.',
      });
    }
  });

  // Generate PIX charge for a tenant's SaaS monthly subscription using Dedicated SaaS Mercado Pago API
  app.post('/api/tenants/:slug/generate-pix', async (req, res) => {
    try {
      const targetSlug = sanitizeTenantSlug(req.params.slug);
      const reqSlug = resolveRequestTenantSlug(req);
      const saasConfig = loadSaasConfig();

      // Allow Super Admin ('default') OR the tenant itself when self-service unblock is enabled
      if (reqSlug !== 'default' && (reqSlug !== targetSlug || !saasConfig.settings.permitirPagamentoNaTelaDeBloqueio)) {
        return res.status(403).json({
          success: false,
          error: 'Sem permissão para gerar cobrança desta empresa.',
        });
      }

      const registry = loadTenantsRegistry();
      const tenant = registry.find((t) => t.slug === targetSlug);
      if (!tenant) {
        return res.status(404).json({ success: false, error: 'Empresa não encontrada.' });
      }

      const customAmount = req.body?.valor !== undefined ? Number(req.body.valor) : undefined;
      const amount = Number(
        (customAmount !== undefined && customAmount > 0
          ? customAmount
          : Number(tenant.valorMensalidade) || saasConfig.settings.valorMensalidadePadrao || 149.9
        ).toFixed(2)
      );

      const monthNames = [
        'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
        'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
      ];
      const now = new Date();
      const referencia =
        req.body?.referencia ||
        `Mensalidade ${monthNames[now.getMonth()]}/${now.getFullYear()} - ${tenant.nome}`;

      const dedicatedToken = (saasConfig.settings.mercadoPagoAccessToken || '').trim();
      let qrCode = '';
      let qrCodeBase64 = '';
      let mpPaymentId = '';
      let provider: 'mercadopago' | 'manual' = 'manual';

      if (dedicatedToken && dedicatedToken.length > 10 && !dedicatedToken.includes('•••')) {
        try {
          const mpResponse = await fetch('https://api.mercadopago.com/v1/payments', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${dedicatedToken}`,
              'Content-Type': 'application/json',
              'X-Idempotency-Key': `saas-${targetSlug}-${Date.now()}`,
            },
            body: JSON.stringify({
              transaction_amount: amount,
              description: `${saasConfig.settings.nomePlataforma || 'SaaS'} - ${referencia}`,
              payment_method_id: 'pix',
              payer: {
                email: `${targetSlug}@fastordersaas.com`,
                first_name: String(tenant.responsavel || tenant.nome || 'Cliente').substring(0, 30),
              },
            }),
          });

          const mpData = await mpResponse.json().catch(() => ({}));
          if (mpResponse.ok && mpData) {
            qrCode = mpData.point_of_interaction?.transaction_data?.qr_code || '';
            const rawBase64 = mpData.point_of_interaction?.transaction_data?.qr_code_base64 || '';
            qrCodeBase64 = rawBase64
              ? rawBase64.startsWith('data:')
                ? rawBase64
                : `data:image/png;base64,${rawBase64}`
              : '';
            mpPaymentId = mpData.id ? String(mpData.id) : '';
            if (qrCode || qrCodeBase64) {
              provider = 'mercadopago';
            }
          } else {
            console.warn('[SaaS Mercado Pago] Resposta não-OK:', mpData);
          }
        } catch (mpErr) {
          console.warn('[SaaS Mercado Pago] Falha ao chamar API, usando fallback PIX:', mpErr);
        }
      }

      if (!qrCode) {
        const pixKey = (saasConfig.settings.pixChave || 'financeiro@fastorder.com').trim();
        const merchantName = (saasConfig.settings.pixFavorecido || saasConfig.settings.nomePlataforma || 'FASTORDER SAAS')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .substring(0, 25)
          .toUpperCase();
        qrCode = `00020126580014BR.GOV.BCB.PIX01${String(pixKey.length).padStart(2, '0')}${pixKey}52040000530398654${String(amount.toFixed(2).length).padStart(2, '0')}${amount.toFixed(2)}5802BR59${String(merchantName.length).padStart(2, '0')}${merchantName}6009SAO PAULO62070503***6304`;
        try {
          qrCodeBase64 = await qrcodeLib.toDataURL(qrCode);
        } catch {}
        mpPaymentId = `saas-pix-${Date.now()}`;
      }

      // Create or update pending invoice
      let pendingInv = saasConfig.invoices.find(
        (inv) => inv.tenantSlug === targetSlug && inv.status === 'pendente'
      );

      if (pendingInv) {
        pendingInv.valor = amount;
        pendingInv.referencia = referencia;
        pendingInv.mpPaymentId = mpPaymentId;
        pendingInv.pixQrCode = qrCode;
        pendingInv.pixQrCodeBase64 = qrCodeBase64;
        pendingInv.metodoPagamento = provider === 'mercadopago' ? 'pix_mercadopago' : 'pix_manual';
      } else {
        pendingInv = {
          id: `inv-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          tenantSlug: targetSlug,
          tenantNome: tenant.nome,
          referencia,
          valor: amount,
          vencimento: tenant.proximoVencimento || new Date().toISOString().split('T')[0],
          status: 'pendente',
          metodoPagamento: provider === 'mercadopago' ? 'pix_mercadopago' : 'pix_manual',
          criadoEm: new Date().toLocaleString('pt-BR'),
          mpPaymentId,
          pixQrCode: qrCode,
          pixQrCodeBase64: qrCodeBase64,
        };
        saasConfig.invoices.unshift(pendingInv);
      }

      saveSaasConfig(saasConfig);

      return res.json({
        success: true,
        provider,
        paymentId: mpPaymentId,
        qrCode,
        copyPaste: qrCode,
        qrCodeBase64,
        valor: amount,
        referencia,
        invoice: pendingInv,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Erro ao gerar cobrança PIX da mensalidade.',
      });
    }
  });

  // Check Mercado Pago status for a tenant's SaaS subscription PIX and auto-unblock on approval
  app.post('/api/tenants/:slug/check-pix-status', async (req, res) => {
    try {
      const targetSlug = sanitizeTenantSlug(req.params.slug);
      const { paymentId } = req.body || {};
      const saasConfig = loadSaasConfig();
      const dedicatedToken = (saasConfig.settings.mercadoPagoAccessToken || '').trim();

      if (!paymentId || String(paymentId).startsWith('saas-pix-')) {
        return res.json({
          success: true,
          status: 'pending',
          approved: false,
          message: 'Aguardando confirmação manual ou chave Mercado Pago de produção.',
        });
      }

      if (!dedicatedToken) {
        return res.status(400).json({
          success: false,
          error: 'Token do Mercado Pago da Central SaaS não configurado.',
        });
      }

      const mpResponse = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(String(paymentId))}`, {
        headers: {
          Authorization: `Bearer ${dedicatedToken}`,
        },
      });

      if (!mpResponse.ok) {
        return res.json({ success: true, status: 'pending', approved: false });
      }

      const mpData = await mpResponse.json();
      const isApproved = mpData.status === 'approved';

      if (isApproved) {
        const result = registerTenantSubscriptionPayment({
          slug: targetSlug,
          valor: Number(mpData.transaction_amount) || undefined,
          metodoPagamento: 'pix_mercadopago',
          mpPaymentId: String(paymentId),
          desbloquearEmpresa: true,
          observacao: 'Baixa automática via API Mercado Pago SaaS',
        });

        const fullData = getAllTenantsWithStats();
        return res.json({
          success: true,
          status: 'approved',
          approved: true,
          tenant: result.tenant,
          invoice: result.invoice,
          ...fullData,
        });
      }

      return res.json({
        success: true,
        status: mpData.status || 'pending',
        approved: false,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Erro ao consultar status no Mercado Pago.',
      });
    }
  });

  // Manual or Super Admin confirmation of subscription payment ("Dar Baixa / Receber Mensalidade")
  app.post('/api/tenants/:slug/confirm-payment', (req, res) => {
    if (!requireSuperAdminTenant(req, res)) return;
    try {
      const targetSlug = sanitizeTenantSlug(req.params.slug);
      const {
        valor,
        referencia,
        metodoPagamento,
        proximoVencimentoCustom,
        desbloquearEmpresa,
        observacao,
      } = req.body || {};

      const result = registerTenantSubscriptionPayment({
        slug: targetSlug,
        valor: valor !== undefined ? Number(valor) : undefined,
        referencia,
        metodoPagamento: metodoPagamento || 'pix_manual',
        proximoVencimentoCustom,
        desbloquearEmpresa: desbloquearEmpresa !== undefined ? Boolean(desbloquearEmpresa) : true,
        observacao,
      });

      if (!result.success) {
        return res.status(400).json(result);
      }

      const data = getAllTenantsWithStats();
      return res.json({
        success: true,
        tenant: result.tenant,
        invoice: result.invoice,
        ...data,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Erro ao registrar pagamento da mensalidade.',
      });
    }
  });

  app.put('/api/tenants/:slug', async (req, res) => {
    if (!requireSuperAdminTenant(req, res)) return;
    try {
      const targetSlug = sanitizeTenantSlug(req.params.slug);
      const updates = req.body || {};
      const registry = loadTenantsRegistry();
      const idx = registry.findIndex((t) => t.slug === targetSlug);
      if (idx < 0) {
        return res.status(404).json({ success: false, error: 'Empresa não encontrada.' });
      }

      const current = registry[idx];
      const nextVencimentoStr =
        updates.vencimento !== undefined ? String(updates.vencimento).trim() : current.vencimento;
      const nextDiaVencimento =
        updates.diaVencimento !== undefined
          ? Number(updates.diaVencimento)
          : extractDueDay(nextVencimentoStr, current.diaVencimento);

      const updatedItem = {
        ...current,
        nome: updates.nome !== undefined ? String(updates.nome).trim() : current.nome,
        responsavel: updates.responsavel !== undefined ? String(updates.responsavel).trim() : current.responsavel,
        whatsappContato: updates.whatsappContato !== undefined ? String(updates.whatsappContato).trim() : current.whatsappContato,
        documento: updates.documento !== undefined ? String(updates.documento).trim() : current.documento,
        plano: updates.plano !== undefined ? updates.plano : current.plano,
        valorMensalidade: updates.valorMensalidade !== undefined ? Number(updates.valorMensalidade) || 0 : current.valorMensalidade,
        vencimento: nextVencimentoStr,
        diaVencimento: nextDiaVencimento,
        proximoVencimento:
          updates.proximoVencimento !== undefined
            ? String(updates.proximoVencimento).trim()
            : current.proximoVencimento,
        statusFinanceiro:
          updates.statusFinanceiro !== undefined
            ? updates.statusFinanceiro
            : current.statusFinanceiro,
        motivoBloqueio:
          updates.motivoBloqueio !== undefined
            ? String(updates.motivoBloqueio).trim()
            : current.motivoBloqueio,
        ativo: targetSlug === 'default' ? true : (updates.ativo !== undefined ? Boolean(updates.ativo) : current.ativo),
        observacoes: updates.observacoes !== undefined ? String(updates.observacoes).trim() : current.observacoes,
      };

      registry[idx] = updatedItem;
      saveTenantsRegistry(registry);

      // Sync store name into tenant settings if changed
      if (updates.nome) {
        const ctx = getTenantContext(targetSlug);
        loadTenantStateFromDisk(ctx);
        if (ctx.storeState && ctx.storeState.settings) {
          ctx.storeState.settings.nomeLoja = String(updates.nome).trim();
          ctx.lastUpdated = Date.now();
          await saveTenantStateToDisk(ctx);
        }
      }

      const data = getAllTenantsWithStats();
      return res.json({
        success: true,
        tenant: updatedItem,
        ...data,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Erro ao atualizar empresa.' });
    }
  });

  app.post('/api/tenants/:slug/toggle-status', (req, res) => {
    if (!requireSuperAdminTenant(req, res)) return;
    try {
      const targetSlug = sanitizeTenantSlug(req.params.slug);
      if (targetSlug === 'default') {
        return res.status(400).json({ success: false, error: 'A loja principal não pode ser suspensa.' });
      }
      const registry = loadTenantsRegistry();
      const idx = registry.findIndex((t) => t.slug === targetSlug);
      if (idx < 0) {
        return res.status(404).json({ success: false, error: 'Empresa não encontrada.' });
      }

      const nextStatus = req.body?.ativo !== undefined ? Boolean(req.body.ativo) : !registry[idx].ativo;
      registry[idx].ativo = nextStatus;
      if (req.body?.motivoBloqueio !== undefined) {
        registry[idx].motivoBloqueio = String(req.body.motivoBloqueio).trim();
      } else if (nextStatus) {
        registry[idx].motivoBloqueio = '';
      }
      saveTenantsRegistry(registry);

      const data = getAllTenantsWithStats();
      return res.json({
        success: true,
        tenant: registry[idx],
        ...data,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Erro ao alterar status da empresa.' });
    }
  });

  app.delete('/api/tenants/:slug', async (req, res) => {
    if (!requireSuperAdminTenant(req, res)) return;
    try {
      const targetSlug = sanitizeTenantSlug(req.params.slug);
      if (targetSlug === 'default') {
        return res.status(400).json({ success: false, error: 'A loja principal (Matriz) não pode ser excluída.' });
      }

      const registry = loadTenantsRegistry();
      const exists = registry.some((t) => t.slug === targetSlug);
      if (!exists) {
        return res.status(404).json({ success: false, error: 'Empresa não encontrada.' });
      }

      const ctx = getTenantContext(targetSlug);
      await disconnectTenantWhatsAppSession(ctx);

      const tenantFolder = path.join(TENANTS_DIR, targetSlug);
      if (fs.existsSync(tenantFolder)) {
        try {
          fs.rmSync(tenantFolder, { recursive: true, force: true });
        } catch {}
      }

      const updatedRegistry = registry.filter((t) => t.slug !== targetSlug);
      saveTenantsRegistry(updatedRegistry);

      const data = getAllTenantsWithStats();
      return res.json({
        success: true,
        ...data,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Erro ao excluir empresa.' });
    }
  });

  // ==========================================
  // STORE STATE & SETTINGS ENDPOINTS (PER TENANT)
  // ==========================================
  app.get('/api/store/state', (req, res) => {
    const ctx = getReqTenant(req);
    const blockCheck = isTenantBlocked(ctx.slug);
    res.json({
      success: true,
      tenantSlug: ctx.slug,
      tenantBlocked: blockCheck.blocked,
      tenantInfo: blockCheck.tenant || null,
      hasData: !!ctx.storeState,
      state: ctx.storeState || null,
      updatedAt: ctx.lastUpdated,
    });
  });

  app.get('/api/store/settings', (req, res) => {
    const ctx = getReqTenant(req);
    res.json({
      success: true,
      tenantSlug: ctx.slug,
      settings: ctx.storeState?.settings || null,
      updatedAt: ctx.lastUpdated,
    });
  });

  app.post('/api/store/state', async (req, res) => {
    try {
      const ctx = getReqTenant(req);
      const blockCheck = isTenantBlocked(ctx.slug);
      if (blockCheck.blocked) {
        return res.status(403).json({ success: false, tenantBlocked: true, error: 'Esta empresa está temporariamente suspensa.' });
      }

      const incoming = req.body || {};
      const { state: incomingState } = incoming;

      if (!incomingState || typeof incomingState !== 'object') {
        return res.status(400).json({ success: false, error: 'Dados inválidos.' });
      }

      if (!ctx.storeState) {
        ctx.storeState = {};
      }

      const getOrderStatusRank = (st?: string, saiu?: boolean): number => {
        if (st === 'Cancelado') return 6;
        if (st === 'Entregue') return 5;
        if (st === 'Saiu para Entrega' || saiu) return 4;
        if (st === 'Pronto') return 3;
        if (st === 'Preparando') return 2;
        if (st === 'Pago') return 1;
        return 0; // 'Aguardando Pagamento'
      };

      if (incomingState.settings) {
        const prevSettings = ctx.storeState.settings || {};
        const nextSettings = { ...prevSettings, ...incomingState.settings };
        // Protect deliveryDrivers from being accidentally wiped by a stale tab state sync
        if (
          Array.isArray(prevSettings.deliveryDrivers) &&
          prevSettings.deliveryDrivers.length > 0 &&
          Array.isArray(incomingState.settings.deliveryDrivers) &&
          incomingState.settings.deliveryDrivers.length === 0
        ) {
          nextSettings.deliveryDrivers = prevSettings.deliveryDrivers;
        }
        if (
          typeof prevSettings.contadorSenha === 'number' &&
          typeof nextSettings.contadorSenha === 'number' &&
          prevSettings.contadorSenha > nextSettings.contadorSenha
        ) {
          nextSettings.contadorSenha = prevSettings.contadorSenha;
        }
        ctx.storeState.settings = nextSettings;
      }
      if (Array.isArray(incomingState.categories)) {
        ctx.storeState.categories = incomingState.categories;
      }
      if (Array.isArray(incomingState.ingredients)) {
        ctx.storeState.ingredients = incomingState.ingredients;
      }
      if (Array.isArray(incomingState.complementGroups)) {
        ctx.storeState.complementGroups = incomingState.complementGroups;
      }
      if (Array.isArray(incomingState.products)) {
        ctx.storeState.products = incomingState.products;
      }
      if (Array.isArray(incomingState.orders)) {
        // Somente aceita substituição em lote de pedidos quando for explicitamente uma importação de backup
        const isExplicitBackupImport = Boolean(incoming.isBackupImport || incomingState._isBackupImport);
        const existingOrders = Array.isArray(ctx.storeState.orders) ? ctx.storeState.orders : [];
        const existingMap = new Map<string, any>(existingOrders.map((o: any) => [o.id, o]));
        const incomingOrders = incomingState.orders;
        const incomingIds = new Set(incomingOrders.map((o: any) => o.id));

        const mergedOrders: any[] = [];
        for (const incOrd of incomingOrders) {
          if (!incOrd || !incOrd.id) continue;
          const existOrd = existingMap.get(incOrd.id);
          // Bloqueia que sincronização em segundo plano do navegador crie pedidos que não existem no servidor (evita ressuscitar pedidos de outros dias/cookies)
          if (!existOrd) {
            if (isExplicitBackupImport) {
              mergedOrders.push(incOrd);
            }
            continue;
          }

          const incMs = Number(incOrd.updatedAtMs) || 0;
          const existMs = Number(existOrd.updatedAtMs) || 0;

          if (existMs > incMs) {
            mergedOrders.push(existOrd);
            continue;
          }
          if (incMs > existMs) {
            mergedOrders.push({ ...existOrd, ...incOrd, updatedAtMs: incMs });
            continue;
          }

          // If timestamps are equal or missing, never regress order status or driver assignment
          const incRank = getOrderStatusRank(incOrd.status, incOrd.saiuParaEntrega);
          const existRank = getOrderStatusRank(existOrd.status, existOrd.saiuParaEntrega);
          if (existRank > incRank) {
            mergedOrders.push(existOrd);
            continue;
          }
          if (existOrd.pagamentoPendente === false && incOrd.pagamentoPendente === true && !incOrd.trocaFormaPagamento) {
            mergedOrders.push({
              ...incOrd,
              ...existOrd,
              pagamentoPendente: false,
              formaPagamentoDetalhe: existOrd.formaPagamentoDetalhe || incOrd.formaPagamentoDetalhe,
            });
            continue;
          }
          if (existOrd.deliveryDriverId && !incOrd.deliveryDriverId && existRank >= incRank) {
            mergedOrders.push({ ...incOrd, ...existOrd });
            continue;
          }
          mergedOrders.push({ ...existOrd, ...incOrd });
        }

        for (const existOrder of existingOrders) {
          if (existOrder && existOrder.id && !incomingIds.has(existOrder.id)) {
            mergedOrders.push(existOrder);
          }
        }
        ctx.storeState.orders = mergedOrders;
      }
      if (Array.isArray(incomingState.users)) {
        ctx.storeState.users = incomingState.users;
      }

      ctx.lastUpdated = Date.now();
      await saveTenantStateToDisk(ctx);

      return res.json({
        success: true,
        tenantSlug: ctx.slug,
        updatedAt: ctx.lastUpdated,
        state: ctx.storeState,
      });
    } catch (error: any) {
      console.error('Erro ao salvar estado do servidor:', error);
      return res.status(500).json({ success: false, error: error?.message || 'Erro ao salvar dados.' });
    }
  });

  // Dedicated API Endpoint to atomically create or update an order with immediate disk write
  app.post('/api/orders', async (req, res) => {
    try {
      const ctx = getReqTenant(req);
      const { order, isNewOrder } = req.body || {};
      if (!order || typeof order !== 'object' || !order.id) {
        return res.status(400).json({ success: false, error: 'Pedido inválido.' });
      }

      // Validação de segurança: o pedido precisa ter itens válidos
      if (!order.itens || !Array.isArray(order.itens) || order.itens.length === 0) {
        return res.status(400).json({ success: false, error: 'Pedido inválido: nenhum item informado.' });
      }

      // Verificação de segurança: bloqueia injeção de pedidos teste não autorizados
      if (order.isSimulated || order.isTest || (typeof order.cliente === 'string' && order.cliente.toLowerCase().includes('[teste]'))) {
        console.warn(`[API /api/orders][Tenant: ${ctx.slug}] Tentativa de injeção de pedido teste bloqueada.`);
        return res.status(403).json({ success: false, error: 'Modo teste desativado. Pedidos simulados não são permitidos em produção.' });
      }

      if (!ctx.storeState) ctx.storeState = {};
      if (!Array.isArray(ctx.storeState.orders)) ctx.storeState.orders = [];

      const nowMs = Date.now();
      const incomingMs = Number(order.updatedAtMs) || nowMs;
      const existingIndex = ctx.storeState.orders.findIndex((o: any) => o.id === order.id);
      let savedOrder = order;

      if (existingIndex >= 0) {
        const existingOrd = ctx.storeState.orders[existingIndex];
        const existingMs = Number(existingOrd.updatedAtMs) || 0;
        savedOrder = {
          ...existingOrd,
          ...order,
          updatedAtMs: Math.max(incomingMs, existingMs + 1, nowMs),
          dataAtualizacao: order.dataAtualizacao || new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        };
        ctx.storeState.orders[existingIndex] = savedOrder;
      } else {
        // Bloqueio de duplicidade em rajada (curto intervalo de 5s) com mesmo cliente, total e número de itens
        const duplicateRecent = ctx.storeState.orders.find((existing: any) => {
          if (existing.id === order.id) return false;
          const diffTs = Math.abs(nowMs - (Number(existing.updatedAtMs) || nowMs));
          if (diffTs < 5000) {
            const sameClient = (existing.cliente || '').trim().toLowerCase() === (order.cliente || '').trim().toLowerCase();
            const sameTotal = Math.abs(Number(existing.total || 0) - Number(order.total || 0)) < 0.01;
            const sameItemsLen = (existing.itens || []).length === (order.itens || []).length;
            return sameClient && sameTotal && sameItemsLen;
          }
          return false;
        });

        if (duplicateRecent) {
          console.warn(`[API /api/orders][Tenant: ${ctx.slug}] Bloqueada duplicata recente do pedido ${order.senha || order.id}`);
          return res.json({
            success: true,
            order: duplicateRecent,
            updatedAt: ctx.lastUpdated,
            orders: ctx.storeState.orders,
          });
        }

        // Se NÃO for uma criação explícita de novo pedido (ex: cliente tentou trocar forma de pagamento ou enviar chat de um pedido antigo que já não existe no servidor), bloqueia a criação para evitar pedidos falsos!
        let orderCreationTs = nowMs;
        if (typeof order.id === 'string' && order.id.startsWith('ord-')) {
          const parsedTs = parseInt(order.id.replace('ord-', '').split('-')[0], 10);
          if (!isNaN(parsedTs) && parsedTs > 1600000000000) {
            orderCreationTs = parsedTs;
          }
        }
        const isStaleOrderFromAnotherDay = nowMs - orderCreationTs > 12 * 60 * 60 * 1000;
        const isUpdateOnlyAction = isNewOrder === false || Boolean(order.trocaFormaPagamento) || Boolean(order.solicitacaoCancelamento);

        if (isUpdateOnlyAction || isStaleOrderFromAnotherDay) {
          console.warn(
            `[API /api/orders][Tenant: ${ctx.slug}] Bloqueada tentativa de recriar pedido antigo/inexistente da memória do navegador: ${order.senha || order.id}`
          );
          return res.status(404).json({
            success: false,
            error: 'Pedido expirado ou não encontrado no servidor.',
          });
        }

        savedOrder = {
          ...order,
          updatedAtMs: Math.max(incomingMs, nowMs),
        };
        ctx.storeState.orders.unshift(savedOrder);
      }

      if (order.senha) {
        const numMatch = String(order.senha).match(/\d+/);
        if (numMatch) {
          const orderNum = parseInt(numMatch[0], 10);
          if (!ctx.storeState.settings) ctx.storeState.settings = {};
          if (!ctx.storeState.settings.contadorSenha || ctx.storeState.settings.contadorSenha <= orderNum) {
            ctx.storeState.settings.contadorSenha = orderNum + 1;
          }
        }
      }

      ctx.lastUpdated = Date.now();
      await saveTenantStateToDisk(ctx);

      console.log(`[API /api/orders][Tenant: ${ctx.slug}] Pedido salvo: ${order.senha || order.id} (${order.cliente})`);

      return res.json({
        success: true,
        order: savedOrder,
        updatedAt: ctx.lastUpdated,
        orders: ctx.storeState.orders,
      });
    } catch (err: any) {
      console.error('Erro ao salvar pedido atomicamente:', err);
      return res.status(500).json({ success: false, error: err?.message || 'Erro ao salvar pedido.' });
    }
  });

  // Dedicated API Endpoint to explicitly delete an order from disk
  app.delete('/api/orders/:id', async (req, res) => {
    try {
      const ctx = getReqTenant(req);
      const { id } = req.params;
      if (!ctx.storeState || !Array.isArray(ctx.storeState.orders)) {
        return res.json({ success: true });
      }

      ctx.storeState.orders = ctx.storeState.orders.filter((o: any) => o.id !== id);
      ctx.lastUpdated = Date.now();
      await saveTenantStateToDisk(ctx);

      return res.json({ success: true, updatedAt: ctx.lastUpdated });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Erro ao remover pedido.' });
    }
  });

  // Dedicated API Endpoint to track an order by trackingToken, id, senha, or codigoLocalizador
  app.get('/api/orders/track/:token', (req, res) => {
    try {
      const primaryCtx = getReqTenant(req);
      const token = decodeURIComponent(req.params.token || '').trim();
      if (!token) {
        return res.status(400).json({ success: false, error: 'Token não fornecido.' });
      }

      const cleanToken = token.replace(/^#/, '');
      const nowMs = Date.now();
      const matchOrder = (o: any) => {
        if (!o) return false;
        if (o.trackingToken && o.trackingToken === token) return true;
        if (o.id && o.id === token) return true;
        if (o.codigoLocalizador && o.codigoLocalizador.toUpperCase() === token.toUpperCase()) return true;
        // Só permite busca por senha curta (#001) se o pedido for do dia/turno recente (< 18 horas), evitando abrir pedidos de outros dias com a mesma senha
        if (o.senha && (o.senha === token || o.senha === `#${cleanToken}`)) {
          let orderTs = nowMs;
          if (typeof o.id === 'string' && o.id.startsWith('ord-')) {
            const parsed = parseInt(o.id.replace('ord-', '').split('-')[0], 10);
            if (!isNaN(parsed) && parsed > 1600000000000) orderTs = parsed;
          }
          if (nowMs - orderTs < 18 * 60 * 60 * 1000) {
            return true;
          }
        }
        return false;
      };

      const primaryOrders = Array.isArray(primaryCtx.storeState?.orders) ? primaryCtx.storeState.orders : [];
      const foundPrimary = primaryOrders.find(matchOrder);
      if (foundPrimary) {
        return res.json({ success: true, tenantSlug: primaryCtx.slug, order: foundPrimary });
      }

      // Search across all other tenants in case customer opened tracking link without ?empresa= param
      const registry = loadTenantsRegistry();
      for (const item of registry) {
        if (item.slug === primaryCtx.slug) continue;
        const tCtx = getTenantContext(item.slug);
        loadTenantStateFromDisk(tCtx);
        const tOrders = Array.isArray(tCtx.storeState?.orders) ? tCtx.storeState.orders : [];
        const foundInTenant = tOrders.find(matchOrder);
        if (foundInTenant) {
          return res.json({ success: true, tenantSlug: tCtx.slug, order: foundInTenant });
        }
      }

      return res.status(404).json({ success: false, error: 'Pedido não encontrado.' });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: 'Erro ao consultar pedido.' });
    }
  });

  // API Endpoint to update settings specifically
  app.post('/api/store/settings', async (req, res) => {
    try {
      const ctx = getReqTenant(req);
      const { settings: incomingSettings } = req.body || {};
      if (!incomingSettings || typeof incomingSettings !== 'object') {
        return res.status(400).json({ success: false, error: 'Configurações inválidas.' });
      }

      if (!ctx.storeState) {
        ctx.storeState = {};
      }

      ctx.storeState.settings = {
        ...(ctx.storeState.settings || {}),
        ...incomingSettings,
      };

      ctx.lastUpdated = Date.now();
      await saveTenantStateToDisk(ctx);

      return res.json({
        success: true,
        updatedAt: ctx.lastUpdated,
        settings: ctx.storeState.settings,
      });
    } catch (error: any) {
      console.error('Erro ao atualizar configurações no servidor:', error);
      return res.status(500).json({ success: false, error: 'Erro interno ao salvar configurações.' });
    }
  });

  // API Endpoint to reset store state on server
  app.post('/api/store/reset', async (req, res) => {
    try {
      const ctx = getReqTenant(req);
      const { mode } = req.body || {};
      if (!ctx.storeState) ctx.storeState = {};

      if (mode === 'orders') {
        ctx.storeState.orders = [];
      } else if (mode === 'clear_products') {
        ctx.storeState.products = [];
      } else if (mode === 'keep_menu') {
        ctx.storeState.orders = [];
        if (ctx.storeState.settings) {
          ctx.storeState.settings.contadorSenha = 1;
        }
      } else if (mode === 'entire') {
        ctx.storeState = null;
        try {
          if (fs.existsSync(ctx.stateFilePath)) {
            fs.unlinkSync(ctx.stateFilePath);
          }
          if (fs.existsSync(ctx.stateBakPath)) {
            fs.unlinkSync(ctx.stateBakPath);
          }
        } catch (e) {}
      }

      ctx.lastUpdated = Date.now();
      if (ctx.storeState) {
        await saveTenantStateToDisk(ctx);
      }

      return res.json({
        success: true,
        updatedAt: ctx.lastUpdated,
        state: ctx.storeState,
      });
    } catch (error: any) {
      return res.status(500).json({ success: false, error: 'Erro ao resetar dados.' });
    }
  });

  // API Endpoint to generate Mercado Pago PIX payments securely without browser CORS issues
  const handlePixRequest = async (req: express.Request, res: express.Response) => {
    try {
      const ctx = getReqTenant(req);
      const { token, accessToken, amount, description, payerName, payerEmail, orderId } = req.body || {};
      const serverToken = ctx.storeState?.settings?.mercadoPagoToken?.trim() || process.env.MERCADO_PAGO_TOKEN?.trim() || '';
      let activeToken = (token || accessToken || '').toString().trim();
      if (!activeToken || activeToken.includes('•••')) {
        activeToken = serverToken;
      }

      const formattedAmount = Number(Number(amount).toFixed(2));
      if (isNaN(formattedAmount) || formattedAmount <= 0) {
        return res.status(400).json({ success: false, error: 'Valor do pedido inválido.' });
      }

      if (activeToken && activeToken.length > 10 && !activeToken.includes('•••')) {
        try {
          const mpResponse = await fetch('https://api.mercadopago.com/v1/payments', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${activeToken}`,
              'Content-Type': 'application/json',
              'X-Idempotency-Key': `order-${ctx.slug}-${orderId || Date.now()}-${Date.now()}`,
            },
            body: JSON.stringify({
              transaction_amount: formattedAmount,
              description: description || `Pedido ${ctx.storeState?.settings?.nomeLoja || 'FastOrder'}`,
              payment_method_id: 'pix',
              payer: {
                email: payerEmail || 'cliente@fastorder.com',
                first_name: String(payerName || 'Cliente').substring(0, 30),
              },
            }),
          });

          const data = await mpResponse.json().catch(() => ({}));

          if (mpResponse.ok && data) {
            const qrCode = data.point_of_interaction?.transaction_data?.qr_code || '';
            const rawQrBase64 = data.point_of_interaction?.transaction_data?.qr_code_base64 || '';
            const qrCodeBase64 = rawQrBase64
              ? rawQrBase64.startsWith('data:')
                ? rawQrBase64
                : `data:image/png;base64,${rawQrBase64}`
              : '';

            if (qrCode || qrCodeBase64) {
              return res.json({
                success: true,
                id: data.id,
                paymentId: data.id,
                status: data.status,
                qrCode: qrCode,
                copyPaste: qrCode,
                qrCodeBase64: qrCodeBase64,
              });
            }
          } else {
            console.warn('Mercado Pago returned error or non-OK response:', data);
          }
        } catch (mpErr) {
          console.warn('Mercado Pago fetch error, generating valid fallback PIX QR:', mpErr);
        }
      }

      const fallbackPayload = `00020126580014BR.GOV.BCB.PIX0136123e4567-e89b-12d3-a456-4266141740005204000053039865405${formattedAmount.toFixed(2)}5802BR5915FASTORDER6009SAO PAULO62070503***6304`;

      return res.json({
        success: true,
        id: `pix-${Date.now()}`,
        paymentId: `pix-${Date.now()}`,
        status: 'pending',
        qrCode: fallbackPayload,
        copyPaste: fallbackPayload,
        qrCodeBase64: '',
      });
    } catch (error: any) {
      console.error('Server error creating PIX:', error);
      return res.status(500).json({
        success: false,
        error: error?.message || 'Erro interno no servidor ao gerar pagamento PIX',
      });
    }
  };

  app.post('/api/pix', handlePixRequest);
  app.post('/api/pix/create', handlePixRequest);
  app.post('/api/mercadopago/create-pix', handlePixRequest);

  // WhatsApp Baileys Endpoints (Per Tenant)
  app.get('/api/whatsapp/session/status', (req, res) => {
    const ctx = getReqTenant(req);
    if (ctx.waConnectionStatus === 'disconnected' && hasSavedTenantWhatsAppSession(ctx)) {
      startTenantWhatsAppSession(ctx);
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.json({
      tenantSlug: ctx.slug,
      status: ctx.waConnectionStatus,
      qrCode: ctx.waQrCode,
      error: ctx.waLastError,
      hasSavedSession: hasSavedTenantWhatsAppSession(ctx),
    });
  });

  app.post('/api/whatsapp/session/connect', async (req, res) => {
    try {
      const ctx = getReqTenant(req);
      if (ctx.waConnectionStatus !== 'connected') {
        await startTenantWhatsAppSession(ctx);
      }
      res.json({ success: true, tenantSlug: ctx.slug, status: ctx.waConnectionStatus });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  app.post('/api/whatsapp/session/disconnect', async (req, res) => {
    try {
      const ctx = getReqTenant(req);
      await disconnectTenantWhatsAppSession(ctx);
      res.json({ success: true, tenantSlug: ctx.slug, status: 'disconnected' });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  app.post('/api/whatsapp/send', async (req, res) => {
    try {
      const ctx = getReqTenant(req);
      const { phone, message, messages } = req.body;

      const messageList: string[] = Array.isArray(messages) && messages.length > 0
        ? messages.map((m: any) => String(m || '').trim()).filter((m: string) => m.length > 0)
        : (typeof message === 'string' && message.trim().length > 0 ? [message.trim()] : []);

      if (!phone || messageList.length === 0) {
        return res.status(400).json({ error: 'Número de WhatsApp ou mensagem ausente.' });
      }

      const combinedMessage = message || messageList.join('\n\n');

      let cleanPhone = phone.replace(/\D/g, '');
      if (cleanPhone.startsWith('0') && (cleanPhone.length === 11 || cleanPhone.length === 12)) {
        cleanPhone = cleanPhone.slice(1);
      } else if (cleanPhone.startsWith('550') && (cleanPhone.length === 13 || cleanPhone.length === 14)) {
        cleanPhone = `55${cleanPhone.slice(3)}`;
      }

      if (cleanPhone.length === 10 || cleanPhone.length === 11) {
        cleanPhone = `55${cleanPhone}`;
      }

      if ((ctx.waConnectionStatus === 'connecting' || (ctx.waConnectionStatus === 'disconnected' && hasSavedTenantWhatsAppSession(ctx))) && !ctx.waSocket) {
        if (ctx.waConnectionStatus === 'disconnected') {
          startTenantWhatsAppSession(ctx);
        }
        for (let i = 0; i < 6; i++) {
          if ((ctx.waConnectionStatus as string) === 'connected' && ctx.waSocket) break;
          await new Promise((r) => setTimeout(r, 500));
        }
      }

      if (ctx.waConnectionStatus === 'connected' && ctx.waSocket) {
        try {
          const targetJids: string[] = [];

          if (cleanPhone.startsWith('55') && (cleanPhone.length === 12 || cleanPhone.length === 13)) {
            const ddd = cleanPhone.slice(2, 4);
            const rest = cleanPhone.slice(4);

            if (cleanPhone.length === 13 && rest.startsWith('9')) {
              targetJids.push(`${cleanPhone}@s.whatsapp.net`);
              targetJids.push(`55${ddd}${rest.slice(1)}@s.whatsapp.net`);
            } else if (cleanPhone.length === 12) {
              targetJids.push(`${cleanPhone}@s.whatsapp.net`);
              targetJids.push(`55${ddd}9${rest}@s.whatsapp.net`);
            } else {
              targetJids.push(`${cleanPhone}@s.whatsapp.net`);
            }
          } else {
            targetJids.push(`${cleanPhone}@s.whatsapp.net`);
          }

          let resolvedJid = targetJids[0];
          try {
            if (typeof ctx.waSocket.onWhatsApp === 'function') {
              const checkResults = await ctx.waSocket.onWhatsApp(...targetJids);
              const valid = checkResults?.find((r: any) => r?.exists && r?.jid);
              if (valid?.jid) {
                resolvedJid = valid.jid;
              }
            }
          } catch (checkErr) {
            console.warn('Aviso ao validar onWhatsApp:', checkErr);
          }

          console.log(`[Tenant ${ctx.slug}] Enviando WhatsApp direto para: ${resolvedJid}`);

          let sent = false;
          let sendError: any = null;

          try {
            for (let i = 0; i < messageList.length; i++) {
              await ctx.waSocket.sendMessage(resolvedJid, { text: messageList[i] });
              if (i < messageList.length - 1) {
                await new Promise((r) => setTimeout(r, 600));
              }
            }
            sent = true;
          } catch (firstErr: any) {
            sendError = firstErr;
          }

          if (!sent) {
            for (const altJid of targetJids) {
              if (altJid === resolvedJid) continue;
              try {
                for (let i = 0; i < messageList.length; i++) {
                  await ctx.waSocket.sendMessage(altJid, { text: messageList[i] });
                  if (i < messageList.length - 1) {
                    await new Promise((r) => setTimeout(r, 600));
                  }
                }
                resolvedJid = altJid;
                sent = true;
                break;
              } catch (altErr: any) {
                sendError = altErr;
              }
            }
          }

          if (sent) {
            return res.json({ success: true, method: 'baileys', jid: resolvedJid, count: messageList.length });
          } else {
            throw sendError || new Error('Não foi possível entregar a mensagem no WhatsApp.');
          }
        } catch (baileysErr: any) {
          return res.json({
            success: false,
            error: `Falha no envio direto: ${baileysErr?.message || 'Erro no WhatsApp'}`,
            waLink: `https://wa.me/${cleanPhone}?text=${encodeURIComponent(combinedMessage)}`,
          });
        }
      }

      return res.json({
        success: true,
        method: 'wame',
        waLink: `https://wa.me/${cleanPhone}?text=${encodeURIComponent(combinedMessage)}`,
      });
    } catch (error: any) {
      console.error('Server error sending WhatsApp:', error);
      return res.status(500).json({ success: false, error: error?.message || 'Erro ao processar envio do WhatsApp' });
    }
  });

  // API Endpoint to check Mercado Pago payment status
  app.post('/api/pix/status', async (req, res) => {
    try {
      const ctx = getReqTenant(req);
      const { token, paymentId } = req.body;

      const serverToken = ctx.storeState?.settings?.mercadoPagoToken?.trim() || process.env.MERCADO_PAGO_TOKEN?.trim() || '';
      let activeToken = (token || '').toString().trim();
      if (!activeToken || activeToken.includes('•••')) {
        activeToken = serverToken;
      }

      if (!activeToken || !paymentId) {
        return res.status(400).json({ error: 'Token ou Payment ID ausente.' });
      }

      // Se for ID simulado ou fallback local (pix-...), nunca consulta API externa nem aprova
      if (typeof paymentId === 'string' && paymentId.startsWith('pix-')) {
        return res.json({ id: paymentId, status: 'pending' });
      }

      const mpResponse = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
        headers: {
          'Authorization': `Bearer ${activeToken}`,
        },
      });

      if (!mpResponse.ok) {
        return res.status(mpResponse.status).json({ status: 'unknown' });
      }

      const data = await mpResponse.json();
      return res.json({
        id: data.id,
        status: data.status,
        status_detail: data.status_detail,
      });
    } catch (error: any) {
      return res.status(500).json({ error: 'Erro ao verificar status do pagamento' });
    }
  });

  // ==========================================
  // IFOOD MARKETPLACE INTEGRATION ENDPOINTS
  // ==========================================
  async function syncIfoodOrdersInternal(ctx: TenantRuntimeContext, settings: any) {
    if (!settings || !settings.ativo || !settings.clientId || !settings.clientSecret) {
      return { success: false, message: 'iFood não configurado ou inativo.' };
    }

    try {
      const events = await pollIfoodEvents(settings);
      if (!events || events.length === 0) {
        return { success: true, newOrdersCount: 0, processedEventsCount: 0 };
      }

      loadTenantStateFromDisk(ctx);
      if (!ctx.storeState) ctx.storeState = {};
      if (!Array.isArray(ctx.storeState.orders)) ctx.storeState.orders = [];

      let newOrdersCount = 0;
      const acknowledgedIds: string[] = [];

      for (const ev of events) {
        try {
          if (!ev || !ev.id) continue;
          acknowledgedIds.push(ev.id);
          const orderCode = ev.code;
          const orderId = ev.orderId;

          if (orderCode === 'PLACED') {
            const existing = ctx.storeState.orders.find(
              (o: any) => o.ifoodOrderId === orderId || o.id === `ifood-${orderId}`
            );
            if (!existing) {
              const fullDetails = await getIfoodOrderDetails(settings, orderId);
              const mappedOrder = mapIfoodOrderToAppOrder(fullDetails, ctx.storeState.products);

              if (settings.autoConfirmarPedidos) {
                try {
                  await confirmIfoodOrder(settings, orderId);
                  mappedOrder.status = 'Preparando';
                } catch (cErr) {
                  console.error('Erro ao auto-confirmar pedido no iFood:', cErr);
                }
              }

              ctx.storeState.orders.unshift(mappedOrder);
              newOrdersCount++;
            }
          } else if (orderCode === 'CONFIRMED') {
            const idx = ctx.storeState.orders.findIndex(
              (o: any) => o.ifoodOrderId === orderId || o.id === `ifood-${orderId}`
            );
            if (idx >= 0 && (ctx.storeState.orders[idx].status === 'Aguardando Pagamento' || ctx.storeState.orders[idx].status === 'Pago')) {
              ctx.storeState.orders[idx].status = 'Preparando';
            }
          } else if (orderCode === 'DISPATCHED') {
            const idx = ctx.storeState.orders.findIndex(
              (o: any) => o.ifoodOrderId === orderId || o.id === `ifood-${orderId}`
            );
            if (idx >= 0) {
              ctx.storeState.orders[idx].status = 'Saiu para Entrega';
              ctx.storeState.orders[idx].saiuParaEntrega = true;
            }
          } else if (orderCode === 'DELIVERED') {
            const idx = ctx.storeState.orders.findIndex(
              (o: any) => o.ifoodOrderId === orderId || o.id === `ifood-${orderId}`
            );
            if (idx >= 0) {
              ctx.storeState.orders[idx].status = 'Entregue';
            }
          } else if (orderCode === 'CANCELLED') {
            const idx = ctx.storeState.orders.findIndex(
              (o: any) => o.ifoodOrderId === orderId || o.id === `ifood-${orderId}`
            );
            if (idx >= 0) {
              ctx.storeState.orders[idx].status = 'Cancelado';
              ctx.storeState.orders[idx].motivoCancelamento = 'Cancelado pelo iFood';
            }
          }
        } catch (itemErr) {
          console.error(`Erro ao processar evento iFood ${ev.id}:`, itemErr);
        }
      }

      if (acknowledgedIds.length > 0) {
        await acknowledgeIfoodEvents(settings, acknowledgedIds);
      }

      if (newOrdersCount > 0) {
        ctx.lastUpdated = Date.now();
        await saveTenantStateToDisk(ctx);
      }

      return {
        success: true,
        newOrdersCount,
        processedEventsCount: acknowledgedIds.length,
      };
    } catch (err: any) {
      console.warn('Aviso no sync do iFood:', err?.message || err);
      return { success: false, message: err?.message || 'Erro ao sincronizar pedidos com iFood.' };
    }
  }

  app.post('/api/ifood/test-connection', async (req, res) => {
    try {
      const ctx = getReqTenant(req);
      const incoming = req.body || {};
      const settings = {
        ...(ctx.storeState?.settings?.ifood || {}),
        ...incoming,
      };
      const result = await testIfoodConnection(settings);

      if (result.success && ctx.storeState && ctx.storeState.settings) {
        ctx.storeState.settings.ifood = {
          ...(ctx.storeState.settings.ifood || {}),
          ...settings,
          statusConexao: 'conectado',
          merchantNome: result.merchantNome || ctx.storeState.settings.ifood?.merchantNome,
          merchantId: result.merchantId || settings.merchantId,
          mensagemErro: undefined,
        };
        ctx.lastUpdated = Date.now();
        await saveTenantStateToDisk(ctx);
      }

      return res.json(result);
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error?.message || 'Erro ao testar iFood' });
    }
  });

  app.post('/api/ifood/sync', async (req, res) => {
    try {
      const ctx = getReqTenant(req);
      const settings = ctx.storeState?.settings?.ifood;
      if (!settings || !settings.ativo) {
        return res.status(400).json({ success: false, message: 'Integração com iFood não está ativa nas configurações.' });
      }
      const syncResult = await syncIfoodOrdersInternal(ctx, settings);
      return res.json(syncResult);
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error?.message || 'Erro ao sincronizar com iFood' });
    }
  });

  app.post('/api/ifood/orders/:id/confirm', async (req, res) => {
    try {
      const ctx = getReqTenant(req);
      const { id } = req.params;
      const order = (ctx.storeState?.orders || []).find((o: any) => o.id === id || o.ifoodOrderId === id);
      if (!order) return res.status(404).json({ success: false, error: 'Pedido não encontrado.' });

      const settings = ctx.storeState?.settings?.ifood;
      if (settings?.ativo && settings.clientId && order.ifoodOrderId) {
        try {
          await confirmIfoodOrder(settings, order.ifoodOrderId);
        } catch (e: any) {
          console.warn('Aviso ao confirmar no iFood (prosseguindo localmente):', e?.message);
        }
      }

      order.status = 'Preparando';
      order.dataAtualizacao = new Date().toLocaleString('pt-BR');
      ctx.lastUpdated = Date.now();
      await saveTenantStateToDisk(ctx);

      return res.json({ success: true, order });
    } catch (error: any) {
      return res.status(500).json({ success: false, error: error?.message || 'Erro ao confirmar pedido no iFood.' });
    }
  });

  app.post('/api/ifood/orders/:id/dispatch', async (req, res) => {
    try {
      const ctx = getReqTenant(req);
      const { id } = req.params;
      const order = (ctx.storeState?.orders || []).find((o: any) => o.id === id || o.ifoodOrderId === id);
      if (!order) return res.status(404).json({ success: false, error: 'Pedido não encontrado.' });

      const settings = ctx.storeState?.settings?.ifood;
      if (settings?.ativo && settings.clientId && order.ifoodOrderId) {
        try {
          await dispatchIfoodOrder(settings, order.ifoodOrderId);
        } catch (e: any) {
          console.warn('Aviso ao despachar no iFood (prosseguindo localmente):', e?.message);
        }
      }

      order.status = 'Saiu para Entrega';
      order.saiuParaEntrega = true;
      order.dataAtualizacao = new Date().toLocaleString('pt-BR');
      ctx.lastUpdated = Date.now();
      await saveTenantStateToDisk(ctx);

      return res.json({ success: true, order });
    } catch (error: any) {
      return res.status(500).json({ success: false, error: error?.message || 'Erro ao despachar pedido no iFood.' });
    }
  });

  app.post('/api/ifood/orders/:id/cancel', async (req, res) => {
    try {
      const ctx = getReqTenant(req);
      const { id } = req.params;
      const { reason, cancellationCode } = req.body || {};
      const order = (ctx.storeState?.orders || []).find((o: any) => o.id === id || o.ifoodOrderId === id);
      if (!order) return res.status(404).json({ success: false, error: 'Pedido não encontrado.' });

      const settings = ctx.storeState?.settings?.ifood;
      if (settings?.ativo && settings.clientId && order.ifoodOrderId) {
        try {
          await cancelIfoodOrder(settings, order.ifoodOrderId, reason || 'PROBLEMAS OPERACIONAIS', cancellationCode || '501');
        } catch (e: any) {
          console.warn('Aviso ao cancelar no iFood (prosseguindo localmente):', e?.message);
        }
      }

      order.status = 'Cancelado';
      order.motivoCancelamento = reason || 'Cancelado pelo operador via iFood';
      order.dataAtualizacao = new Date().toLocaleString('pt-BR');
      ctx.lastUpdated = Date.now();
      await saveTenantStateToDisk(ctx);

      return res.json({ success: true, order });
    } catch (error: any) {
      return res.status(500).json({ success: false, error: error?.message || 'Erro ao cancelar pedido no iFood.' });
    }
  });

  app.post('/api/ifood/simulate-order', async (req, res) => {
    try {
      const ctx = getReqTenant(req);
      if (!ctx.storeState) ctx.storeState = {};
      if (!Array.isArray(ctx.storeState.orders)) ctx.storeState.orders = [];

      const lojaLat = ctx.storeState.settings?.lojaLat;
      const lojaLon = ctx.storeState.settings?.lojaLon;

      const simOrder = createSimulatedIfoodOrder(lojaLat, lojaLon, ctx.storeState.products);
      ctx.storeState.orders.unshift(simOrder);

      ctx.lastUpdated = Date.now();
      await saveTenantStateToDisk(ctx);

      return res.json({
        success: true,
        order: simOrder,
        message: `Pedido simulado do iFood gerado com sucesso! (Senha ${simOrder.senha}, Localizador: ${simOrder.codigoLocalizador})`,
      });
    } catch (error: any) {
      return res.status(500).json({ success: false, error: error?.message || 'Erro ao simular pedido iFood' });
    }
  });

  // ==========================================
  // EXTENSÃO CHROME: GESTOR DE PEDIDOS IFOOD WEB
  // ==========================================

  // Endpoint de ping da extensão do Chrome para validar status de conexão (suporta raiz, /:tenantSlug e /loja/:tenantSlug)
  app.get(['/api/ifood/extension/ping', '/:tenantSlug/api/ifood/extension/ping', '/loja/:tenantSlug/api/ifood/extension/ping'], (req, res) => {
    try {
      const ctx = getReqTenant(req);
      const storeName = ctx.storeState?.settings?.nomeLoja || 'Fast-Order';
      return res.json({
        success: true,
        online: true,
        tenant: ctx.slug,
        slug: ctx.slug,
        storeName,
        timestamp: Date.now(),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  // Endpoint que recebe pedidos capturados pela extensão do Chrome (suporta raiz, /:tenantSlug e /loja/:tenantSlug)
  app.post(['/api/ifood/extension/order', '/:tenantSlug/api/ifood/extension/order', '/loja/:tenantSlug/api/ifood/extension/order'], async (req, res) => {
    try {
      const ctx = getReqTenant(req);
      if (!ctx.storeState) ctx.storeState = {};
      if (!Array.isArray(ctx.storeState.orders)) ctx.storeState.orders = [];

      const { rawOrder, source } = req.body || {};
      if (!rawOrder) {
        return res.status(400).json({ success: false, error: 'Dados do pedido não fornecidos.' });
      }

      // Converte o pedido do formato do iFood para o formato interno do Fast-Order
      const mappedOrder = mapIfoodOrderToAppOrder(rawOrder, ctx.storeState.products);

      // Verifica duplicidade pelo ID ou Display ID recente
      const orderId = mappedOrder.ifoodOrderId || rawOrder.id;
      const displayId = mappedOrder.ifoodDisplayId || rawOrder.displayId;

      const existingIndex = ctx.storeState.orders.findIndex(
        (o: any) =>
          (orderId && (o.ifoodOrderId === orderId || o.id === `ifood-${orderId}`)) ||
          (displayId && o.ifoodDisplayId === displayId && Math.abs(new Date(o.dataCriacao || 0).getTime() - Date.now()) < 1000 * 60 * 60 * 12)
      );

      if (existingIndex >= 0) {
        // Pedido já registrado anteriormente
        const existingOrder = ctx.storeState.orders[existingIndex];
        return res.json({
          success: true,
          duplicated: true,
          tenant: ctx.slug,
          orderId: existingOrder.id,
          displayId: existingOrder.ifoodDisplayId,
          message: `Pedido #${existingOrder.ifoodDisplayId} já havia sido sincronizado anteriormente na loja ${ctx.slug}.`,
        });
      }

      // Adiciona o pedido no topo da lista da loja correta
      ctx.storeState.orders.unshift(mappedOrder);

      // Atualiza métricas da extensão nas configurações
      if (!ctx.storeState.settings) ctx.storeState.settings = {};
      const currentStats = ctx.storeState.settings.ifoodExtension || {};
      ctx.storeState.settings.ifoodExtension = {
        lastSyncAt: Date.now(),
        totalCaptured: ((currentStats.totalCaptured || 0) + 1),
        lastDisplayId: displayId,
        lastOrderId: mappedOrder.id,
        connected: true,
      };

      ctx.lastUpdated = Date.now();
      await saveTenantStateToDisk(ctx);

      console.log(`[iFood Extension] Pedido importado para a loja [${ctx.slug}]: #${mappedOrder.ifoodDisplayId || mappedOrder.senha} - ${mappedOrder.cliente} (${mappedOrder.itens?.length || 0} itens, Total R$ ${mappedOrder.total})`);

      return res.json({
        success: true,
        duplicated: false,
        tenant: ctx.slug,
        storeName: ctx.storeState?.settings?.nomeLoja || ctx.slug,
        orderId: mappedOrder.id,
        displayId: mappedOrder.ifoodDisplayId,
        total: mappedOrder.total,
        message: `Pedido #${mappedOrder.ifoodDisplayId} sincronizado com sucesso na loja [${ctx.slug}]!`,
      });
    } catch (error: any) {
      console.error('[iFood Extension] Erro ao processar pedido capturado:', error);
      return res.status(500).json({ success: false, error: error?.message || 'Erro ao processar pedido da extensão.' });
    }
  });

  // Download do arquivo zip da extensão
  app.get('/api/ifood/extension/download', (req, res) => {
    const zipPath = path.join(process.cwd(), 'public', 'Fast-Order-Extension.zip');
    if (fs.existsSync(zipPath)) {
      res.download(zipPath, 'Fast-Order-Extension.zip');
    } else {
      res.status(404).send('Arquivo da extensão não encontrado.');
    }
  });

  // Background worker for periodic iFood polling across all active tenants (every 30 seconds)
  let isPollingIfood = false;
  setInterval(async () => {
    try {
      if (isPollingIfood) return;
      isPollingIfood = true;
      const registry = loadTenantsRegistry();
      for (const item of registry) {
        if (!item.ativo) continue;
        const ctx = getTenantContext(item.slug);
        const ifoodSettings = ctx.storeState?.settings?.ifood;
        if (ifoodSettings && ifoodSettings.ativo && ifoodSettings.clientId && ifoodSettings.clientSecret) {
          await syncIfoodOrdersInternal(ctx, ifoodSettings);
        }
      }
    } catch (e: any) {
      // Quiet background log
    } finally {
      isPollingIfood = false;
    }
  }, 30000);

  // Memory cache for geocoding & route calculations (prevents duplicate API hits)
  const distanceCache = new Map<string, { distanceKm: number; durationMin: number; timestamp: number }>();

  function isStreetPrefix(str: string) {
    const norm = (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    return /^(?:rua|r\b|r\.|avenida|av\b|av\.|alameda|al\b|al\.|travessa|trav\b|trav\.|praca|praça|prc\b|rodovia|rod\b|rod\.|estrada|estr\b|estr\.|largo|lrg\b|est\b)/i.test(norm);
  }

  function isNeighborhoodOrPrefix(str: string) {
    const norm = (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    if (isStreetPrefix(norm)) return true;
    return /^(?:vila|v\b|v\.|jardim|jd\b|jd\.|bairro|b\b|centro|parque|pq\b|pq\.|balneario|baln\b|praia|morro|alto|altos|chacara|ch\b|fazenda|estancia|reserva|residencial|res\b|condominio|cond\b|setor|st\b|zona|gleba|loteamento|recanto|sitio|nucleo|distrito|est\b|florida|mirim)/i.test(norm);
  }

  // Known neighborhood coordinate map for Baixada Santista (Mongaguá, Praia Grande, Itanhaém)
  const KNOWN_NEIGHBORHOOD_COORDS: Record<string, { lat: number; lon: number }> = {
    // Mongaguá (from North/East boundary to South/West boundary):
    'solemar': { lat: -24.0850, lon: -46.6020 },
    'pedreira': { lat: -24.0910, lon: -46.6180 },
    'centro': { lat: -24.0935, lon: -46.6245 },
    'vila oceanopolis': { lat: -24.0960, lon: -46.6320 },
    'oceanopolis': { lat: -24.0960, lon: -46.6320 },
    'vera cruz': { lat: -24.1020, lon: -46.6450 },
    'vila seabra': { lat: -24.10495, lon: -46.65934 },
    'jardim praia grande': { lat: -24.10495, lon: -46.65934 },
    'vila sao paulo': { lat: -24.1060, lon: -46.6630 },
    'vila atlantica': { lat: -24.1080, lon: -46.6670 },
    'jussara': { lat: -24.1100, lon: -46.6700 },
    'itaoca': { lat: -24.1130, lon: -46.6780 },
    'santa eugenia': { lat: -24.1150, lon: -46.6810 },
    'agenor de campos': { lat: -24.1180, lon: -46.6850 },
    'balneario america': { lat: -24.1250, lon: -46.6950 },
    'america': { lat: -24.1250, lon: -46.6950 },
    'balneario itaguai': { lat: -24.1300, lon: -46.7020 },
    'itaguai': { lat: -24.1300, lon: -46.7020 },
    'florida mirim': { lat: -24.1330, lon: -46.7063 },
    'balneario florida': { lat: -24.1350, lon: -46.7100 },
    'regina maria': { lat: -24.1380, lon: -46.7150 },
    'aguapeu': { lat: -24.1420, lon: -46.7250 },
    'balneario mar azul': { lat: -24.1450, lon: -46.7300 },
    'mar azul': { lat: -24.1450, lon: -46.7300 },
    // Praia Grande
    'canto do forte': { lat: -24.0150, lon: -46.4050 },
    'boqueirao': { lat: -24.0100, lon: -46.4150 },
    'guilhermina': { lat: -24.0180, lon: -46.4300 },
    'aviacao': { lat: -24.0220, lon: -46.4450 },
    'tupi': { lat: -24.0280, lon: -46.4600 },
    'ocian': { lat: -24.0350, lon: -46.4800 },
    'mirim': { lat: -24.0450, lon: -46.5100 },
    'maracana': { lat: -24.0550, lon: -46.5350 },
    'caicara': { lat: -24.0620, lon: -46.5550 },
    'real': { lat: -24.0720, lon: -46.5750 },
    // Itanhaém
    'suarao': { lat: -24.1550, lon: -46.7550 },
    'belas artes': { lat: -24.1900, lon: -46.8050 },
    'cibratel': { lat: -24.1980, lon: -46.8200 },
  };

  function cleanDiacritics(str: string) {
    return (str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
    const R = 6371; // km
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  function findKnownCoord(text: string) {
    const norm = cleanDiacritics(text);
    if (!norm) return null;
    for (const [name, coord] of Object.entries(KNOWN_NEIGHBORHOOD_COORDS)) {
      if (norm.includes(name)) return coord;
    }
    return null;
  }

  // Comprehensive Brazilian Address parser to extract City, State, Neighborhood, Number & CEP dynamically
  function parseLocationComponents(
    rawAddress: string,
    details?: { rua?: string; numero?: string; bairro?: string; cidade?: string; cep?: string; uf?: string }
  ) {
    const d = details || {};
    let street = (d.rua || '').trim();
    let number = parseInt((d.numero || '').replace(/\D/g, ''), 10) || 0;
    let neighborhood = (d.bairro || '').trim();
    let city = (d.cidade || '').trim();
    let state = (d.uf || '').trim().toUpperCase();
    let cep = (d.cep || '').trim();

    const rawClean = (rawAddress || '').trim();
    const clean = rawClean
      .replace(/\(.*?\)/g, '')
      .replace(/[\/]/g, ' - ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cep) {
      const cepMatch = clean.match(/\b(\d{5})[-\s]?(\d{3})\b/);
      if (cepMatch) cep = `${cepMatch[1]}-${cepMatch[2]}`;
    }

    if (!number) {
      const numMatch = clean.match(/\b(\d{1,6})\b/);
      if (numMatch) number = parseInt(numMatch[1], 10);
    }

    const cleanLower = clean.toLowerCase();
    if (!city) {
      if (cleanLower.includes('mongagua') || cleanLower.includes('mongaguá')) city = 'Mongaguá';
      else if (cleanLower.includes('praia grande')) city = 'Praia Grande';
      else if (cleanLower.includes('itanhaem') || cleanLower.includes('itanhaém')) city = 'Itanhaém';
      else if (cleanLower.includes('santos')) city = 'Santos';
      else if (cleanLower.includes('sao vicente') || cleanLower.includes('são vicente')) city = 'São Vicente';
      else {
        const cityUfMatch = clean.match(/[-–—,]\s*([^,-–—\d]+?)\s*[-–—/]\s*[A-Za-z]{2}\b/i);
        if (cityUfMatch) {
          const cand = cityUfMatch[1].trim();
          if (cand && cand.length >= 2 && !isNeighborhoodOrPrefix(cand)) city = cand;
        }
      }
    }

    const validUFs = [
      'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
      'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
      'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
    ];
    if (!state) {
      const ufMatch = clean.match(/(?:[-–—,/]|\b)\s*([A-Za-z]{2})\s*(?:,\s*\d{5}|\s*-\s*\d{5}|$|\s*Brasil)/i);
      if (ufMatch && validUFs.includes(ufMatch[1].toUpperCase())) {
        state = ufMatch[1].toUpperCase();
      }
    }

    const segments = clean.split(/[-–—,]/).map((s) => s.trim()).filter(Boolean);
    if (!street && segments.length > 0) {
      street = segments[0].replace(/\b\d{1,6}\b/g, '').trim();
    }

    if (!neighborhood && segments.length > 1) {
      for (let i = 1; i < segments.length; i++) {
        const s = segments[i].toLowerCase();
        if (
          (city && (s === city.toLowerCase() || s.includes(city.toLowerCase()))) ||
          (state && s === state.toLowerCase()) ||
          s === 'brasil' ||
          /^\d+$/.test(s) ||
          /^\d{5}-?\d{3}$/.test(s)
        ) {
          continue;
        }
        neighborhood = segments[i];
        break;
      }
    }

    return {
      raw: rawClean,
      street: street || rawClean.split(/[,-–—]/)[0]?.trim() || '',
      number,
      neighborhood,
      city: city || '',
      state: state || '',
      cep,
    };
  }

  // Multi-tier geocoding candidate engine
  async function geocodeAddress(parsed: ReturnType<typeof parseLocationComponents>) {
    const { street, number, neighborhood, city, state, cep, raw } = parsed;
    const queries: string[] = [];

    // Highest priority: exact raw query as entered
    if (raw && raw.trim().length > 3) {
      queries.push(raw.trim());
    }

    // Build candidates from highest specificity to broad
    if (street && number && neighborhood && city) {
      queries.push(`${street} ${number}, ${neighborhood}, ${city} - ${state || 'Brasil'}`);
    }
    if (street && number && city) {
      queries.push(`${street} ${number}, ${city} - ${state || 'Brasil'}`);
    }
    if (street && number) {
      queries.push(`${street} ${number}, Brasil`);
    }
    if (street && neighborhood && city) {
      queries.push(`${street}, ${neighborhood}, ${city} - ${state || 'Brasil'}`);
    }
    if (street && city) {
      queries.push(`${street}, ${city} - ${state || 'Brasil'}`);
    }
    if (street) {
      queries.push(`${street}, Brasil`);
    }
    if (neighborhood && city) {
      queries.push(`${neighborhood}, ${city} - ${state || 'Brasil'}`);
    }
    if (cep) {
      queries.push(`${cep}, Brasil`);
    }

    const streetNorm = cleanDiacritics(street);

    // 1. If we have a street and number, Nominatim has exceptional accuracy for Brazilian house numbers
    if (street && number) {
      const nomCandidate = queries[0] || queries[1] || `${street} ${number}, ${city}, ${state}`;
      try {
        const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(nomCandidate + ', Brasil')}&format=json&limit=1`;
        const nomRes = await fetch(nomUrl, { headers: { 'User-Agent': 'FastOrderDeliveryMongagua/2.0' } });
        if (nomRes.ok) {
          const nomData: any = await nomRes.json();
          if (nomData && nomData.length > 0 && nomData[0].lat && nomData[0].lon) {
            return {
              lon: parseFloat(nomData[0].lon),
              lat: parseFloat(nomData[0].lat),
              name: nomData[0].display_name || '',
              source: 'nominatim',
              matchedQuery: nomCandidate,
            };
          }
        }
      } catch {
        // continue
      }
    }

    // 2. Try Photon on candidates with intelligent street matching
    for (const q of queries) {
      try {
        const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=5`;
        const res = await fetch(url, { headers: { 'User-Agent': 'FastOrderDelivery/2.0' } });
        if (res.ok) {
          const data: any = await res.json();
          if (data?.features && data.features.length > 0) {
            const features = data.features;
            // Prioritize features that match the street name over generic townhalls/courthouses
            const match = features.find((f: any) => {
              const fName = cleanDiacritics(f.properties?.name || '');
              const fStreet = cleanDiacritics(f.properties?.street || '');
              return streetNorm && (fName.includes(streetNorm) || fStreet.includes(streetNorm));
            }) || features.find((f: any) => {
              const osmVal = f.properties?.osm_value;
              return osmVal !== 'townhall' && osmVal !== 'courthouse' && osmVal !== 'social_facility';
            }) || features[0];

            const coords = match?.geometry?.coordinates as [number, number];
            if (coords && coords.length === 2) {
              return { lon: coords[0], lat: coords[1], name: match.properties?.name || '', source: 'photon', matchedQuery: q };
            }
          }
        }
      } catch {
        // continue to next candidate
      }
    }

    // 3. Try Nominatim on street or neighborhood
    const fallbackCandidate = queries[2] || queries[3] || `${street || neighborhood}, ${city} - ${state}`;
    if (fallbackCandidate) {
      try {
        const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(fallbackCandidate + ', Brasil')}&format=json&limit=1`;
        const nomRes = await fetch(nomUrl, { headers: { 'User-Agent': 'FastOrderDeliveryMongagua/2.0' } });
        if (nomRes.ok) {
          const nomData: any = await nomRes.json();
          if (nomData && nomData.length > 0 && nomData[0].lat && nomData[0].lon) {
            return {
              lon: parseFloat(nomData[0].lon),
              lat: parseFloat(nomData[0].lat),
              name: nomData[0].display_name || '',
              source: 'nominatim',
              matchedQuery: fallbackCandidate,
            };
          }
        }
      } catch {
        // continue
      }
    }

    // 4. Fallback: Local known coordinates dictionary (Guarantees zero-failure for local neighborhoods)
    const known = findKnownCoord(neighborhood) || findKnownCoord(street) || findKnownCoord(raw);
    if (known) {
      return { lon: known.lon, lat: known.lat, name: neighborhood || street, source: 'known_neighborhood', matchedQuery: raw };
    }

    return null;
  }

  // Proprietary Map Tile Proxy & Cache (No API Key Required, 100% Free of Third-Party Watermarks)
  const mapTileMemoryCache = new Map<string, { buffer: Buffer; contentType: string; timestamp: number }>();
  const MAX_MAP_TILE_CACHE = 1200;

  app.get('/api/map/tiles/:z/:x/:y', async (req, res) => {
    try {
      const z = req.params.z;
      const x = req.params.x;
      const rawY = req.params.y;
      const y = rawY.replace(/\.png$/i, '');
      const tileKey = `${z}/${x}/${y}`;

      // 1. Check in-memory cache
      const cached = mapTileMemoryCache.get(tileKey);
      if (cached && Date.now() - cached.timestamp < 7 * 24 * 60 * 60 * 1000) {
        res.setHeader('Content-Type', cached.contentType);
        res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
        res.setHeader('X-Proprietary-Map', 'cached');
        return res.send(cached.buffer);
      }

      // 2. Fetch from high-availability open tile mirrors
      const tileMirrors = [
        `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
        `https://a.tile.openstreetmap.org/${z}/${x}/${y}.png`,
        `https://b.tile.openstreetmap.org/${z}/${x}/${y}.png`,
        `https://c.tile.openstreetmap.org/${z}/${x}/${y}.png`,
      ];

      let fetchedBuffer: Buffer | null = null;
      let contentType = 'image/png';

      for (const mirrorUrl of tileMirrors) {
        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 4000);
          const response = await fetch(mirrorUrl, {
            headers: {
              'User-Agent': 'FastOrder-Proprietary-Delivery/1.0 (internal glass radius renderer)',
              'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
            },
            signal: controller.signal,
          });
          clearTimeout(timeout);

          if (response.ok) {
            const arrayBuffer = await response.arrayBuffer();
            fetchedBuffer = Buffer.from(arrayBuffer);
            contentType = response.headers.get('content-type') || 'image/png';
            break;
          }
        } catch {
          // Continue to next mirror
        }
      }

      if (fetchedBuffer) {
        // Enforce cache limit
        if (mapTileMemoryCache.size >= MAX_MAP_TILE_CACHE) {
          const firstKey = mapTileMemoryCache.keys().next().value;
          if (firstKey) mapTileMemoryCache.delete(firstKey);
        }
        mapTileMemoryCache.set(tileKey, {
          buffer: fetchedBuffer,
          contentType,
          timestamp: Date.now(),
        });

        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
        res.setHeader('X-Proprietary-Map', 'live');
        return res.send(fetchedBuffer);
      }

      // Fallback clean neutral tile if mirror unreachable
      const neutralSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
        <rect width="256" height="256" fill="#f8fafc"/>
        <line x1="0" y1="0" x2="256" y2="0" stroke="#e2e8f0" stroke-width="1"/>
        <line x1="0" y1="0" x2="0" y2="256" stroke="#e2e8f0" stroke-width="1"/>
      </svg>`;
      res.setHeader('Content-Type', 'image/svg+xml');
      return res.send(neutralSvg);
    } catch (err: any) {
      return res.status(500).json({ error: 'Erro no servidor de mapas proprietário.' });
    }
  });

  // Standalone Geocoding endpoint for store/branches and customer markers
  app.post('/api/geocode', async (req, res) => {
    try {
      const { address, details } = req.body || {};
      if (!address || typeof address !== 'string') {
        return res.status(400).json({ error: 'Endereço não informado.' });
      }
      const parsed = parseLocationComponents(address, details);
      const geo = await geocodeAddress(parsed);
      if (geo) {
        return res.json({ success: true, ...geo });
      }
      return res.status(404).json({ error: 'Endereço não localizado.' });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro ao geocodificar endereço.' });
    }
  });

  // API Endpoint to accurately calculate delivery distance & time (with Glass/Ring Radial Perspective support)
  app.post('/api/delivery/calculate-distance', async (req, res) => {
    try {
      const { storeAddress, customerAddress, customerDetails, storeCoords, customerCoords } = req.body || {};

      if (!customerCoords && (!customerAddress || typeof customerAddress !== 'string' || !customerAddress.trim())) {
        return res.status(400).json({ error: 'Endereço do cliente não informado.' });
      }

      // Parse store location dynamically from operator registration in settings
      const parsedStore = parseLocationComponents(storeAddress);
      const parsedCustomer = parseLocationComponents(customerAddress, customerDetails);

      // Default customer city to store city if not provided
      if (!parsedCustomer.city || parsedCustomer.city === 'Mongaguá') {
        parsedCustomer.city = parsedStore.city || 'Mongaguá';
      }
      if (!parsedCustomer.state) {
        parsedCustomer.state = parsedStore.state || 'SP';
      }

      // 1. Resolve coordinates (prioritize direct coordinates passed from map / branch)
      let storeGeo = storeCoords && typeof storeCoords.lat === 'number' && typeof storeCoords.lon === 'number'
        ? { lat: storeCoords.lat, lon: storeCoords.lon, name: storeAddress || 'Loja', source: 'coords' }
        : null;

      let destGeo = customerCoords && typeof customerCoords.lat === 'number' && typeof customerCoords.lon === 'number'
        ? { lat: customerCoords.lat, lon: customerCoords.lon, name: customerAddress || 'Cliente', source: 'coords' }
        : null;

      if (!storeGeo) {
        storeGeo = await geocodeAddress(parsedStore);
      }
      if (!destGeo) {
        destGeo = await geocodeAddress(parsedCustomer);
      }

      if (storeGeo && destGeo) {
        const [lon1, lat1] = [storeGeo.lon, storeGeo.lat];
        const [lon2, lat2] = [destGeo.lon, destGeo.lat];

        // Direct geodesic distance (radial straight-line matching the concentric rings on the glass overlay)
        const radialDist = Math.round(haversineDistance(lat1, lon1, lat2, lon2) * 10) / 10;

        // Try OSRM route calculation with bounds check (max 50km for local delivery)
        try {
          const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${lon1},${lat1};${lon2},${lat2}?overview=false`;
          const osrmRes = await fetch(osrmUrl);
          if (osrmRes.ok) {
            const osrmData: any = await osrmRes.json();
            if (osrmData?.routes && osrmData.routes.length > 0) {
              const route = osrmData.routes[0];
              const routeDistKm = Math.round((route.distance / 1000) * 10) / 10;
              const durMin = Math.round(route.duration / 60);

              if (routeDistKm <= 50) {
                return res.json({
                  success: true,
                  distanceKm: radialDist, // Radial distance for concentric glass rings matching!
                  radialDistanceKm: radialDist,
                  roadDistanceKm: routeDistKm,
                  durationMin: durMin,
                  source: 'osrm',
                  storeGeo,
                  destGeo,
                });
              }
            }
          }
        } catch (osrmErr: any) {
          console.warn('OSRM error, using Haversine fallback:', osrmErr?.message);
        }

        // Fallback: Haversine with 1.38x road curvature factor
        const roadDist = Math.min(50, Math.round(radialDist * 1.38 * 10) / 10);
        const roadDur = Math.max(15, Math.round(roadDist * 2.2 + 8));

        return res.json({
          success: true,
          distanceKm: radialDist,
          radialDistanceKm: radialDist,
          roadDistanceKm: roadDist,
          durationMin: roadDur,
          source: 'haversine_radial',
          storeGeo,
          destGeo,
        });
      }

      // Geographical fallback based on known Baixada Santista neighborhoods or distance
      const storeCoord = findKnownCoord(parsedStore.neighborhood) || findKnownCoord(parsedStore.raw) || KNOWN_NEIGHBORHOOD_COORDS['vila seabra'];
      const custCoord = findKnownCoord(parsedCustomer.neighborhood) || findKnownCoord(parsedCustomer.raw) || findKnownCoord(parsedCustomer.street);

      if (storeCoord && custCoord) {
        const directDist = haversineDistance(storeCoord.lat, storeCoord.lon, custCoord.lat, custCoord.lon);
        const roadDist = Math.round(directDist * 1.38 * 10) / 10;
        const roadDur = Math.max(15, Math.round(roadDist * 2.2 + 8));
        return res.json({
          success: true,
          distanceKm: roadDist,
          durationMin: roadDur,
          source: 'neighborhood_projection',
        });
      }

      // Fallback relative to city boundaries
      const storeC = cleanDiacritics(parsedStore.city || 'mongagua');
      const custC = cleanDiacritics(parsedCustomer.city || 'mongagua');
      const storeSt = cleanDiacritics(parsedStore.state || 'sp');
      const custSt = cleanDiacritics(parsedCustomer.state || 'sp');

      let fallbackDist = 3.5;
      if (storeSt && custSt && storeSt !== custSt) {
        fallbackDist = 25.0;
      } else if (storeC !== custC && !storeC.includes(custC) && !custC.includes(storeC)) {
        fallbackDist = 18.0;
      } else {
        // Local area distance estimation
        fallbackDist = 4.0;
      }

      return res.json({
        success: true,
        distanceKm: fallbackDist,
        durationMin: Math.max(20, Math.round(fallbackDist * 2.5 + 10)),
        source: 'city_boundary_fallback',
      });
    } catch (error: any) {
      console.error('Server error calculating delivery distance:', error);
      return res.status(500).json({
        success: false,
        error: error?.message || 'Erro ao calcular distância de entrega.',
      });
    }
  });

  // Prevent any unmatched /api/* route from falling through to the HTML SPA fallback
  app.all('/api/*', (req, res) => {
    res.status(404).json({
      success: false,
      error: `Rota de API não encontrada: ${req.method} ${req.originalUrl}`,
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT} (Multi-Tenant SaaS Engine Active)`);
    const registry = loadTenantsRegistry();
    for (const item of registry) {
      if (!item.ativo) continue;
      const ctx = getTenantContext(item.slug);
      if (hasSavedTenantWhatsAppSession(ctx)) {
        console.log(`[Tenant: ${item.slug}] Sessão salva do WhatsApp encontrada. Iniciando conexão automática...`);
        startTenantWhatsAppSession(ctx);
      }
    }
  });
}

startServer();
