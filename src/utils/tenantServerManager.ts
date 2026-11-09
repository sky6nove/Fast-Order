import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import * as baileysRaw from '@whiskeysockets/baileys';
import qrcodeLib from 'qrcode';
import {
  INITIAL_CATEGORIES,
  INITIAL_INGREDIENTS,
  INITIAL_COMPLEMENT_GROUPS,
  INITIAL_PRODUCTS,
  INITIAL_SETTINGS,
  INITIAL_USERS,
} from '../data/initialData';

const baileysModule: any = baileysRaw;
const makeWASocket =
  baileysModule.default?.makeWASocket ||
  baileysModule.makeWASocket ||
  baileysModule.default ||
  baileysModule;
const DisconnectReason =
  baileysModule.DisconnectReason || baileysModule.default?.DisconnectReason || {};
const useMultiFileAuthState =
  baileysModule.useMultiFileAuthState || baileysModule.default?.useMultiFileAuthState;

export const DATA_DIR = path.join(process.cwd(), 'data');
export const TENANTS_DIR = path.join(DATA_DIR, 'tenants');
export const TENANTS_REGISTRY_PATH = path.join(DATA_DIR, 'tenants_registry.json');
export const SAAS_CONFIG_PATH = path.join(DATA_DIR, 'saas_config.json');

export interface TenantRegistryItem {
  id: string;
  slug: string;
  nome: string;
  responsavel?: string;
  whatsappContato?: string;
  documento?: string;
  plano?: 'mensal' | 'trimestral' | 'anual' | 'vitalicio' | 'teste';
  valorMensalidade?: number;
  vencimento?: string;
  diaVencimento?: number;
  proximoVencimento?: string; // YYYY-MM-DD
  statusFinanceiro?: 'em_dia' | 'pendente' | 'atrasado' | 'isento';
  diasAtraso?: number;
  ultimoPagamentoEm?: string;
  ultimoValorPago?: number;
  motivoBloqueio?: string;
  ativo: boolean;
  criadoEm: string;
  observacoes?: string;
  isDefault?: boolean;
}

export interface SaasInvoiceItem {
  id: string;
  tenantSlug: string;
  tenantNome: string;
  referencia: string;
  valor: number;
  vencimento: string;
  status: 'pendente' | 'pago' | 'cancelado';
  metodoPagamento?: 'pix_mercadopago' | 'pix_manual' | 'dinheiro' | 'transferencia' | 'cartao';
  criadoEm: string;
  pagoEm?: string;
  mpPaymentId?: string;
  pixQrCode?: string;
  pixQrCodeBase64?: string;
  observacao?: string;
}

export interface SaasSettingsConfig {
  nomePlataforma: string;
  whatsappSuporte: string;
  mercadoPagoAccessToken: string;
  mercadoPagoPublicKey?: string;
  pixChave?: string;
  pixFavorecido?: string;
  pixBanco?: string;
  valorMensalidadePadrao: number;
  diaVencimentoPadrao: number;
  bloqueioAutomaticoInadimplencia: boolean;
  diasToleranciaAtraso: number;
  desbloqueioAutomaticoAposPagamento: boolean;
  permitirPagamentoNaTelaDeBloqueio: boolean;
  mensagemCobrancaWhatsapp: string;
}

