import React, { createContext, useContext, useState, useEffect } from 'react';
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
} from '../types';
import {
  INITIAL_CATEGORIES,
  INITIAL_INGREDIENTS,
  INITIAL_COMPLEMENT_GROUPS,
  INITIAL_PRODUCTS,
  INITIAL_ORDERS,
  INITIAL_SETTINGS,
} from '../data/initialData';

interface StoreContextType {
  categories: Category[];
  addCategory: (category: Omit<Category, 'id'>) => void;
  updateCategory: (category: Category) => void;
  deleteCategory: (id: string) => void;

  ingredients: Ingredient[];
  addIngredient: (ingredient: Omit<Ingredient, 'id'>) => void;
  updateIngredient: (ingredient: Ingredient) => void;
  deleteIngredient: (id: string) => void;

  complementGroups: ComplementGroup[];
  addComplementGroup: (group: Omit<ComplementGroup, 'id'>) => void;
  updateComplementGroup: (group: ComplementGroup) => void;
  deleteComplementGroup: (id: string) => void;

  products: Product[];
  addProduct: (product: Omit<Product, 'id'>) => void;
  updateProduct: (product: Product) => void;
  deleteProduct: (id: string) => void;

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
  confirmPayment: (orderId: string, formaPagamentoDetalhe: string) => void;
  allowPrepPayOnDelivery: (orderId: string) => void;
  markOutForDelivery: (orderId: string) => void;
  updateOrderPaymentMethod: (
    orderId: string,
    metodoPagamento: PaymentMethod,
    formaPagamentoDetalhe?: string,
    trocoPara?: string,
    status?: OrderStatus,
    pagamentoPendente?: boolean,
    saiuParaEntrega?: boolean
  ) => void;
  deleteOrder: (orderId: string) => void;

  settings: StoreSettings;
  updateSettings: (newSettings: Partial<StoreSettings>) => void;
  resetTicketCounter: () => void;

  clearOrders: () => void;
  clearDatabaseKeepMenu: () => void;
  resetEntireDatabase: () => void;
  exportDatabaseBackup: () => string;
  importDatabaseBackup: (jsonString: string) => boolean;

  activeTab: string;
  setActiveTab: (tab: string) => void;

  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;

