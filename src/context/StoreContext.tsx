import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  Category,
  Ingredient,
  ComplementGroup,
  Product,
  Order,
  StoreSettings,
  OrderStatus,
  PaymentMethod,
  OrderItem,
  AppUser,
  SystemPermission,
  SelectedComplement,
  DeliveryDriver,
  PauseGroup,
  MotivoComplemento,
  ComplementoInfo,
  TenantCompany,
  ShiftActivePause,
  ShiftPauseDurationType,
  OrderSoundAlertType,
} from '../types';
import {
  INITIAL_CATEGORIES,
  INITIAL_INGREDIENTS,
  INITIAL_COMPLEMENT_GROUPS,
  INITIAL_PRODUCTS,
  INITIAL_ORDERS,
  INITIAL_SETTINGS,
  INITIAL_USERS,
} from '../data/initialData';
import {
  generateCodigoLocalizador,
  getOrderCodigoLocalizador,
  normalizeAllForgottenOrdersAfter24h,
  formatOrderNumber,
} from '../utils/orderUtils';
import { getActiveTenantSlug, setActiveTenantSlug, getTenantStorageKey } from '../utils/tenantClient';
import { calculatePauseEndTime, formatPauseDurationLabel } from '../utils/shiftUtils';
import { notifyManagersOnEvent } from '../utils/managerAlerts';
import { synthesizeOrderSound } from '../utils/soundAlerts';

interface StoreContextType {
  categories: Category[];
  addCategory: (category: Omit<Category, 'id'>) => string;
  updateCategory: (category: Category) => void;
  deleteCategory: (id: string) => void;
  reorderCategories: (orderedIds: string[]) => void;

  ingredients: Ingredient[];
  addIngredient: (ingredient: Omit<Ingredient, 'id'>) => void;
  updateIngredient: (ingredient: Ingredient) => void;
  deleteIngredient: (id: string) => void;
  reorderIngredients: (orderedIds: string[]) => void;

  complementGroups: ComplementGroup[];
  addComplementGroup: (group: Omit<ComplementGroup, 'id'>) => void;
  updateComplementGroup: (group: ComplementGroup) => void;
  deleteComplementGroup: (id: string) => void;
  reorderComplementGroups: (orderedIds: string[]) => void;
  saveComplementGroupWithItems: (
    groupData: {
      id?: string;
      nome: string;
      descricao?: string;
      minimo: number;
      maximo: number;
      obrigatorio: boolean;
      ativo: boolean;
      finalPedido?: boolean;
      ativoBalcao?: boolean;
      ativoDelivery?: boolean;
      ativoMarketplace?: boolean;
    },
    items: Array<{ id?: string; nome: string; precoAdicional: number; ativo: boolean }>
  ) => void;

  products: Product[];
  addProduct: (product: Omit<Product, 'id'>) => void;
  updateProduct: (product: Product) => void;
  deleteProduct: (id: string) => void;
  reorderProducts: (orderedIds: string[]) => void;

  orders: Order[];
  createOrder: (
    cliente: string,
    whatsapp: string,
    itens: OrderItem[],
    total: number,
    metodoPagamento: PaymentMethod,
    options?: {
      formaPagamentoDetalhe?: string;
      pagamentoPendente?: boolean;
      status?: OrderStatus;
      tipoPedido?: 'delivery' | 'retirada' | 'balcao';
      isAgendado?: boolean;
      agendadoPara?: string;
      complementosPedido?: SelectedComplement[];
      enderecoEntrega?: {
        rua: string;
        numero: string;
        bairro: string;
        cidade?: string;
        cep?: string;
        complemento?: string;
        taxaEntrega: number;
      };
      trocoPara?: string;
    }
  ) => Order;
  updateOrderStatus: (orderId: string, status: OrderStatus, extraProps?: Partial<Order>) => void;
  sendOrderToPanel: (orderId: string) => void;
  confirmPayment: (orderId: string, formaPagamentoDetalhe: string, newStatus?: OrderStatus) => void;
  allowPrepPayOnDelivery: (orderId: string) => void;
  markOutForDelivery: (orderId: string) => void;
  updateOrderPaymentMethod: (
    orderId: string,
    metodoPagamento: PaymentMethod,
    formaPagamentoDetalhe?: string,
    trocoPara?: string,
    status?: OrderStatus,
    pagamentoPendente?: boolean,
    saiuParaEntrega?: boolean,
    trocaFormaPagamento?: Order['trocaFormaPagamento']
  ) => void;
  dismissTrocaFormaPagamento: (orderId: string) => void;
  updateOrderAddress: (
    orderId: string,
    enderecoEntrega: NonNullable<Order['enderecoEntrega']>
  ) => void;
  assignOrderDriver: (orderId: string, driverId?: string) => void;
  updateOrderRouteOrder: (orderId: string, routeOrder: number) => void;
  confirmOrderDelivery: (orderId: string) => void;
  markDriverDeliveriesPaid: (driverId: string) => void;
  updateDriverLocation: (
    driverId: string,
    location: {
      lat: number;
      lng: number;
      timestamp?: number;
      velocidade?: number;
      enderecoAproximado?: string;
    }
  ) => void;
  abrirComplementoEntrega: (
    orderId: string,
    params: {
      motivo: MotivoComplemento;
      relato: string;
      pagarEntrega: boolean;
      novaTaxaEntrega: number;
      entregadorId?: string;
      modo?: 'novo_pedido' | 'reabrir_pedido';
    }
  ) => Order | undefined;
  deleteOrder: (orderId: string) => void;
  syncOrderDirectly: (order: Order) => void;

  // Integração iFood
  syncIfoodOrders: () => Promise<{ success: boolean; newOrdersCount?: number; processedEventsCount?: number; message?: string }>;
  testIfoodConnection: (customSettings?: any) => Promise<{ success: boolean; message: string; merchantNome?: string; merchantId?: string }>;
  simulateIfoodOrder: () => Promise<{ success: boolean; order?: Order; message?: string }>;
  confirmIfoodOrderAction: (orderId: string) => Promise<boolean>;
  dispatchIfoodOrderAction: (orderId: string) => Promise<boolean>;
  cancelIfoodOrderAction: (orderId: string, reason?: string) => Promise<boolean>;

  settings: StoreSettings;
  updateSettings: (newSettings: Partial<StoreSettings>) => void;
  resetTicketCounter: () => void;
  pauseShift: (duration: ShiftPauseDurationType, motivo?: string, operatorName?: string) => Promise<void>;
  unpauseShift: (operatorName?: string) => Promise<void>;

  // Grupos de Pausa
  addPauseGroup: (group: Omit<PauseGroup, 'id' | 'criadoEm'>) => void;
  updatePauseGroup: (group: PauseGroup) => void;
  deletePauseGroup: (groupId: string) => void;
  togglePauseGroup: (groupId: string, pause: boolean) => void;
  batchUpdateItemsStatus: (productIds: string[], ingredientIds: string[], ativo: boolean) => void;

  // Users & Auth
  users: AppUser[];
  currentUser: AppUser | null;
  login: (username: string, password: string) => { success: boolean; message?: string };
  logout: () => void;
  addUser: (user: Omit<AppUser, 'id' | 'criadoEm'>) => void;
  updateUser: (id: string, user: Partial<AppUser>) => void;
  deleteUser: (id: string) => boolean;
  hasPermission: (permission: SystemPermission) => boolean;

  clearOrders: () => void;
  clearAllProducts: () => void;
  clearDatabaseKeepMenu: () => void;
  resetEntireDatabase: () => void;
  exportDatabaseBackup: () => string;
  importDatabaseBackup: (jsonString: string) => boolean;

  activeTab: string;
  setActiveTab: (tab: string) => void;

  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;

  playCallSound: (tipoOverride?: OrderSoundAlertType) => void;
  playPixAlertSound: () => void;
  playChime: () => void;

  // Chat & Solicitacao de Cancelamento
  sendOrderChatMessage: (orderId: string, texto: string, remetente: 'cliente' | 'operador', nomeRemetente?: string) => void;
  requestOrderCancellation: (orderId: string, motivo: string, forceDirect?: boolean) => void;
  cancelOrderByCustomerDirectly: (orderId: string, motivo: string) => void;
  respondOrderCancellation: (orderId: string, resposta: 'aceito' | 'recusado' | boolean, motivoCustom?: string) => void;
  markOrderChatMessagesAsRead: (orderId: string) => void;
  markAllOrdersChatMessagesAsRead: () => void;

  // Multi-Tenant (SaaS)
  activeTenantSlug: string;
  isSuperAdmin: boolean;
  tenantBlocked: boolean;
  tenantInfo: TenantCompany | null;
  switchTenant: (slug: string) => void;
  initialStateLoaded: boolean;
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

const ACTIVE_TENANT_SLUG = getActiveTenantSlug();

const STORAGE_KEYS = {
  CATEGORIES: getTenantStorageKey('fastorder_categories_v1', ACTIVE_TENANT_SLUG),
  INGREDIENTS: getTenantStorageKey('fastorder_ingredients_v1', ACTIVE_TENANT_SLUG),
  COMPLEMENT_GROUPS: getTenantStorageKey('fastorder_complement_groups_v1', ACTIVE_TENANT_SLUG),
  PRODUCTS: getTenantStorageKey('fastorder_products_v1', ACTIVE_TENANT_SLUG),
  SETTINGS: getTenantStorageKey('fastorder_settings_v1', ACTIVE_TENANT_SLUG),
  USERS: getTenantStorageKey('fastorder_users_v1', ACTIVE_TENANT_SLUG),
  CURRENT_USER: getTenantStorageKey('fastorder_current_user_v1', ACTIVE_TENANT_SLUG),
  SERVER_HYDRATED: getTenantStorageKey('fastorder_server_hydrated_v1', ACTIVE_TENANT_SLUG),
};

const HAS_VERIFIED_SERVER_CACHE = (() => {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(STORAGE_KEYS.SERVER_HYDRATED) === '1';
  } catch {
    return false;
  }
})();