export const DEFAULT_SAAS_SETTINGS: SaasSettingsConfig = {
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

export interface TenantRuntimeContext {
  slug: string;
  stateFilePath: string;
  stateBakPath: string;
  authFolder: string;
  storeState: any;
  lastUpdated: number;
  lastFileMtime: number;
  isWritingState: boolean;
  hasPendingWrite: boolean;
  waSocket: any;
  waQrCode: string;
  waConnectionStatus: 'disconnected' | 'connecting' | 'qr_ready' | 'connected';
  waLastError: string;
}

const tenantsRuntimeMap = new Map<string, TenantRuntimeContext>();

export function sanitizeTenantSlug(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return 'default';
  const cleaned = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'default';
}

const RESERVED_ROOT_SEGMENTS = new Set([
  'default',
  'api',
  'src',
  'assets',
  'acompanhar',
  'index.html',
  'favicon.ico',
  'loja',
  'empresa',
  'tenant',
]);

export function resolveRequestTenantSlug(req: any): string {
  // 1. Headers (support x-tenant-slug, x-tenant-id, x-tenant, x-store-slug)
  const headerVal =
    req.headers?.['x-tenant-slug'] ||
    req.headers?.['x-tenant-id'] ||
    req.headers?.['x-tenant'] ||
    req.headers?.['x-store-slug'];
  const fromHeader = Array.isArray(headerVal) ? headerVal[0] : headerVal;

  // 2. Route params if matched (e.g. /:tenantSlug/api/...)
  const fromParams = req.params?.tenantSlug || req.params?.tenant;

  // 3. Path inspection on req.originalUrl, req.path, or req.url
  let fromPath: string | null = null;
  const pathToCheck = req.originalUrl || req.path || req.url || '';
  if (typeof pathToCheck === 'string' && pathToCheck) {
    const prefixedMatch = pathToCheck.match(/^\/(?:loja|empresa|tenant)\/([a-zA-Z0-9-_]+)(?:\/|$)/i);
    if (prefixedMatch && prefixedMatch[1]) {
      fromPath = prefixedMatch[1];
    } else {
      const apiPathMatch = pathToCheck.match(/^\/([a-zA-Z0-9-_]+)\/api\//i);
      if (apiPathMatch && apiPathMatch[1]) {
        const candidate = apiPathMatch[1].toLowerCase();
        if (!RESERVED_ROOT_SEGMENTS.has(candidate)) {
          fromPath = candidate;
        }
      }
    }
  }

  // 4. Query params
  const fromQuery =
    req.query?.tenantSlug ||
    req.query?.tenant ||
    req.query?.empresa ||
    req.query?.loja ||
    req.query?.slug;

  // 5. Body payload
  const fromBody =
    req.body?.tenantSlug ||
    req.body?.empresaSlug ||
    req.body?.tenant ||
    req.body?.slug ||
    req.body?.loja;

  // 6. Referer header (when called from browser context)
  let fromReferer: string | null = null;
  const referer = req.headers?.referer || req.headers?.referrer;
  if (typeof referer === 'string' && referer) {
    try {
      const refUrl = new URL(referer);
      fromReferer =
        refUrl.searchParams.get('tenantSlug') ||
        refUrl.searchParams.get('tenant') ||
        refUrl.searchParams.get('empresa') ||
        refUrl.searchParams.get('loja') ||
        refUrl.searchParams.get('slug');
      if (!fromReferer) {
        const prefixedMatch = refUrl.pathname.match(/^\/(?:loja|empresa|tenant)\/([a-zA-Z0-9-_]+)/i);
        if (prefixedMatch && prefixedMatch[1]) {
          fromReferer = prefixedMatch[1];
        } else {
          const directMatch = refUrl.pathname.match(/^\/([a-zA-Z0-9-_]+)(?:\/|$)/);
          if (directMatch && directMatch[1]) {
            const candidate = directMatch[1].toLowerCase();
            if (!RESERVED_ROOT_SEGMENTS.has(candidate) && !candidate.includes('.')) {
              fromReferer = candidate;
            }
          }
        }
      }
    } catch {}
  }

  // 7. Cookie
  let fromCookie: string | null = null;
  const cookieHeader = req.headers?.cookie;
  if (typeof cookieHeader === 'string' && cookieHeader.includes('fastorder_tenant=')) {
    const match = cookieHeader.match(/(?:^|;\s*)fastorder_tenant=([^;]+)/);
    if (match && match[1]) {
      try {
        fromCookie = decodeURIComponent(match[1].trim());
      } catch {
        fromCookie = match[1].trim();
      }
    }
  }

  const raw =
    fromHeader ||
    fromParams ||
    fromPath ||
    fromQuery ||
    fromBody ||
    fromReferer ||
    fromCookie ||
    'default';
  return sanitizeTenantSlug(String(raw));
}

function tryParseJson(str: string | null | undefined): any {
  if (!str || typeof str !== 'string') return null;
  const trimmed = str.trim();
  if (trimmed.length < 2) return null;
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

export function generateServerSecureToken(prefix: 'ttm' | 'kds' | 'pnl' | 'dlv' | 'ent'): string {
  return `${prefix}_${crypto.randomBytes(14).toString('hex')}`;
}

// ==========================================
// TENANTS REGISTRY MANAGEMENT
// ==========================================
export function loadTenantsRegistry(): TenantRegistryItem[] {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(TENANTS_REGISTRY_PATH)) {
      const raw = fs.readFileSync(TENANTS_REGISTRY_PATH, 'utf-8');
      const parsed = tryParseJson(raw);
      if (Array.isArray(parsed)) {
        const hasDefault = parsed.some((t) => t.slug === 'default');
        if (!hasDefault) {
          const defaultCtx = getTenantContext('default');
          parsed.unshift({
            id: 'tenant-default',
            slug: 'default',
            nome: defaultCtx.storeState?.settings?.nomeLoja || INITIAL_SETTINGS.nomeLoja || 'Loja Principal (Matriz)',
            responsavel: 'Administrador Principal',
            whatsappContato: defaultCtx.storeState?.settings?.telefoneLoja || '',
            plano: 'vitalicio',
            valorMensalidade: 0,
            ativo: true,
            criadoEm: new Date().toLocaleDateString('pt-BR'),
            isDefault: true,
          });
        }
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Aviso ao ler tenants_registry.json:', err);
  }

  const defaultCtx = getTenantContext('default');
  const initialRegistry: TenantRegistryItem[] = [
    {
      id: 'tenant-default',
      slug: 'default',
      nome: defaultCtx.storeState?.settings?.nomeLoja || INITIAL_SETTINGS.nomeLoja || 'Loja Principal (Matriz)',
      responsavel: 'Administrador Principal',
      whatsappContato: defaultCtx.storeState?.settings?.telefoneLoja || '',
      plano: 'vitalicio',
      valorMensalidade: 0,
      ativo: true,
      criadoEm: new Date().toLocaleDateString('pt-BR'),
      isDefault: true,
    },
  ];
  saveTenantsRegistry(initialRegistry);
  return initialRegistry;
}

export function saveTenantsRegistry(list: TenantRegistryItem[]): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(TENANTS_REGISTRY_PATH, JSON.stringify(list, null, 2), 'utf-8');
  } catch (err) {
    console.error('Erro ao salvar tenants_registry.json:', err);
  }
}

export function isTenantBlocked(slug: string): { blocked: boolean; tenant?: TenantRegistryItem } {
  const clean = sanitizeTenantSlug(slug);
  if (clean === 'default') return { blocked: false };
  const registry = loadTenantsRegistry();
  const found = registry.find((t) => t.slug === clean);
  if (found && found.ativo === false) {
    return { blocked: true, tenant: found };
  }
  return { blocked: false, tenant: found };
}

// ==========================================
// TENANT CONTEXT & DISK PERSISTENCE
// ==========================================
export function getTenantContext(rawSlug: string): TenantRuntimeContext {
  const slug = sanitizeTenantSlug(rawSlug);
  const existing = tenantsRuntimeMap.get(slug);
  if (existing) {
    return existing;
  }

  const isDefault = slug === 'default';
  const baseDir = isDefault ? DATA_DIR : path.join(TENANTS_DIR, slug);

  if (!fs.existsSync(baseDir)) {
    try {
      fs.mkdirSync(baseDir, { recursive: true });
    } catch {}
  }

  const ctx: TenantRuntimeContext = {
    slug,
    stateFilePath: path.join(baseDir, 'store_state.json'),
    stateBakPath: path.join(baseDir, 'store_state.json.bak'),
    authFolder: path.join(baseDir, 'whatsapp_auth'),
    storeState: null,
    lastUpdated: Date.now(),
    lastFileMtime: 0,
    isWritingState: false,
    hasPendingWrite: false,
    waSocket: null,
    waQrCode: '',
    waConnectionStatus: 'disconnected',
    waLastError: '',
  };

  tenantsRuntimeMap.set(slug, ctx);
  loadTenantStateFromDisk(ctx);
  return ctx;
}

export function loadTenantStateFromDisk(ctx: TenantRuntimeContext): void {
  if (ctx.isWritingState || ctx.hasPendingWrite) {
    return;
  }
  try {
    if (fs.existsSync(ctx.stateFilePath)) {
      const stats = fs.statSync(ctx.stateFilePath);
      if (stats.size > 2) {
        if (ctx.storeState && stats.mtimeMs <= ctx.lastFileMtime) {
          return;
        }
        const raw = fs.readFileSync(ctx.stateFilePath, 'utf-8');
        const parsed = tryParseJson(raw);
        if (parsed && typeof parsed === 'object') {
          if (ctx.storeState && parsed._updatedAt && ctx.lastUpdated > parsed._updatedAt) {
            ctx.lastFileMtime = stats.mtimeMs;
            return;
          }
          ctx.storeState = parsed;
          ctx.lastFileMtime = stats.mtimeMs;
          if (ctx.storeState?._updatedAt) {
            ctx.lastUpdated = ctx.storeState._updatedAt;
          }
          return;
        }
      }
    }

    if (!ctx.storeState && fs.existsSync(ctx.stateBakPath)) {
      const bakStats = fs.statSync(ctx.stateBakPath);
      if (bakStats.size > 2) {
        const bakRaw = fs.readFileSync(ctx.stateBakPath, 'utf-8');
        const parsedBak = tryParseJson(bakRaw);
        if (parsedBak && typeof parsedBak === 'object') {
          ctx.storeState = parsedBak;
          if (ctx.storeState?._updatedAt) {
            ctx.lastUpdated = ctx.storeState._updatedAt;
          }
          try {
            fs.writeFileSync(ctx.stateFilePath, bakRaw, 'utf-8');
            const st = fs.statSync(ctx.stateFilePath);
            ctx.lastFileMtime = st.mtimeMs;
          } catch {}
          return;
        }
      }
    }
  } catch (err) {
    console.warn(`[Tenant ${ctx.slug}] Aviso ao sincronizar store_state.json:`, err);
  }
}

export async function saveTenantStateToDisk(ctx: TenantRuntimeContext): Promise<void> {
  if (ctx.isWritingState) {
    ctx.hasPendingWrite = true;
    return;
  }
  ctx.isWritingState = true;
  ctx.hasPendingWrite = false;

  try {
    const dir = path.dirname(ctx.stateFilePath);
    if (!fs.existsSync(dir)) {
      await fs.promises.mkdir(dir, { recursive: true });
    }
    const dataToSave = {
      ...ctx.storeState,
      _updatedAt: ctx.lastUpdated,
    };
    const jsonStr = JSON.stringify(dataToSave, null, 2);

    const tmpPath = path.join(
      dir,
      `store_state_${Date.now()}_${Math.random().toString(36).substring(2, 9)}.tmp`
    );
    await fs.promises.writeFile(tmpPath, jsonStr, 'utf-8');

    if (fs.existsSync(ctx.stateFilePath)) {
      try {
        const stats = await fs.promises.stat(ctx.stateFilePath);
        if (stats.size > 10) {
          await fs.promises.copyFile(ctx.stateFilePath, ctx.stateBakPath);
        }
      } catch {}
    }

    await fs.promises.rename(tmpPath, ctx.stateFilePath);
    try {
      const finalStats = await fs.promises.stat(ctx.stateFilePath);
      ctx.lastFileMtime = finalStats.mtimeMs;
    } catch {
      ctx.lastFileMtime = Date.now();
    }

    // Sync tenant name in registry if changed in settings
    if (ctx.storeState?.settings?.nomeLoja) {
      const reg = loadTenantsRegistry();
      const idx = reg.findIndex((t) => t.slug === ctx.slug);
      if (idx >= 0 && reg[idx].nome !== ctx.storeState.settings.nomeLoja) {
        reg[idx].nome = ctx.storeState.settings.nomeLoja;
        saveTenantsRegistry(reg);
      }
    }
  } catch (err) {
    console.error(`[Tenant ${ctx.slug}] Erro ao gravar store_state.json:`, err);
  } finally {
    ctx.isWritingState = false;
    if (ctx.hasPendingWrite) {
      setTimeout(() => {
        saveTenantStateToDisk(ctx);
      }, 50);
    }
  }
}

// ==========================================
// WHATSAPP BAILEYS PER-TENANT SESSION
// ==========================================
export function hasSavedTenantWhatsAppSession(ctx: TenantRuntimeContext): boolean {
  try {
    if (!fs.existsSync(ctx.authFolder)) return false;
    const files = fs.readdirSync(ctx.authFolder);
    return files.some((f) => f.includes('creds.json'));
  } catch {
    return false;
  }
}

export async function startTenantWhatsAppSession(ctx: TenantRuntimeContext): Promise<void> {
  if (ctx.waConnectionStatus === 'connected' || ctx.waConnectionStatus === 'connecting') return;
  try {
    ctx.waConnectionStatus = 'connecting';
    ctx.waLastError = '';
    if (!fs.existsSync(ctx.authFolder)) {
      fs.mkdirSync(ctx.authFolder, { recursive: true });
    }
    const { state, saveCreds } = await useMultiFileAuthState(ctx.authFolder);

    const dummyLogger: any = {
      level: 'silent',
      child: () => dummyLogger,
      trace: () => {},
      debug: () => {},
      info: () => {},
      warn: () => {},
      error: () => {},
      fatal: () => {},
    };

    ctx.waSocket = makeWASocket({
      auth: state,
      printQRInTerminal: false,
      browser: [`FastOrder PDV (${ctx.slug})`, 'Chrome', '10.0'],
      logger: dummyLogger,
      markOnlineOnConnect: true,
    });

    ctx.waSocket.ev.on('creds.update', saveCreds);

    ctx.waSocket.ev.on('connection.update', async (update: any) => {
      const { connection, lastDisconnect, qr } = update;
      if (qr) {
        try {
          ctx.waQrCode = await qrcodeLib.toDataURL(qr);
          ctx.waConnectionStatus = 'qr_ready';
        } catch (e) {
          console.error(`[Tenant ${ctx.slug}] Erro gerando QR Code dataurl:`, e);
        }
      }
      if (connection === 'open') {
        ctx.waConnectionStatus = 'connected';
        ctx.waQrCode = '';
        ctx.waLastError = '';
        console.log(`[Tenant ${ctx.slug}] WhatsApp conectado com sucesso via Baileys!`);
      } else if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        ctx.waConnectionStatus = 'disconnected';
        ctx.waSocket = null;

        if (statusCode === DisconnectReason.loggedOut || statusCode === 401) {
          try {
            if (fs.existsSync(ctx.authFolder)) {
              fs.rmSync(ctx.authFolder, { recursive: true, force: true });
            }
          } catch {}
          ctx.waQrCode = '';
        } else {
          const delay = statusCode === 515 ? 500 : 3000;
          setTimeout(() => {
            if (ctx.waConnectionStatus === 'disconnected' && hasSavedTenantWhatsAppSession(ctx)) {
              startTenantWhatsAppSession(ctx);
            }
          }, delay);
        }
      }
    });
  } catch (err: any) {
    console.error(`[Tenant ${ctx.slug}] Erro iniciando sessão WhatsApp:`, err);
    ctx.waConnectionStatus = 'disconnected';
    ctx.waLastError = err?.message || 'Erro ao iniciar';
    ctx.waSocket = null;
  }
}