  playCallSound: () => void;
  playChime: () => void;
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

const STORAGE_KEYS = {
  CATEGORIES: 'fastorder_categories_v1',
  INGREDIENTS: 'fastorder_ingredients_v1',
  COMPLEMENT_GROUPS: 'fastorder_complement_groups_v1',
  PRODUCTS: 'fastorder_products_v1',
  ORDERS: 'fastorder_orders_v1',
  SETTINGS: 'fastorder_settings_v1',
};

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [categories, setCategories] = useState<Category[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.CATEGORIES);
    return saved ? JSON.parse(saved) : INITIAL_CATEGORIES;
  });

  const [ingredients, setIngredients] = useState<Ingredient[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.INGREDIENTS);
    return saved ? JSON.parse(saved) : INITIAL_INGREDIENTS;
  });

  const [complementGroups, setComplementGroups] = useState<ComplementGroup[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.COMPLEMENT_GROUPS);
    return saved ? JSON.parse(saved) : INITIAL_COMPLEMENT_GROUPS;
  });

  const [products, setProducts] = useState<Product[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.PRODUCTS);
    return saved ? JSON.parse(saved) : INITIAL_PRODUCTS;
  });

  const [orders, setOrders] = useState<Order[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.ORDERS);
    return saved ? JSON.parse(saved) : INITIAL_ORDERS;
  });

  const [settings, setSettings] = useState<StoreSettings>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    return saved ? { ...INITIAL_SETTINGS, ...JSON.parse(saved) } : INITIAL_SETTINGS;
  });

  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Persist to localStorage safely
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(categories));
    } catch (e) {
      console.warn('Erro ao salvar categorias no localStorage:', e);
    }
  }, [categories]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.INGREDIENTS, JSON.stringify(ingredients));
    } catch (e) {
      console.warn('Erro ao salvar ingredientes no localStorage:', e);
    }
  }, [ingredients]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.COMPLEMENT_GROUPS, JSON.stringify(complementGroups));
    } catch (e) {
      console.warn('Erro ao salvar grupos de complementos no localStorage:', e);
    }
  }, [complementGroups]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
    } catch (e) {
      console.warn('Erro ao salvar produtos no localStorage:', e);
    }
  }, [products]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));
    } catch (e) {
      console.warn('Erro ao salvar pedidos no localStorage:', e);
    }
  }, [orders]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    } catch (e) {
      console.warn('Erro ao salvar configurações no localStorage:', e);
    }
  }, [settings]);

  // Sync state across browser tabs
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.ORDERS && e.newValue) {
        setOrders(JSON.parse(e.newValue));
      } else if (e.key === STORAGE_KEYS.SETTINGS && e.newValue) {
        setSettings(JSON.parse(e.newValue));
      } else if (e.key === STORAGE_KEYS.PRODUCTS && e.newValue) {
        setProducts(JSON.parse(e.newValue));
      } else if (e.key === STORAGE_KEYS.CATEGORIES && e.newValue) {
        setCategories(JSON.parse(e.newValue));
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  // Audio synthesizer chime sound for TV calling panel
  const playCallSound = () => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      
      // Play a pleasant two-tone ding-dong chime
      const now = ctx.currentTime;
      
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, now); // D5
      gain1.gain.setValueAtTime(0.3, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.8);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(880, now + 0.25); // A5
      gain2.gain.setValueAtTime(0.4, now + 0.25);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.25);
      osc2.stop(now + 1.2);
    } catch {
      // Audio context might be restricted before user gesture
    }
  };

  // Category Actions
  const addCategory = (categoryData: Omit<Category, 'id'>) => {
    const newCat: Category = {
      ...categoryData,
      id: 'cat-' + Date.now(),
    };
    setCategories((prev) => [...prev, newCat]);
  };

  const updateCategory = (updated: Category) => {
    setCategories((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const deleteCategory = (id: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== id));
  };

  // Ingredient Actions
  const addIngredient = (data: Omit<Ingredient, 'id'>) => {
    const newIng: Ingredient = {
      ...data,
      id: 'ing-' + Date.now(),
    };
    setIngredients((prev) => [...prev, newIng]);
  };

  const updateIngredient = (updated: Ingredient) => {
    setIngredients((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
  };

  const deleteIngredient = (id: string) => {
    setIngredients((prev) => prev.filter((i) => i.id !== id));
  };

  // Complement Group Actions
  const addComplementGroup = (data: Omit<ComplementGroup, 'id'>) => {
    const newGrp: ComplementGroup = {
      ...data,
      id: 'grp-' + Date.now(),
    };
    setComplementGroups((prev) => [...prev, newGrp]);
  };

  const updateComplementGroup = (updated: ComplementGroup) => {
    setComplementGroups((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
  };

  const deleteComplementGroup = (id: string) => {
    setComplementGroups((prev) => prev.filter((g) => g.id !== id));
  };

  // Product Actions
  const addProduct = (data: Omit<Product, 'id'>) => {
    const newProd: Product = {
      ...data,
      id: 'prod-' + Date.now(),
    };
    setProducts((prev) => [...prev, newProd]);
  };

  const updateProduct = (updated: Product) => {
    setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const deleteProduct = (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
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
    const formattedDate = `${String(now.getDate()).padStart(2, '0')}/${String(
      now.getMonth() + 1
    ).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    const nextCounter = settings.contadorSenha;
    const ticketSenha = `#${String(nextCounter).padStart(3, '0')}`;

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

    const newOrder: Order = {
      id: 'ord-' + Date.now(),
      senha: ticketSenha,
      cliente: cliente.trim() || 'Cliente',
      whatsapp: whatsapp || '',
      itens,
      total,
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
    };

    setOrders((prev) => [newOrder, ...prev]);

    // Increment store ticket counter
    setSettings((prev) => ({
      ...prev,
      contadorSenha: prev.contadorSenha + 1,
    }));

    return newOrder;
  };

  const updateOrderStatus = (orderId: string, status: OrderStatus, extraProps?: Partial<Order>) => {
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          return {
            ...ord,
            ...extraProps,
            status,
            dataAtualizacao: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
          };
        }
        return ord;
      })
    );
  };

  const sendOrderToPanel = (orderId: string) => {
    playCallSound();
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          return {
            ...ord,
            noPainel: true,
            dataAtualizacao: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
          };
        }
        return ord;
      })
    );
  };

  const confirmPayment = (orderId: string, formaPagamentoDetalhe: string) => {
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          return {
            ...ord,
            status: ord.status === 'Aguardando Pagamento' ? 'Pago' : ord.status,
            pagamentoPendente: false,
            formaPagamentoDetalhe,
            dataAtualizacao: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
          };
        }
        return ord;
      })
    );
  };

  const allowPrepPayOnDelivery = (orderId: string) => {
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          return {
            ...ord,
            status: 'Preparando',
            pagamentoPendente: true,
            formaPagamentoDetalhe: 'Pagar na Coleta',
            dataAtualizacao: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
          };
        }
        return ord;
      })
    );
  };

  const markOutForDelivery = (orderId: string) => {
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          return {
            ...ord,
            status: ord.status === 'Preparando' ? 'Pronto' : ord.status,
            saiuParaEntrega: true,
            dataAtualizacao: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
          };
        }
        return ord;
      })
    );
  };

  const updateOrderPaymentMethod = (
    orderId: string,
    metodoPagamento: PaymentMethod,
    formaPagamentoDetalhe?: string,
    trocoPara?: string,
    status?: OrderStatus,
    pagamentoPendente?: boolean,
    saiuParaEntrega?: boolean
  ) => {
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          return {
            ...ord,
            metodoPagamento,
            formaPagamentoDetalhe: formaPagamentoDetalhe !== undefined ? formaPagamentoDetalhe : ord.formaPagamentoDetalhe,
            trocoPara: trocoPara !== undefined ? trocoPara : ord.trocoPara,
            status: status !== undefined ? status : ord.status,
            pagamentoPendente: pagamentoPendente !== undefined ? pagamentoPendente : ord.pagamentoPendente,
            saiuParaEntrega: saiuParaEntrega !== undefined ? saiuParaEntrega : (status === 'Entregue' ? true : ord.saiuParaEntrega),
            dataAtualizacao: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
          };
        }
        return ord;
      })
    );
  };

  const deleteOrder = (orderId: string) => {
    setOrders((prev) => prev.filter((o) => o.id !== orderId));
  };

  // Settings Actions
  const updateSettings = (newSettings: Partial<StoreSettings>) => {
    setSettings((prev) => ({ ...prev, ...newSettings }));
  };

  const resetTicketCounter = () => {
    setSettings((prev) => ({ ...prev, contadorSenha: 1 }));
  };

  // Database Management Actions
  const clearOrders = () => {
    setOrders([]);
    try {
      localStorage.removeItem(STORAGE_KEYS.ORDERS);
    } catch (e) {
      console.warn('Erro ao limpar pedidos no localStorage:', e);
    }
  };

  const clearDatabaseKeepMenu = () => {
    setOrders([]);
    setSettings((prev) => ({ ...prev, contadorSenha: 1 }));
    try {
      localStorage.removeItem(STORAGE_KEYS.ORDERS);
    } catch (e) {
      console.warn('Erro ao limpar pedidos no localStorage:', e);
    }
  };

  const resetEntireDatabase = () => {
    setCategories(INITIAL_CATEGORIES);
    setIngredients(INITIAL_INGREDIENTS);
    setComplementGroups(INITIAL_COMPLEMENT_GROUPS);
    setProducts(INITIAL_PRODUCTS);
    setOrders([]);
    setSettings({ ...INITIAL_SETTINGS, contadorSenha: 1 });
    try {
      localStorage.removeItem(STORAGE_KEYS.CATEGORIES);
      localStorage.removeItem(STORAGE_KEYS.INGREDIENTS);
      localStorage.removeItem(STORAGE_KEYS.COMPLEMENT_GROUPS);
      localStorage.removeItem(STORAGE_KEYS.PRODUCTS);
      localStorage.removeItem(STORAGE_KEYS.ORDERS);
      localStorage.removeItem(STORAGE_KEYS.SETTINGS);
      localStorage.removeItem('orders_operational_view');
      localStorage.removeItem('orders_collapsed_columns');
      localStorage.removeItem('orders_expanded_cards');
    } catch (e) {
      console.warn('Erro ao resetar localStorage:', e);
    }
  };

  const exportDatabaseBackup = () => {
    const backupData = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      categories,
      ingredients,
      complementGroups,
      products,
      orders,
      settings,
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
      return true;
    } catch (err) {
      console.error('Erro ao importar backup:', err);
      return false;
    }
  };

  return (
    <StoreContext.Provider
      value={{
        categories,
        addCategory,
        updateCategory,
        deleteCategory,
        ingredients,
        addIngredient,
        updateIngredient,
        deleteIngredient,
        complementGroups,
        addComplementGroup,
        updateComplementGroup,
        deleteComplementGroup,
        products,
        addProduct,
        updateProduct,
        deleteProduct,
        orders,
        createOrder,
        updateOrderStatus,
        sendOrderToPanel,
        confirmPayment,
        allowPrepPayOnDelivery,
        markOutForDelivery,
        updateOrderPaymentMethod,
        deleteOrder,
        settings,
        updateSettings,
        resetTicketCounter,
        clearOrders,
        clearDatabaseKeepMenu,
        resetEntireDatabase,
        exportDatabaseBackup,
        importDatabaseBackup,
        activeTab,
        setActiveTab,
        soundEnabled,
        setSoundEnabled,
        playCallSound,
        playChime: playCallSound,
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