// Limpa imediatamente qualquer pedido antigo armazenado no navegador (localStorage/sessionStorage/cookies)
// para impedir que o navegador reenvie pedidos de outros dias ou crie pedidos falsos no servidor.
function purgeBrowserOrderStorage() {
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (
        k &&
        (k.includes('fastorder_orders') ||
          k === 'orders_v1' ||
          k === 'orders_v2' ||
          k.endsWith('_orders_v1') ||
          k.endsWith('_orders_v2'))
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch (e) {}
  try {
    sessionStorage.removeItem('fastorder_orders_v1');
    sessionStorage.removeItem('orders_v2');
  } catch (e) {}
  try {
    if (document.cookie) {
      document.cookie.split(';').forEach((c) => {
        const name = c.split('=')[0]?.trim();
        if (name && (name.toLowerCase().includes('order') || name.toLowerCase().includes('pedido'))) {
          document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
        }
      });
    }
  } catch (e) {}
}

purgeBrowserOrderStorage();

const getTabFromHash = (): string => {
  if (typeof window === 'undefined') return 'dashboard';
  try {
    const rawHash = window.location.hash.replace(/^#\/?/, '').trim();
    if (!rawHash) return 'dashboard';
    const decoded = decodeURIComponent(rawHash).toLowerCase();
    return decoded || 'dashboard';
  } catch (e) {
    return 'dashboard';
  }
};

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'undefined' || trimmed === 'null') return fallback;
  try {
    return JSON.parse(trimmed);
  } catch (e) {
    console.warn('Erro ao decodificar JSON armazenado localmente:', e);
    return fallback;
  }
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [categories, setCategories] = useState<Category[]>(() => {
    if (!HAS_VERIFIED_SERVER_CACHE) return [];
    return safeJsonParse<Category[]>(localStorage.getItem(STORAGE_KEYS.CATEGORIES), []);
  });

  const [ingredients, setIngredients] = useState<Ingredient[]>(() => {
    if (!HAS_VERIFIED_SERVER_CACHE) return [];
    return safeJsonParse<Ingredient[]>(localStorage.getItem(STORAGE_KEYS.INGREDIENTS), []);
  });

  const [complementGroups, setComplementGroups] = useState<ComplementGroup[]>(() => {
    if (!HAS_VERIFIED_SERVER_CACHE) return [];
    return safeJsonParse<ComplementGroup[]>(localStorage.getItem(STORAGE_KEYS.COMPLEMENT_GROUPS), []);
  });

  const [products, setProducts] = useState<Product[]>(() => {
    if (!HAS_VERIFIED_SERVER_CACHE) return [];
    return safeJsonParse<Product[]>(localStorage.getItem(STORAGE_KEYS.PRODUCTS), []);
  });

  // Pedidos nunca são armazenados ou lidos do localStorage/cookies do navegador para evitar reenvio de pedidos antigos ou falsos
  const [orders, setOrders] = useState<Order[]>(() => {
    purgeBrowserOrderStorage();
    return [];
  });

  const [settings, setSettings] = useState<StoreSettings>(() => {
    const baseFallbackSettings: StoreSettings = HAS_VERIFIED_SERVER_CACHE
      ? INITIAL_SETTINGS
      : {
          ...INITIAL_SETTINGS,
          nomeLoja: '',
          bannerUrl: '',
          logoUrl: '',
        };
    const saved = HAS_VERIFIED_SERVER_CACHE ? localStorage.getItem(STORAGE_KEYS.SETTINGS) : null;
    const parsed = saved ? { ...baseFallbackSettings, ...safeJsonParse(saved, {}) } : baseFallbackSettings;
    if (HAS_VERIFIED_SERVER_CACHE && (!parsed.enderecoLoja || parsed.enderecoLoja.trim() === 'Rua Niterói, 668 - vila')) {
      parsed.enderecoLoja = INITIAL_SETTINGS.enderecoLoja || 'Rua Niterói, 668 - Vila Vera Cruz, Mongaguá - SP';
    }
    if (!parsed.totemToken) parsed.totemToken = INITIAL_SETTINGS.totemToken || 'ttm_8f93a7c2b5e1d4a0f6b3c9e2d5a8';
    if (!parsed.cozinhaToken) parsed.cozinhaToken = INITIAL_SETTINGS.cozinhaToken || 'kds_7e1b4c9a2f6d8b0c5e3f1a7b9c2';
    if (!parsed.painelToken) parsed.painelToken = INITIAL_SETTINGS.painelToken || 'pnl_3a9f2b8c7d1e5a0f4b6c9d2e5a7';
    if (!parsed.deliveryToken) parsed.deliveryToken = INITIAL_SETTINGS.deliveryToken || 'dlv_6b4c8e2a0f1d9e5b7c3a1f4e5b8';
    if (!parsed.entregadoresToken) parsed.entregadoresToken = INITIAL_SETTINGS.entregadoresToken || 'ent_5b8c3a1f4e2d7f9a0c6b3e1f4d8';

    // Ensure filiais are removed from stored settings
    delete (parsed as any).filiais;
    delete (parsed as any).filialAtivaId;

    return parsed;
  });

  const [users, setUsers] = useState<AppUser[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.USERS);
      if (saved) {
        const parsed = safeJsonParse<AppUser[]>(saved, []);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((u: AppUser) => {
            if (u.role === 'admin') {
              const allPerms: SystemPermission[] = [
                'dashboard', 'desempenho', 'products', 'orders', 'settings',
                'users', 'manual', 'totem', 'cozinha', 'painel', 'entregador', 'delivery', 'pdv'
              ];
              return {
                ...u,
                permissoes: Array.from(new Set([...(u.permissoes || []), ...allPerms]))
              };
            }
            return u;
          });
        }
      }
    } catch (e) {
      console.warn('Erro ao carregar usuários:', e);
    }
    return INITIAL_USERS;
  });

  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => {
    try {
      const savedUser = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
      if (savedUser) {
        return safeJsonParse<AppUser | null>(savedUser, null);
      }
    } catch (e) {
      console.warn('Erro ao carregar sessão:', e);
    }
    return null;
  });

  const [activeTab, setActiveTabState] = useState<string>(() => {
    const initial = getTabFromHash();
    if (ACTIVE_TENANT_SLUG !== 'default' && (initial === 'multitenant' || initial === 'empresas')) {
      return 'dashboard';
    }
    return initial;
  });
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [activeTenantSlug] = useState<string>(() => ACTIVE_TENANT_SLUG);
  const [tenantBlocked, setTenantBlocked] = useState<boolean>(false);
  const [tenantInfo, setTenantInfo] = useState<TenantCompany | null>(null);

  const isSuperAdmin = Boolean(
    activeTenantSlug === 'default' && currentUser && currentUser.role === 'admin'
  );

  const switchTenant = useCallback((slug: string) => {
    setActiveTenantSlug(slug, true);
  }, []);

  // Sync activeTab with browser URL hash and History navigation (Back / Forward)
  const setActiveTab = useCallback((tab: string) => {
    const safeTab =
      ACTIVE_TENANT_SLUG !== 'default' && (tab === 'multitenant' || tab === 'empresas')
        ? 'dashboard'
        : tab;
    setActiveTabState(safeTab);
    if (typeof window !== 'undefined') {
      try {
        const currentHash = decodeURIComponent(window.location.hash.replace(/^#\/?/, '').trim()).toLowerCase();
        if (currentHash !== safeTab.toLowerCase()) {
          window.history.pushState({ tab: safeTab }, '', `#${safeTab}`);
        }
      } catch (e) {
        window.history.pushState({ tab: safeTab }, '', `#${safeTab}`);
      }
    }
  }, []);

  // Listen to browser Back / Forward buttons and URL hash changes
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const initialTab = getTabFromHash();
    if (!window.location.hash) {
      window.history.replaceState({ tab: initialTab }, '', `#${initialTab}`);
    } else {
      setActiveTabState(initialTab);
    }

    const handlePopState = (event: PopStateEvent) => {
      const tabFromState = (event.state && event.state.tab) || getTabFromHash();
      setActiveTabState(tabFromState || 'dashboard');
    };

    const handleHashChange = () => {
      const tab = getTabFromHash();
      setActiveTabState(tab || 'dashboard');
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  // Flag indicating whether the initial server state (/api/store/state) has finished loading
  const [initialStateLoaded, setInitialStateLoaded] = useState<boolean>(false);

  // Synchronization state and refs
  const lastSyncTimestampRef = useRef<number>(0);
  const isSyncingRef = useRef<boolean>(false);
  const isLocalSaveInProgressRef = useRef<boolean>(false);
  const hasInitializedServerRef = useRef<boolean>(false);
  const isLocalDirtyRef = useRef<boolean>(false);
  const initialRetryCountRef = useRef<number>(0);
  const debounceTimerRef = useRef<any>(null);
  const syncChannelRef = useRef<BroadcastChannel | null>(null);
  const recentOrderFingerprintRef = useRef<{ fingerprint: string; timestamp: number; order: Order } | null>(null);

  const getOrderStatusRank = useCallback((st?: string, saiu?: boolean): number => {
    if (st === 'Cancelado') return 6;
    if (st === 'Entregue') return 5;
    if (st === 'Saiu para Entrega' || saiu) return 4;
    if (st === 'Pronto') return 3;
    if (st === 'Preparando') return 2;
    if (st === 'Pago') return 1;
    return 0;
  }, []);

  // Mescla pedidos sempre respeitando a lista autoritativa do servidor (NUNCA ressuscita pedidos órfãos que estavam só na memória do navegador)
  const mergeOrderLists = useCallback(
    (localOrders: Order[], incomingOrders: Order[], isAuthoritativeServerList = true): Order[] => {
      const localMap = new Map<string, Order>(localOrders.map((o) => [o.id, o]));
      const incomingIds = new Set<string>();

      const merged = incomingOrders.map((incOrd) => {
        if (!incOrd || !incOrd.id) return incOrd;
        incomingIds.add(incOrd.id);
        const locOrd = localMap.get(incOrd.id);
        if (!locOrd) return incOrd;

        const locMs = Number(locOrd.updatedAtMs) || 0;
        const incMs = Number(incOrd.updatedAtMs) || 0;

        if (locMs > 0 || incMs > 0) {
          if (locMs > incMs) {
            if (incOrd.trocaFormaPagamento && !incOrd.trocaFormaPagamento.visualizado && !locOrd.trocaFormaPagamento) {
              return { ...locOrd, ...incOrd };
            }
            return locOrd;
          }
          if (incMs > locMs) return { ...locOrd, ...incOrd };
        }

        if (incOrd.trocaFormaPagamento && !incOrd.trocaFormaPagamento.visualizado) {
          return { ...locOrd, ...incOrd };
        }

        const locRank = getOrderStatusRank(locOrd.status, locOrd.saiuParaEntrega);
        const incRank = getOrderStatusRank(incOrd.status, incOrd.saiuParaEntrega);
        if (locRank > incRank) return locOrd;
        if (locOrd.pagamentoPendente === false && incOrd.pagamentoPendente === true && !incOrd.trocaFormaPagamento) {
          return {
            ...incOrd,
            ...locOrd,
            pagamentoPendente: false,
            formaPagamentoDetalhe: locOrd.formaPagamentoDetalhe || incOrd.formaPagamentoDetalhe,
          };
        }
        if (locOrd.deliveryDriverId && !incOrd.deliveryDriverId && locRank >= incRank) {
          return { ...incOrd, ...locOrd };
        }
        return { ...locOrd, ...incOrd };
      });

      // Se for uma atualização parcial (ex: BroadcastChannel de 1 pedido recém-atualizado), mantém os demais em memória
      if (!isAuthoritativeServerList) {
        for (const localOrd of localOrders) {
          if (localOrd && localOrd.id && !incomingIds.has(localOrd.id)) {
            merged.push(localOrd);
          }
        }
      } else {
        // Se for a lista oficial do servidor, só preserva um pedido local se ele acabou de ser criado nesta sessão nos últimos 15 segundos e ainda está em trânsito
        const nowMs = Date.now();
        for (const localOrd of localOrders) {
          if (localOrd && localOrd.id && !incomingIds.has(localOrd.id)) {
            const ordCreatedMs = Number(localOrd.updatedAtMs) || 0;
            if (ordCreatedMs > 0 && nowMs - ordCreatedMs < 15000 && isLocalSaveInProgressRef.current) {
              merged.unshift(localOrd);
            }
          }
        }
      }
      return merged;
    },
    [getOrderStatusRank]
  );

  const persistOrderImmediately = useCallback((orderToSave: Order, isNewOrder = false) => {
    if (!orderToSave || !orderToSave.id) return;

    try {
      syncChannelRef.current?.postMessage({
        type: 'STORE_SYNC',
        state: { orders: [orderToSave], partialOrders: true },
      });
    } catch (e) {}

    isLocalSaveInProgressRef.current = true;
    fetch('/api/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tenant-id': ACTIVE_TENANT_SLUG,
      },
      body: JSON.stringify({ order: orderToSave, isNewOrder }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.updatedAt) {
          lastSyncTimestampRef.current = Math.max(lastSyncTimestampRef.current, data.updatedAt);
        }
      })
      .catch((err) => console.warn('Falha ao persistir pedido no servidor:', err))
      .finally(() => {
        setTimeout(() => {
          isLocalSaveInProgressRef.current = false;
        }, 300);
      });
  }, []);

  // BroadcastChannel for instant zero-latency multi-tab sync in the browser (isolated per tenant)
  useEffect(() => {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        syncChannelRef.current = new BroadcastChannel(`fastorder_store_channel_${ACTIVE_TENANT_SLUG}`);
        syncChannelRef.current.onmessage = (event) => {
          const payload = event.data;
          if (payload?.type === 'STORE_SYNC' && payload.state) {
            const s = payload.state;
            if (s.settings) {
              setSettings((prev) => ({ ...INITIAL_SETTINGS, ...prev, ...s.settings }));
            }
            if (Array.isArray(s.categories)) setCategories(s.categories);
            if (Array.isArray(s.ingredients)) setIngredients(s.ingredients);
            if (Array.isArray(s.complementGroups)) setComplementGroups(s.complementGroups);
            if (Array.isArray(s.products)) setProducts(s.products);
            if (Array.isArray(s.orders)) {
              setOrders((prevOrders) => {
                return mergeOrderLists(prevOrders, s.orders, !s.partialOrders);
              });
            }
            if (Array.isArray(s.users)) setUsers(s.users);
          }
        };
      } catch (e) {
        console.warn('BroadcastChannel não disponível:', e);
      }
    }
    return () => {
      try {
        syncChannelRef.current?.close();
      } catch (e) {}
    };
  }, [mergeOrderLists]);

  // Sync partial or full state to backend server (NUNCA envia array de pedidos em lote pelo state geral para não ressuscitar pedidos antigos)
  const saveToServer = useCallback(
    async (partialState: {
      settings?: StoreSettings;
      categories?: Category[];
      ingredients?: Ingredient[];
      complementGroups?: ComplementGroup[];
      products?: Product[];
      orders?: Order[];
      users?: AppUser[];
    }) => {
      try {
        isLocalSaveInProgressRef.current = true;
        const res = await fetch('/api/store/state', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': ACTIVE_TENANT_SLUG,
          },
          body: JSON.stringify({ state: partialState }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.updatedAt) {
            lastSyncTimestampRef.current = data.updatedAt;
          }
          isLocalDirtyRef.current = false;
        }

        // Broadcast to other open tabs on this browser
        try {
          syncChannelRef.current?.postMessage({
            type: 'STORE_SYNC',
            state: partialState,
          });
        } catch (e) {}
      } catch (err) {
        console.warn('Falha ao sincronizar dados com o servidor:', err);
      } finally {
        setTimeout(() => {
          isLocalSaveInProgressRef.current = false;
        }, 500);
      }
    },
    []
  );

  // Fetch full state from backend server and hydrate state across all browsers
  const fetchServerState = useCallback(async (isInitial = false) => {
    if (isSyncingRef.current || isLocalSaveInProgressRef.current) return;
    let fetchSucceeded = false;
    try {
      isSyncingRef.current = true;
      const tenantSlug = getActiveTenantSlug();
      const res = await fetch(
        `/api/store/state?tenant=${encodeURIComponent(tenantSlug)}${isInitial ? `&_t=${Date.now()}` : ''}`,
        {
          headers: {
            'x-tenant-id': tenantSlug,
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Pragma: 'no-cache',
          },
          cache: 'no-store',
        }
      );
      if (!res.ok) return;

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return;
      }

      const data = await res.json();
      if (isLocalSaveInProgressRef.current) return;

      if (data && data.success) {
        fetchSucceeded = true;
        if (typeof data.tenantBlocked === 'boolean') {
          setTenantBlocked(data.tenantBlocked);
        }
        if (data.tenantInfo) {
          setTenantInfo(data.tenantInfo);
        }
        if (data.hasData && data.state) {
          const s = data.state;
          const serverUpdated = data.updatedAt || 0;

          if (isInitial || lastSyncTimestampRef.current === 0 || serverUpdated > lastSyncTimestampRef.current) {
            lastSyncTimestampRef.current = serverUpdated;

            try {
              localStorage.setItem(STORAGE_KEYS.SERVER_HYDRATED, '1');
            } catch (e) {}

            if (s.settings) {
              setSettings((prev) => {
                const preservedDrivers =
                  Array.isArray(prev.deliveryDrivers) &&
                  prev.deliveryDrivers.length > 0 &&
                  (!Array.isArray(s.settings.deliveryDrivers) || s.settings.deliveryDrivers.length === 0)
                    ? prev.deliveryDrivers
                    : s.settings.deliveryDrivers ?? prev.deliveryDrivers ?? [];
                const merged = {
                  ...INITIAL_SETTINGS,
                  ...prev,
                  ...s.settings,
                  deliveryDrivers: preservedDrivers,
                };
                try {
                  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(merged));
                } catch (e) {}
                return merged;
              });
            }
            if (Array.isArray(s.categories)) {
              setCategories(s.categories);
              try {
                localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(s.categories));
              } catch (e) {}
            }
            if (Array.isArray(s.ingredients)) {
              setIngredients(s.ingredients);
              try {
                localStorage.setItem(STORAGE_KEYS.INGREDIENTS, JSON.stringify(s.ingredients));
              } catch (e) {}
            }
            if (Array.isArray(s.complementGroups)) {
              setComplementGroups(s.complementGroups);
              try {
                localStorage.setItem(STORAGE_KEYS.COMPLEMENT_GROUPS, JSON.stringify(s.complementGroups));
              } catch (e) {}
            }
            if (Array.isArray(s.products)) {
              setProducts(s.products);
              try {
                localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(s.products));
              } catch (e) {}
            }
            if (Array.isArray(s.orders)) {
              setOrders((prevOrders) => {
                const merged = mergeOrderLists(prevOrders, s.orders, true);
                const normalized = normalizeAllForgottenOrdersAfter24h(merged);
                return normalized.orders;
              });
            } else if (isInitial) {
              setOrders([]);
            }
            if (Array.isArray(s.users)) {
              setUsers(s.users);
              try {
                localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(s.users));
              } catch (e) {}
            }
          }
        } else if (isInitial && !data.hasData && !HAS_VERIFIED_SERVER_CACHE) {
          // Servidor recém-instalado sem dados salvos ainda: só agora carrega os dados iniciais de demonstração
          setCategories((prev) => (prev.length > 0 ? prev : INITIAL_CATEGORIES));
          setIngredients((prev) => (prev.length > 0 ? prev : INITIAL_INGREDIENTS));
          setComplementGroups((prev) => (prev.length > 0 ? prev : INITIAL_COMPLEMENT_GROUPS));
          setProducts((prev) => (prev.length > 0 ? prev : INITIAL_PRODUCTS));
          setSettings((prev) => ({
            ...INITIAL_SETTINGS,
            ...prev,
            nomeLoja: prev.nomeLoja || INITIAL_SETTINGS.nomeLoja,
            bannerUrl: prev.bannerUrl || INITIAL_SETTINGS.bannerUrl,
          }));
        }
      }
    } catch (err) {
      console.warn('Erro ao consultar sincronização com o servidor:', err);
    } finally {
      isSyncingRef.current = false;
      if (fetchSucceeded) {
        initialRetryCountRef.current = 0;
        hasInitializedServerRef.current = true;
        setInitialStateLoaded(true);
      } else if (isInitial && initialRetryCountRef.current < 4) {
        initialRetryCountRef.current += 1;
        setTimeout(() => {
          fetchServerState(true);
        }, 500 * initialRetryCountRef.current);
      } else {
        hasInitializedServerRef.current = true;
        setInitialStateLoaded(true);
      }
    }
  }, [mergeOrderLists]);

  // Initial load effect
  useEffect(() => {
    purgeBrowserOrderStorage();
    fetchServerState(true);

    // Safeguard: guarantee that initialStateLoaded becomes true even if server is slow or fails
    const fallbackTimer = setTimeout(() => {
      setInitialStateLoaded(true);
    }, 6000);
    return () => clearTimeout(fallbackTimer);
  }, [fetchServerState]);

  // Periodic check (every 30s) to auto-complete forgotten orders >= 24h old with chosen payment method
  useEffect(() => {
    const runSweep = () => {
      setOrders((prev) => {
        const res = normalizeAllForgottenOrdersAfter24h(prev);
        if (res.changed) {
          return res.orders;
        }
        return prev;
      });
    };
    runSweep();
    const timer = setInterval(runSweep, 30000);
    return () => clearInterval(timer);
  }, []);

  // Periodic polling & real-time sync across devices/browsers (every 3.5s + on focus + on visible)
  useEffect(() => {
    const interval = setInterval(() => {
      fetchServerState(false);
    }, 3500);

    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible' || document.hasFocus()) {
        fetchServerState(false);
      }
    };

    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
    };
  }, [fetchServerState]);

  // Auto-sync local mutations (cardápio, categorias, configurações, usuários) to server with debouncing
  // NUNCA envia `orders` em lote por este efeito para impedir que memória de navegador sobrescreva ou crie pedidos antigos no servidor
  useEffect(() => {
    if (!hasInitializedServerRef.current) return;
    if (isSyncingRef.current || isLocalSaveInProgressRef.current) return;
    if (!isLocalDirtyRef.current) return;

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      if (isLocalDirtyRef.current) {
        saveToServer({
          categories,
          ingredients,
          complementGroups,
          products,
          users,
          settings,
        });
      }
    }, 600);

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, [categories, ingredients, complementGroups, products, users, settings, saveToServer]);

  // Persist to localStorage safely somente após confirmação do servidor (impede gravar dados padrão antes da hora)
  useEffect(() => {
    if (!hasInitializedServerRef.current && !isLocalDirtyRef.current) return;
    try {
      localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(categories));
    } catch (e) {
      console.warn('Erro ao salvar categorias no localStorage:', e);
    }
  }, [categories]);

  useEffect(() => {
    if (!hasInitializedServerRef.current && !isLocalDirtyRef.current) return;
    try {
      localStorage.setItem(STORAGE_KEYS.INGREDIENTS, JSON.stringify(ingredients));
    } catch (e) {
      console.warn('Erro ao salvar ingredientes no localStorage:', e);
    }
  }, [ingredients]);

  useEffect(() => {
    if (!hasInitializedServerRef.current && !isLocalDirtyRef.current) return;
    try {
      localStorage.setItem(STORAGE_KEYS.COMPLEMENT_GROUPS, JSON.stringify(complementGroups));
    } catch (e) {
      console.warn('Erro ao salvar grupos de complementos no localStorage:', e);
    }
  }, [complementGroups]);

  useEffect(() => {
    if (!hasInitializedServerRef.current && !isLocalDirtyRef.current) return;
    try {
      localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
    } catch (e) {
      console.warn('Erro ao salvar produtos no localStorage:', e);
    }
  }, [products]);

  useEffect(() => {
    if (!hasInitializedServerRef.current && !isLocalDirtyRef.current) return;
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    } catch (e) {
      console.warn('Erro ao salvar configurações no localStorage:', e);
    }
  }, [settings]);

  useEffect(() => {
    if (!hasInitializedServerRef.current && !isLocalDirtyRef.current) return;
    try {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    } catch (e) {
      console.warn('Erro ao salvar usuários no localStorage:', e);
    }
  }, [users]);

  useEffect(() => {
    try {
      if (currentUser) {
        localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(currentUser));
      } else {
        localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
      }
    } catch (e) {
      console.warn('Erro ao salvar sessão no localStorage:', e);
    }
  }, [currentUser]);

  // Sync state across browser tabs
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (!e.newValue) return;
      try {
        if (e.key === STORAGE_KEYS.SETTINGS) {
          const parsed = safeJsonParse<StoreSettings | null>(e.newValue, null);
          if (parsed && typeof parsed === 'object') setSettings((prev) => ({ ...prev, ...parsed }));
        } else if (e.key === STORAGE_KEYS.PRODUCTS) {
          const parsed = safeJsonParse<Product[] | null>(e.newValue, null);
          if (Array.isArray(parsed)) setProducts(parsed);
        } else if (e.key === STORAGE_KEYS.CATEGORIES) {
          const parsed = safeJsonParse<Category[] | null>(e.newValue, null);
          if (Array.isArray(parsed)) setCategories(parsed);
        } else if (e.key === STORAGE_KEYS.USERS) {
          const parsed = safeJsonParse<AppUser[] | null>(e.newValue, null);
          if (Array.isArray(parsed)) setUsers(parsed);
        }
      } catch (err) {
        console.warn('Erro ao processar sincronização de storage:', err);
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  // Shared AudioContext to prevent reaching browser AudioContext limits (max 6 instances)
  // and automatically unlock audio on any user gesture
  const sharedAudioCtxRef = useRef<AudioContext | null>(null);

  const getOrInitAudioContext = useCallback((): AudioContext | null => {
    try {
      if (typeof window === 'undefined') return null;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      if (!sharedAudioCtxRef.current || sharedAudioCtxRef.current.state === 'closed') {
        sharedAudioCtxRef.current = new AudioCtx();
      }
      if (sharedAudioCtxRef.current.state === 'suspended') {
        sharedAudioCtxRef.current.resume().catch(() => {});
      }
      return sharedAudioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const unlockAudio = () => {
      try {
        const ctx = getOrInitAudioContext();
        if (ctx && ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
      } catch {}
    };
    window.addEventListener('click', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    window.addEventListener('touchstart', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
    };
  }, [getOrInitAudioContext]);

  // Audio synthesizer chime sound for TV calling panel and new orders (supports 4 order sound types)
  const playCallSound = useCallback((tipoOverride?: OrderSoundAlertType) => {
    try {
      const ctx = getOrInitAudioContext();
      if (!ctx) return;

      const alertType = tipoOverride || settings.tipoAlertaSonoro || 'chime_classico';

      const fireChime = () => {
        synthesizeOrderSound(ctx, alertType, ctx.currentTime);
      };

      if (ctx.state === 'suspended') {
        ctx.resume().then(fireChime).catch(() => {});
      } else {
        fireChime();
      }
    } catch {
      // Audio context might be restricted before user gesture
    }
  }, [getOrInitAudioContext, settings.tipoAlertaSonoro]);

  // Alerta sonoro DIFERENCIADO para pedidos com PIX pendente de confirmação ou troca de pagamento (toque contínuo e pulsante de 2 segundos)
  const playPixAlertSound = useCallback(() => {
    try {
      const ctx = getOrInitAudioContext();
      if (!ctx) return;

      const fireAlert = () => {
        const now = ctx.currentTime;

        // Sequência rítmica de 4 pulsos de alerta bem distintos (duração total: 2.0s)
        const notes = [
          { time: 0.0, freq: 784 },    // G5
          { time: 0.5, freq: 987.77 }, // B5
          { time: 1.0, freq: 784 },    // G5
          { time: 1.5, freq: 1046.5 }, // C6
        ];

        notes.forEach((n) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle'; // Timbre diferente do sine tradicional (mais evidente e chamativo)
          osc.frequency.setValueAtTime(n.freq, now + n.time);

          gain.gain.setValueAtTime(0.4, now + n.time);
          gain.gain.exponentialRampToValueAtTime(0.001, now + n.time + 0.45);

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(now + n.time);
          osc.stop(now + n.time + 0.48);
        });
      };

      if (ctx.state === 'suspended') {
        ctx.resume().then(fireAlert).catch(() => {});
      } else {
        fireAlert();
      }
    } catch {
      // Audio context may require user interaction
    }
  }, [getOrInitAudioContext]);

  // Category Actions
  const addCategory = (categoryData: Omit<Category, 'id'>): string => {
    isLocalDirtyRef.current = true;
    const newCat: Category = {
      ...categoryData,
      id: 'cat-' + Date.now(),
    };
    setCategories((prev) => [...prev, newCat]);
    return newCat.id;
  };

  const updateCategory = (updated: Category) => {
    isLocalDirtyRef.current = true;
    setCategories((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const deleteCategory = (id: string) => {
    isLocalDirtyRef.current = true;
    setCategories((prev) => prev.filter((c) => c.id !== id));
  };

  const reorderCategories = (orderedIds: string[]) => {
    isLocalDirtyRef.current = true;
    setCategories((prev) => {
      const map = new Map<string, Category>(prev.map((c) => [c.id, c]));
      const ordered: Category[] = [];
      orderedIds.forEach((id, idx) => {
        const cat = map.get(id);
        if (cat) {
          ordered.push({ ...cat, display_order: idx + 1 });
          map.delete(id);
        }
      });
      map.forEach((cat) => {
        ordered.push({ ...cat, display_order: ordered.length + 1 });
      });
      return ordered;
    });
  };

  // Ingredient Actions
  const addIngredient = (data: Omit<Ingredient, 'id'>) => {
    isLocalDirtyRef.current = true;
    const newIng: Ingredient = {
      ...data,
      id: 'ing-' + Date.now(),
    };
    setIngredients((prev) => [...prev, newIng]);
  };

  const updateIngredient = (updated: Ingredient) => {
    isLocalDirtyRef.current = true;
    setIngredients((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
  };

  const deleteIngredient = (id: string) => {
    isLocalDirtyRef.current = true;
    setIngredients((prev) => prev.filter((i) => i.id !== id));
  };

  const reorderIngredients = (orderedIds: string[]) => {
    isLocalDirtyRef.current = true;
    setIngredients((prev) => {
      const map = new Map<string, Ingredient>(prev.map((i) => [i.id, i]));
      const ordered: Ingredient[] = [];
      orderedIds.forEach((id, idx) => {
        const ing = map.get(id);
        if (ing) {
          ordered.push({ ...ing, display_order: idx + 1 });
          map.delete(id);
        }
      });
      map.forEach((ing) => {
        ordered.push({ ...ing, display_order: ordered.length + 1 });
      });
      return ordered;
    });
  };

  // Complement Group Actions
  const addComplementGroup = (data: Omit<ComplementGroup, 'id'>) => {
    isLocalDirtyRef.current = true;
    const newGrp: ComplementGroup = {
      ...data,
      id: 'grp-' + Date.now(),
    };
    setComplementGroups((prev) => [...prev, newGrp]);
  };

  const updateComplementGroup = (updated: ComplementGroup) => {
    isLocalDirtyRef.current = true;
    setComplementGroups((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
  };

  const deleteComplementGroup = (id: string) => {
    isLocalDirtyRef.current = true;
    setComplementGroups((prev) => prev.filter((g) => g.id !== id));
    setIngredients((prev) => prev.filter((i) => i.grupoId !== id));
    setProducts((prev) =>
      prev.map((p) => ({
        ...p,
        gruposComplementosIds: (p.gruposComplementosIds || []).filter((gId) => gId !== id),
      }))
    );
  };

  const reorderComplementGroups = (orderedIds: string[]) => {
    isLocalDirtyRef.current = true;
    setComplementGroups((prev) => {
      const map = new Map<string, ComplementGroup>(prev.map((g) => [g.id, g]));
      const ordered: ComplementGroup[] = [];
      orderedIds.forEach((id, idx) => {
        const grp = map.get(id);
        if (grp) {
          ordered.push({ ...grp, display_order: idx + 1 });
          map.delete(id);
        }
      });
      map.forEach((grp) => {
        ordered.push({ ...grp, display_order: ordered.length + 1 });
      });
      return ordered;
    });
  };

  const saveComplementGroupWithItems = (
    groupData: {
      id?: string;
      nome: string;
      descricao?: string;
      minimo: number;
      maximo: number;
      obrigatorio: boolean;
      ativo: boolean;
      finalPedido?: boolean;
      ativoBalcao?: boolean;
      ativoDelivery?: boolean;
      ativoMarketplace?: boolean;
    },
    items: Array<{ id?: string; nome: string; precoAdicional: number; ativo: boolean }>
  ) => {
    isLocalDirtyRef.current = true;
    let groupId = groupData.id;
    if (!groupId) {
      groupId = 'grp-' + Date.now();
      const newGroup: ComplementGroup = {
        id: groupId,
        nome: groupData.nome,
        descricao: groupData.descricao,
        minimo: groupData.minimo,
        maximo: groupData.maximo,
        obrigatorio: groupData.obrigatorio,
        ativo: groupData.ativo,
        ativoBalcao: groupData.ativoBalcao !== false,
        ativoDelivery: groupData.ativoDelivery !== false,
        ativoMarketplace: groupData.ativoMarketplace !== false,
        finalPedido: groupData.finalPedido || false,
      };
      setComplementGroups((prev) => [...prev, newGroup]);
    } else {
      setComplementGroups((prev) =>
        prev.map((g) => {
          if (g.id === groupId) {
            return {
              ...g,
              nome: groupData.nome,
              descricao: groupData.descricao,
              minimo: groupData.minimo,
              maximo: groupData.maximo,
              obrigatorio: groupData.obrigatorio,
              ativo: groupData.ativo,
              ativoBalcao: groupData.ativoBalcao !== undefined ? groupData.ativoBalcao : (g.ativoBalcao !== false),
              ativoDelivery: groupData.ativoDelivery !== undefined ? groupData.ativoDelivery : (g.ativoDelivery !== false),
              ativoMarketplace: groupData.ativoMarketplace !== undefined ? groupData.ativoMarketplace : (g.ativoMarketplace !== false),
              finalPedido: groupData.finalPedido || false,
            };
          }
          return g;
        })
      );
    }

    // Now update ingredients for this group
    const targetGroupId = groupId;
    const finalItems: Ingredient[] = items.map((item, idx) => ({
      id: item.id || `ing-grp-${targetGroupId}-${Date.now()}-${idx}`,
      nome: item.nome.trim(),
      removivel: false,
      ativo: item.ativo,
      grupoId: targetGroupId,
      precoAdicional: Number(item.precoAdicional) || 0,
    }));

    setIngredients((prev) => {
      // Keep ingredients not belonging to this group
      const otherIngredients = prev.filter((i) => i.grupoId !== targetGroupId);
      return [...otherIngredients, ...finalItems];
    });
  };

  // Product Actions
  const addProduct = (data: Omit<Product, 'id'>) => {
    isLocalDirtyRef.current = true;
    const newProd: Product = {
      ...data,
      id: 'prod-' + Date.now(),
    };
    setProducts((prev) => [...prev, newProd]);
  };

  const updateProduct = (updated: Product) => {
    isLocalDirtyRef.current = true;
    const oldProd = products.find((p) => p.id === updated.id);
    if (oldProd && oldProd.ativo !== updated.ativo) {
      const isNowPaused = !updated.ativo;
      notifyManagersOnEvent(
        'pausaProduto',
        {
          titulo: isNowPaused ? `Produto Pausado: ${updated.nome}` : `Produto Reativado: ${updated.nome}`,
          descricao: isNowPaused
            ? `O item "${updated.nome}" foi pausado (esgotado) no cardápio.`
            : `O item "${updated.nome}" foi reativado e voltou a ficar disponível.`,
          operador: currentUser?.nome || currentUser?.username || 'Equipe',
        },
        users,
        settings.nomeLoja || 'FastOrder'
      ).catch((err) => console.warn('Erro ao disparar alerta WhatsApp pausa de produto:', err));
    }
    setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const deleteProduct = (id: string) => {
    isLocalDirtyRef.current = true;
    setProducts((prev) => prev.filter((p) => p.id !== id));
  };

  const reorderProducts = (orderedIds: string[]) => {
    isLocalDirtyRef.current = true;
    setProducts((prev) => {
      const map = new Map<string, Product>(prev.map((p) => [p.id, p]));
      const ordered: Product[] = [];
      orderedIds.forEach((id, idx) => {
        const prod = map.get(id);
        if (prod) {
          ordered.push({ ...prod, display_order: idx + 1 });
          map.delete(id);
        }
      });
      map.forEach((prod) => {
        ordered.push({ ...prod, display_order: ordered.length + 1 });
      });
      return ordered;
    });
  };

  // Batch update status of products and ingredients
  const batchUpdateItemsStatus = (productIds: string[], ingredientIds: string[], ativo: boolean) => {
    isLocalDirtyRef.current = true;
    if (productIds && productIds.length > 0) {
      const prodSet = new Set(productIds);
      setProducts((prev) => prev.map((p) => (prodSet.has(p.id) ? { ...p, ativo } : p)));
    }
    if (ingredientIds && ingredientIds.length > 0) {
      const ingSet = new Set(ingredientIds);
      setIngredients((prev) => prev.map((i) => (ingSet.has(i.id) ? { ...i, ativo } : i)));
    }
  };

  // Pause Groups Actions
  const addPauseGroup = (groupData: Omit<PauseGroup, 'id' | 'criadoEm'>) => {
    isLocalDirtyRef.current = true;
    const newGroup: PauseGroup = {
      ...groupData,
      id: 'pg-' + Date.now(),
      criadoEm: new Date().toISOString(),
    };
    setSettings((prev) => ({
      ...prev,
      gruposPausa: [...(prev.gruposPausa || []), newGroup],
    }));
  };

  const updatePauseGroup = (updated: PauseGroup) => {
    isLocalDirtyRef.current = true;
    setSettings((prev) => ({
      ...prev,
      gruposPausa: (prev.gruposPausa || []).map((g) => (g.id === updated.id ? updated : g)),
    }));
  };

  const deletePauseGroup = (groupId: string) => {
    isLocalDirtyRef.current = true;
    setSettings((prev) => ({
      ...prev,
      gruposPausa: (prev.gruposPausa || []).filter((g) => g.id !== groupId),
    }));
  };

  const togglePauseGroup = (groupId: string, pause: boolean) => {
    const group = (settings.gruposPausa || []).find((g) => g.id === groupId);
    if (!group) return;

    isLocalDirtyRef.current = true;
    const ativo = !pause;

    if (group.produtosIds && group.produtosIds.length > 0) {
      const prodSet = new Set(group.produtosIds);
      setProducts((prev) => prev.map((p) => (prodSet.has(p.id) ? { ...p, ativo } : p)));
    }

    if (group.complementosIds && group.complementosIds.length > 0) {
      const ingSet = new Set(group.complementosIds);
      setIngredients((prev) => prev.map((i) => (ingSet.has(i.id) ? { ...i, ativo } : i)));
    }
  };

  // Order Actions
  const createOrder = (
    cliente: string,
    whatsapp: string,
    itens: OrderItem[],
    total: number,
    metodoPagamento: PaymentMethod,
    options?: {
      formaPagamentoDetalhe?: string;
      pagamentoPendente?: boolean;
      status?: OrderStatus;
      tipoPedido?: 'delivery' | 'retirada' | 'balcao';
      isAgendado?: boolean;
      agendadoPara?: string;
      complementosPedido?: SelectedComplement[];
      enderecoEntrega?: {
        rua: string;
        numero: string;
        bairro: string;
        cidade?: string;
        cep?: string;
        complemento?: string;
        taxaEntrega: number;
      };
      trocoPara?: string;
    }
  ): Order => {
    const now = new Date();
    const nowMs = Date.now();
    const formattedDate = `${String(now.getDate()).padStart(2, '0')}/${String(
      now.getMonth() + 1
    ).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    const nextCounter = Number(settings.contadorSenha) || 1;
    const ticketSenha = `#${String(nextCounter).padStart(3, '0')}`;

    const safeTotal = Number(total) || 0;

    // Validação de segurança: o pedido precisa ter itens válidos
    const validItens = Array.isArray(itens) ? itens.filter((it) => it && it.quantidade > 0) : [];
    if (validItens.length === 0) {
      console.warn('Tentativa de criar pedido sem itens bloqueada.');
      throw new Error('O pedido deve conter pelo menos um item válido.');
    }

    // Trava de segurança anti-duplicidade em curto intervalo (2.5 segundos)
    const itemsSummary = validItens.map((it) => `${it.id || it.nomeProduto}_${it.quantidade}_${it.precoUnitario}`).join('|');
    const orderFingerprint = `${cliente.trim().toLowerCase()}_${whatsapp.trim()}_${safeTotal.toFixed(2)}_${metodoPagamento}_${itemsSummary}`;

    if (
      recentOrderFingerprintRef.current &&
      nowMs - recentOrderFingerprintRef.current.timestamp < 2500 &&
      recentOrderFingerprintRef.current.fingerprint === orderFingerprint
    ) {
      console.warn('Bloqueada criação de pedido duplicado em rajada de cliques:', recentOrderFingerprintRef.current.order.senha);
      return recentOrderFingerprintRef.current.order;
    }

    const isPendente = options?.pagamentoPendente !== undefined
      ? options.pagamentoPendente
      : metodoPagamento === 'Caixa'
      ? true
      : false;

    const initialStatus: OrderStatus = options?.status
      ? options.status
      : metodoPagamento === 'PIX'
      ? 'Pago'
      : 'Aguardando Pagamento';

    const defaultFormaDetalhe = options?.formaPagamentoDetalhe || (metodoPagamento === 'Caixa' ? 'Pagar no Caixa' : 'PIX Totem');

    const trackingToken = 'trc_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
    const codigoLocalizador = generateCodigoLocalizador();

    const newOrder: Order = {
      id: 'ord-' + nowMs,
      senha: ticketSenha,
      codigoLocalizador,
      cliente: cliente.trim() || 'Cliente',
      whatsapp: whatsapp || '',
      trackingToken,
      itens: validItens,
      complementosPedido: options?.complementosPedido || [],
      total: safeTotal,
      metodoPagamento,
      formaPagamentoDetalhe: defaultFormaDetalhe,
      pagamentoPendente: isPendente,
      tipoPedido: options?.tipoPedido || 'balcao',
      isAgendado: options?.isAgendado,
      agendadoPara: options?.agendadoPara,
      enderecoEntrega: options?.enderecoEntrega,
      trocoPara: options?.trocoPara,
      status: initialStatus,
      dataCriacao: formattedDate,
      dataAtualizacao: formattedDate,
      updatedAtMs: nowMs,
    };

    // Registra fingerprint do pedido para prevenir duplicatas imediatas
    recentOrderFingerprintRef.current = {
      fingerprint: orderFingerprint,
      timestamp: nowMs,
      order: newOrder,
    };

    setOrders((prev) => [newOrder, ...prev.filter((o) => o.id !== newOrder.id)]);
    persistOrderImmediately(newOrder, true);

    // Increment store ticket counter
    setSettings((prev) => {
      const updated = {
        ...prev,
        contadorSenha: (Number(prev.contadorSenha) || 1) + 1,
      };
      try {
        localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });

    // Automatic WhatsApp notification for new order if enabled
    if (settings.whatsappAtivo && whatsapp && settings.whatsappMsgNovoPedido !== false) {
      const trackingUrl = `${window.location.origin}/#acompanhar/${trackingToken}`;
      const defaultTpl = 'Olá {cliente}! Seu pedido *#{senha}* foi recebido com sucesso em *{loja}*! 🚀\nTotal: R$ {total}\n\nAcompanhe seu pedido em tempo real pelo link:\n{link}';
      const tpl = settings.whatsappTextoNovoPedido || defaultTpl;
      const formatWp = (template: string, vars: Record<string, string>) => {
        let res = template;
        const cleanSenha = (vars.senha || '').replace(/^#+/, '');
        res = res.replace(/#\{senha\}/g, `#${cleanSenha}`).replace(/\{senha\}/g, `#${cleanSenha}`);
        for (const [k, v] of Object.entries(vars)) {
          if (k === 'senha') continue;
          res = res.replace(new RegExp(`\\{${k}\\}`, 'g'), v);
        }
        return res;
      };
      const msg = formatWp(tpl, {
        cliente: cliente.trim() || 'Cliente',
        senha: ticketSenha.toString(),
        loja: settings.nomeLoja,
        total: safeTotal.toFixed(2).replace('.', ','),
        link: trackingUrl,
      });
      fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: whatsapp,
          message: msg,
        }),
      }).catch((err) => console.error('Erro WhatsApp novo pedido:', err));
    }

    return newOrder;
  };

  const updateOrderStatus = (orderId: string, status: OrderStatus, extraProps?: Partial<Order>) => {
    isLocalDirtyRef.current = true;
    const nowMs = Date.now();
    const nowTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    let targetOrder: Order | undefined;
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          const isCancelling = status === 'Cancelado';
          const isMarkingPaid = status === 'Pago' || extraProps?.pagamentoPendente === false;
          const nextPendente = isCancelling || isMarkingPaid
            ? false
            : (extraProps?.pagamentoPendente ?? ord.pagamentoPendente);

          let cleanFormaPagamento = extraProps?.formaPagamentoDetalhe ?? ord.formaPagamentoDetalhe;
          if ((isCancelling || nextPendente === false) && cleanFormaPagamento) {
            cleanFormaPagamento =
              cleanFormaPagamento
                .replace(/\(?\s*Aguardando Pagamento\s*\)?/gi, '')
                .replace(/\(?\s*A Cobrar\s*\)?/gi, '')
                .replace(/⏳/g, '')
                .trim() || ord.metodoPagamento;
            if (
              !isCancelling &&
              nextPendente === false &&
              (cleanFormaPagamento.toLowerCase() === 'pagar no caixa' ||
                cleanFormaPagamento.toLowerCase() === 'pagar na coleta')
            ) {
              cleanFormaPagamento = 'Pago no Caixa';
            }
          }

          const nextMs = Math.max(nowMs, (Number(ord.updatedAtMs) || 0) + 1);
          const updated: Order = {
            ...ord,
            ...extraProps,
            status,
            pagamentoPendente: nextPendente,
            formaPagamentoDetalhe: cleanFormaPagamento,
            dataAtualizacao: nowTime,
            updatedAtMs: nextMs,
          };
          targetOrder = updated;
          persistOrderImmediately(updated);
          return updated;
        }
        return ord;
      })
    );

    if (targetOrder && targetOrder.whatsapp && settings.whatsappAtivo) {
      const trackingUrl = targetOrder.trackingToken ? `${window.location.origin}/#acompanhar/${targetOrder.trackingToken}` : '';
      let msg = '';
      let shouldSend = false;

      const formatWp = (template: string, vars: Record<string, string>) => {
        let res = template;
        const cleanSenha = (vars.senha || '').replace(/^#+/, '');
        res = res.replace(/#\{senha\}/g, `#${cleanSenha}`).replace(/\{senha\}/g, `#${cleanSenha}`);
        for (const [k, v] of Object.entries(vars)) {
          if (k === 'senha') continue;
          res = res.replace(new RegExp(`\\{${k}\\}`, 'g'), v);
        }
        return res;
      };

      const wpVars = {
        cliente: targetOrder.cliente,
        senha: targetOrder.senha.toString(),
        loja: settings.nomeLoja,
        link: trackingUrl,
      };

      if (status === 'Preparando' && settings.whatsappMsgPreparo !== false) {
        const defaultTpl = 'Olá {cliente}! Seu pedido *#{senha}* já está *sendo preparado* com todo capricho em *{loja}*! 👨‍🍳🔥\n\nAcompanhe em tempo real:\n{link}';
        const tpl = settings.whatsappTextoPreparo || defaultTpl;
        msg = formatWp(tpl, wpVars);
        shouldSend = true;
      } else if (status === 'Pronto' && settings.whatsappMsgPronto !== false) {
        const defaultTpl = 'Olá {cliente}! Seu pedido *#{senha}* já está *pronto para retirada* no balcão! 🎉\n\nAcompanhe em tempo real:\n{link}';
        const tpl = settings.whatsappTextoPronto || defaultTpl;
        msg = formatWp(tpl, wpVars);
        shouldSend = true;
      } else if (extraProps?.saiuParaEntrega && settings.whatsappMsgSaiuEntrega !== false) {
        const defaultTpl = 'Oba, {cliente}! Seu pedido *#{senha}* *saiu para entrega*! 🛵💨\nO entregador está a caminho do seu endereço.\n\nAcompanhe em tempo real:\n{link}';
        const tpl = settings.whatsappTextoSaiuEntrega || defaultTpl;
        msg = formatWp(tpl, wpVars);
        shouldSend = true;
      } else if (status === 'Entregue' && settings.whatsappMsgConcluido !== false) {
        const defaultTpl = 'Olá {cliente}! Seu pedido *#{senha}* foi *concluído* com sucesso. Agradecemos muito a preferência e esperamos vê-lo em breve! ⭐';
        const tpl = settings.whatsappTextoConcluido || defaultTpl;
        msg = formatWp(tpl, wpVars);
        shouldSend = true;
      } else if (status === 'Cancelado' && settings.whatsappMsgCancelado !== false) {
        const defaultTpl = 'Olá {cliente}, informamos que o seu pedido *#{senha}* foi *cancelado*. Em caso de dúvidas, entre em contato conosco.';
        const tpl = settings.whatsappTextoCancelado || defaultTpl;
        msg = formatWp(tpl, wpVars);
        shouldSend = true;
      }

      if (shouldSend && msg) {
        fetch('/api/whatsapp/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: targetOrder.whatsapp,
            message: msg,
          }),
        }).catch((err) => console.error('Erro WhatsApp status update:', err));
      }
    }

    if (status === 'Cancelado' && targetOrder) {
      const orderNum = formatOrderNumber(targetOrder.senha);
      const motivo = extraProps?.motivoCancelamento || targetOrder.motivoCancelamento || 'Não informado';
      notifyManagersOnEvent(
        'cancelamentoPedido',
        {
          titulo: `Pedido ${orderNum} Cancelado`,
          descricao: `Pedido de ${targetOrder.cliente || 'Cliente'} foi cancelado. Motivo: "${motivo}". Valor: R$ ${(Number(targetOrder.total) || 0).toFixed(2).replace('.', ',')}`,
          operador: currentUser?.nome || currentUser?.username || 'Caixa / PDV',
          infoExtra: `Tipo: ${targetOrder.tipoPedido === 'delivery' ? 'Delivery' : 'Balcão/Mesa'} | Pagamento: ${targetOrder.formaPagamentoDetalhe || targetOrder.metodoPagamento}`,
        },
        users,
        settings.nomeLoja || 'FastOrder'
      ).catch((err) => console.warn('Erro ao disparar alerta WhatsApp cancelamento:', err));
    }
  };

  const sendOrderToPanel = (orderId: string) => {
    isLocalDirtyRef.current = true;
    playCallSound();
    const nowMs = Date.now();
    const nowTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          const updated: Order = {
            ...ord,
            noPainel: true,
            dataAtualizacao: nowTime,
            updatedAtMs: nowMs,
          };
          persistOrderImmediately(updated);
          return updated;
        }
        return ord;
      })
    );
  };

  const confirmPayment = (orderId: string, formaPagamentoDetalhe: string, newStatus?: OrderStatus) => {
    isLocalDirtyRef.current = true;
    const nowMs = Date.now();
    const nowTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          const nextMs = Math.max(nowMs, (Number(ord.updatedAtMs) || 0) + 1);
          const targetStatus = newStatus || (ord.status === 'Aguardando Pagamento' ? 'Pago' : ord.status);
          const updated: Order = {
            ...ord,
            status: targetStatus,
            pagamentoPendente: false,
            formaPagamentoDetalhe,
            trocaFormaPagamento: ord.trocaFormaPagamento
              ? { ...ord.trocaFormaPagamento, visualizado: true }
              : undefined,
            dataAtualizacao: nowTime,
            updatedAtMs: nextMs,
          };
          persistOrderImmediately(updated);
          return updated;
        }
        return ord;
      })
    );
  };

  const allowPrepPayOnDelivery = (orderId: string) => {
    isLocalDirtyRef.current = true;
    const nowMs = Date.now();
    const nowTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          const updated: Order = {
            ...ord,
            status: 'Preparando',
            pagamentoPendente: true,
            formaPagamentoDetalhe: 'Pagar na Coleta',
            dataAtualizacao: nowTime,
            updatedAtMs: nowMs,
          };
          persistOrderImmediately(updated);
          return updated;
        }
        return ord;
      })
    );
  };

  const markOutForDelivery = (orderId: string) => {
    updateOrderStatus(orderId, 'Saiu para Entrega' as OrderStatus, { saiuParaEntrega: true });
  };

  const assignOrderDriver = (orderId: string, driverId?: string) => {
    isLocalDirtyRef.current = true;
    const nowMs = Date.now();
    const nowTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          const cleanDriverId = driverId && driverId.trim() !== '' ? driverId.trim() : undefined;
          const updated: Order = {
            ...ord,
            deliveryDriverId: cleanDriverId,
            deliveryRouteOrder: cleanDriverId ? ord.deliveryRouteOrder : undefined,
            dataAtualizacao: nowTime,
            updatedAtMs: nowMs,
          };
          persistOrderImmediately(updated);
          return updated;
        }
        return ord;
      })
    );
  };

  const updateOrderRouteOrder = (orderId: string, routeOrder: number) => {
    isLocalDirtyRef.current = true;
    const nowMs = Date.now();
    const nowTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          const updated: Order = {
            ...ord,
            deliveryRouteOrder: routeOrder,
            dataAtualizacao: nowTime,
            updatedAtMs: nowMs,
          };
          persistOrderImmediately(updated);
          return updated;
        }
        return ord;
      })
    );
  };

  const confirmOrderDelivery = (orderId: string) => {
    updateOrderStatus(orderId, 'Entregue', { saiuParaEntrega: true });
  };

  const markDriverDeliveriesPaid = (driverId: string) => {
    isLocalDirtyRef.current = true;
    const nowMs = Date.now();
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.deliveryDriverId === driverId && ord.status === 'Entregue') {
          const updated: Order = { ...ord, deliveryPaidToDriver: true, updatedAtMs: nowMs };
          persistOrderImmediately(updated);
          return updated;
        }
        return ord;
      })
    );
  };

  const updateDriverLocation = (
    driverId: string,
    location: {
      lat: number;
      lng: number;
      timestamp?: number;
      velocidade?: number;
      enderecoAproximado?: string;
    }
  ) => {
    isLocalDirtyRef.current = true;
    setSettings((prev) => {
      const updatedDrivers = (prev.deliveryDrivers || []).map((d) => {
        if (d.id === driverId) {
          return {
            ...d,
            ultimaLocalizacao: {
              lat: location.lat,
              lng: location.lng,
              timestamp: location.timestamp || Date.now(),
              velocidade: location.velocidade,
              enderecoAproximado: location.enderecoAproximado,
            },
          };
        }
        return d;
      });
      const nextSettings = { ...prev, deliveryDrivers: updatedDrivers };
      try {
        localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(nextSettings));
      } catch {}
      return nextSettings;
    });
  };

  const abrirComplementoEntrega = (
    orderId: string,
    params: {
      motivo: MotivoComplemento;
      relato: string;
      pagarEntrega: boolean;
      novaTaxaEntrega: number;
      entregadorId?: string;
      modo?: 'novo_pedido' | 'reabrir_pedido';
    }
  ): Order | undefined => {
    isLocalDirtyRef.current = true;
    const origOrder = orders.find((o) => o.id === orderId);
    if (!origOrder) return undefined;

    const now = new Date();
    const formattedDate = `${String(now.getDate()).padStart(2, '0')}/${String(
      now.getMonth() + 1
    ).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    const prevDriver = (settings.deliveryDrivers || []).find((d) => d.id === origOrder.deliveryDriverId);
    const assignedDriver = (settings.deliveryDrivers || []).find((d) => d.id === params.entregadorId);

    const taxaFinal = params.pagarEntrega ? (Number(params.novaTaxaEntrega) || 0) : 0;

    const compInfo: ComplementoInfo = {
      motivo: params.motivo,
      relato: params.relato,
      pagarEntrega: params.pagarEntrega,
      novaTaxaEntrega: taxaFinal,
      entregadorAnteriorId: origOrder.deliveryDriverId,
      entregadorAnteriorNome: prevDriver?.nome,
      entregadorComplementoId: params.entregadorId,
      entregadorComplementoNome: assignedDriver?.nome,
      dataHoraAbertura: formattedDate,
      pedidoOrigemId: origOrder.id,
      pedidoOrigemSenha: origOrder.senha,
    };

    if (params.modo === 'reabrir_pedido') {
      const nowMs = Date.now();
      let updatedOrder: Order | undefined;
      setOrders((prev) =>
        prev.map((ord) => {
          if (ord.id === orderId) {
            updatedOrder = {
              ...ord,
              status: 'Pronto',
              saiuParaEntrega: false,
              isComplemento: true,
              tagComplemento: 'COMPLEMENTO',
              complementoInfo: compInfo,
              enderecoEntrega: ord.enderecoEntrega
                ? {
                    ...ord.enderecoEntrega,
                    taxaEntrega: taxaFinal,
                  }
                : undefined,
              deliveryDriverId: params.entregadorId || undefined,
              deliveryPaidToDriver: false,
              dataAtualizacao: formattedDate,
              updatedAtMs: nowMs,
            };
            persistOrderImmediately(updatedOrder);
            return updatedOrder;
          }
          return ord;
        })
      );
      return updatedOrder;
    }

    // Default: 'novo_pedido' (cria rota de complemento mantendo a 1ª entrega intacta)
    const nowMs = Date.now();
    const newOrderId = 'ord-' + nowMs + '-comp';
    const cleanSenha = origOrder.senha.replace(/^#+/, '');
    const newSenha = `#${cleanSenha}-C`;
    const newLocalizador = generateCodigoLocalizador();

    const compOrder: Order = {
      ...origOrder,
      id: newOrderId,
      senha: newSenha,
      codigoLocalizador: newLocalizador,
      total: 0,
      formaPagamentoDetalhe: 'Complemento / Reentrega',
      pagamentoPendente: false,
      status: 'Pronto',
      saiuParaEntrega: false,
      isComplemento: true,
      tagComplemento: 'COMPLEMENTO',
      complementoInfo: compInfo,
      enderecoEntrega: origOrder.enderecoEntrega
        ? {
            ...origOrder.enderecoEntrega,
            taxaEntrega: taxaFinal,
          }
        : undefined,
      deliveryDriverId: params.entregadorId || undefined,
      deliveryPaidToDriver: false,
      dataCriacao: formattedDate,
      dataAtualizacao: formattedDate,
      updatedAtMs: nowMs,
    };

    const updatedOrigOrder: Order = {
      ...origOrder,
      statusComplemento: 'complemento_aberto',
      complementoFilhoId: newOrderId,
      complementoFilhoSenha: newSenha,
      dataAtualizacao: formattedDate,
      updatedAtMs: nowMs,
    };

    setOrders((prev) => [compOrder, ...prev.map((o) => (o.id === origOrder.id ? updatedOrigOrder : o))]);
    persistOrderImmediately(updatedOrigOrder, false);
    persistOrderImmediately(compOrder, true);

    return compOrder;
  };

  const updateOrderPaymentMethod = (
    orderId: string,
    metodoPagamento: PaymentMethod,
    formaPagamentoDetalhe?: string,
    trocoPara?: string,
    status?: OrderStatus,
    pagamentoPendente?: boolean,
    saiuParaEntrega?: boolean,
    trocaFormaPagamento?: Order['trocaFormaPagamento']
  ) => {
    const nowMs = Date.now();
    const nowTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          const nextMs = Math.max(nowMs, (Number(ord.updatedAtMs) || 0) + 10);
          let nextMensagensChat = ord.mensagensChat || [];
          let nextChatMessages = ord.chatMessages || [];

          if (trocaFormaPagamento) {
            const msgId = 'msg-troca-' + nextMs;
            const textoTroca = `🔄 SOLICITAÇÃO: Cliente trocou a forma de pagamento de "${trocaFormaPagamento.formaAntiga}" para "${trocaFormaPagamento.novaForma}". ⚠️ ATENÇÃO: PAGAMENTO PENDENTE A COBRAR (R$ ${ord.total.toFixed(2).replace('.', ',')})!`;
            nextMensagensChat = [
              ...nextMensagensChat,
              {
                id: msgId,
                remetente: 'cliente',
                nomeRemetente: ord.cliente || 'Cliente',
                texto: textoTroca,
                dataHora: nowTime,
                lida: false,
              },
            ];
            nextChatMessages = [
              ...nextChatMessages,
              {
                id: msgId,
                sender: 'cliente',
                text: textoTroca,
                timestamp: nowTime,
                read: false,
              },
            ];
          }

          const updated: Order = {
            ...ord,
            metodoPagamento,
            formaPagamentoDetalhe: formaPagamentoDetalhe !== undefined ? formaPagamentoDetalhe : ord.formaPagamentoDetalhe,
            trocoPara: trocoPara !== undefined ? trocoPara : ord.trocoPara,
            status: status !== undefined ? status : ord.status,
            pagamentoPendente: pagamentoPendente !== undefined ? pagamentoPendente : ord.pagamentoPendente,
            saiuParaEntrega: saiuParaEntrega !== undefined ? saiuParaEntrega : (status === 'Entregue' ? true : ord.saiuParaEntrega),
            trocaFormaPagamento: trocaFormaPagamento !== undefined ? trocaFormaPagamento : ord.trocaFormaPagamento,
            mensagensChat: nextMensagensChat,
            chatMessages: nextChatMessages,
            dataAtualizacao: nowTime,
            updatedAtMs: nextMs,
          };
          persistOrderImmediately(updated, false);
          return updated;
        }
        return ord;
      })
    );
  };

  const dismissTrocaFormaPagamento = (orderId: string) => {
    const nowMs = Date.now();
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId && ord.trocaFormaPagamento) {
          const nextMs = Math.max(nowMs, (Number(ord.updatedAtMs) || 0) + 1);
          const updated: Order = {
            ...ord,
            trocaFormaPagamento: {
              ...ord.trocaFormaPagamento,
              visualizado: true,
            },
            updatedAtMs: nextMs,
          };
          persistOrderImmediately(updated, false);
          return updated;
        }
        return ord;
      })
    );
  };

  const updateOrderAddress = (
    orderId: string,
    enderecoEntrega: NonNullable<Order['enderecoEntrega']>
  ) => {
    const nowMs = Date.now();
    const nowTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          const updated: Order = {
            ...ord,
            enderecoEntrega: {
              ...ord.enderecoEntrega,
              ...enderecoEntrega,
            },
            dataAtualizacao: nowTime,
            updatedAtMs: nowMs,
          };
          persistOrderImmediately(updated, false);
          return updated;
        }
        return ord;
      })
    );
  };

  const deleteOrder = (orderId: string) => {
    setOrders((prev) => prev.filter((o) => o.id !== orderId));
    purgeBrowserOrderStorage();
    fetch(`/api/orders/${encodeURIComponent(orderId)}`, { method: 'DELETE' }).catch(() => {});
  };

  const syncOrderDirectly = useCallback((orderToSync: Order) => {
    if (!orderToSync || !orderToSync.id) return;
    setOrders((prev) => {
      const exists = prev.some((o) => o.id === orderToSync.id);
      if (exists) {
        return prev.map((o) => (o.id === orderToSync.id ? { ...o, ...orderToSync } : o));
      }
      return [orderToSync, ...prev];
    });
  }, []);

  // Chat & Cancelamento de Pedido
  const sendOrderChatMessage = (
    orderId: string,
    texto: string,
    remetente: 'cliente' | 'operador',
    nomeRemetente?: string
  ) => {
    if (!texto.trim()) return;
    isLocalDirtyRef.current = true;
    const nowStr = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const msgId = 'msg-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4);
    const novaMensagem = {
      id: msgId,
      remetente,
      nomeRemetente: nomeRemetente || (remetente === 'cliente' ? 'Cliente' : 'Atendente'),
      texto: texto.trim(),
      dataHora: nowStr,
      lida: remetente === 'operador', // se o operador enviou, já é considerada lida pelo operador
    };
    const chatMsgFormat = {
      id: msgId,
      sender: remetente as 'cliente' | 'operador',
      text: texto.trim(),
      timestamp: nowStr,
      read: remetente === 'operador',
    };

    const nowMs = Date.now();
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          const updated: Order = {
            ...ord,
            mensagensChat: [...(ord.mensagensChat || []), novaMensagem],
            chatMessages: [...(ord.chatMessages || []), chatMsgFormat],
            dataAtualizacao: nowStr,
            updatedAtMs: nowMs,
          };
          persistOrderImmediately(updated);
          return updated;
        }
        return ord;
      })
    );
  };

  const requestOrderCancellation = (orderId: string, motivo: string, forceDirect?: boolean) => {
    if (!motivo.trim()) return;
    isLocalDirtyRef.current = true;
    const nowMs = Date.now();
    const nowStr = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          // Elegível para cancelamento direto se:
          // 1) forceDirect for true
          // 2) OU o pedido ainda está agendado / não aceito pelo operador na cozinha,
          //    status não está em produção (Preparando, Pronto, Entregue, Cancelado)
          //    e o pagamento online não foi confirmado (sem aprovação de pagamento online)
          const isNotAcceptedByOperator =
            ord.status !== 'Preparando' &&
            ord.status !== 'Pronto' &&
            ord.status !== 'Saiu para Entrega' &&
            ord.status !== 'Entregue' &&
            ord.status !== 'Cancelado';

          const isOnlinePaymentApproved =
            Boolean(ord.formaPagamentoDetalhe?.toLowerCase().includes('aprovado')) ||
            Boolean((ord as any).pagamentoOnlineConfirmado);

          const isOnlinePaymentUnconfirmed = !isOnlinePaymentApproved;

          const isScheduled = Boolean(ord.isAgendado || ord.agendadoPara);
          const isPendingInitial = ord.status === 'Aguardando Pagamento' || ord.pagamentoPendente === true;

          const canCancelDirectly =
            forceDirect === true ||
            (forceDirect !== false && (isScheduled || isPendingInitial) && isNotAcceptedByOperator && isOnlinePaymentUnconfirmed);

          if (canCancelDirectly) {
            const cleanFormaPagamento = ord.formaPagamentoDetalhe
              ? ord.formaPagamentoDetalhe.replace(/\(?\s*Aguardando Pagamento\s*\)?/gi, '').replace(/⏳/g, '').trim() || ord.metodoPagamento
              : ord.metodoPagamento;

            const msgId = 'msg-' + nowMs;
            const msgDirect = {
              id: msgId,
              remetente: 'cliente' as const,
              nomeRemetente: 'Cliente (Cancelamento Direto)',
              texto: `❌ PEDIDO CANCELADO PELO CLIENTE:\nMotivo: "${motivo.trim()}"\n(Cancelamento direto pelo cliente: pedido não aceito pelo operador e pagamento online não confirmado)`,
              dataHora: nowStr,
              lida: true,
            };
            const chatMsgFormat = {
              id: msgId,
              sender: 'cliente' as const,
              text: `❌ PEDIDO CANCELADO PELO CLIENTE:\nMotivo: "${motivo.trim()}"\n(Cancelamento direto pelo cliente: pedido não aceito pelo operador e pagamento online não confirmado)`,
              timestamp: nowStr,
              read: true,
            };

            const updated: Order = {
              ...ord,
              status: 'Cancelado' as OrderStatus,
              pagamentoPendente: false,
              formaPagamentoDetalhe: cleanFormaPagamento,
              motivoCancelamento: motivo.trim(),
              solicitacaoCancelamento: {
                motivo: motivo.trim(),
                dataHora: nowStr,
                status: 'aceito' as const,
              },
              cancellationRequest: {
                motivo: motivo.trim(),
                data: nowStr,
                status: 'aprovado' as const,
              },
              mensagensChat: [...(ord.mensagensChat || []), msgDirect],
              chatMessages: [...(ord.chatMessages || []), chatMsgFormat],
              dataAtualizacao: nowStr,
              updatedAtMs: nowMs,
            };
            persistOrderImmediately(updated);
            return updated;
          }

          const msgId = 'msg-' + nowMs;
          const msgCancelamento = {
            id: msgId,
            remetente: 'cliente' as const,
            nomeRemetente: 'Cliente (Solicitação de Cancelamento)',
            texto: `⚠️ SOLICITAÇÃO DE CANCELAMENTO:\nMotivo: "${motivo.trim()}"`,
            dataHora: nowStr,
            lida: false,
          };
          const chatMsgFormat = {
            id: msgId,
            sender: 'cliente' as const,
            text: `⚠️ SOLICITAÇÃO DE CANCELAMENTO:\nMotivo: "${motivo.trim()}"`,
            timestamp: nowStr,
            read: false,
          };

          const updated: Order = {
            ...ord,
            motivoCancelamento: motivo.trim(),
            solicitacaoCancelamento: {
              motivo: motivo.trim(),
              dataHora: nowStr,
              status: 'pendente',
            },
            cancellationRequest: {
              motivo: motivo.trim(),
              data: nowStr,
              status: 'pendente',
            },
            mensagensChat: [...(ord.mensagensChat || []), msgCancelamento],
            chatMessages: [...(ord.chatMessages || []), chatMsgFormat],
            dataAtualizacao: nowStr,
            updatedAtMs: nowMs,
          };
          persistOrderImmediately(updated);
          return updated;
        }
        return ord;
      })
    );
  };

  const cancelOrderByCustomerDirectly = (orderId: string, motivo: string) => {
    requestOrderCancellation(orderId, motivo, true);
  };

  const respondOrderCancellation = (
    orderId: string,
    resposta: 'aceito' | 'recusado' | boolean,
    motivoCustom?: string
  ) => {
    isLocalDirtyRef.current = true;
    const nowMs = Date.now();
    const nowStr = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const isApproved = resposta === true || resposta === 'aceito';
    const statusResp: 'aceito' | 'recusado' = isApproved ? 'aceito' : 'recusado';
    const statusAlias: 'aprovado' | 'recusado' = isApproved ? 'aprovado' : 'recusado';

    const textoMsg = motivoCustom
      ? motivoCustom
      : isApproved
      ? '✅ Sua solicitação de cancelamento foi APROVADA pela loja. O pedido foi cancelado.'
      : '❌ Sua solicitação de cancelamento não pôde ser aceita, pois o pedido já está em andamento avançado.';

    const msgId = 'msg-' + nowMs;
    const msgResposta = {
      id: msgId,
      remetente: 'operador' as const,
      nomeRemetente: 'Atendente PDV',
      texto: textoMsg,
      dataHora: nowStr,
      lida: true,
    };
    const chatMsgFormat = {
      id: msgId,
      sender: 'operador' as const,
      text: textoMsg,
      timestamp: nowStr,
      read: true,
    };

    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          const updatedPt = (ord.mensagensChat || []).map((m) =>
            m.remetente === 'cliente' ? { ...m, lida: true } : m
          );
          const updatedEn = (ord.chatMessages || []).map((m) =>
            m.sender === 'cliente' ? { ...m, read: true } : m
          );

          const cleanFormaPagamento = isApproved && ord.formaPagamentoDetalhe
            ? ord.formaPagamentoDetalhe.replace(/\(?\s*Aguardando Pagamento\s*\)?/gi, '').replace(/⏳/g, '').trim() || ord.metodoPagamento
            : ord.formaPagamentoDetalhe;

          const updated: Order = {
            ...ord,
            status: isApproved ? 'Cancelado' : ord.status,
            pagamentoPendente: isApproved ? false : ord.pagamentoPendente,
            formaPagamentoDetalhe: cleanFormaPagamento,
            solicitacaoCancelamento: ord.solicitacaoCancelamento
              ? { ...ord.solicitacaoCancelamento, status: statusResp }
              : { motivo: 'Cancelamento via PDV', dataHora: nowStr, status: statusResp },
            cancellationRequest: ord.cancellationRequest
              ? { ...ord.cancellationRequest, status: statusAlias }
              : { motivo: 'Cancelamento via PDV', data: nowStr, status: statusAlias },
            mensagensChat: [...updatedPt, msgResposta],
            chatMessages: [...updatedEn, chatMsgFormat],
            dataAtualizacao: nowStr,
            updatedAtMs: nowMs,
          };
          persistOrderImmediately(updated);
          return updated;
        }
        return ord;
      })
    );
  };

  const markOrderChatMessagesAsRead = useCallback((orderId: string) => {
    const nowMs = Date.now();
    setOrders((prev) => {
      let didModify = false;
      const next = prev.map((ord) => {
        if (ord.id === orderId) {
          const hasUnreadPt = (ord.mensagensChat || []).some((m) => m.remetente === 'cliente' && !m.lida);
          const hasUnreadEn = (ord.chatMessages || []).some((m) => m.sender === 'cliente' && !m.read);
          if (!hasUnreadPt && !hasUnreadEn) return ord;

          didModify = true;
          const nextMs = Math.max(nowMs, (Number(ord.updatedAtMs) || 0) + 1);
          const updatedPt = ord.mensagensChat?.map((m) =>
            m.remetente === 'cliente' ? { ...m, lida: true } : m
          );
          const updatedEn = ord.chatMessages?.map((m) =>
            m.sender === 'cliente' ? { ...m, read: true } : m
          );
          const updated: Order = {
            ...ord,
            mensagensChat: updatedPt || ord.mensagensChat,
            chatMessages: updatedEn || ord.chatMessages,
            updatedAtMs: nextMs,
          };
          persistOrderImmediately(updated);
          return updated;
        }
        return ord;
      });
      if (didModify) {
        isLocalDirtyRef.current = true;
      }
      return didModify ? next : prev;
    });
  }, [persistOrderImmediately]);

  const markAllOrdersChatMessagesAsRead = () => {
    isLocalDirtyRef.current = true;
    setOrders((prev) =>
      prev.map((ord) => {
        const hasUnreadPt = ord.mensagensChat?.some((m) => m.remetente === 'cliente' && !m.lida);
        const hasUnreadEn = ord.chatMessages?.some((m) => m.sender === 'cliente' && !m.read);
        if (!hasUnreadPt && !hasUnreadEn) return ord;
        return {
          ...ord,
          mensagensChat: ord.mensagensChat?.map((m) =>
            m.remetente === 'cliente' ? { ...m, lida: true } : m
          ),
          chatMessages: ord.chatMessages?.map((m) =>
            m.sender === 'cliente' ? { ...m, read: true } : m
          ),
        };
      })
    );
  };

  // User Authentication & Permissions Logic
  const login = (usernameInput: string, passwordInput: string): { success: boolean; message?: string } => {
    const cleanUser = usernameInput.trim().toLowerCase();
    const cleanPass = passwordInput.trim();

    if (!cleanUser || !cleanPass) {
      return { success: false, message: 'Informe o usuário e a senha.' };
    }

    const foundUser = users.find(
      (u) => u.username.trim().toLowerCase() === cleanUser && u.password === cleanPass
    );

    if (!foundUser) {
      return { success: false, message: 'Usuário ou senha incorretos.' };
    }

    if (!foundUser.ativo) {
      return { success: false, message: 'Esta conta de usuário está desativada. Contate o Administrador.' };
    }

    const nowFormatted = new Date().toLocaleDateString('pt-BR') + ' às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const updatedUser: AppUser = {
      ...foundUser,
      ultimoAcesso: nowFormatted,
    };

    setUsers((prev) => prev.map((u) => (u.id === foundUser.id ? updatedUser : u)));
    setCurrentUser(updatedUser);
    return { success: true };
  };

  const logout = () => {
    setCurrentUser(null);
    try {
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
    } catch (e) {
      console.warn('Erro ao limpar sessão:', e);
    }
  };

  const addUser = (userData: Omit<AppUser, 'id' | 'criadoEm'>) => {
    isLocalDirtyRef.current = true;
    const newUser: AppUser = {
      ...userData,
      id: `usr-${Date.now()}`,
      username: userData.username.trim().toLowerCase(),
      criadoEm: new Date().toLocaleDateString('pt-BR') + ' ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    };
    setUsers((prev) => [...prev, newUser]);
  };

  const updateUser = (id: string, updatedFields: Partial<AppUser>) => {
    isLocalDirtyRef.current = true;
    setUsers((prev) =>
      prev.map((u) => {
        if (u.id === id) {
          const updated = { ...u, ...updatedFields };
          if (updatedFields.username) {
            updated.username = updatedFields.username.trim().toLowerCase();
          }
          if (currentUser && currentUser.id === id) {
            setCurrentUser(updated);
          }
          return updated;
        }
        return u;
      })
    );
  };

  const deleteUser = (id: string): boolean => {
    const targetUser = users.find((u) => u.id === id);
    if (!targetUser) return false;

    // Prevent deleting the main admin or if it's the last admin
    if (targetUser.username === 'admin' || (targetUser.role === 'admin' && users.filter((u) => u.role === 'admin').length <= 1)) {
      return false;
    }

    isLocalDirtyRef.current = true;
    setUsers((prev) => prev.filter((u) => u.id !== id));
    if (currentUser && currentUser.id === id) {
      logout();
    }
    return true;
  };

  const hasPermission = (permission: SystemPermission): boolean => {
    if (!currentUser) return false;
    if (permission === 'multitenant') {
      return activeTenantSlug === 'default' && currentUser.role === 'admin';
    }
    if (currentUser.role === 'admin') return true;
    return currentUser.permissoes.includes(permission);
  };

  // Settings Actions
  const updateSettings = (newSettings: Partial<StoreSettings>) => {
    isLocalDirtyRef.current = true;
    setSettings((prev) => {
      const updated = { ...prev, ...newSettings };

      // Remove legacy filiais from updated settings if present
      delete (updated as any).filiais;
      delete (updated as any).filialAtivaId;

      try {
        localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch (e) {}

      // Broadcast immediately to other open tabs on this machine
      try {
        syncChannelRef.current?.postMessage({
          type: 'STORE_SYNC',
          state: { settings: updated },
        });
      } catch (e) {}

      // Immediately push settings update to backend server
      const payloadSettings: any = { ...newSettings };
      if (Array.isArray(newSettings.deliveryDrivers) && newSettings.deliveryDrivers.length === 0) {
        payloadSettings._allowClearDrivers = true;
      }
      fetch('/api/store/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: payloadSettings }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (d?.updatedAt) {
            lastSyncTimestampRef.current = d.updatedAt;
          }
          isLocalDirtyRef.current = false;
        })
        .catch((e) => console.warn('Erro ao salvar configurações no servidor:', e));

      return updated;
    });
  };

  const resetTicketCounter = () => {
    updateSettings({ contadorSenha: 1 });
  };

  const pauseShift = async (
    duration: ShiftPauseDurationType,
    motivo: string = '',
    operatorName: string = ''
  ) => {
    isLocalDirtyRef.current = true;
    const now = new Date();
    const endTime = calculatePauseEndTime(duration, now);
    const activePause: ShiftActivePause = {
      ativo: true,
      tipoDuracao: duration,
      iniciadoEm: now.toISOString(),
      terminaEm: endTime ? endTime.toISOString() : null,
      motivo: motivo || undefined,
      pausadoPor: operatorName || currentUser?.nome || currentUser?.username || 'Operador',
    };

    updateSettings({
      turno: {
        ...(settings.turno || {
          ativo: true,
          horarioInicio: '18:30',
          horarioFim: '00:30',
          diasSemana: {
            domingo: true,
            segunda: true,
            terca: true,
            quarta: true,
            quinta: true,
            sexta: true,
            sabado: true,
          },
        }),
        pausaAtual: activePause,
      },
    });

    const labelDuracao = formatPauseDurationLabel(duration);
    await notifyManagersOnEvent(
      'pausaTurno',
      {
        titulo: `Turno Pausado (${labelDuracao})`,
        descricao: motivo
          ? `O turno foi pausado no PDV por ${labelDuracao}. Motivo: "${motivo}".`
          : `O turno de atendimento foi pausado no PDV por ${labelDuracao}.`,
        operador: operatorName || currentUser?.nome || currentUser?.username || 'Operador',
        infoExtra: endTime
          ? `Término previsto: ${endTime.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
          : 'Pausa manual (permanece até despausar)',
      },
      users,
      settings.nomeLoja || 'FastOrder'
    );
  };

  const unpauseShift = async (operatorName: string = '') => {
    isLocalDirtyRef.current = true;
    updateSettings({
      turno: {
        ...(settings.turno || {
          ativo: true,
          horarioInicio: '18:30',
          horarioFim: '00:30',
          diasSemana: {
            domingo: true,
            segunda: true,
            terca: true,
            quarta: true,
            quinta: true,
            sexta: true,
            sabado: true,
          },
        }),
        pausaAtual: null,
      },
    });

    await notifyManagersOnEvent(
      'pausaTurno',
      {
        titulo: 'Turno Despausado (Atendimento Reaberto)',
        descricao: 'O turno de trabalho foi despausado no PDV e o recebimento de pedidos está reaberto normalmente.',
        operador: operatorName || currentUser?.nome || currentUser?.username || 'Operador',
      },
      users,
      settings.nomeLoja || 'FastOrder'
    );
  };

  // Database Management Actions
  const clearOrders = () => {
    setOrders([]);
    purgeBrowserOrderStorage();
    fetch('/api/store/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'orders' }),
    }).catch(() => {});
  };

  const clearAllProducts = () => {
    setProducts([]);
    try {
      localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify([]));
    } catch (e) {}
    fetch('/api/store/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'clear_products' }),
    }).catch(() => {});
  };

  const clearDatabaseKeepMenu = () => {
    setOrders([]);
    setSettings((prev) => {
      const updated = { ...prev, contadorSenha: 1 };
      try {
        localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });
    purgeBrowserOrderStorage();
    fetch('/api/store/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'keep_menu' }),
    }).catch(() => {});
  };

  const resetEntireDatabase = () => {
    setCategories(INITIAL_CATEGORIES);
    setIngredients(INITIAL_INGREDIENTS);
    setComplementGroups(INITIAL_COMPLEMENT_GROUPS);
    setProducts(INITIAL_PRODUCTS);
    setOrders([]);
    setSettings({ ...INITIAL_SETTINGS, contadorSenha: 1 });
    setUsers(INITIAL_USERS);
    purgeBrowserOrderStorage();
    try {
      localStorage.removeItem(STORAGE_KEYS.CATEGORIES);
      localStorage.removeItem(STORAGE_KEYS.INGREDIENTS);
      localStorage.removeItem(STORAGE_KEYS.COMPLEMENT_GROUPS);
      localStorage.removeItem(STORAGE_KEYS.PRODUCTS);
      localStorage.removeItem(STORAGE_KEYS.SETTINGS);
      localStorage.removeItem(STORAGE_KEYS.USERS);
      localStorage.removeItem(STORAGE_KEYS.SERVER_HYDRATED);
      localStorage.removeItem('orders_operational_view');
      localStorage.removeItem('orders_collapsed_columns');
      localStorage.removeItem('orders_expanded_cards');
    } catch (e) {
      console.warn('Erro ao resetar localStorage:', e);
    }
    fetch('/api/store/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'entire' }),
    }).catch(() => {});
  };

  const exportDatabaseBackup = () => {
    const backupData = {
      version: '1.1',
      exportedAt: new Date().toISOString(),
      categories,
      ingredients,
      complementGroups,
      products,
      orders,
      settings,
      users,
    };
    return JSON.stringify(backupData, null, 2);
  };

  const importDatabaseBackup = (jsonString: string): boolean => {
    try {
      const data = JSON.parse(jsonString);
      if (data.categories && Array.isArray(data.categories)) setCategories(data.categories);
      if (data.ingredients && Array.isArray(data.ingredients)) setIngredients(data.ingredients);
      if (data.complementGroups && Array.isArray(data.complementGroups)) setComplementGroups(data.complementGroups);
      if (data.products && Array.isArray(data.products)) setProducts(data.products);
      if (data.orders && Array.isArray(data.orders)) setOrders(data.orders);
      if (data.settings && typeof data.settings === 'object') setSettings((prev) => ({ ...prev, ...data.settings }));
      if (data.users && Array.isArray(data.users)) setUsers(data.users);

      // Save imported backup to server
      saveToServer({
        categories: data.categories || categories,
        ingredients: data.ingredients || ingredients,
        complementGroups: data.complementGroups || complementGroups,
        products: data.products || products,
        orders: data.orders || orders,
        settings: data.settings ? { ...settings, ...data.settings } : settings,
        users: data.users || users,
        _isBackupImport: true,
      } as any);

      return true;
    } catch (err) {
      console.error('Erro ao importar backup:', err);
      return false;
    }
  };

  // ==========================================
  // IFOOD MARKETPLACE INTEGRATION ACTIONS
  // ==========================================
  const syncIfoodOrders = useCallback(async () => {
    try {
      const res = await fetch('/api/ifood/sync', { method: 'POST' });
      const data = await res.json();
      if (data && data.success) {
        await fetchServerState();
      }
      return data;
    } catch (err: any) {
      return { success: false, message: err?.message || 'Erro ao sincronizar com iFood' };
    }
  }, [fetchServerState]);

  const testIfoodConnection = useCallback(async (customSettings?: any) => {
    try {
      const res = await fetch('/api/ifood/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(customSettings || settings.ifood || {}),
      });
      const data = await res.json();
      if (data && data.success) {
        await fetchServerState();
      }
      return data;
    } catch (err: any) {
      return { success: false, message: err?.message || 'Erro ao testar conexão com iFood' };
    }
  }, [fetchServerState, settings.ifood]);

  const simulateIfoodOrder = useCallback(async () => {
    try {
      const res = await fetch('/api/ifood/simulate-order', { method: 'POST' });
      const data = await res.json();
      if (data && data.success) {
        await fetchServerState();
      }
      return data;
    } catch (err: any) {
      return { success: false, message: err?.message || 'Erro ao simular pedido iFood' };
    }
  }, [fetchServerState]);

  const confirmIfoodOrderAction = useCallback(async (orderId: string) => {
    try {
      const res = await fetch(`/api/ifood/orders/${orderId}/confirm`, { method: 'POST' });
      const data = await res.json();
      if (data && data.success) {
        await fetchServerState();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [fetchServerState]);

  const dispatchIfoodOrderAction = useCallback(async (orderId: string) => {
    try {
      const res = await fetch(`/api/ifood/orders/${orderId}/dispatch`, { method: 'POST' });
      const data = await res.json();
      if (data && data.success) {
        await fetchServerState();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [fetchServerState]);

  const cancelIfoodOrderAction = useCallback(async (orderId: string, reason?: string) => {
    try {
      const res = await fetch(`/api/ifood/orders/${orderId}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json();
      if (data && data.success) {
        await fetchServerState();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [fetchServerState]);

  return (
    <StoreContext.Provider
      value={{
        categories,
        addCategory,
        updateCategory,
        deleteCategory,
        reorderCategories,
        ingredients,
        addIngredient,
        updateIngredient,
        deleteIngredient,
        reorderIngredients,
        complementGroups,
        addComplementGroup,
        updateComplementGroup,
        deleteComplementGroup,
        reorderComplementGroups,
        saveComplementGroupWithItems,
        products,
        addProduct,
        updateProduct,
        deleteProduct,
        reorderProducts,
        orders,
        createOrder,
        updateOrderStatus,
        sendOrderToPanel,
        confirmPayment,
        allowPrepPayOnDelivery,
        markOutForDelivery,
        updateOrderPaymentMethod,
        dismissTrocaFormaPagamento,
        updateOrderAddress,
        assignOrderDriver,
        updateOrderRouteOrder,
        confirmOrderDelivery,
        markDriverDeliveriesPaid,
        updateDriverLocation,
        abrirComplementoEntrega,
        deleteOrder,
        syncOrderDirectly,
        syncIfoodOrders,
        testIfoodConnection,
        simulateIfoodOrder,
        confirmIfoodOrderAction,
        dispatchIfoodOrderAction,
        cancelIfoodOrderAction,
        users,
        currentUser,
        login,
        logout,
        addUser,
        updateUser,
        deleteUser,
        hasPermission,
        settings,
        updateSettings,
        resetTicketCounter,
        pauseShift,
        unpauseShift,
        addPauseGroup,
        updatePauseGroup,
        deletePauseGroup,
        togglePauseGroup,
        batchUpdateItemsStatus,
        clearOrders,
        clearAllProducts,
        clearDatabaseKeepMenu,
        resetEntireDatabase,
        exportDatabaseBackup,
        importDatabaseBackup,
        activeTab,
        setActiveTab,
        soundEnabled,
        setSoundEnabled,
        playCallSound,
        playPixAlertSound,
        playChime: playCallSound,
        sendOrderChatMessage,
        requestOrderCancellation,
        cancelOrderByCustomerDirectly,
        respondOrderCancellation,
        markOrderChatMessagesAsRead,
        markAllOrdersChatMessagesAsRead,
        activeTenantSlug,
        isSuperAdmin,
        tenantBlocked,
        tenantInfo,
        switchTenant,
        initialStateLoaded,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
};