export async function disconnectTenantWhatsAppSession(ctx: TenantRuntimeContext): Promise<void> {
  if (ctx.waSocket) {
    try {
      await ctx.waSocket.logout();
    } catch {}
    try {
      ctx.waSocket.end(undefined);
    } catch {}
    ctx.waSocket = null;
  }
  if (fs.existsSync(ctx.authFolder)) {
    try {
      fs.rmSync(ctx.authFolder, { recursive: true, force: true });
    } catch {}
  }
  ctx.waConnectionStatus = 'disconnected';
  ctx.waQrCode = '';
  ctx.waLastError = '';
}

// ==========================================
// SAAS CENTRAL SETTINGS & INVOICES MANAGEMENT
// ==========================================
export function loadSaasConfig(): { settings: SaasSettingsConfig; invoices: SaasInvoiceItem[] } {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(SAAS_CONFIG_PATH)) {
      const raw = fs.readFileSync(SAAS_CONFIG_PATH, 'utf-8');
      const parsed = tryParseJson(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          settings: { ...DEFAULT_SAAS_SETTINGS, ...(parsed.settings || {}) },
          invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
        };
      }
    }
  } catch (err) {
    console.warn('Aviso ao ler saas_config.json:', err);
  }
  const initial = { settings: { ...DEFAULT_SAAS_SETTINGS }, invoices: [] as SaasInvoiceItem[] };
  saveSaasConfig(initial);
  return initial;
}

