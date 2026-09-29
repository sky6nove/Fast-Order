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
  ativo: boolean;
  criadoEm: string;
  observacoes?: string;
  isDefault?: boolean;
}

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
  const fromHeader = req.headers?.['x-tenant-id'];
  const fromQuery = req.query?.empresa || req.query?.loja || req.query?.tenant;
  const fromBody = req.body?.tenantSlug || req.body?.empresaSlug;

  let fromReferer: string | null = null;
  const referer = req.headers?.referer || req.headers?.referrer;
  if (typeof referer === 'string' && referer) {
    try {
      const refUrl = new URL(referer);
      fromReferer =
        refUrl.searchParams.get('empresa') ||
        refUrl.searchParams.get('loja') ||
        refUrl.searchParams.get('tenant');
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
    (Array.isArray(fromHeader) ? fromHeader[0] : fromHeader) ||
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
          ctx.storeState = parsed;
          ctx.lastFileMtime = stats.mtimeMs;
          if (ctx.storeState?._updatedAt) {
            ctx.lastUpdated = ctx.storeState._updatedAt;
          }
          return;
        }
      }
    }

    if (fs.existsSync(ctx.stateBakPath)) {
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
            ctx.lastFileMtime = Date.now();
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
    ctx.lastFileMtime = Date.now();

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

  const newTenantItem: TenantRegistryItem = {
    id: `tenant-${Date.now()}`,
    slug: cleanSlug,
    nome: params.nome.trim(),
    responsavel: params.responsavel?.trim() || '',
    whatsappContato: params.whatsappContato?.trim() || '',
    documento: params.documento?.trim() || '',
    plano: params.plano || 'mensal',
    valorMensalidade: Number(params.valorMensalidade) || 0,
    vencimento: params.vencimento?.trim() || '',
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
  const todayPrefix = new Date().toLocaleDateString('pt-BR'); // DD/MM/YYYY

  let connectedWhatsappCount = 0;

  const enriched = registry.map((item) => {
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

    return {
      ...item,
      nome: settings.nomeLoja || item.nome,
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

  return { tenants: enriched, performance };
}