export function saveSaasConfig(data: { settings: SaasSettingsConfig; invoices: SaasInvoiceItem[] }): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(SAAS_CONFIG_PATH, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('Erro ao salvar saas_config.json:', err);
  }
}

export function extractDueDay(vencimentoStr?: string, diaVencimento?: number): number {
  if (diaVencimento && diaVencimento >= 1 && diaVencimento <= 31) {
    return diaVencimento;
  }
  if (vencimentoStr) {
    const m = String(vencimentoStr).match(/\b([1-9]|[12][0-9]|3[01])\b/);
    if (m && m[1]) {
      const n = parseInt(m[1], 10);
      if (n >= 1 && n <= 31) return n;
    }
  }
  return 10;
}

export function deriveInitialDueDate(dia: number): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth(); // 0-indexed
  const safeDay = Math.min(Math.max(dia || 10, 1), 28);
  let target = new Date(y, m, safeDay);
  if (target.getTime() < new Date(y, m, now.getDate()).getTime()) {
    target = new Date(y, m + 1, safeDay);
  }
  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function advanceNextDueDate(
  currentIsoDate?: string,
  plano?: string,
  diaVencimento?: number
): string {
  const now = new Date();
  let baseYear = now.getFullYear();
  let baseMonth = now.getMonth();
  let baseDay = diaVencimento || 10;

  if (currentIsoDate && /^\d{4}-\d{2}-\d{2}$/.test(currentIsoDate)) {
    const [y, m, d] = currentIsoDate.split('-').map(Number);
    baseYear = y;
    baseMonth = m - 1;
    baseDay = diaVencimento || d;
  }

  const monthsToAdd =
    plano === 'trimestral' ? 3 : plano === 'anual' ? 12 : 1;

  const nextDate = new Date(baseYear, baseMonth + monthsToAdd, Math.min(baseDay, 28));
  // If advancing from an old overdue date still lands in the past, advance from current month
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (nextDate.getTime() < todayMidnight.getTime()) {
    const fromToday = new Date(now.getFullYear(), now.getMonth() + monthsToAdd, Math.min(baseDay, 28));
    const y2 = fromToday.getFullYear();
    const m2 = String(fromToday.getMonth() + 1).padStart(2, '0');
    const d2 = String(fromToday.getDate()).padStart(2, '0');
    return `${y2}-${m2}-${d2}`;
  }

  const yyyy = nextDate.getFullYear();
  const mm = String(nextDate.getMonth() + 1).padStart(2, '0');
  const dd = String(nextDate.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function registerTenantSubscriptionPayment(params: {
  slug: string;
  valor?: number;
  referencia?: string;
  metodoPagamento?: 'pix_mercadopago' | 'pix_manual' | 'dinheiro' | 'transferencia' | 'cartao';
  mpPaymentId?: string;
  proximoVencimentoCustom?: string;
  desbloquearEmpresa?: boolean;
  observacao?: string;
}): { success: boolean; tenant?: TenantRegistryItem; invoice?: SaasInvoiceItem; error?: string } {
  const cleanSlug = sanitizeTenantSlug(params.slug);
  const registry = loadTenantsRegistry();
  const idx = registry.findIndex((t) => t.slug === cleanSlug);
  if (idx < 0) {
    return { success: false, error: 'Empresa não encontrada.' };
  }

  const saasConfig = loadSaasConfig();
  const tenant = registry[idx];
  const paidAmount =
    params.valor !== undefined ? Number(params.valor) : Number(tenant.valorMensalidade || 0);
  const nowBr = new Date().toLocaleString('pt-BR');
  const todayBr = new Date().toLocaleDateString('pt-BR');

  const dueDay = extractDueDay(tenant.vencimento, tenant.diaVencimento);
  const nextDue =
    params.proximoVencimentoCustom && /^\d{4}-\d{2}-\d{2}$/.test(params.proximoVencimentoCustom)
      ? params.proximoVencimentoCustom
      : advanceNextDueDate(tenant.proximoVencimento, tenant.plano, dueDay);

  // Check if there is an existing pending invoice for this tenant (or matching mpPaymentId)
  let invoice = saasConfig.invoices.find(
    (inv) =>
      inv.status === 'pendente' &&
      inv.tenantSlug === cleanSlug &&
      (!params.mpPaymentId || inv.mpPaymentId === String(params.mpPaymentId))
  );

  if (invoice) {
    invoice.status = 'pago';
    invoice.valor = paidAmount;
    invoice.pagoEm = nowBr;
    invoice.metodoPagamento = params.metodoPagamento || invoice.metodoPagamento || 'pix_manual';
    if (params.mpPaymentId) invoice.mpPaymentId = String(params.mpPaymentId);
    if (params.observacao) invoice.observacao = params.observacao;
  } else {
    const monthNames = [
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
      'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
    ];
    const now = new Date();
    const defaultRef = `Mensalidade ${monthNames[now.getMonth()]}/${now.getFullYear()}`;
    invoice = {
      id: `inv-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      tenantSlug: cleanSlug,
      tenantNome: tenant.nome,
      referencia: params.referencia || defaultRef,
      valor: paidAmount,
      vencimento: tenant.proximoVencimento || nextDue,
      status: 'pago',
      metodoPagamento: params.metodoPagamento || 'pix_manual',
      criadoEm: nowBr,
      pagoEm: nowBr,
      mpPaymentId: params.mpPaymentId ? String(params.mpPaymentId) : undefined,
      observacao: params.observacao,
    };
    saasConfig.invoices.unshift(invoice);
  }

  const shouldUnblock =
    params.desbloquearEmpresa !== undefined
      ? params.desbloquearEmpresa
      : saasConfig.settings.desbloqueioAutomaticoAposPagamento !== false;

  const updatedTenant: TenantRegistryItem = {
    ...tenant,
    diaVencimento: dueDay,
    proximoVencimento: nextDue,
    statusFinanceiro: 'em_dia',
    diasAtraso: 0,
    ultimoPagamentoEm: todayBr,
    ultimoValorPago: paidAmount,
    ativo: shouldUnblock ? true : tenant.ativo,
    motivoBloqueio: shouldUnblock ? '' : tenant.motivoBloqueio,
  };

  registry[idx] = updatedTenant;
  saveTenantsRegistry(registry);
  saveSaasConfig(saasConfig);

  return { success: true, tenant: updatedTenant, invoice };
}

// ==========================================
// INITIALIZE NEW TENANT STORE DATA
// ==========================================
export async function createNewTenantStore(params: {
  nome: string;
  slug: string;
  responsavel?: string;
  whatsappContato?: string;
  documento?: string;
  plano?: 'mensal' | 'trimestral' | 'anual' | 'vitalicio' | 'teste';
  valorMensalidade?: number;
  vencimento?: string;
  diaVencimento?: number;
  proximoVencimento?: string;
  observacoes?: string;
  templateMode?: 'blank' | 'demo' | 'clone';
  cloneFromSlug?: string;
  adminUsername?: string;
  adminPassword?: string;
}): Promise<{ success: boolean; tenant?: TenantRegistryItem; error?: string }> {
  const cleanSlug = sanitizeTenantSlug(params.slug || params.nome);
  if (!cleanSlug || RESERVED_ROOT_SEGMENTS.has(cleanSlug)) {
    return { success: false, error: 'Identificador (slug) inválido ou reservado pelo sistema.' };
  }

  const registry = loadTenantsRegistry();
  if (registry.some((t) => t.slug === cleanSlug)) {
    return { success: false, error: `Já existe uma empresa cadastrada com o identificador "${cleanSlug}".` };
  }

  const ctx = getTenantContext(cleanSlug);
  const mode = params.templateMode || 'blank';

  let baseCategories = INITIAL_CATEGORIES;
  let baseIngredients = INITIAL_INGREDIENTS;
  let baseComplementGroups = INITIAL_COMPLEMENT_GROUPS;
  let baseProducts = INITIAL_PRODUCTS;
  let baseSettings = { ...INITIAL_SETTINGS };

  if (mode === 'blank') {
    baseCategories = [
      {
        id: 'cat-geral',
        nome: 'Principal',
        imagem: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=600&q=80',
        display_order: 1,
        ativa: true,
      },
    ];
    baseIngredients = [];
    baseComplementGroups = [];
    baseProducts = [];
  } else if (mode === 'clone' && params.cloneFromSlug) {
    const sourceCtx = getTenantContext(params.cloneFromSlug);
    loadTenantStateFromDisk(sourceCtx);
    if (sourceCtx.storeState) {
      baseCategories = Array.isArray(sourceCtx.storeState.categories) ? sourceCtx.storeState.categories : [];
      baseIngredients = Array.isArray(sourceCtx.storeState.ingredients) ? sourceCtx.storeState.ingredients : [];
      baseComplementGroups = Array.isArray(sourceCtx.storeState.complementGroups)
        ? sourceCtx.storeState.complementGroups
        : [];
      baseProducts = Array.isArray(sourceCtx.storeState.products) ? sourceCtx.storeState.products : [];
      if (sourceCtx.storeState.settings) {
        baseSettings = {
          ...INITIAL_SETTINGS,
          ...sourceCtx.storeState.settings,
          ifood: undefined,
          mercadoPagoToken: '',
        };
      }
    }
  }

  // Generate unique tokens for the new store
  const customSettings = {
    ...baseSettings,
    nomeLoja: params.nome.trim(),
    telefoneLoja: params.whatsappContato?.trim() || baseSettings.telefoneLoja || '',
    contadorSenha: 1,
    totemToken: generateServerSecureToken('ttm'),
    cozinhaToken: generateServerSecureToken('kds'),
    painelToken: generateServerSecureToken('pnl'),
    deliveryToken: generateServerSecureToken('dlv'),
    entregadoresToken: generateServerSecureToken('ent'),
    deliveryDrivers: [],
  };

  const adminUser = (params.adminUsername || 'admin').trim().toLowerCase();
  const adminPass = (params.adminPassword || 'admin').trim();

  const customUsers = [
    {
      ...INITIAL_USERS[0],
      id: `usr-admin-${Date.now()}`,
      nome: params.responsavel?.trim() || `Admin - ${params.nome.trim()}`,
      username: adminUser,
      password: adminPass,
      role: 'admin' as const,
      ativo: true,
      criadoEm: new Date().toLocaleDateString('pt-BR'),
    },
  ];

  ctx.storeState = {
    settings: customSettings,
    categories: baseCategories,
    ingredients: baseIngredients,
    complementGroups: baseComplementGroups,
    products: baseProducts,
    orders: [],
    users: customUsers,
  };
  ctx.lastUpdated = Date.now();
  await saveTenantStateToDisk(ctx);

  const dueDay = extractDueDay(params.vencimento, params.diaVencimento);
  const initialDue =
    params.proximoVencimento && /^\d{4}-\d{2}-\d{2}$/.test(params.proximoVencimento)
      ? params.proximoVencimento
      : deriveInitialDueDate(dueDay);

  const newTenantItem: TenantRegistryItem = {
    id: `tenant-${Date.now()}`,
    slug: cleanSlug,
    nome: params.nome.trim(),
    responsavel: params.responsavel?.trim() || '',
    whatsappContato: params.whatsappContato?.trim() || '',
    documento: params.documento?.trim() || '',
    plano: params.plano || 'mensal',
    valorMensalidade: Number(params.valorMensalidade) || 0,
    vencimento: params.vencimento?.trim() || `Todo dia ${dueDay}`,
    diaVencimento: dueDay,
    proximoVencimento: initialDue,
    statusFinanceiro:
      params.plano === 'vitalicio' || (Number(params.valorMensalidade) || 0) <= 0
        ? 'isento'
        : 'pendente',
    diasAtraso: 0,
    ativo: true,
    criadoEm: new Date().toLocaleDateString('pt-BR'),
    observacoes: params.observacoes?.trim() || '',
    isDefault: false,
  };

  registry.push(newTenantItem);
  saveTenantsRegistry(registry);

  return { success: true, tenant: newTenantItem };
}

export function getAllTenantsWithStats() {
  const registry = loadTenantsRegistry();
  const saasConfig = loadSaasConfig();
  const todayPrefix = new Date().toLocaleDateString('pt-BR'); // DD/MM/YYYY

  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  let registryModified = false;

  let connectedWhatsappCount = 0;

  const enriched = registry.map((item, idx) => {
    const ctx = getTenantContext(item.slug);
    loadTenantStateFromDisk(ctx);
    const s = ctx.storeState || {};
    const products = Array.isArray(s.products) ? s.products : [];
    const orders = Array.isArray(s.orders) ? s.orders : [];
    const ordersToday = orders.filter((o: any) =>
      String(o?.dataCriacao || '').startsWith(todayPrefix)
    ).length;

    if (ctx.waConnectionStatus === 'connected') {
      connectedWhatsappCount++;
    }

    const settings = s.settings || {};

    // Evaluate financial status & due date
    const isExempt =
      Boolean(item.isDefault) ||
      item.plano === 'vitalicio' ||
      Number(item.valorMensalidade || 0) <= 0;

    const dueDay = extractDueDay(item.vencimento, item.diaVencimento);
    let proximoVencimento = item.proximoVencimento;
    if (!isExempt && (!proximoVencimento || !/^\d{4}-\d{2}-\d{2}$/.test(proximoVencimento))) {
      proximoVencimento = deriveInitialDueDate(dueDay);
      registry[idx].proximoVencimento = proximoVencimento;
      registry[idx].diaVencimento = dueDay;
      registryModified = true;
    }

    let statusFinanceiro: 'em_dia' | 'pendente' | 'atrasado' | 'isento' = isExempt
      ? 'isento'
      : item.statusFinanceiro || 'pendente';
    let diasAtraso = 0;

    if (!isExempt && proximoVencimento && /^\d{4}-\d{2}-\d{2}$/.test(proximoVencimento)) {
      const [y, m, d] = proximoVencimento.split('-').map(Number);
      const dueTime = new Date(y, m - 1, d).getTime();
      const diffDays = Math.floor((todayMidnight - dueTime) / (1000 * 60 * 60 * 24));
      if (diffDays > 0) {
        diasAtraso = diffDays;
        statusFinanceiro = 'atrasado';
      } else if (diffDays >= -7 && statusFinanceiro !== 'em_dia') {
        statusFinanceiro = 'pendente';
      } else if (diffDays < -7 && !item.statusFinanceiro) {
        statusFinanceiro = 'em_dia';
      }

      // Automatic blocking on delinquency if configured
      if (
        saasConfig.settings.bloqueioAutomaticoInadimplencia &&
        !item.isDefault &&
        item.ativo &&
        diasAtraso > (Number(saasConfig.settings.diasToleranciaAtraso) || 0)
      ) {
        item.ativo = false;
        item.motivoBloqueio = `Bloqueio automático: Mensalidade vencida há ${diasAtraso} dia(s)`;
        registry[idx].ativo = false;
        registry[idx].motivoBloqueio = item.motivoBloqueio;
        registryModified = true;
      }
    }

    return {
      ...item,
      nome: settings.nomeLoja || item.nome,
      diaVencimento: dueDay,
      proximoVencimento,
      statusFinanceiro,
      diasAtraso,
      stats: {
        totalProducts: products.length,
        totalOrders: orders.length,
        ordersToday,
        whatsappStatus: ctx.waConnectionStatus,
        ifoodAtivo: Boolean(settings.ifood?.ativo),
        updatedAt: ctx.lastUpdated,
        deliveryToken: settings.deliveryToken || 'dlv_6b4c8e2a0f1d9e5b7c3a1f4e5b8',
        totemToken: settings.totemToken || 'ttm_8f93a7c2b5e1d4a0f6b3c9e2d5a8',
        cozinhaToken: settings.cozinhaToken || 'kds_7e1b4c9a2f6d8b0c5e3f1a7b9c2',
        painelToken: settings.painelToken || 'pnl_3a9f2b8c7d1e5a0f4b6c9d2e5a7',
        entregadoresToken: settings.entregadoresToken || 'ent_5b8c3a1f4e2d7f9a0c6b3e1f4d8',
      },
    };
  });

  if (registryModified) {
    saveTenantsRegistry(registry);
  }

  const mem = process.memoryUsage();
  const performance = {
    memoryRssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
    memoryHeapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
    memoryHeapTotalMb: Math.round((mem.heapTotal / 1024 / 1024) * 10) / 10,
    uptimeSeconds: Math.floor(process.uptime()),
    activeTenantsCount: enriched.filter((t) => t.ativo).length,
    totalTenantsCount: enriched.length,
    connectedWhatsappCount,
    nodeVersion: process.version,
    platform: `${process.platform} (${process.arch})`,
  };

  return {
    tenants: enriched,
    performance,
    saasSettings: saasConfig.settings,
    saasInvoices: saasConfig.invoices,
  };
}
