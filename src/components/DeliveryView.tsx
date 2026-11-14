import React, { useState, useMemo, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { Product, OrderItem, SelectedComplement, SelectedComboSubItem, PaymentMethod, Order, OrderStatus, DeliveryRadiusTier, ComplementGroup, Ingredient, Category } from '../types';
import { getAvailableProductsForCurrentShift, getAvailableScheduleSlots } from '../utils/shiftUtils';
import { calculateMeiaMeiaPrice, formatMeiaMeiaItemName, getEligibleHalfProducts } from '../utils/pizzaMeiaMeia';
import { parseAddressString, formatDeliveryAddress, extractValidCep, normalizeAddressForDistance, getDeliveryRadiusInfo, getGoogleMapsUrl, extractStoreCityAndState } from '../utils/addressUtils';
import { formatProductDisplayPrice, getProductChannelPrice, isProductActiveInChannel, getComboOriginalSumPrice } from '../utils/productPriceUtils';
import { formatOrderNumber, getOrderTimestamp, getOrderItemComplementsUnitPrice, getOrderItemTotal } from '../utils/orderUtils';
import { getTenantStorageKey } from '../utils/tenantClient';
import { ComboChoicesStepper } from './ComboChoicesStepper';
import {
  Bike,
  Store,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  X,
  QrCode,
  ArrowLeft,
  ArrowUp,
  Check,
  CheckCircle2,
  Search,
  MapPin,
  Navigation,
  Clock,
  Banknote,
  CreditCard,
  MessageSquare,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  FileText,
  Sparkles,
  Copy,
  Loader2,
  AlertCircle,
  Info,
  Phone,
  Truck,
  Home,
  Compass,
  XCircle,
  Building2,
  RefreshCw,
  AlertTriangle,
  RotateCcw,
  Layers,
  Star,
} from 'lucide-react';

interface DeliveryViewProps {
  onBackToAdmin?: () => void;
}

export const DeliveryView: React.FC<DeliveryViewProps> = ({ onBackToAdmin }) => {
  const {
    categories,
    products,
    complementGroups,
    ingredients,
    settings,
    createOrder,
    orders,
    confirmPayment,
    updateOrderPaymentMethod,
    cancelOrderByCustomerDirectly,
    sendOrderChatMessage,
    playCallSound,
    syncOrderDirectly,
  } = useStore();

  const ACTIVE_ORDER_STORAGE_KEY = useMemo(
    () => getTenantStorageKey('fastorder_delivery_active_order_v1'),
    []
  );
  const CART_STORAGE_KEY = useMemo(
    () => getTenantStorageKey('fastorder_delivery_cart_v1'),
    []
  );
  const CART_COMPLEMENTS_STORAGE_KEY = useMemo(
    () => getTenantStorageKey('fastorder_delivery_cart_complements_v1'),
    []
  );
  const CUSTOMER_DRAFT_STORAGE_KEY = useMemo(
    () => getTenantStorageKey('fastorder_delivery_customer_draft_v1'),
    []
  );

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [cart, setCart] = useState<OrderItem[]>(() => {
    try {
      const saved =
        localStorage.getItem(getTenantStorageKey('fastorder_delivery_cart_v1')) ||
        localStorage.getItem('fastorder_delivery_cart_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.warn('Erro ao restaurar carrinho do localStorage:', e);
    }
    return [];
  });

  // Persist cart in localStorage so customer never loses items on refresh or accidental navigation
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch (e) {
      console.warn('Erro ao salvar carrinho no localStorage:', e);
    }
  }, [cart, CART_STORAGE_KEY]);

  // Customization Modal State
  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(null);
  const [removedDefaultIngs, setRemovedDefaultIngs] = useState<string[]>([]);
  const [selectedComplements, setSelectedComplements] = useState<SelectedComplement[]>([]);
  const [comboSubItemsState, setComboSubItemsState] = useState<SelectedComboSubItem[]>([]);
  const [comboChoiceSelections, setComboChoiceSelections] = useState<Record<string, Record<string, number>>>({});
  const [itemNotes, setItemNotes] = useState('');
  const [itemQuantity, setItemQuantity] = useState(1);
  const [missingGroupIds, setMissingGroupIds] = useState<string[]>([]);

  // About Store Modal State
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [addressCopied, setAddressCopied] = useState(false);

  // Cart & Checkout Flow State
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<'cart' | 'details' | 'payment' | 'review' | 'success' | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Back-button guard & inline recovery states when customer is on the PIX QR Code screen
  const [showBackExitPrompt, setShowBackExitPrompt] = useState(false);
  const [showInlineChangePayment, setShowInlineChangePayment] = useState(false);
  const [inlineNewPayment, setInlineNewPayment] = useState<'Dinheiro' | 'Credito' | 'Debito' | 'PixTransferencia'>('Credito');
  const [inlineNewTroco, setInlineNewTroco] = useState('');
  const [duplicateOrderConfirmMode, setDuplicateOrderConfirmMode] = useState(false);

  // Load saved customer draft from localStorage
  const savedCustomerDraft = useMemo(() => {
    try {
      const raw =
        localStorage.getItem(CUSTOMER_DRAFT_STORAGE_KEY) ||
        localStorage.getItem('fastorder_delivery_customer_draft_v1');
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.warn('Erro ao carregar rascunho do cliente:', e);
    }
    return null;
  }, [CUSTOMER_DRAFT_STORAGE_KEY]);

  // Load saved active order session (so refreshing or pressing Back never loses the created order or PIX QR Code)
  const savedActiveOrderSession = useMemo(() => {
    try {
      const raw = localStorage.getItem(ACTIVE_ORDER_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.order || !parsed.order.id) return null;
      const savedAt = Number(parsed.savedAt || 0);
      // Valid for 12 hours
      if (savedAt && Date.now() - savedAt > 12 * 60 * 60 * 1000) {
        localStorage.removeItem(ACTIVE_ORDER_STORAGE_KEY);
        return null;
      }
      return parsed as {
        order: Order;
        paymentMethod: 'PIX' | 'PixTransferencia' | 'Dinheiro' | 'Credito' | 'Debito' | '';
        pixCopyPaste?: string;
        pixQrCodeBase64?: string;
        pixPaymentId?: string | null;
        savedAt: number;
      };
    } catch {
      return null;
    }
  }, [ACTIVE_ORDER_STORAGE_KEY]);

  // Customer & Delivery Address Details
  const [customerName, setCustomerName] = useState<string>(savedCustomerDraft?.customerName || '');
  const [customerWhatsapp, setCustomerWhatsapp] = useState<string>(savedCustomerDraft?.customerWhatsapp || '');
  const [fullAddress, setFullAddress] = useState<string>(savedCustomerDraft?.fullAddress || '');
  const [orderType, setOrderType] = useState<'delivery' | 'retirada'>(
    savedCustomerDraft?.orderType === 'retirada' && settings.deliveryModoRetiradaAtivo
      ? 'retirada'
      : 'delivery'
  );

  const [addressRua, setAddressRua] = useState<string>(savedCustomerDraft?.addressRua || '');
  const [addressNumero, setAddressNumero] = useState<string>(savedCustomerDraft?.addressNumero || '');
  const [addressBairro, setAddressBairro] = useState<string>(savedCustomerDraft?.addressBairro || '');
  const [addressCidade, setAddressCidade] = useState<string>(savedCustomerDraft?.addressCidade || '');
  const [addressCep, setAddressCep] = useState<string>(savedCustomerDraft?.addressCep || '');
  const [addressComplemento, setAddressComplemento] = useState<string>(savedCustomerDraft?.addressComplemento || '');
  const [cepLoading, setCepLoading] = useState(false);
  const [isDetailedAddressOpen, setIsDetailedAddressOpen] = useState(true);
  const [isFeeCalculated, setIsFeeCalculated] = useState(false);
  const [isCalculatingFee, setIsCalculatingFee] = useState(false);
  const [preciseDistanceKm, setPreciseDistanceKm] = useState<number | null>(null);
  const [customerCoords, setCustomerCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [isMiniMapOpen, setIsMiniMapOpen] = useState(false);
  const [invalidWhatsapp, setInvalidWhatsapp] = useState(false);
  const [invalidName, setInvalidName] = useState(false);
  const [invalidAddress, setInvalidAddress] = useState(false);
  const [noComplemento, setNoComplemento] = useState<boolean>(savedCustomerDraft?.noComplemento || false);
  const [invalidComplemento, setInvalidComplemento] = useState(false);

  // Persist customer draft in localStorage
  useEffect(() => {
    try {
      const payload = JSON.stringify({
        customerName,
        customerWhatsapp,
        fullAddress,
        orderType,
        addressRua,
        addressNumero,
        addressBairro,
        addressCidade,
        addressCep,
        addressComplemento,
        noComplemento,
      });
      localStorage.setItem(CUSTOMER_DRAFT_STORAGE_KEY, payload);
      localStorage.setItem('fastorder_delivery_customer_draft_v1', payload);
    } catch (e) {
      console.warn('Erro ao salvar rascunho do cliente:', e);
    }
  }, [
    CUSTOMER_DRAFT_STORAGE_KEY,
    customerName,
    customerWhatsapp,
    fullAddress,
    orderType,
    addressRua,
    addressNumero,
    addressBairro,
    addressCidade,
    addressCep,
    addressComplemento,
    noComplemento,
  ]);

  // Payment Details
  const [paymentMethod, setPaymentMethod] = useState<'PIX' | 'PixTransferencia' | 'Dinheiro' | 'Credito' | 'Debito' | ''>(
    () => savedActiveOrderSession?.paymentMethod || ''
  );
  const [trocoPara, setTrocoPara] = useState('');
  const [copiedPixTransferChave, setCopiedPixTransferChave] = useState<boolean>(false);

  // Generated Order & PIX State (initialized from savedActiveOrderSession so reload or Back never loses the order)
  const [createdOrder, setCreatedOrder] = useState<Order | null>(() => savedActiveOrderSession?.order || null);
  const [pixCopyPaste, setPixCopyPaste] = useState<string>(() => savedActiveOrderSession?.pixCopyPaste || savedActiveOrderSession?.order?.pixCopiaECola || '');
  const [pixQrCodeBase64, setPixQrCodeBase64] = useState<string>(() => savedActiveOrderSession?.pixQrCodeBase64 || savedActiveOrderSession?.order?.pixQrCodeBase64 || '');
  const [pixLoading, setPixLoading] = useState<boolean>(false);
  const [copiedPix, setCopiedPix] = useState<boolean>(false);
  const [pixPaymentId, setPixPaymentId] = useState<string | null>(() => savedActiveOrderSession?.pixPaymentId || savedActiveOrderSession?.order?.pixPaymentId || null);
  const [pixStatus, setPixStatus] = useState<'pending' | 'approved' | 'rejected'>('pending');

  // Computed: check if the created order is paid in StoreContext or via Mercado Pago
  const currentOrderInStore = useMemo(() => {
    if (!createdOrder) return null;
    return (orders || []).find((o) => o && o.id === createdOrder.id) || null;
  }, [createdOrder, orders]);

  // Also detect any recent active order for this customer's WhatsApp (or currentOrderInStore)
  const activeCustomerOrder = useMemo(() => {
    if (currentOrderInStore) return currentOrderInStore;
    if (createdOrder) return createdOrder;
    const cleanWa = customerWhatsapp.replace(/\D/g, '');
    if (cleanWa.length >= 10) {
      const recentMatches = (orders || [])
        .filter((o) => {
          if (!o || !o.whatsapp) return false;
          if (o.status === 'Cancelado' || o.status === 'Entregue') return false;
          const cleanO = o.whatsapp.replace(/\D/g, '');
          const phoneMatch = cleanO === cleanWa || (cleanO.length >= 10 && cleanWa.endsWith(cleanO.slice(-10)));
          if (!phoneMatch) return false;
          const createdMs = getOrderTimestamp(o);
          if (createdMs && Date.now() - createdMs > 12 * 60 * 60 * 1000) return false;
          return true;
        })
        .sort((a, b) => getOrderTimestamp(b) - getOrderTimestamp(a));
      if (recentMatches.length > 0) {
        return recentMatches[0];
      }
    }
    return null;
  }, [currentOrderInStore, createdOrder, customerWhatsapp, orders]);

  const activeDisplayOrder = useMemo(() => {
    return createdOrder || currentOrderInStore || activeCustomerOrder || savedActiveOrderSession?.order || null;
  }, [createdOrder, currentOrderInStore, activeCustomerOrder, savedActiveOrderSession]);

  const isOrderPaid = useMemo(() => {
    if (pixStatus === 'approved') return true;
    const target = activeDisplayOrder;
    if (target) {
      return target.status === 'Pago' && !target.pagamentoPendente;
    }
    return false;
  }, [pixStatus, activeDisplayOrder]);

  const isOrderCancelled = useMemo(() => {
    const target = activeDisplayOrder;
    if (target) {
      return (
        target.status === 'Cancelado' ||
        target.solicitacaoCancelamento?.status === 'aceito' ||
        target.cancellationRequest?.status === 'aprovado'
      );
    }
    return false;
  }, [activeDisplayOrder]);

  const isCurrentOrderAwaitingPix = useMemo(() => {
    const target = activeDisplayOrder;
    if (!target || isOrderPaid || isOrderCancelled) return false;
    return (
      target.status === 'Aguardando Pagamento' ||
      paymentMethod === 'PIX' ||
      paymentMethod === 'PixTransferencia' ||
      target.metodoPagamento === 'PIX'
    );
  }, [activeDisplayOrder, isOrderPaid, isOrderCancelled, paymentMethod]);

  // Persist active order & PIX QR code in localStorage so page reload or app switching to Bank App never loses state
  useEffect(() => {
    try {
      const target = currentOrderInStore || createdOrder;
      if (!target || target.status === 'Cancelado' || target.status === 'Entregue') {
        localStorage.removeItem(ACTIVE_ORDER_STORAGE_KEY);
        return;
      }
      localStorage.setItem(
        ACTIVE_ORDER_STORAGE_KEY,
        JSON.stringify({
          order: target,
          paymentMethod,
          pixCopyPaste: pixCopyPaste || target.pixCopiaECola || '',
          pixQrCodeBase64: pixQrCodeBase64 || target.pixQrCodeBase64 || '',
          pixPaymentId: pixPaymentId || target.pixPaymentId || null,
          savedAt: Date.now(),
        })
      );
    } catch (e) {
      console.warn('Erro ao salvar pedido ativo no localStorage:', e);
    }
  }, [
    ACTIVE_ORDER_STORAGE_KEY,
    currentOrderInStore,
    createdOrder,
    paymentMethod,
    pixCopyPaste,
    pixQrCodeBase64,
    pixPaymentId,
  ]);

  // Sync PIX fields if currentOrderInStore gets updated with pixCopiaECola
  useEffect(() => {
    const target = currentOrderInStore || createdOrder;
    if (!target) return;
    if (!pixCopyPaste && target.pixCopiaECola) {
      setPixCopyPaste(target.pixCopiaECola);
    }
    if (!pixQrCodeBase64 && target.pixQrCodeBase64) {
      setPixQrCodeBase64(target.pixQrCodeBase64);
    }
    if (!pixPaymentId && target.pixPaymentId) {
      setPixPaymentId(target.pixPaymentId);
    }
  }, [currentOrderInStore, createdOrder, pixCopyPaste, pixQrCodeBase64, pixPaymentId]);

  // Mobile Back Button (popstate) Protection & Modal Navigation
  const overlayStateRef = React.useRef({
    customizingProduct,
    isAboutModalOpen,
    isMiniMapOpen,
    isCartOpen,
    checkoutStep,
    selectedCategoryId,
    searchTerm,
    isCurrentOrderAwaitingPix,
    showBackExitPrompt,
    showInlineChangePayment,
  });

  useEffect(() => {
    overlayStateRef.current = {
      customizingProduct,
      isAboutModalOpen,
      isMiniMapOpen,
      isCartOpen,
      checkoutStep,
      selectedCategoryId,
      searchTerm,
      isCurrentOrderAwaitingPix,
      showBackExitPrompt,
      showInlineChangePayment,
    };
  }, [
    customizingProduct,
    isAboutModalOpen,
    isMiniMapOpen,
    isCartOpen,
    checkoutStep,
    selectedCategoryId,
    searchTerm,
    isCurrentOrderAwaitingPix,
    showBackExitPrompt,
    showInlineChangePayment,
  ]);

  useEffect(() => {
    const hasActiveOverlay =
      Boolean(customizingProduct) ||
      isAboutModalOpen ||
      isMiniMapOpen ||
      isCartOpen ||
      selectedCategoryId !== 'all' ||
      searchTerm.trim() !== '';

    if (hasActiveOverlay && typeof window !== 'undefined') {
      window.history.pushState({ deliveryOverlay: true }, '', window.location.href);
    }
  }, [
    Boolean(customizingProduct),
    isAboutModalOpen,
    isMiniMapOpen,
    isCartOpen,
    checkoutStep,
    selectedCategoryId,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Push initial guard state so pressing hardware Back on mobile doesn't close the web page
    window.history.pushState({ deliveryGuard: true }, '', window.location.href);

    const ensureGuardOnInteraction = () => {
      if (
        !window.history.state ||
        (!window.history.state.deliveryGuard && !window.history.state.deliveryOverlay)
      ) {
        window.history.pushState({ deliveryGuard: true }, '', window.location.href);
      }
    };

    const handlePopState = () => {
      const current = overlayStateRef.current;

      // 1. Product customization modal open -> close it
      if (current.customizingProduct) {
        setCustomizingProduct(null);
        window.history.pushState({ deliveryGuard: true }, '', window.location.href);
        return;
      }

      // 2. Mini map open -> close it
      if (current.isMiniMapOpen) {
        setIsMiniMapOpen(false);
        window.history.pushState({ deliveryGuard: true }, '', window.location.href);
        return;
      }

      // 3. About store modal open -> close it
      if (current.isAboutModalOpen) {
        setIsAboutModalOpen(false);
        window.history.pushState({ deliveryGuard: true }, '', window.location.href);
        return;
      }

      // 4. Cart / Checkout modal open -> step back or guard pending PIX order
      if (current.isCartOpen) {
        if (current.checkoutStep === 'success') {
          if (current.showInlineChangePayment) {
            setShowInlineChangePayment(false);
            window.history.pushState({ deliveryOverlay: true }, '', window.location.href);
            return;
          }
          // CRITICAL: If order is awaiting PIX payment, DO NOT silently close and lose the screen!
          // Show the interactive recovery/options prompt inside the modal so the customer knows the order is already created
          if (current.isCurrentOrderAwaitingPix && !current.showBackExitPrompt) {
            setShowBackExitPrompt(true);
            window.history.pushState({ deliveryOverlay: true }, '', window.location.href);
            setTimeout(() => {
              const el = document.getElementById('pix-back-exit-guard-box');
              if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 60);
            return;
          }
          setShowBackExitPrompt(false);
          setIsCartOpen(false);
          window.history.pushState({ deliveryGuard: true }, '', window.location.href);
          return;
        }
        if (current.checkoutStep === 'review') {
          setCheckoutStep('payment');
          window.history.pushState({ deliveryOverlay: true }, '', window.location.href);
          return;
        }
        if (current.checkoutStep === 'payment') {
          setCheckoutStep('details');
          window.history.pushState({ deliveryOverlay: true }, '', window.location.href);
          return;
        }
        if (current.checkoutStep === 'details') {
          setCheckoutStep('cart');
          window.history.pushState({ deliveryOverlay: true }, '', window.location.href);
          return;
        }
        setIsCartOpen(false);
        window.history.pushState({ deliveryGuard: true }, '', window.location.href);
        return;
      }

      // 5. Category filter or search active -> return to all products
      if (current.selectedCategoryId !== 'all' || current.searchTerm.trim() !== '') {
        setSelectedCategoryId('all');
        setSearchTerm('');
        window.history.pushState({ deliveryGuard: true }, '', window.location.href);
        return;
      }

      // 6. Keep customer on the delivery page so pressing Back on mobile doesn't close the browser tab
      window.history.pushState({ deliveryGuard: true }, '', window.location.href);
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('touchstart', ensureGuardOnInteraction, { passive: true });
    window.addEventListener('click', ensureGuardOnInteraction, { passive: true });

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('touchstart', ensureGuardOnInteraction);
      window.removeEventListener('click', ensureGuardOnInteraction);
    };
  }, []);

  // Formatted address for mini map lookup
  const formattedAddressForMap = React.useMemo(() => {
    if (fullAddress.trim()) return fullAddress.trim();
    const parts = [];
    if (addressRua.trim()) {
      let rua = addressRua.trim();
      if (addressNumero.trim()) rua += `, ${addressNumero.trim()}`;
      parts.push(rua);
    }
    if (addressBairro.trim()) parts.push(addressBairro.trim());
    if (addressCidade.trim()) {
      parts.push(addressCidade.trim());
    } else {
      // Default to store city or Mongaguá so maps and search target the correct locality
      parts.push('Mongaguá - SP');
    }
    if (addressCep.trim()) parts.push(addressCep.trim());
    return parts.join(' - ');
  }, [fullAddress, addressRua, addressNumero, addressBairro, addressCidade, addressCep]);

  // Function to call precise Geocoding and routing backend API
  const fetchRealDistance = async (customDest?: string) => {
    const dest = (customDest || fullAddress || formattedAddressForMap).trim();
    if (!dest || dest.length < 3) return null;

    try {
      const storeCoords = (settings.lojaLat && settings.lojaLon)
        ? { lat: settings.lojaLat, lon: settings.lojaLon }
        : undefined;
      const storeAddress = settings.enderecoLoja || '';

      const res = await fetch('/api/delivery/calculate-distance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeAddress,
          storeCoords,
          customerAddress: dest,
          customerDetails: {
            rua: addressRua,
            numero: addressNumero,
            bairro: addressBairro,
            cidade: addressCidade,
            cep: addressCep,
          },
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data && data.success) {
          if (typeof data.distanceKm === 'number') {
            setPreciseDistanceKm(data.distanceKm);
          }
          if (data.destGeo && typeof data.destGeo.lat === 'number' && typeof data.destGeo.lon === 'number') {
            setCustomerCoords({ lat: data.destGeo.lat, lon: data.destGeo.lon });
          }
          return data.distanceKm;
        }
      }
    } catch (err) {
      console.warn('Erro ao calcular distância real:', err);
    }
    return null;
  };

  // Background accurate geocoding trigger on address change
  React.useEffect(() => {
    const dest = (fullAddress || formattedAddressForMap).trim();
    if (!dest || dest.length < 5) {
      setPreciseDistanceKm(null);
      return;
    }
    const timer = setTimeout(() => {
      fetchRealDistance(dest);
    }, 600);
    return () => clearTimeout(timer);
  }, [fullAddress, formattedAddressForMap, settings.enderecoLoja]);

  // Saved / Previous Address Lookup & Confirmation
  const [isSavedAddressConfirmed, setIsSavedAddressConfirmed] = useState(false);
  const [ignoredPreviousPhone, setIgnoredPreviousPhone] = useState<string | null>(null);

  const previousOrderForWhatsapp = React.useMemo(() => {
    // Configuração para ligar/desligar o preenchimento automático
    if (settings.autoPreencherEndereco === false) return null;

    const cleanWa = customerWhatsapp.replace(/\D/g, '');
    // Regra: O número de WhatsApp precisa estar totalmente preenchido (mínimo 10 dígitos com DDD)
    if (cleanWa.length < 10) return null;
    if (ignoredPreviousPhone === cleanWa) return null;

    const matches = (orders || []).filter((o) => {
      if (!o.whatsapp || !o.enderecoEntrega || !o.enderecoEntrega.rua) return false;
      const cleanO = o.whatsapp.replace(/\D/g, '');
      return cleanO === cleanWa || (cleanO.length >= 10 && cleanWa.endsWith(cleanO.slice(-10)));
    });

    if (matches.length === 0) return null;
    return matches[matches.length - 1]; // Return most recent matching order with address
  }, [customerWhatsapp, orders, ignoredPreviousPhone, settings.autoPreencherEndereco]);

  // Dynamic Radius Tier & Fee Calculation (incorporating concentric rings & hexagonal zone rules)
  const radiusInfo = React.useMemo(() => {
    return getDeliveryRadiusInfo(
      fullAddress,
      addressRua,
      addressNumero,
      addressBairro,
      addressCidade,
      addressCep,
      settings.deliveryTiers || [],
      settings.enderecoLoja || '',
      preciseDistanceKm,
      {
        modoZonas: settings.deliveryModoZonas || 'aros',
        hexagons: settings.deliveryHexagons || [],
        customerCoords: customerCoords || undefined,
      }
    );
  }, [
    fullAddress,
    addressRua,
    addressNumero,
    addressBairro,
    addressCidade,
    addressCep,
    settings.deliveryTiers,
    settings.enderecoLoja,
    settings.deliveryModoZonas,
    settings.deliveryHexagons,
    preciseDistanceKm,
    customerCoords,
  ]);

  // Formatted display address helper for review & order summaries
  const displayDeliveryAddress = React.useMemo(() => {
    if (fullAddress.trim()) {
      let text = fullAddress.trim();
      if (addressComplemento.trim() && !text.toLowerCase().includes(addressComplemento.trim().toLowerCase())) {
        text += ` (${addressComplemento.trim()})`;
      }
      return text;
    }
    if (addressRua.trim()) {
      const parts = [`${addressRua.trim()}${addressNumero.trim() ? `, ${addressNumero.trim()}` : ', S/N'}`];
      if (addressBairro.trim()) parts.push(addressBairro.trim());
      if (addressCidade.trim()) parts.push(addressCidade.trim());
      let text = parts.join(' - ');
      if (addressComplemento.trim()) text += ` (${addressComplemento.trim()})`;
      if (addressCep.trim()) text += ` (CEP: ${addressCep.trim()})`;
      return text;
    }
    if (previousOrderForWhatsapp?.enderecoEntrega?.rua) {
      const e = previousOrderForWhatsapp.enderecoEntrega;
      let text = `${e.rua}${e.numero ? `, ${e.numero}` : ', S/N'}${e.bairro ? ` - ${e.bairro}` : ''}`;
      if (e.cidade) text += `, ${e.cidade}`;
      if (e.complemento) text += ` (${e.complemento})`;
      if (e.cep) text += ` (CEP: ${e.cep})`;
      return text;
    }
    return 'Endereço não informado';
  }, [fullAddress, addressRua, addressNumero, addressBairro, addressCidade, addressComplemento, addressCep, previousOrderForWhatsapp]);

  // Preenchimento automático ao detectar o número completo
  React.useEffect(() => {
    if (settings.autoPreencherEndereco === false) return;
    if (!previousOrderForWhatsapp) return;

    if (previousOrderForWhatsapp.cliente && !customerName.trim()) {
      setCustomerName(previousOrderForWhatsapp.cliente);
    }

    if (previousOrderForWhatsapp.enderecoEntrega) {
      const end = previousOrderForWhatsapp.enderecoEntrega;
      setAddressRua(end.rua || '');
      setAddressNumero(end.numero || '');
      setAddressBairro(end.bairro || '');
      setAddressCidade(end.cidade || '');
      setAddressCep(end.cep || '');
      if (end.complemento && end.complemento.trim() && end.complemento.toLowerCase() !== 'sem complemento') {
        setAddressComplemento(end.complemento);
        setNoComplemento(false);
      } else {
        setAddressComplemento('');
        setNoComplemento(true);
      }
    }
  }, [previousOrderForWhatsapp, settings.autoPreencherEndereco]);

  // Auto-formatters for Phone & CEP
  const formatPhone = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 11);
    if (digits.length === 0) return '';
    if (digits.length <= 2) return `(${digits}`;
    if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
  };

  const formatCep = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 8);
    if (digits.length <= 5) return digits;
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  };

  const handleCepChange = async (val: string) => {
    const formatted = formatCep(val);
    setAddressCep(formatted);
    const cleanDigits = val.replace(/\D/g, '');

    if (cleanDigits.length === 8) {
      setCepLoading(true);
      try {
        const res = await fetch(`https://viacep.com.br/ws/${cleanDigits}/json/`);
        if (res.ok) {
          const data = await res.json();
          if (data && !data.erro) {
            if (data.logradouro) setAddressRua(data.logradouro);
            if (data.bairro) setAddressBairro(data.bairro);
            if (data.localidade) setAddressCidade(data.localidade);
          }
        }
      } catch (err) {
        console.warn('Erro ao buscar CEP:', err);
      } finally {
        setCepLoading(false);
      }
    }
  };

  // Scheduling state
  const [isAgendado, setIsAgendado] = useState<boolean>(false);
  const [agendadoPara, setAgendadoPara] = useState<string>('');
  const [scheduleTimeError, setScheduleTimeError] = useState<boolean>(false);

  const activeCategories = useMemo(() => {
    return categories.filter((c) => c.ativa).sort((a, b) => a.display_order - b.display_order);
  }, [categories]);

  const activeCategoryIds = useMemo(() => {
    return new Set(activeCategories.map((c) => c.id));
  }, [activeCategories]);

  // Shift status & Filtered Products according to turnos and active category hierarchy
  const { availableProducts: shiftProducts, shiftStatus } = useMemo(() => {
    return getAvailableProductsForCurrentShift(
      products,
      settings.turno,
      new Date(),
      categories,
      'delivery'
    );
  }, [products, settings.turno, categories]);

  const filteredProducts = useMemo(() => {
    return shiftProducts.filter((p) => {
      if (!isProductActiveInChannel(p, 'delivery')) return false;
      // Hierarquia: Se a categoria estiver inativa, o produto NUNCA aparece
      if (!activeCategoryIds.has(p.categoriaId)) return false;
      if (selectedCategoryId !== 'all' && p.categoriaId !== selectedCategoryId) return false;
      if (searchTerm.trim() !== '') {
        const term = searchTerm.toLowerCase();
        return p.nome.toLowerCase().includes(term) || p.descricao.toLowerCase().includes(term);
      }
      return true;
    });
  }, [shiftProducts, activeCategoryIds, selectedCategoryId, searchTerm]);

  // Vitrine de Destaques: respeita modo e quantidades configuradas na seção Marketing
  const destaqueProducts = useMemo(() => {
    if (searchTerm.trim() !== '' || selectedCategoryId !== 'all') return [];

    const modo = settings.destaquesModo || 'somente_selecionados';
    const qtdSelecionados = Math.max(0, Number(settings.destaquesQtdSelecionados ?? 6));
    const qtdFallback = Math.max(0, Number(settings.destaquesQtdFallback ?? 4));

    const eligible = shiftProducts.filter(
      (p) => isProductActiveInChannel(p, 'delivery') && activeCategoryIds.has(p.categoriaId)
    );

    const directDestaques = eligible.filter((p) => Boolean(p.destaque));
    const nonDestaques = eligible.filter((p) => !p.destaque);

    if (modo === 'somente_selecionados') {
      return qtdSelecionados > 0 ? directDestaques.slice(0, qtdSelecionados) : [];
    }

    if (modo === 'fallback_sozinho') {
      return qtdFallback > 0 ? eligible.slice(0, qtdFallback) : [];
    }

    // modo === 'selecionados_com_fallback'
    const selectedPart = qtdSelecionados > 0 ? directDestaques.slice(0, qtdSelecionados) : [];
    const selectedIds = new Set(selectedPart.map((p) => p.id));
    const fallbackPool = [...nonDestaques, ...directDestaques.filter((p) => !selectedIds.has(p.id))];
    const fallbackPart = qtdFallback > 0 ? fallbackPool.slice(0, qtdFallback) : [];
    return [...selectedPart, ...fallbackPart];
  }, [
    shiftProducts,
    activeCategoryIds,
    searchTerm,
    selectedCategoryId,
    settings.destaquesModo,
    settings.destaquesQtdSelecionados,
    settings.destaquesQtdFallback,
  ]);

  // Active visible category tracking during scroll
  const [activeVisibleCatId, setActiveVisibleCatId] = useState<string>('all');

  // Grouped categories with their products for "Todos os Produtos" with category divisions and banners
  const groupedCategories = useMemo(() => {
    const sortedCats = [...categories]
      .filter((c) => c.ativa && activeCategoryIds.has(c.id))
      .sort((a, b) => a.display_order - b.display_order);

    const targetCats = selectedCategoryId === 'all'
      ? sortedCats
      : sortedCats.filter((c) => c.id === selectedCategoryId);

    const groups: { category: Category; products: Product[] }[] = [];

    targetCats.forEach((cat) => {
      const catProds = filteredProducts.filter((p) => p.categoriaId === cat.id);
      if (catProds.length > 0) {
        groups.push({
          category: cat,
          products: catProds,
        });
      }
    });

    // If viewing all products, also check for any products with unlisted category IDs
    if (selectedCategoryId === 'all') {
      const knownCatIds = new Set(sortedCats.map((c) => c.id));
      const uncategorizedProds = filteredProducts.filter((p) => !knownCatIds.has(p.categoriaId));
      if (uncategorizedProds.length > 0) {
        groups.push({
          category: {
            id: 'outros',
            nome: 'Outros Produtos',
            imagem: '',
            display_order: 9999,
            ativa: true,
          },
          products: uncategorizedProds,
        });
      }
    }

    return groups;
  }, [categories, activeCategoryIds, selectedCategoryId, filteredProducts]);

  // Scroll listener to update activeVisibleCatId as user scrolls through categories
  useEffect(() => {
    if (selectedCategoryId !== 'all') {
      setActiveVisibleCatId(selectedCategoryId);
      return;
    }

    const handleScroll = () => {
      if (window.scrollY < 200) {
        setActiveVisibleCatId('all');
        return;
      }

      const activeCats = categories.filter((c) => c.ativa);
      for (let i = activeCats.length - 1; i >= 0; i--) {
        const cat = activeCats[i];
        const el = document.getElementById(`cat-section-${cat.id}`);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= 160) {
            setActiveVisibleCatId(cat.id);
            return;
          }
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [categories, selectedCategoryId]);

  const handleScrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (selectedCategoryId !== 'all') {
      setSelectedCategoryId('all');
    }
    setActiveVisibleCatId('all');
  };

  const handleCategoryNavClick = (catId: string) => {
    if (catId === 'all') {
      setSelectedCategoryId('all');
      setActiveVisibleCatId('all');
      const el = document.getElementById('products-section-container');
      if (el) {
        const yOffset = -90;
        const y = el.getBoundingClientRect().top + window.pageYOffset + yOffset;
        window.scrollTo({ top: y, behavior: 'smooth' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    if (selectedCategoryId !== 'all') {
      setSelectedCategoryId('all');
    }
    setActiveVisibleCatId(catId);

    setTimeout(() => {
      const el = document.getElementById(`cat-section-${catId}`);
      if (el) {
        const yOffset = -90;
        const y = el.getBoundingClientRect().top + window.pageYOffset + yOffset;
        window.scrollTo({ top: y, behavior: 'smooth' });
      }
    }, 40);
  };

  const scheduleSlots = getAvailableScheduleSlots(
    settings.turno,
    settings.deliveryMinutosAposAberto,
    settings.deliveryMinutosAntesFechar
  );

  // Final of order / Bag Complements state
  const [cartComplements, setCartComplements] = useState<SelectedComplement[]>(() => {
    try {
      const saved = localStorage.getItem('fastorder_delivery_cart_complements_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.warn('Erro ao restaurar complementos da sacola:', e);
    }
    return [];
  });
  const [cartComplementsError, setCartComplementsError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('fastorder_delivery_cart_complements_v1', JSON.stringify(cartComplements));
    } catch (e) {
      console.warn('Erro ao salvar complementos da sacola:', e);
    }
  }, [cartComplements]);

  const checkoutComplementGroups = useMemo(() => {
    return complementGroups.filter((g) => g.ativo && g.finalPedido && g.ativoDelivery !== false);
  }, [complementGroups]);

  // Calculate Delivery Fee and Subtotals
  const deliveryFee = Number(orderType === 'delivery' && !radiusInfo.isOutOfZone ? (radiusInfo?.fee ?? 0) : 0) || 0;
  
  const cartItemsSubtotal = cart.reduce((acc, item) => {
    const complementSum = (item.complementosSelecionados || []).reduce(
      (sum, c) => sum + Number(c?.preco || 0),
      0
    );
    const comboSubComplementSum = (item.comboSubItens || []).reduce((subSum, sub) => {
      const subC = (sub.complementosSelecionados || []).reduce((s, c) => s + Number(c?.preco || 0), 0);
      return subSum + subC * Number(sub.quantidade || 1);
    }, 0);
    return acc + (Number(item.precoUnitario || 0) + complementSum + comboSubComplementSum) * Number(item.quantidade || 1);
  }, 0);

  const cartComplementsTotal = (cartComplements || []).reduce(
    (sum, c) => sum + Number(c?.preco || 0),
    0
  );
  const cartSubtotal = Number(cartItemsSubtotal + cartComplementsTotal) || 0;
  const cartTotal = Number(cartSubtotal + deliveryFee) || 0;

  const handleOpenCart = () => {
    setCheckoutError(null);
    setShowBackExitPrompt(false);
    setShowInlineChangePayment(false);
    setDuplicateOrderConfirmMode(false);
    setCheckoutStep('cart');
    setIsCartOpen(true);
  };

  const handleToggleCartComplement = (group: ComplementGroup, ing: Ingredient) => {
    setCartComplementsError(null);
    const inGroup = cartComplements.filter((c) => c.grupoId === group.id);
    const ingCount = inGroup.filter((c) => c.ingredienteId === ing.id).length;

    if (group.maximo === 1) {
      if (ingCount > 0) {
        if (group.obrigatorio || group.minimo >= 1) {
          return; // keeps selected
        }
        setCartComplements((prev) =>
          prev.filter((c) => !(c.grupoId === group.id && c.ingredienteId === ing.id))
        );
      } else {
        setCartComplements((prev) => [
          ...prev.filter((c) => c.grupoId !== group.id),
          {
            grupoId: group.id,
            grupoNome: group.nome,
            ingredienteId: ing.id,
            ingredienteNome: ing.nome,
            preco: ing.precoAdicional,
          },
        ]);
      }
    } else {
      // When group.maximo > 1, clicking the row adds +1 if not selected yet, or if already selected and total < maximo, adds +1
      if (inGroup.length < group.maximo) {
        setCartComplements((prev) => [
          ...prev,
          {
            grupoId: group.id,
            grupoNome: group.nome,
            ingredienteId: ing.id,
            ingredienteNome: ing.nome,
            preco: ing.precoAdicional,
          },
        ]);
      }
    }
  };

  const handleUpdateCartComplementQuantity = (group: ComplementGroup, ing: Ingredient, delta: number) => {
    setCartComplementsError(null);
    setCartComplements((prev) => {
      const inGroup = prev.filter((c) => c.grupoId === group.id);
      if (delta > 0) {
        if (group.maximo === 1) {
          return [
            ...prev.filter((c) => c.grupoId !== group.id),
            {
              grupoId: group.id,
              grupoNome: group.nome,
              ingredienteId: ing.id,
              ingredienteNome: ing.nome,
              preco: ing.precoAdicional,
            },
          ];
        }
        if (inGroup.length >= group.maximo) return prev;
        return [
          ...prev,
          {
            grupoId: group.id,
            grupoNome: group.nome,
            ingredienteId: ing.id,
            ingredienteNome: ing.nome,
            preco: ing.precoAdicional,
          },
        ];
      } else {
        const idx = prev.findIndex((c) => c.grupoId === group.id && c.ingredienteId === ing.id);
        if (idx === -1) return prev;
        const next = [...prev];
        next.splice(idx, 1);
        return next;
      }
    });
  };

  // Product Customization Handlers
  const [isMeiaMeiaMode, setIsMeiaMeiaMode] = useState(false);
  const [secondHalfProduct, setSecondHalfProduct] = useState<Product | null>(null);
  const [secondHalfRemovedIngs, setSecondHalfRemovedIngs] = useState<string[]>([]);
  const [secondHalfSearch, setSecondHalfSearch] = useState('');
  const [meiaMeiaError, setMeiaMeiaError] = useState<string | null>(null);

  const eligibleSecondHalves = useMemo(() => {
    if (!customizingProduct) return [];
    const eligible = getEligibleHalfProducts(customizingProduct, shiftProducts, 'delivery');
    if (!secondHalfSearch.trim()) return eligible;
    const term = secondHalfSearch.toLowerCase();
    return eligible.filter(
      (p) => p.nome.toLowerCase().includes(term) || p.descricao.toLowerCase().includes(term)
    );
  }, [customizingProduct, shiftProducts, secondHalfSearch]);

  const calculatedMeiaMeiaUnitPrice = useMemo(() => {
    if (!customizingProduct) return 0;
    const p1 = getProductChannelPrice(customizingProduct, 'delivery');
    if (!isMeiaMeiaMode || !secondHalfProduct) {
      return p1;
    }
    const p2 = getProductChannelPrice(secondHalfProduct, 'delivery');
    return calculateMeiaMeiaPrice(
      p1,
      p2,
      settings.regraCalculoMeiaMeia ?? 'maior_valor'
    );
  }, [customizingProduct, isMeiaMeiaMode, secondHalfProduct, settings.regraCalculoMeiaMeia]);

  const handleOpenCustomization = (product: Product) => {
    setCustomizingProduct(product);
    setRemovedDefaultIngs([]);
    setSelectedComplements([]);
    setItemNotes('');
    setItemQuantity(1);
    setMissingGroupIds([]);
    setIsMeiaMeiaMode(false);
    setSecondHalfProduct(null);
    setSecondHalfRemovedIngs([]);
    setSecondHalfSearch('');
    setMeiaMeiaError(null);
    setComboChoiceSelections({});

    if (product.isCombo && product.comboItens && product.comboItens.length > 0) {
      const initialSubs: SelectedComboSubItem[] = product.comboItens.map((cItem) => {
        const subProd = products.find((p) => p.id === cItem.produtoId);
        return {
          comboItemId: cItem.id,
          produtoId: cItem.produtoId,
          nomeProduto: subProd?.nome || 'Item do Combo',
          quantidade: cItem.quantidade || 1,
          usarComplementos: cItem.usarComplementos,
          ingredientesRemovidos: [],
          complementosSelecionados: [],
        };
      });
      setComboSubItemsState(initialSubs);
    } else {
      setComboSubItemsState([]);
    }
  };

  const toggleComboSubItemDefaultIngredient = (comboItemId: string, ingName: string) => {
    setComboSubItemsState((prev) =>
      prev.map((sub) => {
        if (sub.comboItemId !== comboItemId) return sub;
        const exists = sub.ingredientesRemovidos.includes(ingName);
        return {
          ...sub,
          ingredientesRemovidos: exists
            ? sub.ingredientesRemovidos.filter((i) => i !== ingName)
            : [...sub.ingredientesRemovidos, ingName],
        };
      })
    );
  };

  const handleSelectComboSubItemComplement = (
    comboItemId: string,
    grupoId: string,
    grupoNome: string,
    ing: { id: string; nome: string; precoAdicional: number },
    max: number,
    delta: number = 0
  ) => {
    setMeiaMeiaError(null);
    setComboSubItemsState((prev) =>
      prev.map((sub) => {
        if (sub.comboItemId !== comboItemId) return sub;
        const existing = sub.complementosSelecionados.filter((c) => c.grupoId === grupoId);
        const ingCount = existing.filter((c) => c.ingredienteId === ing.id).length;

        let updated = [...sub.complementosSelecionados];
        if (delta < 0) {
          const idx = updated.findIndex((c) => c.grupoId === grupoId && c.ingredienteId === ing.id);
          if (idx !== -1) updated.splice(idx, 1);
        } else if (delta > 0) {
          if (max === 1) {
            updated = [
              ...updated.filter((c) => c.grupoId !== grupoId),
              {
                grupoId,
                grupoNome,
                ingredienteId: ing.id,
                ingredienteNome: ing.nome,
                preco: ing.precoAdicional,
              },
            ];
          } else if (existing.length < max || max <= 0) {
            updated.push({
              grupoId,
              grupoNome,
              ingredienteId: ing.id,
              ingredienteNome: ing.nome,
              preco: ing.precoAdicional,
            });
          }
        } else {
          // Click on row
          if (max === 1) {
            if (ingCount > 0) {
              updated = updated.filter((c) => !(c.grupoId === grupoId && c.ingredienteId === ing.id));
            } else {
              updated = [
                ...updated.filter((c) => c.grupoId !== grupoId),
                {
                  grupoId,
                  grupoNome,
                  ingredienteId: ing.id,
                  ingredienteNome: ing.nome,
                  preco: ing.precoAdicional,
                },
              ];
            }
          } else {
            if (existing.length < max || max <= 0) {
              updated.push({
                grupoId,
                grupoNome,
                ingredienteId: ing.id,
                ingredienteNome: ing.nome,
                preco: ing.precoAdicional,
              });
            }
          }
        }
        return {
          ...sub,
          complementosSelecionados: updated,
        };
      })
    );
  };

  const toggleDefaultIngredient = (ingName: string) => {
    setRemovedDefaultIngs((prev) =>
      prev.includes(ingName) ? prev.filter((i) => i !== ingName) : [...prev, ingName]
    );
  };

  const toggleSecondHalfIngredient = (ingName: string) => {
    setSecondHalfRemovedIngs((prev) =>
      prev.includes(ingName) ? prev.filter((i) => i !== ingName) : [...prev, ingName]
    );
  };

  const handleSelectComplement = (
    grupoId: string,
    grupoNome: string,
    ing: { id: string; nome: string; precoAdicional: number },
    max: number,
    delta: number = 0
  ) => {
    // Clear missing validation indicator for this group if selected
    setMissingGroupIds((prev) => prev.filter((id) => id !== grupoId));

    setSelectedComplements((prev) => {
      const existing = prev.filter((c) => c.grupoId === grupoId);
      const ingCount = existing.filter((c) => c.ingredienteId === ing.id).length;

      if (delta < 0) {
        const idx = prev.findIndex((c) => c.grupoId === grupoId && c.ingredienteId === ing.id);
        if (idx === -1) return prev;
        const next = [...prev];
        next.splice(idx, 1);
        return next;
      }

      if (delta > 0) {
        if (max === 1) {
          return [
            ...prev.filter((c) => c.grupoId !== grupoId),
            {
              grupoId,
              grupoNome,
              ingredienteId: ing.id,
              ingredienteNome: ing.nome,
              preco: ing.precoAdicional,
            },
          ];
        }
        if (existing.length >= max && max > 0) return prev;
        return [
          ...prev,
          {
            grupoId,
            grupoNome,
            ingredienteId: ing.id,
            ingredienteNome: ing.nome,
            preco: ing.precoAdicional,
          },
        ];
      }

      // Row click behavior (delta === 0)
      if (max === 1) {
        if (ingCount > 0) {
          return prev.filter((c) => !(c.grupoId === grupoId && c.ingredienteId === ing.id));
        }
        return [
          ...prev.filter((c) => c.grupoId !== grupoId),
          {
            grupoId,
            grupoNome,
            ingredienteId: ing.id,
            ingredienteNome: ing.nome,
            preco: ing.precoAdicional,
          },
        ];
      } else {
        if (existing.length >= max && max > 0) return prev;
        return [
          ...prev,
          {
            grupoId,
            grupoNome,
            ingredienteId: ing.id,
            ingredienteNome: ing.nome,
            preco: ing.precoAdicional,
          },
        ];
      }
    });
  };

  const handleAddToCart = () => {
    if (!customizingProduct) return;
    setMeiaMeiaError(null);

    if (isMeiaMeiaMode && !secondHalfProduct) {
      setMeiaMeiaError('Por favor, selecione o 2º sabor da sua Pizza Meio a Meio antes de adicionar.');
      return;
    }

    // Validate required ComboChoiceGroups (Etapas de Montar Combo no estilo complementos)
    const chosenGroupSubItems: SelectedComboSubItem[] = [];
    let extraComboChoicesPrice = 0;
    if (customizingProduct.isCombo && customizingProduct.comboGrupos && customizingProduct.comboGrupos.length > 0) {
      for (const grp of customizingProduct.comboGrupos) {
        if (!grp.ativo) continue;
        const activeOpts = (grp.opcoes || []).filter((o) => o.ativo);
        if (activeOpts.length === 0) continue;

        const grpMap = comboChoiceSelections[grp.id] || {};
        const selectedCount = Object.values(grpMap).reduce((a: number, b: any) => a + Number(b || 0), 0);
        const minReq = grp.obrigatorio ? Math.max(1, grp.minimo || 1) : (grp.minimo || 0);

        if (selectedCount < minReq) {
          setMeiaMeiaError(`Por favor, selecione pelo menos ${minReq} opção(ões) na etapa "${grp.nome}".`);
          return;
        }

        for (const opt of activeOpts) {
          const qty = grpMap[opt.id] || 0;
          if (qty > 0) {
            extraComboChoicesPrice += (opt.precoAdicional || 0) * qty;
            chosenGroupSubItems.push({
              comboItemId: opt.id,
              grupoId: grp.id,
              grupoNome: grp.nome,
              precoAdicional: opt.precoAdicional || 0,
              produtoId: opt.produtoId,
              nomeProduto: opt.nome,
              quantidade: qty,
              usarComplementos: false,
              ingredientesRemovidos: [],
              complementosSelecionados: [],
            });
          }
        }
      }
    }

    // Check required complement groups inside combo sub-items if usarComplementos is true
    if (customizingProduct.isCombo && customizingProduct.comboItens) {
      for (const cItem of customizingProduct.comboItens) {
        if (!cItem.usarComplementos) continue;
        const subProd = products.find((p) => p.id === cItem.produtoId);
        if (!subProd || !subProd.gruposComplementosIds) continue;
        const subState = comboSubItemsState.find((s) => s.comboItemId === cItem.id);
        const activeGroupIds = cItem.gruposComplementosAtivosIds
          ? subProd.gruposComplementosIds.filter((id) => cItem.gruposComplementosAtivosIds!.includes(id))
          : subProd.gruposComplementosIds;

        for (const gId of activeGroupIds) {
          const group = complementGroups.find((g) => g.id === gId && g.ativo);
          if (group && (group.obrigatorio || group.minimo > 0)) {
            const minReq = group.minimo && group.minimo > 0 ? group.minimo : 1;
            const selectedInGroup = (subState?.complementosSelecionados || []).filter((c) => c.grupoId === group.id);
            if (selectedInGroup.length < minReq) {
              setMeiaMeiaError(`Por favor, selecione pelo menos ${minReq} opção(ões) em "${group.nome}" para o item "${subProd.nome}".`);
              return;
            }
          }
        }
      }
    }

    // Check required complement groups
    const productGroupIds = customizingProduct.gruposComplementosIds || [];
    const missingIds: string[] = [];
    let firstMissingId: string | null = null;

    for (const gId of productGroupIds) {
      const group = complementGroups.find((g) => g.id === gId && g.ativo);
      if (group && (group.obrigatorio || group.minimo > 0)) {
        const minReq = group.minimo && group.minimo > 0 ? group.minimo : 1;
        const selectedInGroup = selectedComplements.filter((c) => c.grupoId === group.id);
        if (selectedInGroup.length < minReq) {
          missingIds.push(group.id);
          if (!firstMissingId) firstMissingId = group.id;
        }
      }
    }

    if (missingIds.length > 0) {
      setMissingGroupIds(missingIds);
      if (firstMissingId) {
        setTimeout(() => {
          const el = document.getElementById(`complement-group-${firstMissingId}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 50);
      }
      return;
    }

    const baseUnitPrice = isMeiaMeiaMode && secondHalfProduct
      ? calculatedMeiaMeiaUnitPrice
      : getProductChannelPrice(customizingProduct, 'delivery');
    const unitPrice = baseUnitPrice + extraComboChoicesPrice;

    const itemName = isMeiaMeiaMode && secondHalfProduct
      ? formatMeiaMeiaItemName(customizingProduct.nome, secondHalfProduct.nome)
      : customizingProduct.nome;

    const allComboSubItems = [...comboSubItemsState, ...chosenGroupSubItems];

    const newItem: OrderItem = {
      id: 'item-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
      produtoId: customizingProduct.id,
      codigoPdv: customizingProduct.codigoPdv,
      nomeProduto: itemName,
      precoUnitario: unitPrice,
      quantidade: itemQuantity,
      ingredientesRemovidos: removedDefaultIngs,
      complementosSelecionados: selectedComplements,
      observacao: itemNotes.trim() || undefined,
      isCombo: Boolean(customizingProduct.isCombo && allComboSubItems.length > 0),
      comboSubItens: customizingProduct.isCombo && allComboSubItems.length > 0 ? allComboSubItems : undefined,
      isMeiaMeia: isMeiaMeiaMode && Boolean(secondHalfProduct),
      meia1: isMeiaMeiaMode && secondHalfProduct
        ? {
            produtoId: customizingProduct.id,
            nome: customizingProduct.nome,
            precoOriginal: getProductChannelPrice(customizingProduct, 'delivery'),
            ingredientesRemovidos: removedDefaultIngs,
          }
        : undefined,
      meia2: isMeiaMeiaMode && secondHalfProduct
        ? {
            produtoId: secondHalfProduct.id,
            nome: secondHalfProduct.nome,
            precoOriginal: getProductChannelPrice(secondHalfProduct, 'delivery'),
            ingredientesRemovidos: secondHalfRemovedIngs,
          }
        : undefined,
      tipoCalculoMeia: isMeiaMeiaMode && secondHalfProduct
        ? (settings.regraCalculoMeiaMeia ?? 'maior_valor')
        : undefined,
      alertaEsquecimento: customizingProduct.alertaEsquecimento,
      iconeEsquecimento: customizingProduct.iconeEsquecimento,
    };

    setCart((prev) => [...prev, newItem]);
    setCustomizingProduct(null);
  };

  const handleRemoveFromCart = (index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpdateQuantity = (index: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item, i) => {
          if (i === index) {
            const newQty = item.quantidade + delta;
            return newQty > 0 ? { ...item, quantidade: newQty } : null;
          }
          return item;
        })
        .filter(Boolean) as OrderItem[]
    );
  };

  const hasRequiredComplements = (prod: Product) => {
    if (prod.isCombo && ((prod.comboItens && prod.comboItens.length > 0) || (prod.comboGrupos && prod.comboGrupos.length > 0))) {
      return true; // Always open modal for combos so customer sees included items / customizes
    }
    const groupIds = prod.gruposComplementosIds || [];
    return groupIds.some((gId) => {
      const group = complementGroups.find((g) => g.id === gId && g.ativo);
      return group && (group.obrigatorio || (group.minimo && group.minimo > 0));
    });
  };

  const handleQuickAddOrCustomize = (prod: Product) => {
    if (hasRequiredComplements(prod)) {
      handleOpenCustomization(prod);
      return;
    }

    const simpleItemIndex = cart.findIndex(
      (item) =>
        item.produtoId === prod.id &&
        (!item.complementosSelecionados || item.complementosSelecionados.length === 0) &&
        (!item.ingredientesRemovidos || item.ingredientesRemovidos.length === 0) &&
        !item.isMeiaMeia
    );

    if (simpleItemIndex >= 0) {
      handleUpdateQuantity(simpleItemIndex, 1);
    } else {
      const newItem: OrderItem = {
        id: 'item-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
        produtoId: prod.id,
        codigoPdv: prod.codigoPdv,
        nomeProduto: prod.nome,
        precoUnitario: getProductChannelPrice(prod, 'delivery'),
        quantidade: 1,
        ingredientesRemovidos: [],
        complementosSelecionados: [],
        alertaEsquecimento: prod.alertaEsquecimento,
        iconeEsquecimento: prod.iconeEsquecimento,
      };
      setCart((prev) => [...prev, newItem]);
    }
  };

  const handleQuickIncrease = (prod: Product) => {
    if (hasRequiredComplements(prod)) {
      handleOpenCustomization(prod);
      return;
    }
    const simpleItemIndex = cart.findIndex(
      (item) =>
        item.produtoId === prod.id &&
        (!item.complementosSelecionados || item.complementosSelecionados.length === 0) &&
        (!item.ingredientesRemovidos || item.ingredientesRemovidos.length === 0) &&
        !item.isMeiaMeia
    );
    if (simpleItemIndex >= 0) {
      handleUpdateQuantity(simpleItemIndex, 1);
    } else {
      handleQuickAddOrCustomize(prod);
    }
  };

  const handleQuickDecrease = (prod: Product) => {
    const itemIndex = cart
      .map((it, idx) => ({ it, idx }))
      .filter((x) => x.it.produtoId === prod.id)
      .pop()?.idx;
    if (itemIndex !== undefined) {
      handleUpdateQuantity(itemIndex, -1);
    }
  };

  // Generate PIX QR Code if Mercado Pago token is set
  const generatePixPayment = async (amount: number, orderSenha: string, orderId?: string) => {
    setPixLoading(true);
    setPixCopyPaste('');
    setPixQrCodeBase64('');
    setPixPaymentId(null);
    setPixStatus('pending');

    const token = settings.mercadoPagoToken?.trim();
    try {
      const res = await fetch('/api/mercadopago/create-pix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: token || '',
          accessToken: token || '',
          amount,
          description: `Pedido ${orderSenha} - ${settings.nomeLoja || 'FastOrder'}`,
          payerEmail: 'cliente@delivery.com',
          payerName: customerName || 'Cliente',
          orderId,
        }),
      });

      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data && (data.copyPaste || data.qrCode)) {
          const generatedCopyPaste = data.copyPaste || data.qrCode;
          const generatedPaymentId = data.id ? String(data.id) : null;
          let qrB64 = data.qrCodeBase64 || '';
          if (qrB64.startsWith('data:image/')) {
            setPixQrCodeBase64(qrB64);
          } else if (qrB64) {
            qrB64 = `data:image/png;base64,${qrB64}`;
            setPixQrCodeBase64(qrB64);
          }
          setPixCopyPaste(generatedCopyPaste);
          if (generatedPaymentId) setPixPaymentId(generatedPaymentId);
          if (data.status === 'approved') {
            setPixStatus('approved');
          }
          setPixLoading(false);

          setCreatedOrder((prev) => (prev ? {
            ...prev,
            pixCopiaECola: generatedCopyPaste,
            pixQrCodeBase64: qrB64 || undefined,
            pixPaymentId: generatedPaymentId || undefined,
          } : prev));

          if (orderId) {
            const found = (orders || []).find((o) => o && o.id === orderId);
            if (found) {
              const updatedOrder = {
                ...found,
                pixCopiaECola: generatedCopyPaste,
                pixQrCodeBase64: qrB64 || undefined,
                pixPaymentId: generatedPaymentId || undefined,
              };
              syncOrderDirectly(updatedOrder);
              fetch('/api/orders', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ order: updatedOrder }),
              }).catch(() => {});
            }
          }
          return;
        }
      }
    } catch (e) {
      console.error('Erro ao gerar PIX MP:', e);
    }

    // Fallback Simulated PIX
    const safeAmount = Number(amount) || 0;
    const mockPix = `00020126580014BR.GOV.BCB.PIX0136fastorder-delivery-${Date.now()}520400005303986540${safeAmount
      .toFixed(2)
      .replace('.', '')}5802BR5915${(settings.nomeLoja || 'FastOrder').slice(0, 15)}6009SAO PAULO62070503***6304`;
    setPixCopyPaste(mockPix);
    setPixLoading(false);
  };

  // Auto-polling for real PIX payment confirmation
  useEffect(() => {
    if (checkoutStep !== 'success' || paymentMethod !== 'PIX' || !createdOrder) {
      return;
    }

    // If order was already marked as paid in store (e.g. by cashier in PDV or webhook)
    const cur = (orders || []).find((o) => o && o.id === createdOrder.id);
    if (cur && cur.status === 'Pago' && !cur.pagamentoPendente) {
      if (pixStatus !== 'approved') {
        setPixStatus('approved');
        playCallSound?.();
      }
      return;
    }

    const token = settings.mercadoPagoToken?.trim();
    if (!token || !pixPaymentId || String(pixPaymentId).startsWith('pix-') || pixStatus === 'approved') {
      return;
    }

    const interval = setInterval(async () => {
      try {
        const response = await fetch('/api/pix/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, paymentId: pixPaymentId }),
        });
        if (response.ok) {
          const data = await response.json();
          if (data && data.status === 'approved') {
            setPixStatus('approved');
            confirmPayment(createdOrder.id, 'PIX Online Aprovado');
            playCallSound?.();
            clearInterval(interval);
          }
        }
      } catch (err) {
        console.warn('Erro ao verificar status do PIX:', err);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [checkoutStep, paymentMethod, createdOrder, orders, pixPaymentId, pixStatus, settings.mercadoPagoToken, confirmPayment, playCallSound]);

  // Resume an active / pending order (e.g. after pressing Back on mobile or refreshing the page)
  const handleResumeActiveOrder = (targetOrder?: Order, openChangePayment = false) => {
    const ord = targetOrder || activeCustomerOrder || createdOrder;
    if (!ord) return;

    setCreatedOrder(ord);
    const detail = (ord.formaPagamentoDetalhe || '').toLowerCase();
    let detectedMethod: 'PIX' | 'PixTransferencia' | 'Dinheiro' | 'Credito' | 'Debito' = 'PIX';
    if (detail.includes('transferência') || detail.includes('transferencia') || ord.pixTransferenciaInfo) {
      detectedMethod = 'PixTransferencia';
    } else if (ord.metodoPagamento === 'PIX' || detail.includes('pix')) {
      detectedMethod = 'PIX';
    } else if (detail.includes('dinheiro')) {
      detectedMethod = 'Dinheiro';
    } else if (detail.includes('débito') || detail.includes('debito')) {
      detectedMethod = 'Debito';
    } else {
      detectedMethod = 'Credito';
    }
    setPaymentMethod(detectedMethod);

    if (ord.pixCopiaECola) {
      setPixCopyPaste(ord.pixCopiaECola);
    }
    if (ord.pixQrCodeBase64) {
      setPixQrCodeBase64(ord.pixQrCodeBase64);
    }
    if (ord.pixPaymentId) {
      setPixPaymentId(ord.pixPaymentId);
    }

    if (
      detectedMethod === 'PIX' &&
      ord.status === 'Aguardando Pagamento' &&
      !ord.pixCopiaECola &&
      !pixCopyPaste
    ) {
      generatePixPayment(ord.total, ord.senha, ord.id);
    }

    setShowBackExitPrompt(false);
    setShowInlineChangePayment(openChangePayment);
    setDuplicateOrderConfirmMode(false);
    setCheckoutError(null);
    setCheckoutStep('success');
    setIsCartOpen(true);
  };

  // Cancel unpaid PIX order in PDV and restore its items back to the shopping bag so customer can edit without duplicating
  const handleCancelAndRestoreToCart = (targetOrder?: Order) => {
    const ord = targetOrder || currentOrderInStore || createdOrder || activeCustomerOrder;
    if (!ord) return;

    const restoredItems: OrderItem[] = Array.isArray(ord.itens) ? [...ord.itens] : [];
    const restoredComplements: SelectedComplement[] = Array.isArray(ord.complementosPedido)
      ? [...ord.complementosPedido]
      : [];

    if (cancelOrderByCustomerDirectly) {
      cancelOrderByCustomerDirectly(
        ord.id,
        'Cliente retornou os itens para a sacola para editar o pedido antes de finalizar o pagamento PIX'
      );
    }

    setCreatedOrder(null);
    setPixCopyPaste('');
    setPixQrCodeBase64('');
    setPixPaymentId(null);
    setPixStatus('pending');
    setShowBackExitPrompt(false);
    setShowInlineChangePayment(false);
    setDuplicateOrderConfirmMode(false);
    try {
      localStorage.removeItem(ACTIVE_ORDER_STORAGE_KEY);
    } catch {}

    if (restoredItems.length > 0) {
      setCart(restoredItems);
    }
    if (restoredComplements.length > 0) {
      setCartComplements(restoredComplements);
    }

    setCheckoutError(null);
    setCheckoutStep('cart');
    setIsCartOpen(true);
  };

  // Switch payment method of the already-created order in place (updates PDV without creating a 2nd order)
  const handleInlineSwitchPayment = () => {
    const ord = currentOrderInStore || createdOrder || activeCustomerOrder;
    if (!ord) return;

    let novaFormaDetalhe = '';
    let novoMetodo: PaymentMethod = 'Caixa';
    let novoStatus: OrderStatus = 'Pago';
    let novoTroco: string | undefined = undefined;

    if (inlineNewPayment === 'PixTransferencia') {
      novoMetodo = 'PIX';
      novaFormaDetalhe = 'Pagamento PIX Transferência';
      novoStatus = 'Aguardando Pagamento';
    } else if (inlineNewPayment === 'Dinheiro') {
      novoMetodo = 'Caixa';
      novoTroco = inlineNewTroco.trim() || undefined;
      novaFormaDetalhe = novoTroco
        ? `Dinheiro (Troco para R$ ${novoTroco})`
        : 'Dinheiro na Entrega';
      novoStatus = 'Pago';
    } else if (inlineNewPayment === 'Credito') {
      novoMetodo = 'Caixa';
      novaFormaDetalhe = 'Cartão de Crédito na Entrega';
      novoStatus = 'Pago';
    } else if (inlineNewPayment === 'Debito') {
      novoMetodo = 'Caixa';
      novaFormaDetalhe = 'Cartão de Débito na Entrega';
      novoStatus = 'Pago';
    }

    const trocaInfo = {
      formaAntiga: ord.formaPagamentoDetalhe || ord.metodoPagamento,
      novaForma: novaFormaDetalhe,
      novoTroco,
      dataHora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      visualizado: false,
    };

    updateOrderPaymentMethod(
      ord.id,
      novoMetodo,
      novaFormaDetalhe,
      novoTroco,
      novoStatus,
      true,
      undefined,
      trocaInfo
    );

    sendOrderChatMessage(
      ord.id,
      `🔄 SOLICITAÇÃO: Cliente alterou a forma de pagamento de "${trocaInfo.formaAntiga}" para "${novaFormaDetalhe}". ⚠️ ATENÇÃO: PAGAMENTO PENDENTE A COBRAR (R$ ${ord.total.toFixed(2).replace('.', ',')})!`,
      'cliente',
      ord.cliente
    );

    setPaymentMethod(inlineNewPayment);
    setCreatedOrder((prev) =>
      prev
        ? {
            ...prev,
            metodoPagamento: novoMetodo,
            formaPagamentoDetalhe: novaFormaDetalhe,
            trocoPara: novoTroco,
            status: novoStatus,
            pagamentoPendente: true,
          }
        : prev
    );
    setShowInlineChangePayment(false);
    setShowBackExitPrompt(false);
  };

  // Finalize Order Execution
  const handleFinalizeOrder = async (options?: { replacePendingOrder?: boolean; forceSeparateOrder?: boolean }) => {
    setCheckoutError(null);

    if (cart.length === 0) {
      setCheckoutError('Sua sacola está vazia.');
      return;
    }

    // Anti-Duplicate Order Guard: check if customer already has an unpaid PIX order waiting in PDV
    const existingUnpaidOrder =
      activeCustomerOrder &&
      activeCustomerOrder.status === 'Aguardando Pagamento' &&
      !isOrderCancelled
        ? activeCustomerOrder
        : null;

    if (
      existingUnpaidOrder &&
      !options?.replacePendingOrder &&
      !options?.forceSeparateOrder
    ) {
      setDuplicateOrderConfirmMode(true);
      return;
    }

    if (existingUnpaidOrder && options?.replacePendingOrder && cancelOrderByCustomerDirectly) {
      cancelOrderByCustomerDirectly(
        existingUnpaidOrder.id,
        'Cancelado automaticamente pois o cliente substituiu por um novo pedido na loja'
      );
    }
    setDuplicateOrderConfirmMode(false);

    if (!paymentMethod) {
      setCheckoutError('Por favor, selecione uma forma de pagamento para continuar.');
      setCheckoutStep('payment');
      return;
    }

    if (!customerWhatsapp.trim() || !customerName.trim()) {
      setCheckoutError('Por favor, informe seu nome e telefone/WhatsApp.');
      setCheckoutStep('details');
      return;
    }

    if (orderType === 'delivery') {
      const hasDetailed = addressRua.trim().length > 0 && addressNumero.trim().length > 0 && addressBairro.trim().length > 0;
      const hasSaved = Boolean(previousOrderForWhatsapp) || isSavedAddressConfirmed;

      if (!hasDetailed && !hasSaved) {
        setCheckoutError('Por favor, informe seu endereço de entrega (Rua, Número e Bairro).');
        setCheckoutStep('details');
        return;
      }

      if (radiusInfo.isOutOfZone) {
        setCheckoutError(
          `Infelizmente a loja não realiza entregas nessa região (distância estimada: ${radiusInfo.distanceKm} km, raio máximo: ${radiusInfo.maxTierKm} km). Escolha "Retirar na Loja" ou informe outro endereço.`
        );
        setCheckoutStep('details');
        return;
      }
    }

    let finalRua = '';
    let finalNumero = '';
    let finalBairro = '';
    let finalCidade = addressCidade.trim();
    if (!finalCidade) {
      const storeCityInfo = extractStoreCityAndState(settings.enderecoLoja);
      if (storeCityInfo.cidade) {
        finalCidade = storeCityInfo.cidade;
      }
    }
    let finalCep = addressCep.trim();
    let finalComplemento = addressComplemento.trim();

    if (fullAddress.trim()) {
      const parsed = parseAddressString(fullAddress.trim());
      finalRua = addressRua.trim() || parsed.rua || fullAddress.trim();
      finalNumero = addressNumero.trim() || parsed.numero || 'S/N';
      finalBairro = addressBairro.trim() || parsed.bairro || '';
      if (!finalCidade && parsed.cidade) finalCidade = parsed.cidade;
      if (!finalCep && parsed.cep) finalCep = parsed.cep;
      if (!finalComplemento && parsed.complemento) finalComplemento = parsed.complemento;
    } else if (addressRua.trim()) {
      finalRua = addressRua.trim();
      finalNumero = addressNumero.trim() || 'S/N';
      finalBairro = addressBairro.trim() || '';
    } else if (previousOrderForWhatsapp?.enderecoEntrega?.rua) {
      finalRua = previousOrderForWhatsapp.enderecoEntrega.rua;
      finalNumero = previousOrderForWhatsapp.enderecoEntrega.numero || 'S/N';
      finalBairro = previousOrderForWhatsapp.enderecoEntrega.bairro || '';
      if (!finalCidade && previousOrderForWhatsapp.enderecoEntrega.cidade) {
        finalCidade = previousOrderForWhatsapp.enderecoEntrega.cidade;
      }
      if (!finalCep && previousOrderForWhatsapp.enderecoEntrega.cep) {
        finalCep = previousOrderForWhatsapp.enderecoEntrega.cep;
      }
      if (!finalComplemento && previousOrderForWhatsapp.enderecoEntrega.complemento) {
        finalComplemento = previousOrderForWhatsapp.enderecoEntrega.complemento;
      }
    } else {
      finalRua = 'Endereço';
      finalNumero = 'S/N';
      finalBairro = '';
    }

    // Determine payment details & pending flag
    let detailLabel = '';
    let isPendente = false;
    let paymentMethodCode: PaymentMethod = 'PIX';

    if (paymentMethod === 'PIX') {
      paymentMethodCode = 'PIX';
      detailLabel = 'PIX Online (Aguardando Pagamento)';
      isPendente = true; // Aguardar confirmação real do pagamento PIX!
    } else if (paymentMethod === 'PixTransferencia') {
      paymentMethodCode = 'PIX';
      detailLabel = 'Pagamento PIX Transferência';
      isPendente = true; // Aguardar operador marcar como pago manualmente!
    } else if (paymentMethod === 'Dinheiro') {
      paymentMethodCode = 'Caixa';
      detailLabel = trocoPara ? `Dinheiro (Troco para R$ ${trocoPara})` : 'Dinheiro na Entrega';
      isPendente = true;
    } else if (paymentMethod === 'Credito') {
      paymentMethodCode = 'Caixa';
      detailLabel = 'Cartão de Crédito na Entrega';
      isPendente = true;
    } else if (paymentMethod === 'Debito') {
      paymentMethodCode = 'Caixa';
      detailLabel = 'Cartão de Débito na Entrega';
      isPendente = true;
    }

    const finalIsAgendado = isAgendado || !shiftStatus.isShiftActive;

    if (finalIsAgendado && !agendadoPara.trim()) {
      setScheduleTimeError(true);
      setCheckoutError(`Por favor, escolha o horário de ${orderType === 'delivery' ? 'entrega' : 'retirada'} para o agendamento.`);
      setCheckoutStep('details');
      setTimeout(() => {
        const el = document.getElementById('scheduling-section');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 50);
      return;
    }

    const finalAgendadoPara = agendadoPara.trim();

    // Se for PIX Online ou PIX Transferência, o status aguarda confirmação de pagamento para liberar a cozinha.
    // Se for pagamento na entrega (Cartão/Dinheiro), o status entra liberado ('Pago'/Recebido) e pagamentoPendente = true a cobrar na entrega.
    const initialStatus: OrderStatus = (paymentMethod === 'PIX' || paymentMethod === 'PixTransferencia') ? 'Aguardando Pagamento' : 'Pago';

    const orderOptions = {
      formaPagamentoDetalhe: detailLabel,
      pagamentoPendente: isPendente,
      status: initialStatus as any,
      pixTransferenciaInfo: paymentMethod === 'PixTransferencia' ? {
        chave: settings.pixTransferenciaChave || '',
        nome: settings.pixTransferenciaNome || '',
        banco: settings.pixTransferenciaBanco || '',
      } : undefined,
      tipoPedido: (orderType === 'delivery' ? 'delivery' : 'retirada') as any,
      isAgendado: finalIsAgendado,
      agendadoPara: finalIsAgendado ? finalAgendadoPara : undefined,
      complementosPedido: cartComplements,
      enderecoEntrega:
        orderType === 'delivery'
          ? {
              rua: finalRua,
              numero: finalNumero,
              bairro: finalBairro,
              cidade: finalCidade || undefined,
              cep: finalCep || undefined,
              complemento: finalComplemento || (noComplemento ? 'Sem complemento' : undefined),
              taxaEntrega: Number(deliveryFee) || 0,
            }
          : undefined,
      trocoPara: paymentMethod === 'Dinheiro' && trocoPara ? trocoPara : undefined,
    };

    const finalCartTotal = Number(cartTotal) || 0;

    try {
      const newOrder = createOrder(
        customerName,
        customerWhatsapp,
        cart,
        finalCartTotal,
        paymentMethodCode,
        orderOptions
      );

      setCreatedOrder(newOrder);
      setShowBackExitPrompt(false);
      setShowInlineChangePayment(false);

      if (paymentMethod === 'PIX') {
        generatePixPayment(finalCartTotal, newOrder.senha, newOrder.id);
      }

      setCheckoutStep('success');
      setCart([]);
      setCartComplements([]);
      try {
        localStorage.removeItem(CART_STORAGE_KEY);
        localStorage.removeItem(CART_COMPLEMENTS_STORAGE_KEY);
        localStorage.removeItem('fastorder_delivery_cart_v1');
        localStorage.removeItem('fastorder_delivery_cart_complements_v1');
      } catch (e) {}
      setCheckoutError(null);
    } catch (err: any) {
      console.error('Erro ao finalizar pedido:', err);
      setCheckoutError(err?.message || 'Erro ao processar pedido. Tente novamente.');
    }
  };

  // GPS Location Sharing
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsLocationUrl, setGpsLocationUrl] = useState<string>('');

  const handleSendGpsLocation = () => {
    const targetOrder = createdOrder || activeDisplayOrder;
    if (!targetOrder) return;
    setGpsLoading(true);

    const fullAddr = targetOrder.enderecoEntrega
      ? formatDeliveryAddress(targetOrder.enderecoEntrega, settings.enderecoLoja, {
          includeCity: true,
          includeCep: true,
          includeComplement: true,
          includeReference: true,
        })
      : '';

    const mapsUrl = getGoogleMapsUrl(targetOrder.enderecoEntrega, settings.enderecoLoja);
    setGpsLocationUrl(mapsUrl);

    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setGpsLoading(false);
          const { latitude, longitude } = position.coords;
          const liveCoordsUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;
          setGpsLocationUrl(liveCoordsUrl);

          let msg = `📍 *LOCALIZAÇÃO GPS PARA ENTREGA (Pedido ${formatOrderNumber(targetOrder.senha)})*\n\n`;
          msg += `*Cliente:* ${targetOrder.cliente}\n`;
          msg += `*Link Google Maps:* ${liveCoordsUrl}\n`;
          if (fullAddr) msg += `*Endereço:* ${fullAddr}\n`;

          const encoded = encodeURIComponent(msg);
          window.open(`https://wa.me/?text=${encoded}`, '_blank');
        },
        (error) => {
          setGpsLoading(false);
          console.warn('Geolocation error / permission denied:', error);

          let msg = `📍 *LOCALIZAÇÃO DE ENTREGA (Pedido ${formatOrderNumber(targetOrder.senha)})*\n\n`;
          msg += `*Cliente:* ${targetOrder.cliente}\n`;
          msg += `*Link Google Maps:* ${mapsUrl}\n`;
          if (fullAddr) msg += `*Endereço:* ${fullAddr}\n`;

          const encoded = encodeURIComponent(msg);
          window.open(`https://wa.me/?text=${encoded}`, '_blank');
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    } else {
      setGpsLoading(false);

      let msg = `📍 *LOCALIZAÇÃO DE ENTREGA (Pedido ${formatOrderNumber(targetOrder.senha)})*\n\n`;
      msg += `*Cliente:* ${targetOrder.cliente}\n`;
      msg += `*Link Google Maps:* ${mapsUrl}\n`;
      if (fullAddr) msg += `*Endereço:* ${fullAddr}\n`;

      const encoded = encodeURIComponent(msg);
      window.open(`https://wa.me/?text=${encoded}`, '_blank');
    }
  };

  const handleCopyPix = () => {
    if (!pixCopyPaste) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(pixCopyPaste).catch(() => {
        fallbackCopyTextToClipboard(pixCopyPaste);
      });
    } else {
      fallbackCopyTextToClipboard(pixCopyPaste);
    }
    setCopiedPix(true);
    setTimeout(() => setCopiedPix(false), 2500);
  };

  const handleCopyPixTransferChave = (chave: string) => {
    if (!chave) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(chave).catch(() => {
        fallbackCopyTextToClipboard(chave);
      });
    } else {
      fallbackCopyTextToClipboard(chave);
    }
    setCopiedPixTransferChave(true);
    setTimeout(() => setCopiedPixTransferChave(false), 2500);
  };

  const fallbackCopyTextToClipboard = (text: string) => {
    try {
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.position = 'fixed';
      textArea.style.left = '-999999px';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
    } catch (e) {
      console.warn('Fallback copy failed', e);
    }
  };

  const handleSendWhatsAppConfirmation = () => {
    const targetOrder = createdOrder || activeDisplayOrder;
    if (!targetOrder) return;
    const itemsText = (targetOrder.itens || [])
      .map((it) => `• ${it.quantidade}x ${it.nomeProduto} (R$ ${getOrderItemTotal(it).toFixed(2).replace('.', ',')})`)
      .join('\n');

    let complementsBagText = '';
    if (targetOrder.complementosPedido && targetOrder.complementosPedido.length > 0) {
      const groupedMap: Record<string, { nome: string; preco: number; count: number }> = {};
      for (const c of targetOrder.complementosPedido) {
        const key = `${c.grupoId || ''}-${c.ingredienteId || c.ingredienteNome}`;
        if (groupedMap[key]) {
          groupedMap[key].count += 1;
        } else {
          groupedMap[key] = { nome: c.ingredienteNome, preco: Number(c.preco || 0), count: 1 };
        }
      }
      complementsBagText = `\n*Adicionais da Sacola / Pedido:*\n` +
        Object.values(groupedMap)
          .map((g) => {
            const totalPreco = g.preco * g.count;
            return `• ${g.count > 1 ? `${g.count}x ` : ''}${g.nome}${totalPreco > 0 ? ` (+R$ ${totalPreco.toFixed(2).replace('.', ',')})` : ' (+R$ 0,00)'}`;
          })
          .join('\n') + `\n`;
    }

    let msg = `*🛍️ NOVO PEDIDO DELIVERY ${formatOrderNumber(targetOrder.senha)}*\n\n`;
    msg += `*Cliente:* ${targetOrder.cliente}\n`;
    msg += `*Telefone:* ${targetOrder.whatsapp}\n`;
    msg += `*Tipo:* ${targetOrder.tipoPedido === 'delivery' ? 'Entrega em Casa' : 'Retirada na Loja'}\n`;

    if (targetOrder.enderecoEntrega) {
      msg += `*Endereço:* ${targetOrder.enderecoEntrega.rua}, ${targetOrder.enderecoEntrega.numero} - ${targetOrder.enderecoEntrega.bairro}`;
      if (targetOrder.enderecoEntrega.cidade) msg += `, ${targetOrder.enderecoEntrega.cidade}`;
      if (targetOrder.enderecoEntrega.cep) msg += ` (CEP: ${targetOrder.enderecoEntrega.cep})`;
      if (targetOrder.enderecoEntrega.complemento) msg += ` (${targetOrder.enderecoEntrega.complemento})`;
      msg += `\n*Taxa de Entrega:* R$ ${Number(targetOrder.enderecoEntrega.taxaEntrega || 0).toFixed(2).replace('.', ',')}\n`;
    }

    msg += `\n*Itens:*\n${itemsText}\n`;
    if (complementsBagText) msg += complementsBagText;

    if (isOrderPaid) {
      msg += `\n*Pagamento:* ${targetOrder.formaPagamentoDetalhe || 'PIX'} (Confirmado ✅)\n`;
      msg += `*Status:* ✅ PAGO E CONFIRMADO\n`;
    } else if (paymentMethod === 'PixTransferencia' || targetOrder.formaPagamentoDetalhe === 'Pagamento PIX Transferência') {
      const pixChave = targetOrder.pixTransferenciaInfo?.chave || settings.pixTransferenciaChave || '';
      const pixNome = targetOrder.pixTransferenciaInfo?.nome || settings.pixTransferenciaNome || '';
      const pixBanco = targetOrder.pixTransferenciaInfo?.banco || settings.pixTransferenciaBanco || '';

      msg += `\n*Pagamento:* Pagamento PIX Transferência (Aguardando Transferência ⏳)\n`;
      msg += `*Status:* ⏳ AGUARDANDO TRANSFERÊNCIA PIX\n`;
      if (pixChave) msg += `*Chave PIX:* ${pixChave}\n`;
      if (pixNome) msg += `*Favorecido:* ${pixNome}\n`;
      if (pixBanco) msg += `*Banco:* ${pixBanco}\n`;
      msg += `⚠️ *Aviso:* Por favor, envie o comprovante da transferência aqui para o operador confirmar o pagamento manualmente e liberar a produção na cozinha.\n`;
    } else if (paymentMethod === 'PIX') {
      msg += `\n*Pagamento:* PIX Online (Aguardando Pagamento ⏳)\n`;
      msg += `*Status:* ⏳ AGUARDANDO PAGAMENTO DO PIX\n`;
      msg += `⚠️ *Aviso:* O pedido entrará em produção na cozinha assim que o pagamento via PIX for confirmado.\n`;
    } else {
      msg += `\n*Pagamento:* ${targetOrder.formaPagamentoDetalhe || targetOrder.metodoPagamento}\n`;
      msg += `*Status:* A pagar na ${targetOrder.tipoPedido === 'delivery' ? 'entrega' : 'retirada'}\n`;
    }

    msg += `*TOTAL:* R$ ${Number(targetOrder.total || 0).toFixed(2).replace('.', ',')}\n\n`;

    const trackingUrl = targetOrder.trackingToken
      ? `${window.location.origin}/#acompanhar/${targetOrder.trackingToken}`
      : `${window.location.origin}/#acompanhar/${targetOrder.id}`;
    msg += `📍 *Link de Acompanhamento em Tempo Real:*\n${trackingUrl}\n\n`;

    if (isOrderPaid) {
      msg += `Aguardando preparo da loja!`;
    } else if (paymentMethod === 'PixTransferencia' || createdOrder.formaPagamentoDetalhe === 'Pagamento PIX Transferência') {
      msg += `Seguem dados do pedido e comprovante do PIX Transferência para conferência manual da loja!`;
    } else if (paymentMethod === 'PIX') {
      msg += `Seguem dados do pedido. Aguardando conferência do PIX!`;
    } else {
      msg += `Aguardando confirmação da loja!`;
    }

    const rawNumber = settings.whatsappNotificationNumber || settings.telefoneLoja || '';
    const cleanNumber = rawNumber.replace(/\D/g, '');
    const encoded = encodeURIComponent(msg);
    const targetUrl = cleanNumber.length >= 10
      ? `https://wa.me/55${cleanNumber.startsWith('55') ? cleanNumber.slice(2) : cleanNumber}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
    window.open(targetUrl, '_blank');
  };

  const displayOrder = createdOrder || currentOrderInStore || activeCustomerOrder;

  return (
    <div className="w-full min-h-full bg-[#F8F7F5] text-stone-900 pb-28 flex flex-col">
      {/* Cover Photo Banner & Rating */}
      <div className="relative w-full h-36 sm:h-44 md:h-52 bg-stone-900 overflow-hidden">
        {settings.bannerUrl ? (
          <img
            src={settings.bannerUrl}
            alt={settings.nomeLoja || 'Banner da Loja'}
            className="w-full h-full object-cover opacity-90"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-r from-amber-900 via-stone-900 to-amber-950 flex items-center justify-center">
            <span className="text-4xl opacity-25">🍔</span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/30" />

        {/* Rating Badge in Top-Right Corner */}
        <div className="absolute top-3 right-4 z-10 flex items-center gap-1 bg-black/60 backdrop-blur-md text-amber-300 font-bold px-2.5 py-1 rounded-full text-xs shadow-sm border border-white/10">
          <Star size={12} className="fill-amber-400 text-amber-400" />
          <span>5.0</span>
        </div>

        {/* Floating Cart Button in Header (if cart > 0) */}
        {cart.length > 0 && (
          <button
            type="button"
            onClick={handleOpenCart}
            className="absolute top-3 left-4 z-10 flex items-center gap-1.5 bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold px-3 py-1 rounded-full text-xs shadow-md transition-all active:scale-95 cursor-pointer"
          >
            <ShoppingBag size={13} />
            <span>Sacola ({cart.reduce((a, b) => a + Number(b.quantidade || 1), 0)})</span>
          </button>
        )}
      </div>

      {/* Floating Store Profile Card */}
      <div className="max-w-xl mx-auto w-full px-4 -mt-10 sm:-mt-12 relative z-10">
        <div className="bg-white rounded-3xl shadow-md border border-stone-200/80 p-4 pt-0 text-center flex flex-col items-center">
          {/* Centered Circular Logo */}
          <div className="-mt-10 w-20 h-20 rounded-full border-4 border-white shadow-md overflow-hidden bg-white flex items-center justify-center shrink-0">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.nomeLoja || 'Logo'}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-amber-500 text-stone-950 flex items-center justify-center font-serif font-black text-xl">
                {settings.nomeLoja ? settings.nomeLoja.slice(0, 2).toUpperCase() : 'HL'}
              </div>
            )}
          </div>

          {/* Store Name */}
          <h1 className="text-xl sm:text-2xl font-bold text-stone-900 mt-2 font-serif tracking-tight">
            {settings.nomeLoja || 'Hora do Lanche'}
          </h1>

          {/* Opening Status & Schedule Line */}
          <button
            type="button"
            onClick={() => setIsAboutModalOpen(true)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold mt-1 cursor-pointer hover:opacity-85 transition-opacity"
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${shiftStatus.isShiftActive ? 'bg-emerald-500 ring-2 ring-emerald-200' : 'bg-rose-500 ring-2 ring-rose-200'}`}></span>
            <span className={shiftStatus.isShiftActive ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold'}>
              {shiftStatus.isShiftActive
                ? `Aberto até às ${settings.turno?.horarioFim || '23:00'}`
                : `Loja Fechada ${settings.deliveryAceitaAgendamento !== false ? '• Aceitando Agendamentos' : ''}`}
            </span>
            <ChevronRight size={13} className="text-stone-400" />
          </button>

          {/* Delivery & Takeout row with top hairline border */}
          <div
            onClick={() => setIsAboutModalOpen(true)}
            className="w-full mt-3 pt-2.5 border-t border-stone-100 flex items-center justify-between text-xs text-stone-600 hover:text-stone-900 cursor-pointer px-2 transition-colors"
          >
            <div className="flex items-center gap-2 font-medium">
              <span>🛵 Entrega</span>
              <span className="text-stone-300">•</span>
              <span>🏬 Retirada</span>
            </div>
            <div className="flex items-center gap-0.5 text-[11px] text-stone-400 font-medium">
              <span>Sobre a loja</span>
              <ChevronRight size={13} />
            </div>
          </div>
        </div>

        {/* Promotional / Minimum Order Strip */}
        <div className="mt-2.5 bg-amber-400/95 text-stone-950 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-2xs">
          <span>🛍️</span>
          <span>
            {(settings.pedidoMinimo ?? 0) > 0
              ? `Pedido Mínimo: R$ ${(settings.pedidoMinimo ?? 0).toFixed(2).replace('.', ',')}`
              : 'Sem valor mínimo de pedido! Monte seu lanche com facilidade.'}
          </span>
        </div>
      </div>

      {/* Main Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 flex-1 w-full space-y-6">
        {/* Banner de Pedido Ativo / PIX Pendente (Evita que o cliente perca a referência ao apertar Voltar ou atualizar a página) */}
        {activeCustomerOrder &&
          activeCustomerOrder.status !== 'Cancelado' &&
          activeCustomerOrder.status !== 'Entregue' &&
          !isCartOpen && (
            <div
              className={`p-4 sm:p-5 rounded-2xl shadow-lg border-2 transition-all ${
                activeCustomerOrder.status === 'Aguardando Pagamento'
                  ? 'bg-amber-50 border-amber-400 text-stone-900'
                  : 'bg-emerald-50 border-emerald-400 text-stone-900'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${
                      activeCustomerOrder.status === 'Aguardando Pagamento'
                        ? 'bg-amber-500 text-stone-950 animate-pulse'
                        : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {activeCustomerOrder.status === 'Aguardando Pagamento' ? (
                      <QrCode size={24} />
                    ) : (
                      <CheckCircle2 size={24} />
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                          activeCustomerOrder.status === 'Aguardando Pagamento'
                            ? 'bg-amber-200 text-amber-950 border-amber-400'
                            : 'bg-emerald-200 text-emerald-950 border-emerald-400'
                        }`}
                      >
                        {activeCustomerOrder.status === 'Aguardando Pagamento'
                          ? '⏳ Aguardando Pagamento PIX'
                          : `✅ Pedido em Andamento (${activeCustomerOrder.status})`}
                      </span>
                      <span className="text-sm font-serif font-extrabold text-stone-900">
                        Pedido {formatOrderNumber(activeCustomerOrder.senha)} • R${' '}
                        {Number(activeCustomerOrder?.total || 0).toFixed(2).replace('.', ',')}
                      </span>
                    </div>
                    {activeCustomerOrder.status === 'Aguardando Pagamento' ? (
                      <p className="text-xs text-stone-700 leading-relaxed">
                        <strong>Atenção:</strong> Seu pedido <strong>já foi registrado na loja</strong>, mas aguarda a conclusão do pagamento PIX.{' '}
                        <span className="underline font-semibold text-amber-900">
                          Não é necessário fazer um novo pedido!
                        </span>{' '}
                        Retome o QR Code abaixo, troque a forma de pagamento ou altere os itens.
                      </p>
                    ) : (
                      <p className="text-xs text-stone-700 leading-relaxed">
                        Seu pedido <strong>{formatOrderNumber(activeCustomerOrder.senha)}</strong> já foi recebido pela loja! Acompanhe o status em tempo real abaixo.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activeCustomerOrder.status === 'Aguardando Pagamento' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleResumeActiveOrder(activeCustomerOrder, false)}
                        className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-sm flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                      >
                        <QrCode size={15} />
                        <span>Retomar Pagamento PIX (QR Code)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResumeActiveOrder(activeCustomerOrder, true)}
                        className="px-3.5 py-2.5 rounded-xl bg-stone-900 hover:bg-black text-white font-bold text-xs shadow-xs flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                      >
                        <RefreshCw size={14} />
                        <span>Trocar Pagamento</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancelAndRestoreToCart(activeCustomerOrder)}
                        className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                        title="Cancela este pedido pendente no caixa e devolve os itens para você editar na sacola"
                      >
                        <RotateCcw size={14} className="text-amber-700" />
                        <span>Alterar Itens na Sacola</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleResumeActiveOrder(activeCustomerOrder, false)}
                        className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileText size={14} />
                        <span>Ver Resumo</span>
                      </button>
                      <a
                        href={`#acompanhar/${activeCustomerOrder.trackingToken || activeCustomerOrder.id}`}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm flex items-center gap-1.5 cursor-pointer"
                      >
                        <Compass size={15} />
                        <span>Acompanhar em Tempo Real</span>
                      </a>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

        {/* Banner de Status de Turno / Loja Fechada & Agendamento (Clean & Discreto) */}
        {!shiftStatus.isShiftActive ? (
          <div className="bg-amber-50/90 border border-amber-200/90 text-amber-950 p-3.5 rounded-2xl flex items-center justify-between gap-3 text-xs shadow-2xs">
            <div className="flex items-center gap-2.5">
              <span className="text-xl shrink-0">📅</span>
              <div>
                <strong className="block font-bold text-amber-950">Loja Fechada no Momento</strong>
                <span className="text-[11px] text-amber-800">
                  {shiftStatus.message}.
                  {settings.deliveryAceitaAgendamento !== false
                    ? ' Você pode escolher seus produtos e agendar a entrega para quando a loja abrir!'
                    : ' No momento a loja não está recebendo novos pedidos.'}
                </span>
              </div>
            </div>
          </div>
        ) : shiftStatus.mode === 'especial' ? (
          <div className="bg-amber-500 text-stone-950 p-3 sm:p-3.5 rounded-2xl shadow-2xs border border-amber-400 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="text-xl">⭐</span>
              <strong className="font-bold text-xs sm:text-sm text-stone-950">Turno Especial Ativo</strong>
            </div>
            <span className="bg-white text-amber-950 px-2.5 py-1 rounded-lg font-extrabold text-[10px] uppercase tracking-wider shrink-0 shadow-2xs">
              CARDÁPIO ESPECIAL
            </span>
          </div>
        ) : null}

        {/* Vitrine de Destaques (Estilo Imagem de Referência - 2 Colunas) */}
        {destaqueProducts.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-bold text-stone-900 font-serif tracking-tight">
                Destaques
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {destaqueProducts.map((prod) => (
                <div
                  key={`destaque-${prod.id}`}
                  onClick={() => handleOpenCustomization(prod)}
                  className="bg-white rounded-2xl border border-stone-200/80 shadow-2xs overflow-hidden flex flex-col justify-between hover:border-amber-300 hover:shadow-xs transition-all cursor-pointer group"
                >
                  <div className="w-full h-28 sm:h-32 bg-stone-100 overflow-hidden relative">
                    {prod.imagem ? (
                      <img
                        src={prod.imagem}
                        alt={prod.nome}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-stone-300 text-2xl font-serif">
                        🍔
                      </div>
                    )}
                  </div>
                  <div className="p-2.5 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="text-xs sm:text-sm font-semibold text-stone-900 line-clamp-1 group-hover:text-amber-800">
                        {prod.nome}
                      </h3>
                      <p className="text-[11px] text-stone-500 line-clamp-1 mt-0.5 leading-snug">
                        {prod.descricao || 'Item preparado na hora com ingredientes selecionados'}
                      </p>
                    </div>
                    <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-stone-100">
                      <span className="text-xs sm:text-sm font-bold text-emerald-600 font-mono tabular-nums">
                        {formatProductDisplayPrice(prod, ingredients, complementGroups, 'delivery', products)}
                      </span>
                      <span className="w-6 h-6 rounded-lg bg-stone-100 group-hover:bg-amber-500 group-hover:text-white text-stone-600 flex items-center justify-center transition-colors">
                        <Plus size={13} />
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Setores & Barra de Navegação Clean */}
        <div className="space-y-2.5 pt-1">
          {/* Dropdown "Selecionar um setor" (Fiel à Imagem de Referência) */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <select
                value={selectedCategoryId}
                onChange={(e) => handleCategoryNavClick(e.target.value)}
                className="w-full appearance-none bg-white border border-stone-200/90 rounded-xl px-4 py-2.5 pr-9 text-xs sm:text-sm font-semibold text-stone-700 shadow-2xs cursor-pointer focus:outline-none focus:border-amber-500"
              >
                <option value="all">Selecionar um setor (Todos os Produtos)</option>
                {categories
                  .filter((c) => c.ativa && activeCategoryIds.has(c.id))
                  .sort((a, b) => a.display_order - b.display_order)
                  .map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.nome}
                    </option>
                  ))}
              </select>
              <ChevronDown size={15} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
            </div>

            <button
              type="button"
              onClick={handleScrollToTop}
              className="p-2.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-100 text-stone-700 shadow-2xs shrink-0 cursor-pointer active:scale-95"
              title="Voltar ao topo"
            >
              <ArrowUp size={15} />
            </button>
          </div>

          {/* Busca Rápida de Produtos */}
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Digite para buscar um item..."
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-stone-200 bg-white text-stone-900 text-xs sm:text-sm font-medium focus:outline-none focus:border-amber-500 shadow-2xs"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* Chips horizontais de navegação rápida por setor */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            <button
              type="button"
              onClick={() => handleCategoryNavClick('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                selectedCategoryId === 'all' && activeVisibleCatId === 'all'
                  ? 'bg-stone-900 text-white shadow-xs'
                  : 'bg-white text-stone-600 border border-stone-200/80 hover:bg-stone-100'
              }`}
            >
              Todos
            </button>

            {categories
              .filter((c) => c.ativa && activeCategoryIds.has(c.id))
              .sort((a, b) => a.display_order - b.display_order)
              .map((cat) => {
                const isActive = activeVisibleCatId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleCategoryNavClick(cat.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                      isActive
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'bg-white text-stone-600 border border-stone-200/80 hover:bg-stone-100'
                    }`}
                  >
                    {cat.nome}
                  </button>
                );
              })}
          </div>
        </div>

        {/* Product Sections Grouped by Category */}
        <div id="products-section-container" className="space-y-8 pb-12 pt-2">
          {groupedCategories.map(({ category: cat, products: catProds }) => (
            <section
              key={cat.id}
              id={`cat-section-${cat.id}`}
              className="space-y-3 scroll-mt-28"
            >
              {/* Título do Setor: Limpo e Editorial (Fiel à Imagem 2, sem caixa cinza pesada) */}
              <div className="flex items-center justify-between pt-1">
                <h2 className="text-base sm:text-lg font-bold text-stone-900 font-serif tracking-tight">
                  {cat.nome}
                </h2>
                <span className="text-[11px] text-stone-400 font-medium">
                  {catProds.length} {catProds.length === 1 ? 'item' : 'itens'}
                </span>
              </div>

              {/* Banner com a Imagem da Categoria (se houver imagem) */}
              {cat.imagem && cat.imagem.trim() !== '' && (
                <div className="w-full rounded-2xl overflow-hidden border border-stone-200/80 shadow-2xs bg-stone-100">
                  <img
                    src={cat.imagem}
                    alt={`Banner da categoria ${cat.nome}`}
                    loading="lazy"
                    className="w-full h-32 sm:h-40 md:h-44 object-cover"
                    onError={(e) => {
                      const parent = (e.currentTarget.parentElement as HTMLElement);
                      if (parent) parent.style.display = 'none';
                    }}
                  />
                </div>
              )}

              {/* 3. Grid de Produtos da Categoria */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
                {catProds.map((prod) => {
                  const prodQty = cart
                    .filter((item) => item.produtoId === prod.id)
                    .reduce((sum, item) => sum + item.quantidade, 0);

                  return (
                    <div
                      key={prod.id}
                      onClick={() => handleOpenCustomization(prod)}
                      className="bg-white rounded-2xl border border-stone-200/80 shadow-2xs overflow-hidden p-3.5 flex items-center justify-between gap-3.5 hover:border-amber-300 hover:shadow-xs transition-all group cursor-pointer"
                    >
                      <div className="flex-1 min-w-0 flex flex-col justify-between self-stretch">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3 className="text-sm font-bold text-stone-900 group-hover:text-amber-800 transition-colors line-clamp-1">
                              {prod.nome}
                            </h3>
                            {prod.isCombo && (
                              <span className="bg-violet-700 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded uppercase tracking-wider flex items-center gap-0.5 shrink-0">
                                <Layers size={9} /> Combo
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-stone-500 line-clamp-2 mt-1 leading-snug">
                            {prod.descricao || 'Item preparado com ingredientes frescos e selecionados.'}
                          </p>
                          {prod.isCombo && prod.comboItens && prod.comboItens.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {prod.comboItens.map((ci) => {
                                const sp = products.find((p) => p.id === ci.produtoId);
                                if (!sp) return null;
                                return (
                                  <span
                                    key={ci.id}
                                    className="text-[9px] font-bold bg-violet-50 text-violet-800 border border-violet-200 px-1.5 py-0.5 rounded"
                                  >
                                    {ci.quantidade}x {sp.nome}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 mt-3 pt-1">
                          <div className="text-emerald-600 font-bold font-mono text-sm sm:text-base">
                            {formatProductDisplayPrice(prod, ingredients, complementGroups, 'delivery', products)}
                          </div>

                          {prodQty > 0 && !hasRequiredComplements(prod) ? (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="flex items-center gap-1 bg-amber-50 p-0.5 rounded-xl border border-amber-200 shrink-0"
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleQuickDecrease(prod);
                                }}
                                title="Diminuir quantidade"
                                className="w-6 h-6 rounded-lg bg-white hover:bg-amber-100 text-amber-900 flex items-center justify-center border border-amber-200/60 shadow-2xs cursor-pointer active:scale-95 transition-all"
                              >
                                <Minus size={12} />
                              </button>
                              <span className="text-xs font-bold text-amber-950 px-1 min-w-[18px] text-center">
                                {prodQty}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleQuickIncrease(prod);
                                }}
                                title="Aumentar quantidade"
                                className="w-6 h-6 rounded-lg bg-amber-500 hover:bg-amber-600 text-stone-950 flex items-center justify-center shadow-2xs cursor-pointer active:scale-95 transition-all"
                              >
                                <Plus size={12} />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleQuickAddOrCustomize(prod);
                              }}
                              title={hasRequiredComplements(prod) ? 'Personalizar item' : 'Adicionar ao pedido'}
                              className="w-7 h-7 rounded-lg bg-stone-100 hover:bg-amber-500 hover:text-white text-stone-700 flex items-center justify-center shadow-2xs transition-all active:scale-95 cursor-pointer shrink-0"
                            >
                              <Plus size={14} />
                            </button>
                          )}
                        </div>
                      </div>

                      {prod.imagem && (
                        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden shrink-0 border border-stone-100 bg-stone-50">
                          <img
                            src={prod.imagem}
                            alt={prod.nome}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}

          {groupedCategories.length === 0 && (
            <div className="py-12 text-center text-stone-500 bg-white rounded-2xl border border-stone-200 shadow-2xs">
              <ShoppingBag size={40} className="mx-auto text-stone-300 mb-2" />
              <p className="text-sm font-semibold">Nenhum produto encontrado nesta categoria ou busca.</p>
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="mt-3 text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                >
                  Limpar busca
                </button>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Floating Bottom Bar: Pending PIX Order & Shopping Bag */}
      {!isCartOpen &&
        (cart.length > 0 ||
          (activeCustomerOrder &&
            activeCustomerOrder.status !== 'Cancelado' &&
            activeCustomerOrder.status !== 'Entregue')) && (
          <div className="fixed bottom-4 left-0 right-0 z-40 px-4">
            <div className="max-w-xl mx-auto space-y-2">
              {activeCustomerOrder &&
                activeCustomerOrder.status === 'Aguardando Pagamento' && (
                  <button
                    type="button"
                    onClick={() => handleResumeActiveOrder(activeCustomerOrder, false)}
                    className="w-full py-3 px-4 bg-amber-500 hover:bg-amber-400 text-stone-950 rounded-2xl shadow-xl flex items-center justify-between border-2 border-stone-900 cursor-pointer transition-all active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 text-left">
                      <div className="w-9 h-9 rounded-xl bg-stone-900 text-amber-400 flex items-center justify-center shrink-0 shadow-xs animate-pulse">
                        <QrCode size={18} />
                      </div>
                      <div>
                        <span className="block text-xs font-extrabold text-stone-950 uppercase tracking-wide">
                          ⏳ Pedido {formatOrderNumber(activeCustomerOrder.senha)} Aguardando PIX
                        </span>
                        <span className="block text-[11px] font-bold text-stone-800">
                          Toque aqui para abrir o QR Code ou trocar pagamento
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 font-serif font-extrabold text-sm text-stone-950 bg-white/80 px-3 py-1.5 rounded-xl border border-stone-900/20 shrink-0">
                      <span>R$ {Number(activeCustomerOrder.total || 0).toFixed(2).replace('.', ',')}</span>
                      <ChevronRight size={16} />
                    </div>
                  </button>
                )}

              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={handleOpenCart}
                  className="w-full py-3.5 px-5 bg-stone-900 hover:bg-black text-white rounded-2xl shadow-xl flex items-center justify-between border border-amber-500/30 cursor-pointer transition-all active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-amber-500 text-stone-950 font-extrabold text-xs flex items-center justify-center shadow-2xs">
                      {cart.reduce((a, b) => a + Number(b.quantidade || 1), 0)}
                    </div>
                    <div className="text-left">
                      <span className="block text-xs font-bold text-stone-200">Ver Sacola de Pedidos</span>
                      <span className="block text-[11px] text-stone-400">
                        Subtotal: R$ {cartSubtotal.toFixed(2).replace('.', ',')}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-amber-400 font-serif font-bold text-base">
                    <span>R$ {(isFeeCalculated || orderType === 'retirada' ? cartTotal : cartSubtotal).toFixed(2).replace('.', ',')}</span>
                    <ChevronRight size={18} />
                  </div>
                </button>
              )}
            </div>
          </div>
        )}

      {/* Modal: Customize Product */}
      {customizingProduct && (
        <div
          onClick={() => setCustomizingProduct(null)}
          className="fixed inset-0 z-50 bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-stone-200 flex flex-col max-h-[90vh] cursor-default relative"
          >
            {customizingProduct.imagem ? (
              <div className="relative">
                <img
                  src={customizingProduct.imagem}
                  alt={customizingProduct.nome}
                  className="w-full h-44 object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none';
                  }}
                />
                <button
                  type="button"
                  onClick={() => setCustomizingProduct(null)}
                  className="absolute top-3 left-3 px-3 py-1.5 rounded-full bg-stone-900/80 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-black cursor-pointer shadow-sm"
                >
                  <ArrowLeft size={14} />
                  <span>Voltar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCustomizingProduct(null)}
                  className="absolute top-3 right-3 w-9 h-9 rounded-full bg-stone-900/80 text-white flex items-center justify-center hover:bg-black cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between p-4 pb-0">
                <button
                  type="button"
                  onClick={() => setCustomizingProduct(null)}
                  className="px-3 py-1.5 rounded-full bg-stone-100 text-stone-700 text-xs font-bold flex items-center gap-1.5 hover:bg-stone-200 cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Voltar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCustomizingProduct(null)}
                  className="w-9 h-9 rounded-full bg-stone-100 text-stone-600 flex items-center justify-center hover:bg-stone-200 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            )}

            <div className="p-5 overflow-y-auto flex-1 space-y-5">
              <div>
                <h3 className="text-xl font-serif font-bold text-stone-900">
                  {customizingProduct.nome}
                </h3>
                <p className="text-xs text-stone-500 mt-1">{customizingProduct.descricao}</p>
                <div className="text-amber-800 font-serif font-bold text-lg mt-2 flex items-center justify-between">
                  <span>
                    R${' '}
                    {(isMeiaMeiaMode && secondHalfProduct
                      ? calculatedMeiaMeiaUnitPrice
                      : getProductChannelPrice(customizingProduct, 'delivery')
                    )
                      .toFixed(2)
                      .replace('.', ',')}
                  </span>
                  {isMeiaMeiaMode && secondHalfProduct && (
                    <span className="text-[11px] font-sans font-semibold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full border border-amber-200">
                      {settings.regraCalculoMeiaMeia === 'media' ? 'Preço Médio' : 'Maior Valor'}
                    </span>
                  )}
                </div>
              </div>

              {/* Pizza Meio a Meio Mode Switcher */}
              {customizingProduct.permiteMeiaMeia && (
                <div className="border border-amber-200 bg-amber-50/60 p-3.5 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="text-base">🍕</span>
                      <span className="text-xs font-bold text-stone-800 uppercase tracking-wider">
                        Tipo de Pizza
                      </span>
                    </div>
                    <span className="text-[10px] font-bold text-amber-800 bg-amber-200/70 px-2 py-0.5 rounded-full">
                      Opção Disponível
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMeiaMeiaMode(false);
                        setMeiaMeiaError(null);
                      }}
                      className={`p-2.5 rounded-xl text-xs font-bold border transition-all flex flex-col items-center justify-center gap-1 cursor-pointer ${
                        !isMeiaMeiaMode
                          ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                          : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      <span>🍕 Inteira (1 Sabor)</span>
                      <span className={`text-[10px] font-normal ${!isMeiaMeiaMode ? 'text-amber-100' : 'text-stone-500'}`}>
                        R$ {getProductChannelPrice(customizingProduct, 'delivery').toFixed(2).replace('.', ',')}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsMeiaMeiaMode(true);
                        setMeiaMeiaError(null);
                      }}
                      className={`p-2.5 rounded-xl text-xs font-bold border transition-all flex flex-col items-center justify-center gap-1 cursor-pointer ${
                        isMeiaMeiaMode
                          ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                          : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      <span>🍕½ Meio a Meio (2 Sabores)</span>
                      <span className={`text-[10px] font-normal ${isMeiaMeiaMode ? 'text-amber-100' : 'text-stone-500'}`}>
                        {secondHalfProduct
                          ? `R$ ${calculatedMeiaMeiaUnitPrice.toFixed(2).replace('.', ',')}`
                          : 'Escolha o 2º sabor'}
                      </span>
                    </button>
                  </div>

                  {isMeiaMeiaMode && (
                    <div className="space-y-3 pt-2 border-t border-amber-200/80">
                      {/* 1st Half Info */}
                      <div className="bg-white p-3 rounded-xl border border-amber-300 text-xs space-y-1">
                        <div className="flex items-center justify-between font-bold text-stone-900">
                          <span className="flex items-center gap-1">
                            <span className="text-amber-600 font-extrabold">1ª Metade (50%):</span> {customizingProduct.nome}
                          </span>
                          <span className="text-stone-500 font-normal">
                            R$ {getProductChannelPrice(customizingProduct, 'delivery').toFixed(2).replace('.', ',')}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-500">{customizingProduct.descricao}</p>
                      </div>

                      {/* 2nd Half Selection */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-stone-900 flex items-center gap-1">
                            <span className="text-amber-600 font-extrabold">2ª Metade (50%):</span>
                            {secondHalfProduct ? secondHalfProduct.nome : <span className="text-rose-600 font-bold">* Selecione o sabor</span>}
                          </label>
                          {secondHalfProduct && (
                            <button
                              type="button"
                              onClick={() => {
                                setSecondHalfProduct(null);
                                setSecondHalfRemovedIngs([]);
                              }}
                              className="text-[10px] text-rose-600 hover:underline font-bold"
                            >
                              Trocar Sabor
                            </button>
                          )}
                        </div>

                        {/* Search 2nd Half */}
                        <div className="relative">
                          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400" />
                          <input
                            type="text"
                            value={secondHalfSearch}
                            onChange={(e) => setSecondHalfSearch(e.target.value)}
                            placeholder="Buscar sabor para a 2ª metade..."
                            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-stone-200 bg-white"
                          />
                        </div>

                        {/* 2nd Half Product Cards */}
                        <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                          {eligibleSecondHalves.map((p) => {
                            const isSelected = secondHalfProduct?.id === p.id;
                            const isCurrent = customizingProduct.id === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => {
                                  setSecondHalfProduct(p);
                                  setSecondHalfRemovedIngs([]);
                                  setMeiaMeiaError(null);
                                }}
                                className={`w-full p-2.5 rounded-xl text-left border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                  isSelected
                                    ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                                    : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                                }`}
                              >
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-xs truncate">{p.nome}</span>
                                    {isCurrent && (
                                      <span className={`text-[9px] px-1.5 py-0.2 rounded font-semibold ${isSelected ? 'bg-amber-800 text-amber-100' : 'bg-stone-200 text-stone-700'}`}>
                                        Mesmo sabor
                                      </span>
                                    )}
                                  </div>
                                  <p className={`text-[10px] truncate ${isSelected ? 'text-amber-100' : 'text-stone-500'}`}>
                                    {p.descricao}
                                  </p>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className={`font-serif font-bold text-xs ${isSelected ? 'text-white' : 'text-amber-800'}`}>
                                    R$ {getProductChannelPrice(p, 'delivery').toFixed(2).replace('.', ',')}
                                  </div>
                                  {isSelected && (
                                    <span className="text-[10px] font-bold text-amber-200 flex items-center gap-0.5 justify-end">
                                      <Check size={12} /> Escolhido
                                    </span>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                          {eligibleSecondHalves.length === 0 && (
                            <div className="p-3 text-center text-xs text-stone-500 bg-white rounded-xl border border-stone-200">
                              Nenhum sabor encontrado.
                            </div>
                          )}
                        </div>

                        {/* Removable ingredients for 2nd half if selected */}
                        {secondHalfProduct && secondHalfProduct.ingredientesPadraoIds && secondHalfProduct.ingredientesPadraoIds.length > 0 && (
                          <div className="pt-2 border-t border-amber-200/80">
                            <h5 className="text-[11px] font-bold text-stone-800 uppercase tracking-wider mb-1.5">
                              Remover da 2ª Metade ({secondHalfProduct.nome}):
                            </h5>
                            <div className="space-y-1">
                              {secondHalfProduct.ingredientesPadraoIds.map((ingId) => {
                                const ing = ingredients.find((i) => i.id === ingId);
                                if (!ing) return null;
                                const isRemoved = secondHalfRemovedIngs.includes(ing.nome);

                                return (
                                  <button
                                    key={ing.id}
                                    type="button"
                                    onClick={() => toggleSecondHalfIngredient(ing.nome)}
                                    className={`w-full p-2 rounded-lg text-xs font-medium border flex items-center justify-between transition-all cursor-pointer ${
                                      isRemoved
                                        ? 'bg-rose-50 border-rose-200 text-rose-800 line-through'
                                        : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                                    }`}
                                  >
                                    <span>{ing.nome}</span>
                                    <span className="text-[9px] uppercase font-bold">
                                      {isRemoved ? 'Removido na 2ª metade' : 'Manter'}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Price Explanation */}
                        {secondHalfProduct && (
                          <div className="bg-amber-100/70 p-2.5 rounded-xl border border-amber-200 text-[11px] text-amber-950 flex items-start gap-1.5">
                            <Info size={14} className="text-amber-700 shrink-0 mt-0.5" />
                            <div>
                              <strong>Cálculo do valor:</strong>{' '}
                              {settings.regraCalculoMeiaMeia === 'media'
                                ? `Média entre R$ ${getProductChannelPrice(customizingProduct, 'delivery').toFixed(2).replace('.', ',')} e R$ ${getProductChannelPrice(secondHalfProduct, 'delivery').toFixed(2).replace('.', ',')} = R$ ${calculatedMeiaMeiaUnitPrice.toFixed(2).replace('.', ',')}`
                                : `Maior valor entre R$ ${getProductChannelPrice(customizingProduct, 'delivery').toFixed(2).replace('.', ',')} e R$ ${getProductChannelPrice(secondHalfProduct, 'delivery').toFixed(2).replace('.', ',')} = R$ ${calculatedMeiaMeiaUnitPrice.toFixed(2).replace('.', ',')}`}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {meiaMeiaError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-xl flex items-center gap-2">
                  <AlertCircle size={16} className="text-red-600 shrink-0" />
                  <span>{meiaMeiaError}</span>
                </div>
              )}

              {/* Montar Combo Passo a Passo por Etapas (Estilo Complementos) */}
              {customizingProduct.isCombo && customizingProduct.comboGrupos && customizingProduct.comboGrupos.length > 0 && (
                <div className="pt-2">
                  <ComboChoicesStepper
                    comboGrupos={customizingProduct.comboGrupos}
                    products={products}
                    selections={comboChoiceSelections}
                    onChangeSelections={setComboChoiceSelections}
                  />
                </div>
              )}

              {/* Combo Sub-Items Customization */}
              {customizingProduct.isCombo && customizingProduct.comboItens && customizingProduct.comboItens.length > 0 && (
                <div className="border-t border-violet-100 pt-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-extrabold text-violet-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Layers size={15} className="text-violet-700" /> Itens inclusos no Combo
                    </h4>
                    <span className="text-[10px] font-bold bg-violet-100 text-violet-800 px-2 py-0.5 rounded-full border border-violet-200">
                      {customizingProduct.comboItens.reduce((acc, i) => acc + (i.quantidade || 1), 0)} itens
                    </span>
                  </div>

                  <div className="space-y-3">
                    {customizingProduct.comboItens.map((cItem) => {
                      const subProd = products.find((p) => p.id === cItem.produtoId);
                      if (!subProd) return null;
                      const subState = comboSubItemsState.find((s) => s.comboItemId === cItem.id);
                      const allowRemoveIngs = cItem.permitirRemoverIngredientes !== false;
                      const activeGroupIds = cItem.usarComplementos && subProd.gruposComplementosIds
                        ? (cItem.gruposComplementosAtivosIds
                            ? subProd.gruposComplementosIds.filter((id) => cItem.gruposComplementosAtivosIds!.includes(id))
                            : subProd.gruposComplementosIds)
                        : [];

                      return (
                        <div
                          key={cItem.id}
                          className="p-3.5 rounded-2xl bg-violet-50/40 border border-violet-200/80 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="bg-violet-600 text-white text-[11px] font-extrabold px-2 py-0.5 rounded-md">
                                {cItem.quantidade}x
                              </span>
                              <div>
                                <p className="text-xs font-bold text-stone-900">{subProd.nome}</p>
                                {subProd.descricao && (
                                  <p className="text-[10px] text-stone-500 line-clamp-1">{subProd.descricao}</p>
                                )}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                cItem.usarComplementos && activeGroupIds.length > 0
                                  ? 'bg-violet-100 text-violet-800 border-violet-300'
                                  : 'bg-stone-100 text-stone-600 border-stone-200'
                              }`}
                            >
                              {cItem.usarComplementos && activeGroupIds.length > 0
                                ? 'Com Complementos'
                                : 'Item Principal'}
                            </span>
                          </div>

                          {/* Removable default ingredients for this sub-item */}
                          {allowRemoveIngs && subProd.ingredientesPadraoIds && subProd.ingredientesPadraoIds.length > 0 && (
                            <div className="space-y-1.5 pt-2 border-t border-violet-200/60">
                              <h5 className="text-[10px] font-bold text-stone-600 uppercase tracking-wider">
                                Remover de {subProd.nome}:
                              </h5>
                              <div className="space-y-1">
                                {subProd.ingredientesPadraoIds.map((ingId) => {
                                  const ing = ingredients.find((i) => i.id === ingId);
                                  if (!ing) return null;
                                  const isRemoved = subState?.ingredientesRemovidos.includes(ing.nome) ?? false;

                                  return (
                                    <button
                                      key={ing.id}
                                      type="button"
                                      onClick={() => toggleComboSubItemDefaultIngredient(cItem.id, ing.nome)}
                                      className={`w-full p-2 rounded-xl text-xs font-medium border flex items-center justify-between transition-all cursor-pointer ${
                                        isRemoved
                                          ? 'bg-rose-50 border-rose-200 text-rose-800 line-through'
                                          : 'bg-white border-stone-200 text-stone-800 hover:bg-stone-50'
                                      }`}
                                    >
                                      <span>{ing.nome}</span>
                                      <span className="text-[10px] uppercase font-bold">
                                        {isRemoved ? 'Removido' : 'Manter'}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Complement groups for this sub-item if usarComplementos is true */}
                          {cItem.usarComplementos && activeGroupIds.length > 0 && (
                            <div className="space-y-3 pt-2 border-t border-violet-200/60">
                              {activeGroupIds.map((gId) => {
                                const group = complementGroups.find((g) => g.id === gId && g.ativo);
                                if (!group) return null;
                                const groupIngs = ingredients.filter((i) => i.grupoId === group.id && i.ativo);
                                if (groupIngs.length === 0) return null;
                                const isRequired = group.obrigatorio || group.minimo > 0;

                                return (
                                  <div
                                    key={group.id}
                                    className="p-3 rounded-xl border border-violet-200 bg-white space-y-2"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <h5 className="text-xs font-bold uppercase tracking-wider text-violet-950">
                                        {group.nome} ({subProd.nome})
                                      </h5>
                                      <span
                                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                          isRequired
                                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                            : 'bg-stone-100 text-stone-600'
                                        }`}
                                      >
                                        {isRequired ? `Obrigatório (Máx: ${group.maximo})` : `Opcional (Máx: ${group.maximo})`}
                                      </span>
                                    </div>

                                    <div className="space-y-1.5">
                                      {groupIngs.map((ing) => {
                                        const ingCount = (subState?.complementosSelecionados || []).filter(
                                          (c) => c.grupoId === group.id && c.ingredienteId === ing.id
                                        ).length;
                                        const isSelected = ingCount > 0;
                                        const totalInGroup = (subState?.complementosSelecionados || []).filter(
                                          (c) => c.grupoId === group.id
                                        ).length;

                                        return (
                                          <div
                                            key={ing.id}
                                            onClick={() =>
                                              handleSelectComboSubItemComplement(
                                                cItem.id,
                                                group.id,
                                                group.nome,
                                                ing,
                                                group.maximo,
                                                0
                                              )
                                            }
                                            className={`w-full p-2 rounded-xl text-xs font-medium border flex items-center justify-between transition-all cursor-pointer ${
                                              isSelected
                                                ? 'bg-violet-50 border-violet-500 text-violet-950 font-bold shadow-2xs'
                                                : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                                            }`}
                                          >
                                            <div className="flex flex-col min-w-0 pr-2">
                                              <span className="truncate">{ing.nome}</span>
                                              <span className={`text-[11px] ${isSelected ? 'text-violet-800 font-bold' : 'text-violet-700 font-serif'}`}>
                                                {ing.precoAdicional > 0
                                                  ? `+ R$ ${ing.precoAdicional.toFixed(2).replace('.', ',')}`
                                                  : '+ R$ 0,00'}
                                              </span>
                                            </div>

                                            <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                                              {group.maximo > 1 ? (
                                                isSelected ? (
                                                  <div className="flex items-center gap-1.5 bg-white rounded-xl p-1 border border-violet-300 shadow-2xs">
                                                    <button
                                                      type="button"
                                                      onClick={() =>
                                                        handleSelectComboSubItemComplement(
                                                          cItem.id,
                                                          group.id,
                                                          group.nome,
                                                          ing,
                                                          group.maximo,
                                                          -1
                                                        )
                                                      }
                                                      className="w-6 h-6 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs flex items-center justify-center cursor-pointer"
                                                    >
                                                      <Minus size={12} />
                                                    </button>
                                                    <span className="text-xs font-extrabold text-violet-800 w-4 text-center">
                                                      {ingCount}
                                                    </span>
                                                    <button
                                                      type="button"
                                                      disabled={totalInGroup >= group.maximo}
                                                      onClick={() =>
                                                        handleSelectComboSubItemComplement(
                                                          cItem.id,
                                                          group.id,
                                                          group.nome,
                                                          ing,
                                                          group.maximo,
                                                          1
                                                        )
                                                      }
                                                      className="w-6 h-6 rounded-lg bg-violet-700 hover:bg-violet-800 disabled:opacity-40 text-white font-bold text-xs flex items-center justify-center cursor-pointer"
                                                    >
                                                      <Plus size={12} />
                                                    </button>
                                                  </div>
                                                ) : (
                                                  <button
                                                    type="button"
                                                    disabled={totalInGroup >= group.maximo}
                                                    onClick={() =>
                                                      handleSelectComboSubItemComplement(
                                                        cItem.id,
                                                        group.id,
                                                        group.nome,
                                                        ing,
                                                        group.maximo,
                                                        1
                                                      )
                                                    }
                                                    className="w-7 h-7 rounded-xl border border-stone-300 bg-white hover:bg-violet-700 hover:text-white hover:border-violet-700 disabled:opacity-40 text-violet-700 flex items-center justify-center transition-colors cursor-pointer"
                                                  >
                                                    <Plus size={14} />
                                                  </button>
                                                )
                                              ) : (
                                                <div
                                                  onClick={() =>
                                                    handleSelectComboSubItemComplement(
                                                      cItem.id,
                                                      group.id,
                                                      group.nome,
                                                      ing,
                                                      group.maximo,
                                                      0
                                                    )
                                                  }
                                                  className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                                                    isSelected
                                                      ? 'bg-violet-700 border-violet-700 text-white'
                                                      : 'bg-white border-stone-300'
                                                  }`}
                                                >
                                                  {isSelected && <Check size={11} strokeWidth={3} />}
                                                </div>
                                              )}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Default removable ingredients for 1st half */}
              {customizingProduct.ingredientesPadraoIds && customizingProduct.ingredientesPadraoIds.length > 0 && (
                <div className="border-t border-stone-100 pt-4">
                  <h4 className="text-xs font-bold text-stone-800 uppercase tracking-wider mb-2">
                    {isMeiaMeiaMode ? `Remover da 1ª Metade (${customizingProduct.nome})` : 'Remover Ingredientes Padrão'}
                  </h4>
                  <div className="space-y-1.5">
                    {customizingProduct.ingredientesPadraoIds.map((ingId) => {
                      const ing = ingredients.find((i) => i.id === ingId);
                      if (!ing) return null;
                      const isRemoved = removedDefaultIngs.includes(ing.nome);

                      return (
                        <button
                          key={ing.id}
                          type="button"
                          onClick={() => toggleDefaultIngredient(ing.nome)}
                          className={`w-full p-2.5 rounded-xl text-xs font-medium border flex items-center justify-between transition-all cursor-pointer ${
                            isRemoved
                              ? 'bg-rose-50 border-rose-200 text-rose-800 line-through'
                              : 'bg-stone-50 border-stone-200 text-stone-800 hover:bg-stone-100'
                          }`}
                        >
                          <span>{ing.nome}</span>
                          <span className="text-[10px] uppercase font-bold">
                            {isRemoved ? 'Removido' : 'Manter'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Complement Groups */}
              {customizingProduct.gruposComplementosIds && customizingProduct.gruposComplementosIds.length > 0 && (
                <div className="border-t border-stone-100 pt-4 space-y-4">
                  {customizingProduct.gruposComplementosIds.map((gId) => {
                    const group = complementGroups.find((g) => g.id === gId && g.ativo && g.ativoDelivery !== false);
                    if (!group) return null;
                    const groupIngs = ingredients.filter((i) => i.grupoId === group.id && i.ativo);
                    if (groupIngs.length === 0) return null;

                    const isMissing = missingGroupIds.includes(group.id);
                    const minReq = group.minimo && group.minimo > 0 ? group.minimo : 1;
                    const isRequired = group.obrigatorio || group.minimo > 0;
                    const selectedInGroup = selectedComplements.filter((c) => c.grupoId === group.id);

                    return (
                      <div
                        key={group.id}
                        id={`complement-group-${group.id}`}
                        className={`p-3.5 rounded-2xl transition-all duration-300 space-y-2.5 ${
                          isMissing
                            ? 'border-2 border-red-600 bg-red-50/60 shadow-md ring-4 ring-red-400/30'
                            : 'border border-stone-200/90 bg-stone-50/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            {isMissing && <AlertCircle size={16} className="text-red-600 shrink-0" />}
                            <h4 className={`text-xs font-bold uppercase tracking-wider ${isMissing ? 'text-red-950 font-black' : 'text-stone-800'}`}>
                              {group.nome}
                            </h4>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {group.maximo > 1 && (
                              <span className="text-[10px] font-bold bg-stone-200/80 text-stone-700 px-2 py-0.5 rounded-full">
                                {selectedInGroup.length}/{group.maximo}
                              </span>
                            )}
                            <span
                              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                                isMissing
                                  ? 'bg-red-600 text-white font-extrabold shadow-2xs'
                                  : isRequired
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300 font-bold'
                                  : 'bg-stone-200/70 text-stone-600'
                              }`}
                            >
                              {isMissing
                                ? `Escolha Obrigatória! (Mín: ${minReq})`
                                : isRequired
                                ? `Obrigatório (Máx: ${group.maximo})`
                                : `Opcional (Máx: ${group.maximo})`}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          {groupIngs.map((ing) => {
                            const ingCount = selectedInGroup.filter((c) => c.ingredienteId === ing.id).length;
                            const isSelected = ingCount > 0;

                            return (
                              <div
                                key={ing.id}
                                onClick={() =>
                                  handleSelectComplement(group.id, group.nome, ing, group.maximo, 0)
                                }
                                className={`w-full p-2.5 rounded-xl text-xs font-medium border flex items-center justify-between transition-all cursor-pointer ${
                                  isSelected
                                    ? 'bg-amber-50 border-amber-500 text-stone-950 font-bold shadow-xs'
                                    : isMissing
                                    ? 'bg-white border-red-300 text-stone-800 hover:border-red-500 hover:bg-red-50/60'
                                    : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                                }`}
                              >
                                <div className="flex flex-col min-w-0 pr-2">
                                  <span className="truncate">{ing.nome}</span>
                                  <span className={`text-[11px] ${isSelected ? 'text-amber-900 font-bold' : 'text-amber-800 font-serif'}`}>
                                    {ing.precoAdicional > 0
                                      ? `+ R$ ${ing.precoAdicional.toFixed(2).replace('.', ',')}`
                                      : '+ R$ 0,00'}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                                  {group.maximo > 1 ? (
                                    isSelected ? (
                                      <div className="flex items-center gap-1.5 bg-white rounded-xl p-1 border border-amber-400 shadow-2xs">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleSelectComplement(group.id, group.nome, ing, group.maximo, -1)
                                          }
                                          className="w-6 h-6 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs flex items-center justify-center cursor-pointer"
                                        >
                                          <Minus size={12} />
                                        </button>
                                        <span className="text-xs font-extrabold text-amber-800 w-4 text-center">
                                          {ingCount}
                                        </span>
                                        <button
                                          type="button"
                                          disabled={selectedInGroup.length >= group.maximo}
                                          onClick={() =>
                                            handleSelectComplement(group.id, group.nome, ing, group.maximo, 1)
                                          }
                                          className="w-6 h-6 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white font-bold text-xs flex items-center justify-center cursor-pointer"
                                        >
                                          <Plus size={12} />
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={selectedInGroup.length >= group.maximo}
                                        onClick={() =>
                                          handleSelectComplement(group.id, group.nome, ing, group.maximo, 1)
                                        }
                                        className="w-7 h-7 rounded-xl border border-stone-300 bg-white hover:bg-amber-600 hover:text-white hover:border-amber-600 disabled:opacity-40 text-amber-700 flex items-center justify-center transition-colors cursor-pointer"
                                      >
                                        <Plus size={14} />
                                      </button>
                                    )
                                  ) : (
                                    <div
                                      onClick={() =>
                                        handleSelectComplement(group.id, group.nome, ing, group.maximo, 0)
                                      }
                                      className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                                        isSelected
                                          ? 'bg-amber-600 border-amber-600 text-white'
                                          : 'bg-white border-stone-300'
                                      }`}
                                    >
                                      {isSelected && <Check size={11} strokeWidth={3} />}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Notes */}
              <div className="border-t border-stone-100 pt-4">
                <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider mb-1">
                  Observações do Pedido
                </label>
                <input
                  type="text"
                  value={itemNotes}
                  onChange={(e) => setItemNotes(e.target.value)}
                  placeholder="Ex: Tirar a cebola, caprichar no molho..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-white"
                />
              </div>
            </div>

            {/* Footer Actions */}
            <div className="p-4 border-t border-stone-100 bg-stone-50 flex items-center gap-3">
              <div className="flex items-center border border-stone-300 rounded-xl bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setItemQuantity((q) => Math.max(1, q - 1))}
                  className="p-2.5 text-stone-600 hover:bg-stone-100"
                >
                  <Minus size={14} />
                </button>
                <span className="px-3 text-xs font-bold font-mono">{itemQuantity}</span>
                <button
                  type="button"
                  onClick={() => setItemQuantity((q) => q + 1)}
                  className="p-2.5 text-stone-600 hover:bg-stone-100"
                >
                  <Plus size={14} />
                </button>
              </div>

              <button
                type="button"
                onClick={handleAddToCart}
                className="flex-1 py-3 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors uppercase tracking-wider cursor-pointer"
              >
                Adicionar à Sacola
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cart & Checkout Modal Flow */}
      {isCartOpen && (
        <div
          onClick={() => {
            if (checkoutStep === 'success' && isCurrentOrderAwaitingPix) {
              setShowBackExitPrompt(true);
              setTimeout(() => {
                const el = document.getElementById('pix-back-exit-guard-box');
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }, 50);
              return;
            }
            setIsCartOpen(false);
          }}
          className="fixed inset-0 z-50 bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-4 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-stone-200 flex flex-col max-h-[92vh] cursor-default"
          >
            {/* Header */}
            <div className="p-4 bg-stone-900 text-white flex items-center justify-between border-b border-stone-800">
              <div className="flex items-center gap-2">
                <ShoppingBag size={18} className="text-amber-400" />
                <h3 className="font-serif font-bold text-base">
                  {checkoutStep === 'cart' && 'Sua Sacola de Pedidos'}
                  {checkoutStep === 'details' && 'Dados de Entrega & Identificação'}
                  {checkoutStep === 'payment' && 'Forma de Pagamento'}
                  {checkoutStep === 'review' && 'Resumo do Pedido'}
                  {checkoutStep === 'success' &&
                    (isCurrentOrderAwaitingPix
                      ? `Finalize o PIX • Pedido ${activeDisplayOrder ? formatOrderNumber(activeDisplayOrder.senha) : ''}`
                      : 'Pedido Concluído!')}
                </h3>
              </div>
              <button
                onClick={() => {
                  if (checkoutStep === 'success' && isCurrentOrderAwaitingPix && !showBackExitPrompt) {
                    setShowBackExitPrompt(true);
                    setTimeout(() => {
                      const el = document.getElementById('pix-back-exit-guard-box');
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }, 50);
                    return;
                  }
                  setShowBackExitPrompt(false);
                  setIsCartOpen(false);
                }}
                className="p-1 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800"
              >
                <X size={18} />
              </button>
            </div>

            {/* Content Body */}
            <div className="p-5 overflow-y-auto flex-1 space-y-5">
              {checkoutError && (
                <div className="p-3 bg-red-100 border border-red-300 text-red-900 rounded-xl text-xs font-bold flex items-center justify-between gap-2 shadow-2xs">
                  <div className="flex items-center gap-2">
                    <AlertCircle size={16} className="text-red-600 shrink-0" />
                    <span>{checkoutError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCheckoutError(null)}
                    className="text-red-700 hover:text-red-950 text-xs font-black cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Anti-Duplicate Warning if customer opened Cart while an unpaid PIX order is already waiting in PDV */}
              {checkoutStep !== 'success' &&
                activeCustomerOrder &&
                activeCustomerOrder.status === 'Aguardando Pagamento' && (
                  <div className="p-3.5 bg-amber-50 border-2 border-amber-400 rounded-2xl text-xs text-stone-900 space-y-2.5 shadow-xs">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-extrabold text-amber-950">
                          Você já possui o Pedido {formatOrderNumber(activeCustomerOrder.senha)} (R${' '}
                          {Number(activeCustomerOrder?.total || 0).toFixed(2).replace('.', ',')}) aguardando pagamento PIX!
                        </p>
                        <p className="text-[11px] text-stone-700 mt-0.5 leading-relaxed">
                          Se você saiu da tela do QR Code sem querer, não precisa pedir de novo. Retome o pagamento do pedido anterior abaixo:
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleResumeActiveOrder(activeCustomerOrder, false)}
                        className="px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <QrCode size={14} />
                        <span>Abrir QR Code do Pedido {formatOrderNumber(activeCustomerOrder.senha)}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResumeActiveOrder(activeCustomerOrder, true)}
                        className="px-3 py-2 rounded-xl bg-stone-900 hover:bg-black text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw size={13} />
                        <span>Trocar Forma de Pagamento do {formatOrderNumber(activeCustomerOrder.senha)}</span>
                      </button>
                    </div>
                  </div>
                )}

              {/* Step 1: Cart Items */}
              {checkoutStep === 'cart' && (
                <div className="space-y-4">
                  <div className="divide-y divide-stone-100">
                    {cart.map((item, idx) => {
                      const itemComplements = Array.isArray(item.complementosSelecionados)
                        ? item.complementosSelecionados
                        : [];
                      const itemRemovedIngs = Array.isArray(item.ingredientesRemovidos)
                        ? item.ingredientesRemovidos
                        : [];
                      const complementSum = itemComplements.reduce(
                        (sum, c) => sum + Number(c?.preco || 0),
                        0
                      );
                      const comboSubComplementSum = (item.comboSubItens || []).reduce((subSum, sub) => {
                        const subC = (sub.complementosSelecionados || []).reduce((s, c) => s + Number(c?.preco || 0), 0);
                        return subSum + subC * Number(sub.quantidade || 1);
                      }, 0);
                      const unitTotal = Number(item.precoUnitario || 0) + complementSum + comboSubComplementSum;

                      return (
                        <div key={item.id || idx} className="py-3 flex items-start justify-between gap-3">
                          <div className="flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h4 className="text-xs font-bold text-stone-900">
                                {item.quantidade}x {item.nomeProduto}
                              </h4>
                              {item.isCombo && (
                                <span className="text-[10px] font-bold bg-violet-100 text-violet-900 px-2 py-0.5 rounded-full border border-violet-200 flex items-center gap-0.5">
                                  <Layers size={10} /> Combo
                                </span>
                              )}
                              {item.isMeiaMeia && (
                                <span className="text-[10px] font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full border border-amber-200">
                                  🍕 2 Sabores
                                </span>
                              )}
                            </div>

                            {item.isCombo && item.comboSubItens && item.comboSubItens.length > 0 && (
                              <div className="text-[11px] text-stone-700 bg-violet-50/70 p-2 rounded-lg border border-violet-200/80 my-1 space-y-1">
                                {item.comboSubItens.map((sub, sIdx) => (
                                  <div key={sIdx}>
                                    <div className="font-bold text-violet-950">
                                      • {sub.quantidade}x {sub.nomeProduto}
                                    </div>
                                    {sub.ingredientesRemovidos && sub.ingredientesRemovidos.length > 0 && (
                                      <div className="text-rose-600 text-[10px] pl-2">
                                        Sem: {sub.ingredientesRemovidos.join(', ')}
                                      </div>
                                    )}
                                    {sub.complementosSelecionados && sub.complementosSelecionados.length > 0 && (
                                      <div className="text-emerald-700 text-[10px] pl-2">
                                        + {sub.complementosSelecionados.map((c) => c.ingredienteNome).join(', ')}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}

                            {item.isMeiaMeia && item.meia1 && item.meia2 && (
                              <div className="text-[11px] text-stone-600 bg-amber-50/70 p-2 rounded-lg border border-amber-200/80 my-1 space-y-0.5">
                                <div>• <strong>½ {item.meia1.nome}</strong> (R$ {Number(item.meia1.precoOriginal || 0).toFixed(2).replace('.', ',')})</div>
                                {item.meia1.ingredientesRemovidos && item.meia1.ingredientesRemovidos.length > 0 && (
                                  <div className="text-rose-600 text-[10px] pl-2">Sem: {item.meia1.ingredientesRemovidos.join(', ')}</div>
                                )}
                                <div>• <strong>½ {item.meia2.nome}</strong> (R$ {Number(item.meia2.precoOriginal || 0).toFixed(2).replace('.', ',')})</div>
                                {item.meia2.ingredientesRemovidos && item.meia2.ingredientesRemovidos.length > 0 && (
                                  <div className="text-rose-600 text-[10px] pl-2">Sem: {item.meia2.ingredientesRemovidos.join(', ')}</div>
                                )}
                                <div className="text-[10px] text-stone-500 italic pt-0.5 border-t border-amber-200/60">
                                  Regra: {item.tipoCalculoMeia === 'media' ? 'Valor Médio' : 'Maior Valor'}
                                </div>
                              </div>
                            )}

                            {!item.isMeiaMeia && itemRemovedIngs.length > 0 && (
                              <p className="text-[11px] text-rose-600 mt-0.5">
                                Sem: {itemRemovedIngs.join(', ')}
                              </p>
                            )}

                            {itemComplements.length > 0 && (
                              <p className="text-[11px] text-stone-500 mt-0.5">
                                + {itemComplements.map((c) => c.ingredienteNome).join(', ')}
                              </p>
                            )}

                            {item.observacao && (
                              <p className="text-[11px] text-amber-800 italic mt-0.5">
                                "{item.observacao}"
                              </p>
                            )}

                            <div className="text-xs font-serif font-bold text-amber-800 mt-1">
                              R$ {(unitTotal * Number(item.quantidade || 1)).toFixed(2).replace('.', ',')}
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            <div className="flex items-center border border-stone-200 rounded-lg bg-stone-50">
                              <button
                                onClick={() => handleUpdateQuantity(idx, -1)}
                                className="p-1 text-stone-600 hover:bg-stone-200"
                              >
                                <Minus size={12} />
                              </button>
                              <span className="px-2 text-xs font-bold font-mono">{item.quantidade}</span>
                              <button
                                onClick={() => handleUpdateQuantity(idx, 1)}
                                className="p-1 text-stone-600 hover:bg-stone-200"
                              >
                                <Plus size={12} />
                              </button>
                            </div>

                            <button
                              onClick={() => handleRemoveFromCart(idx)}
                              className="p-1.5 text-stone-400 hover:text-rose-600"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Final of Order / Bag Complements (Talheres, Sachês, etc.) */}
                  {checkoutComplementGroups.length > 0 && (
                    <div className="bg-[#FAF8F5] p-3.5 rounded-xl border border-stone-200/90 space-y-3 shadow-2xs">
                      <div className="flex items-center justify-between border-b border-stone-200/80 pb-2">
                        <div className="flex items-center gap-1.5">
                          <ShoppingBag size={15} className="text-amber-800" />
                          <h4 className="text-xs font-serif font-bold text-stone-900">
                            Adicionais do Pedido (Finalização)
                          </h4>
                        </div>
                        <span className="text-[10px] text-stone-500 font-medium">
                          Talheres, sachês e extras
                        </span>
                      </div>

                      {cartComplementsError && (
                        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-1.5 animate-pulse">
                          <AlertCircle size={14} className="shrink-0" />
                          <span>{cartComplementsError}</span>
                        </div>
                      )}

                      <div className="space-y-3">
                        {checkoutComplementGroups.map((grp) => {
                          const groupItems = ingredients.filter((i) => i.grupoId === grp.id && i.ativo);
                          const selectedInGrp = cartComplements.filter((c) => c.grupoId === grp.id);
                          const isRequired = grp.obrigatorio || (grp.minimo && grp.minimo > 0);

                          return (
                            <div
                              key={grp.id}
                              id={`cart-complement-group-${grp.id}`}
                              className="bg-white p-3 rounded-lg border border-stone-200 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-xs text-stone-900">{grp.nome}</span>
                                    {isRequired ? (
                                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                                        Obrigatório
                                      </span>
                                    ) : (
                                      <span className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-stone-100 text-stone-600 border border-stone-200">
                                        Opcional
                                      </span>
                                    )}
                                  </div>
                                  {grp.descricao && (
                                    <p className="text-[11px] text-stone-500 mt-0.5">{grp.descricao}</p>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {grp.maximo > 1 && (
                                    <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 font-bold text-[10px]">
                                      {selectedInGrp.length}/{grp.maximo}
                                    </span>
                                  )}
                                  <span className="text-[10px] font-bold text-stone-400">
                                    {grp.maximo === 1 ? 'Escolha 1' : `Até ${grp.maximo}`}
                                  </span>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-1.5 pt-1">
                                {groupItems.map((ing) => {
                                  const ingCount = selectedInGrp.filter((c) => c.ingredienteId === ing.id).length;
                                  const isSelected = ingCount > 0;

                                  return (
                                    <div
                                      key={ing.id}
                                      onClick={() => handleToggleCartComplement(grp, ing)}
                                      className={`w-full p-2.5 rounded-lg border text-left flex items-center justify-between text-xs transition-all cursor-pointer ${
                                        isSelected
                                          ? 'bg-amber-50/80 border-amber-400 text-amber-950 font-bold shadow-2xs'
                                          : 'bg-stone-50/60 border-stone-200 text-stone-700 hover:bg-stone-100/80 font-medium'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2 min-w-0 pr-2">
                                        {grp.maximo === 1 && (
                                          <div
                                            className={`w-4 h-4 rounded-full border flex items-center justify-center text-[10px] shrink-0 ${
                                              isSelected
                                                ? 'bg-amber-600 border-amber-600 text-white'
                                                : 'bg-white border-stone-300'
                                            }`}
                                          >
                                            {isSelected && <Check size={10} strokeWidth={3} />}
                                          </div>
                                        )}
                                        <div className="min-w-0">
                                          <span className="truncate block">{ing.nome}</span>
                                          <span
                                            className={`text-[10px] block ${
                                              ing.precoAdicional > 0 ? 'text-amber-800 font-bold' : 'text-stone-500 font-normal'
                                            }`}
                                          >
                                            {ing.precoAdicional > 0
                                              ? `+ R$ ${ing.precoAdicional.toFixed(2).replace('.', ',')}`
                                              : '+ R$ 0,00'}
                                          </span>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                                        {grp.maximo > 1 ? (
                                          isSelected ? (
                                            <div className="flex items-center gap-1.5 bg-white rounded-xl p-1 border border-amber-400 shadow-2xs">
                                              <button
                                                type="button"
                                                onClick={() => handleUpdateCartComplementQuantity(grp, ing, -1)}
                                                className="w-6 h-6 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs flex items-center justify-center cursor-pointer"
                                              >
                                                <Minus size={12} />
                                              </button>
                                              <span className="text-xs font-extrabold text-amber-800 w-4 text-center">
                                                {ingCount}
                                              </span>
                                              <button
                                                type="button"
                                                disabled={selectedInGrp.length >= grp.maximo}
                                                onClick={() => handleUpdateCartComplementQuantity(grp, ing, 1)}
                                                className="w-6 h-6 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white font-bold text-xs flex items-center justify-center cursor-pointer"
                                              >
                                                <Plus size={12} />
                                              </button>
                                            </div>
                                          ) : (
                                            <button
                                              type="button"
                                              disabled={selectedInGrp.length >= grp.maximo}
                                              onClick={() => handleUpdateCartComplementQuantity(grp, ing, 1)}
                                              className="w-7 h-7 rounded-xl border border-stone-300 bg-white hover:bg-amber-600 hover:text-white hover:border-amber-600 disabled:opacity-40 text-amber-700 flex items-center justify-center transition-colors cursor-pointer"
                                            >
                                              <Plus size={14} />
                                            </button>
                                          )
                                        ) : (
                                          <span
                                            className={`text-[11px] shrink-0 font-bold ${
                                              ing.precoAdicional > 0 ? 'text-amber-800' : 'text-stone-500 font-normal'
                                            }`}
                                          >
                                            {ing.precoAdicional > 0
                                              ? `+ R$ ${ing.precoAdicional.toFixed(2).replace('.', ',')}`
                                              : '+ R$ 0,00'}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Summary Box */}
                  <div className="bg-stone-50 p-3.5 rounded-xl border border-stone-200 space-y-1.5 text-xs">
                    <div className="flex justify-between text-stone-600">
                      <span>Subtotal Produtos ({cart.reduce((s, i) => s + i.quantidade, 0)}):</span>
                      <span>R$ {cartItemsSubtotal.toFixed(2).replace('.', ',')}</span>
                    </div>

                    {cartComplementsTotal > 0 && (
                      <div className="flex justify-between text-amber-800 font-medium">
                        <span>Adicionais da Sacola:</span>
                        <span>+ R$ {cartComplementsTotal.toFixed(2).replace('.', ',')}</span>
                      </div>
                    )}

                    <div className="flex justify-between text-stone-600">
                      <span>Taxa de Entrega:</span>
                      <span className={!isFeeCalculated && orderType !== 'retirada' ? 'text-amber-800 font-semibold italic' : ''}>
                        {orderType === 'retirada'
                          ? 'R$ 0,00 (Retirada)'
                          : isFeeCalculated
                          ? `R$ ${deliveryFee.toFixed(2).replace('.', ',')}`
                          : 'A calcular na finalização'}
                      </span>
                    </div>
                    <div className="flex justify-between font-bold text-stone-900 text-sm pt-1.5 border-t border-stone-200">
                      <span>Total:</span>
                      <span className="text-amber-800 font-serif">
                        R$ {(isFeeCalculated || orderType === 'retirada' ? cartTotal : cartSubtotal).toFixed(2).replace('.', ',')}
                      </span>
                    </div>

                    {(settings.pedidoMinimo ?? 0) > 0 && (
                      <div
                        className={`mt-2 p-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-between gap-2 ${
                          cartSubtotal >= (settings.pedidoMinimo ?? 0)
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-amber-50 border-amber-300 text-amber-900'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          {cartSubtotal >= (settings.pedidoMinimo ?? 0) ? (
                            <>
                              <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                              <span>Pedido mínimo atingido!</span>
                            </>
                          ) : (
                            <>
                              <AlertCircle size={14} className="text-amber-600 shrink-0" />
                              <span>
                                Faltam R$ {((settings.pedidoMinimo ?? 0) - cartSubtotal).toFixed(2).replace('.', ',')} para o pedido mínimo
                              </span>
                            </>
                          )}
                        </span>
                        <span className="font-mono">
                          Mín: R$ {(settings.pedidoMinimo ?? 0).toFixed(2).replace('.', ',')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Step 2: Customer Details & Order Type Selection */}
              {checkoutStep === 'details' && (
                <div className="space-y-4">
                  {/* Order Type Toggle (Delivery vs Pickup) */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider">
                      Como deseja receber seu pedido?
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setOrderType('delivery')}
                        className={`p-3 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                          orderType === 'delivery'
                            ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                            : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        <Bike size={18} />
                        <span>Receber em Casa (Delivery)</span>
                      </button>

                      {settings.deliveryModoRetiradaAtivo ? (
                        <button
                          type="button"
                          onClick={() => setOrderType('retirada')}
                          className={`p-3 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                            orderType === 'retirada'
                              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                              : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                          }`}
                        >
                          <Store size={18} />
                          <span>Retirar na Loja (Balcão)</span>
                          <span className="text-[10px] font-normal opacity-90">Sem custo de frete</span>
                        </button>
                      ) : (
                        <div className="p-3 rounded-xl border border-stone-200 bg-stone-100 text-stone-400 text-xs font-medium flex flex-col items-center justify-center opacity-60">
                          <Store size={18} />
                          <span>Retirada Desativada</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Scheduling Section (Agendamento de Pedidos) */}
                  {(settings.deliveryAceitaAgendamento !== false || !shiftStatus.isShiftActive) && (
                    <div
                      id="scheduling-section"
                      className={`p-3.5 rounded-2xl space-y-2.5 transition-all duration-300 ${
                        scheduleTimeError
                          ? 'bg-red-50/80 border-2 border-red-600 ring-4 ring-red-400/30 shadow-md'
                          : 'bg-amber-50/80 border border-amber-200 shadow-2xs'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isAgendado || !shiftStatus.isShiftActive}
                            disabled={!shiftStatus.isShiftActive}
                            onChange={(e) => {
                              setIsAgendado(e.target.checked);
                              if (!e.target.checked) {
                                setScheduleTimeError(false);
                              }
                            }}
                            className="rounded border-amber-300 text-amber-700 focus:ring-amber-500 h-4 w-4 cursor-pointer"
                          />
                          <span
                            className={`text-xs font-bold flex items-center gap-1.5 ${
                              scheduleTimeError ? 'text-red-950 font-black' : 'text-amber-950'
                            }`}
                          >
                            <Clock size={15} className={scheduleTimeError ? 'text-red-600' : 'text-amber-700'} />
                            {!shiftStatus.isShiftActive
                              ? 'Pedido Agendado (Loja Fechada)'
                              : 'Agendar Pedido para Horário Específico'}
                          </span>
                        </label>

                        {scheduleTimeError ? (
                          <span className="text-[10px] font-black text-white bg-red-600 px-2.5 py-0.5 rounded-full uppercase shadow-2xs flex items-center gap-1 animate-pulse shrink-0">
                            <AlertCircle size={12} />
                            Escolha Obrigatória!
                          </span>
                        ) : !shiftStatus.isShiftActive ? (
                          <span className="text-[10px] font-extrabold text-amber-900 bg-amber-200/80 px-2 py-0.5 rounded-full uppercase shrink-0">
                            Obrigatório
                          </span>
                        ) : null}
                      </div>

                      {(isAgendado || !shiftStatus.isShiftActive) && (
                        <div
                          className={`space-y-1.5 pt-2 border-t ${
                            scheduleTimeError ? 'border-red-200' : 'border-amber-200/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <label
                              className={`block text-[11px] font-bold ${
                                scheduleTimeError ? 'text-red-950 font-black' : 'text-stone-800'
                              }`}
                            >
                              Escolha o Horário de {orderType === 'delivery' ? 'Entrega' : 'Retirada'}: *
                            </label>
                            {scheduleTimeError && (
                              <span className="text-[10px] font-extrabold text-red-600 uppercase tracking-wider">
                                Escolha Obrigatória
                              </span>
                            )}
                          </div>

                          {scheduleSlots.length > 0 ? (
                            <select
                              id="agendado-para-select"
                              value={agendadoPara}
                              onChange={(e) => {
                                setAgendadoPara(e.target.value);
                                if (e.target.value.trim()) {
                                  setScheduleTimeError(false);
                                }
                              }}
                              className={`w-full px-3 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer focus:outline-none ${
                                scheduleTimeError
                                  ? 'border-2 border-red-600 bg-white text-red-950 ring-2 ring-red-400/40 shadow-2xs'
                                  : 'border border-amber-300 bg-white text-stone-900 focus:ring-2 focus:ring-amber-500'
                              }`}
                            >
                              <option value="">
                                -- Selecione o Horário de {orderType === 'delivery' ? 'Entrega' : 'Retirada'} --
                              </option>
                              {scheduleSlots.map((slot, sIdx) => (
                                <option key={sIdx} value={slot.time}>
                                  {slot.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              id="agendado-para-input"
                              value={agendadoPara}
                              onChange={(e) => {
                                setAgendadoPara(e.target.value);
                                if (e.target.value.trim()) {
                                  setScheduleTimeError(false);
                                }
                              }}
                              placeholder="Ex: 19:30 (Informe o horário)"
                              className={`w-full px-3 py-2.5 rounded-xl text-xs font-bold transition-all focus:outline-none ${
                                scheduleTimeError
                                  ? 'border-2 border-red-600 bg-white text-red-950 ring-2 ring-red-400/40 shadow-2xs'
                                  : 'border border-amber-300 bg-white text-stone-900 focus:ring-2 focus:ring-amber-500'
                              }`}
                            />
                          )}

                          <p
                            className={`text-[10px] leading-tight ${
                              scheduleTimeError ? 'text-red-800 font-semibold' : 'text-stone-500'
                            }`}
                          >
                            {!shiftStatus.isShiftActive
                              ? 'A loja processará o seu pedido no horário agendado assim que o atendimento for iniciado.'
                              : 'Seu pedido será preparado e entregue no horário selecionado.'}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Identification */}
                  <div className="space-y-3 pt-2">
                    <div>
                      <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider mb-1 flex items-center justify-between">
                        <span>Telefone / WhatsApp *</span>
                        {invalidWhatsapp && (
                          <span className="text-[10px] text-red-600 font-black uppercase flex items-center gap-1 animate-pulse">
                            <AlertCircle size={12} /> Campo Obrigatório
                          </span>
                        )}
                      </label>
                      <input
                        id="input-customer-whatsapp"
                        type="tel"
                        value={customerWhatsapp}
                        onChange={(e) => {
                          setCustomerWhatsapp(formatPhone(e.target.value));
                          if (e.target.value.trim()) setInvalidWhatsapp(false);
                        }}
                        placeholder="Ex: (11) 99999-8888"
                        maxLength={15}
                        className={`w-full px-3.5 py-2 rounded-xl text-xs font-medium focus:outline-none transition-all ${
                          invalidWhatsapp
                            ? 'border-2 border-red-600 bg-red-50/50 text-red-950 ring-4 ring-red-400/30 shadow-xs'
                            : 'border border-stone-300 focus:ring-2 focus:ring-amber-500'
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider mb-1 flex items-center justify-between">
                        <span>Seu Nome Completo *</span>
                        {invalidName && (
                          <span className="text-[10px] text-red-600 font-black uppercase flex items-center gap-1 animate-pulse">
                            <AlertCircle size={12} /> Campo Obrigatório
                          </span>
                        )}
                      </label>
                      <input
                        id="input-customer-name"
                        type="text"
                        value={customerName}
                        onChange={(e) => {
                          setCustomerName(e.target.value);
                          if (e.target.value.trim()) setInvalidName(false);
                        }}
                        placeholder="Ex: Maria Silva"
                        className={`w-full px-3.5 py-2 rounded-xl text-xs font-medium focus:outline-none transition-all ${
                          invalidName
                            ? 'border-2 border-red-600 bg-red-50/50 text-red-950 ring-4 ring-red-400/30 shadow-xs'
                            : 'border border-stone-300 focus:ring-2 focus:ring-amber-500'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Found Previous Address Card Prompt */}
                  {orderType === 'delivery' && previousOrderForWhatsapp && (
                    <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-2xl space-y-2.5 shadow-2xs">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-amber-950 uppercase tracking-wider">
                          <MapPin size={15} className="text-amber-700" /> Último Endereço Encontrado!
                        </span>
                        <span className="text-[10px] font-extrabold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200 uppercase">
                          Histórico
                        </span>
                      </div>

                      <div className="p-2.5 bg-white rounded-xl border border-amber-200 text-xs text-stone-800 space-y-1">
                        <p className="font-bold text-stone-900 flex items-center justify-between">
                          <span>{previousOrderForWhatsapp.cliente}</span>
                          <span className="text-[10px] text-stone-400 font-normal">{previousOrderForWhatsapp.dataCriacao}</span>
                        </p>
                        <p className="text-stone-700 font-medium leading-relaxed">
                          {previousOrderForWhatsapp.enderecoEntrega?.rua}, {previousOrderForWhatsapp.enderecoEntrega?.numero} - {previousOrderForWhatsapp.enderecoEntrega?.bairro}
                        </p>
                        <div className="text-[11px] text-stone-500 flex flex-wrap gap-2 pt-0.5">
                          {previousOrderForWhatsapp.enderecoEntrega?.cidade && (
                            <span>Cidade: <strong>{previousOrderForWhatsapp.enderecoEntrega.cidade}</strong></span>
                          )}
                          {previousOrderForWhatsapp.enderecoEntrega?.complemento && (
                            <span>Comp: <strong>{previousOrderForWhatsapp.enderecoEntrega.complemento}</strong></span>
                          )}
                          {previousOrderForWhatsapp.enderecoEntrega?.cep && (
                            <span>CEP: <strong>{previousOrderForWhatsapp.enderecoEntrega.cep}</strong></span>
                          )}
                        </div>
                      </div>

                      {!isSavedAddressConfirmed ? (
                        <div className="space-y-1.5 pt-0.5">
                          <p className="text-[11px] font-bold text-amber-950">
                            Deseja manter e utilizar este mesmo endereço para o pedido?
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (previousOrderForWhatsapp.cliente && !customerName.trim()) {
                                  setCustomerName(previousOrderForWhatsapp.cliente);
                                }
                                if (previousOrderForWhatsapp.enderecoEntrega) {
                                  setAddressRua(previousOrderForWhatsapp.enderecoEntrega.rua || '');
                                  setAddressNumero(previousOrderForWhatsapp.enderecoEntrega.numero || '');
                                  setAddressBairro(previousOrderForWhatsapp.enderecoEntrega.bairro || '');
                                  setAddressCidade(previousOrderForWhatsapp.enderecoEntrega.cidade || '');
                                  setAddressCep(previousOrderForWhatsapp.enderecoEntrega.cep || '');
                                  if (previousOrderForWhatsapp.enderecoEntrega.complemento && previousOrderForWhatsapp.enderecoEntrega.complemento.trim()) {
                                    setAddressComplemento(previousOrderForWhatsapp.enderecoEntrega.complemento);
                                    setNoComplemento(false);
                                  } else {
                                    setAddressComplemento('');
                                    setNoComplemento(false);
                                  }
                                }
                                setIsSavedAddressConfirmed(true);
                                setInvalidAddress(false);
                                setInvalidComplemento(false);
                              }}
                              className="flex-1 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl transition-all shadow-2xs flex items-center justify-center gap-1.5 uppercase tracking-wider cursor-pointer"
                            >
                              <Check size={15} /> Confirmar este Endereço
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setIgnoredPreviousPhone(customerWhatsapp.replace(/\D/g, ''));
                              }}
                              className="px-3 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold text-xs rounded-xl transition-all cursor-pointer text-center"
                            >
                              Alterar Endereço
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between p-2.5 bg-emerald-100/90 border border-emerald-300 rounded-xl text-xs text-emerald-950 font-bold">
                          <span className="flex items-center gap-1.5">
                            <CheckCircle2 size={16} className="text-emerald-700" /> Endereço verificado e mantido!
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsSavedAddressConfirmed(false)}
                            className="text-[11px] text-emerald-900 underline font-bold hover:text-black cursor-pointer"
                          >
                            Editar / Trocar
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Delivery Address fields */}
                  {orderType === 'delivery' && (
                    <div className="space-y-3 pt-2 border-t border-stone-100">
                      <button
                        type="button"
                        onClick={() => setIsDetailedAddressOpen(!isDetailedAddressOpen)}
                        className={`w-full py-2.5 px-3.5 rounded-xl border flex items-center justify-between text-xs font-bold transition-all cursor-pointer ${
                          invalidAddress
                            ? 'bg-red-50/80 border-red-400 text-red-950 ring-2 ring-red-400/30'
                            : 'bg-stone-100 hover:bg-stone-200/80 border-stone-200 text-stone-800'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <MapPin size={14} className={invalidAddress ? 'text-red-600' : 'text-amber-600'} />
                          <span>Endereço Detalhado (Rua, Número, Bairro, CEP)</span>
                        </span>
                        <span className="flex items-center gap-1 text-[11px] text-stone-600 font-semibold bg-white px-2 py-0.5 rounded-md border border-stone-200 shadow-2xs">
                          <span>{isDetailedAddressOpen ? 'Colapsar' : 'Expandir'}</span>
                          {isDetailedAddressOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </span>
                      </button>

                      {isDetailedAddressOpen && (
                        <div className="space-y-3 pt-1 animate-fade-in border-l-2 border-amber-400 pl-3 ml-1">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-stone-600 uppercase mb-0.5 flex items-center justify-between">
                                <span>CEP (Opcional)</span>
                                {cepLoading && <Loader2 size={10} className="animate-spin text-amber-600" />}
                              </label>
                              <input
                                id="input-address-cep"
                                type="text"
                                value={addressCep}
                                onChange={(e) => handleCepChange(e.target.value)}
                                placeholder="00000-000"
                                maxLength={9}
                                className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium focus:ring-1 focus:ring-amber-500 focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-stone-600 uppercase mb-0.5">
                                Cidade *
                              </label>
                              <input
                                id="input-address-cidade"
                                type="text"
                                value={addressCidade}
                                onChange={(e) => {
                                  setAddressCidade(e.target.value);
                                  if (e.target.value.trim()) setInvalidAddress(false);
                                }}
                                placeholder="Ex: São Paulo"
                                className={`w-full px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                                  invalidAddress && !addressCidade.trim()
                                    ? 'border-2 border-red-500 bg-red-50/40 text-red-950 ring-2 ring-red-400/30'
                                    : 'border border-stone-300'
                                }`}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <div className="col-span-2">
                              <label className="block text-[10px] font-bold text-stone-600 uppercase mb-0.5">
                                Rua / Avenida *
                              </label>
                              <input
                                id="input-address-rua"
                                type="text"
                                value={addressRua}
                                onChange={(e) => {
                                  setAddressRua(e.target.value);
                                  if (e.target.value.trim()) setInvalidAddress(false);
                                }}
                                placeholder="Ex: Av. Brasil"
                                className={`w-full px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                                  invalidAddress && !addressRua.trim()
                                    ? 'border-2 border-red-500 bg-red-50/40 text-red-950 ring-2 ring-red-400/30'
                                    : 'border border-stone-300'
                                }`}
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-stone-600 uppercase mb-0.5">
                                Número *
                              </label>
                              <input
                                id="input-address-numero"
                                type="text"
                                value={addressNumero}
                                onChange={(e) => {
                                  setAddressNumero(e.target.value);
                                  if (e.target.value.trim()) setInvalidAddress(false);
                                }}
                                placeholder="123"
                                className={`w-full px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                                  invalidAddress && !addressNumero.trim()
                                    ? 'border-2 border-red-500 bg-red-50/40 text-red-950 ring-2 ring-red-400/30'
                                    : 'border border-stone-300'
                                }`}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-stone-600 uppercase mb-0.5">
                                Bairro *
                              </label>
                              <input
                                id="input-address-bairro"
                                type="text"
                                value={addressBairro}
                                onChange={(e) => {
                                  setAddressBairro(e.target.value);
                                  if (e.target.value.trim()) setInvalidAddress(false);
                                }}
                                placeholder="Ex: Centro"
                                className={`w-full px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                                  invalidAddress && !addressBairro.trim()
                                    ? 'border-2 border-red-500 bg-red-50/40 text-red-950 ring-2 ring-red-400/30'
                                    : 'border border-stone-300'
                                }`}
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-stone-600 uppercase mb-0.5 flex items-center justify-between">
                                <span>Complemento (Opcional)</span>
                              </label>
                              <input
                                id="input-address-complemento"
                                type="text"
                                value={addressComplemento}
                                onChange={(e) => {
                                  setAddressComplemento(e.target.value);
                                }}
                                placeholder="Ex: Apto 42, Bloco B, Casa 2..."
                                className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium focus:ring-1 focus:ring-amber-500 focus:outline-none"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Calculate Delivery Fee Button, Fee Result & Collapsed Mini Map */}
                      {orderType === 'delivery' && (radiusInfo.hasAddressInput || formattedAddressForMap) && (
                        <div className="pt-2 space-y-3 border-t border-stone-100">
                          {/* Calculate Fee Button */}
                          <button
                            type="button"
                            onClick={async () => {
                              setIsCalculatingFee(true);
                              try {
                                await fetchRealDistance();
                              } catch (e) {
                                console.warn(e);
                              } finally {
                                setIsFeeCalculated(true);
                                setIsCalculatingFee(false);
                              }
                            }}
                            className="w-full py-3 px-4 bg-gradient-to-r from-amber-600 via-amber-700 to-amber-800 hover:from-amber-700 hover:to-amber-900 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 uppercase tracking-wider cursor-pointer active:scale-[0.99]"
                          >
                            {isCalculatingFee ? (
                              <>
                                <Loader2 size={16} className="animate-spin" />
                                <span>Calculando Taxa de Entrega...</span>
                              </>
                            ) : (
                              <>
                                <Truck size={17} />
                                <span>{isFeeCalculated ? 'Recalcular Taxa de Entrega' : 'Calcular Taxa de Entrega'}</span>
                              </>
                            )}
                          </button>

                          {/* Calculated Taxa de Entrega Result */}
                          {isFeeCalculated && radiusInfo.hasAddressInput && (
                            <div className="space-y-3 animate-fade-in">
                              {radiusInfo.isOutOfZone ? (
                                <div className="p-3.5 bg-red-50 border-2 border-red-500 rounded-2xl space-y-2 shadow-md">
                                  <div className="flex items-center justify-between">
                                    <span className="flex items-center gap-1.5 text-xs font-black text-red-950 uppercase tracking-wider">
                                      <AlertCircle size={17} className="text-red-600" />
                                      Não Realiza Entrega Nessa Região
                                    </span>
                                    <span className="text-[10px] font-extrabold text-white bg-red-600 px-2 py-0.5 rounded-full uppercase">
                                      Fora do Raio
                                    </span>
                                  </div>
                                  <p className="text-xs font-bold text-red-900 leading-snug">
                                    Infelizmente sua localização está fora da nossa área de atendimento por entregador.
                                  </p>
                                  <p className="text-[11px] text-stone-700 font-medium pt-0.5">
                                    💡 Dica: Você pode escolher a opção <strong>"Retirar na Loja"</strong> para fazer o pedido sem custo.
                                  </p>
                                </div>
                              ) : (
                                <div className="p-3 bg-emerald-50/90 border border-emerald-300 rounded-2xl shadow-2xs flex items-center justify-between">
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-9 h-9 rounded-xl bg-emerald-100 border border-emerald-300 flex items-center justify-center text-emerald-700 shrink-0">
                                      <Truck size={18} />
                                    </div>
                                    <div>
                                      <span className="block text-[10px] font-bold text-stone-500 uppercase tracking-wider">
                                        Taxa de Entrega
                                      </span>
                                      <span className="text-base font-black text-emerald-950">
                                        R$ {radiusInfo.fee.toFixed(2).replace('.', ',')}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="text-right pl-4 border-l border-emerald-200">
                                    <span className="block text-[10px] font-bold text-stone-500 uppercase tracking-wider">
                                      Tempo Estimado
                                    </span>
                                    <span className="text-sm font-black text-stone-800">
                                      ~{radiusInfo.tempoMin} min
                                    </span>
                                  </div>
                                </div>
                              )}

                              {/* Collapsed Mini Map for Address Confirmation */}
                              {formattedAddressForMap && (
                                <div className="pt-1 space-y-2">
                                  <button
                                    type="button"
                                    onClick={() => setIsMiniMapOpen(!isMiniMapOpen)}
                                    className="w-full py-2.5 px-3.5 bg-stone-100 hover:bg-stone-200/90 rounded-xl border border-stone-300 flex items-center justify-between text-xs font-bold text-stone-800 transition-all cursor-pointer shadow-2xs"
                                  >
                                    <span className="flex items-center gap-1.5">
                                      <MapPin size={15} className="text-amber-600 shrink-0" />
                                      <span>Confirmar Endereço no Mini Mapa</span>
                                    </span>
                                    <span className="flex items-center gap-1 text-[11px] text-amber-900 font-extrabold bg-amber-100 px-2.5 py-1 rounded-lg border border-amber-300 shadow-2xs">
                                      <Compass size={13} className="text-amber-700" />
                                      <span>{isMiniMapOpen ? 'Ocultar Mapa' : 'Descolapsar Mapa'}</span>
                                      {isMiniMapOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                    </span>
                                  </button>

                                  {isMiniMapOpen && (
                                    <div className="p-2.5 bg-white rounded-2xl border-2 border-amber-300 space-y-2 shadow-sm animate-fade-in">
                                      <div className="flex justify-between items-center px-1">
                                        <span className="text-[11px] font-extrabold text-stone-800 flex items-center gap-1">
                                          📍 Localização do Cliente no Mapa
                                        </span>
                                        <span className="text-[10px] text-stone-500 font-medium truncate max-w-[180px]">
                                          {formattedAddressForMap}
                                        </span>
                                      </div>
                                      <div className="relative w-full h-48 rounded-xl overflow-hidden border border-stone-200 bg-stone-100 shadow-inner">
                                        {(() => {
                                          const mapAddr = formattedAddressForMap.toLowerCase().includes('mongagua') || formattedAddressForMap.toLowerCase().includes('sp')
                                            ? formattedAddressForMap
                                            : `${formattedAddressForMap}, Mongaguá - SP, Brasil`;
                                          return (
                                            <iframe
                                              title="Mini Mapa de Entrega"
                                              width="100%"
                                              height="100%"
                                              frameBorder="0"
                                              scrolling="no"
                                              marginHeight={0}
                                              marginWidth={0}
                                              src={`https://maps.google.com/maps?q=${encodeURIComponent(mapAddr)}&t=&z=16&ie=UTF8&iwloc=B&output=embed`}
                                              className="w-full h-full border-0"
                                            />
                                          );
                                        })()}
                                      </div>
                                      <p className="text-[10px] text-stone-500 text-center font-medium">
                                        💡 O pino vermelho no mapa indica a localização exata do seu endereço para o entregador.
                                      </p>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Step 3: Payment Method Selection */}
              {checkoutStep === 'payment' && (
                <div className="space-y-4">
                  <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider">
                    Selecione a Forma de Pagamento *
                  </label>

                  <div className="space-y-2">
                    {/* PIX Online */}
                    {settings.deliveryAceitaPix !== false && (
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentMethod('PIX');
                          setCheckoutError(null);
                        }}
                        className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                          paymentMethod === 'PIX'
                            ? 'bg-amber-50 border-amber-400 text-amber-950 font-bold shadow-2xs ring-1 ring-amber-400'
                            : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <QrCode size={20} className="text-emerald-700" />
                          <div>
                            <span className="block text-xs font-bold">PIX Online</span>
                            <span className="block text-[11px] text-stone-500 font-normal">
                              QR Code ou Copia e Cola imediato
                            </span>
                          </div>
                        </div>
                        {paymentMethod === 'PIX' && <Check size={16} className="text-amber-800" />}
                      </button>
                    )}

                    {/* Pagamento PIX Transferência (Manual) */}
                    {settings.deliveryAceitaPixTransferencia && (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentMethod('PixTransferencia');
                            setCheckoutError(null);
                          }}
                          className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                            paymentMethod === 'PixTransferencia'
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold shadow-2xs ring-1 ring-emerald-500'
                              : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <Building2 size={20} className="text-emerald-700" />
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="block text-xs font-bold">Pagamento PIX Transferência</span>
                                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded-md">
                                  Manual
                                </span>
                              </div>
                              <span className="block text-[11px] text-stone-500 font-normal">
                                Transfira para a chave da loja (operador confere manualmente)
                              </span>
                            </div>
                          </div>
                          {paymentMethod === 'PixTransferencia' && <Check size={16} className="text-emerald-800" />}
                        </button>

                        {paymentMethod === 'PixTransferencia' && (
                          <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs text-emerald-950 space-y-1.5 ml-1">
                            <span className="font-bold block text-[11px] uppercase tracking-wider text-emerald-900">
                              🏦 Dados para Transferência:
                            </span>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[11px] bg-white p-2 rounded-lg border border-emerald-100">
                              <div>
                                <span className="text-stone-500 block">Chave PIX:</span>
                                <strong className="text-stone-900 font-mono select-all font-semibold">
                                  {settings.pixTransferenciaChave || 'Configurada pela loja'}
                                </strong>
                              </div>
                              <div>
                                <span className="text-stone-500 block">Titular:</span>
                                <strong className="text-stone-900 font-semibold">
                                  {settings.pixTransferenciaNome || settings.nomeLoja}
                                </strong>
                              </div>
                              <div>
                                <span className="text-stone-500 block">Banco:</span>
                                <strong className="text-stone-900 font-semibold">
                                  {settings.pixTransferenciaBanco || 'Informado pela loja'}
                                </strong>
                              </div>
                            </div>
                            <p className="text-[10px] text-emerald-800 font-medium">
                              ℹ️ Ao finalizar o pedido, os dados completos para transferência e opção de copiar chave serão exibidos na tela.
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Dinheiro */}
                    {settings.deliveryAceitaDinheiro !== false && (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentMethod('Dinheiro');
                            setCheckoutError(null);
                          }}
                          className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                            paymentMethod === 'Dinheiro'
                              ? 'bg-amber-50 border-amber-400 text-amber-950 font-bold shadow-2xs ring-1 ring-amber-400'
                              : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <Banknote size={20} className="text-emerald-700" />
                            <div>
                              <span className="block text-xs font-bold">
                                Dinheiro na {orderType === 'delivery' ? 'Entrega' : 'Retirada'}
                              </span>
                              <span className="block text-[11px] text-stone-500 font-normal">
                                Pagar ao entregador ou no balcão
                              </span>
                            </div>
                          </div>
                          {paymentMethod === 'Dinheiro' && <Check size={16} className="text-amber-800" />}
                        </button>

                        {paymentMethod === 'Dinheiro' && (
                          <div className="pl-4 pr-1 py-1">
                            <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                              Precisa de troco para quanto? (deixe em branco se não precisar)
                            </label>
                            <input
                              type="number"
                              value={trocoPara}
                              onChange={(e) => setTrocoPara(e.target.value)}
                              placeholder="Ex: 50.00"
                              className="w-full px-3 py-1.5 rounded-xl border border-stone-300 text-xs"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Cartão de Crédito */}
                    {settings.deliveryAceitaCredito !== false && (
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentMethod('Credito');
                          setCheckoutError(null);
                        }}
                        className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                          paymentMethod === 'Credito'
                            ? 'bg-amber-50 border-amber-400 text-amber-950 font-bold shadow-2xs ring-1 ring-amber-400'
                            : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <CreditCard size={20} className="text-blue-700" />
                          <div>
                            <span className="block text-xs font-bold">
                              Cartão de Crédito (na {orderType === 'delivery' ? 'Entrega' : 'Retirada'})
                            </span>
                            <span className="block text-[11px] text-stone-500 font-normal">
                              O motoboy leva a maquininha
                            </span>
                          </div>
                        </div>
                        {paymentMethod === 'Credito' && <Check size={16} className="text-amber-800" />}
                      </button>
                    )}

                    {/* Cartão de Débito */}
                    {settings.deliveryAceitaDebito !== false && (
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentMethod('Debito');
                          setCheckoutError(null);
                        }}
                        className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                          paymentMethod === 'Debito'
                            ? 'bg-amber-50 border-amber-400 text-amber-950 font-bold shadow-2xs ring-1 ring-amber-400'
                            : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <CreditCard size={20} className="text-purple-700" />
                          <div>
                            <span className="block text-xs font-bold">
                              Cartão de Débito (na {orderType === 'delivery' ? 'Entrega' : 'Retirada'})
                            </span>
                            <span className="block text-[11px] text-stone-500 font-normal">
                              O motoboy leva a maquininha
                            </span>
                          </div>
                        </div>
                        {paymentMethod === 'Debito' && <Check size={16} className="text-amber-800" />}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Step 4: Order Summary / Review */}
              {checkoutStep === 'review' && (
                <div className="space-y-4 animate-fade-in">
                  <div className="bg-amber-50/70 p-4 rounded-2xl border border-amber-200/90 space-y-3.5 shadow-2xs">
                    <div className="flex items-center justify-between border-b border-amber-200 pb-2">
                      <span className="text-xs font-bold text-amber-950 uppercase tracking-wider flex items-center gap-1.5">
                        <FileText size={16} className="text-amber-700" /> Resumo do Pedido
                      </span>
                      <span className="text-[10px] font-extrabold text-amber-900 bg-amber-200/80 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                        Revisão
                      </span>
                    </div>

                    {/* Customer & Delivery Information */}
                    <div className="bg-white p-3 rounded-xl border border-amber-100 text-xs space-y-1.5 shadow-2xs">
                      <div className="flex justify-between border-b border-stone-100 pb-1">
                        <span className="text-stone-500 font-medium">Cliente:</span>
                        <span className="font-bold text-stone-900">{customerName}</span>
                      </div>
                      <div className="flex justify-between border-b border-stone-100 pb-1">
                        <span className="text-stone-500 font-medium">WhatsApp / Tel:</span>
                        <span className="font-bold text-stone-900 font-mono">{customerWhatsapp}</span>
                      </div>
                      <div className="flex justify-between border-b border-stone-100 pb-1">
                        <span className="text-stone-500 font-medium">Tipo de Atendimento:</span>
                        <span className="font-bold text-amber-900">
                          {orderType === 'delivery' ? 'Entrega em Casa' : 'Retirada na Loja'}
                        </span>
                      </div>

                      {orderType === 'delivery' && (
                        <div className="pt-1 space-y-1">
                          <span className="text-stone-500 block text-[11px] font-medium">Endereço de Entrega:</span>
                          <span className="font-bold text-stone-900 block leading-snug text-xs bg-amber-50/70 p-2.5 rounded-xl border border-amber-200/90 shadow-2xs flex items-start gap-1.5">
                            <MapPin size={15} className="text-amber-700 shrink-0 mt-0.5" />
                            <span>{displayDeliveryAddress}</span>
                          </span>
                          {radiusInfo.hasAddressInput && !radiusInfo.isOutOfZone && (
                            <div className="text-[10px] font-semibold text-emerald-900 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 flex justify-between items-center mt-1">
                              <span>Tempo Estimado: <strong>~{radiusInfo.tempoMin} min</strong></span>
                              <span>Taxa de Entrega: <strong>R$ {Number(radiusInfo.fee || 0).toFixed(2).replace('.', ',')}</strong></span>
                            </div>
                          )}
                        </div>
                      )}

                      {(isAgendado || !shiftStatus.isShiftActive) && agendadoPara && (
                        <div className="pt-1 flex justify-between text-amber-900 font-bold bg-amber-100/70 p-2 rounded-lg text-xs border border-amber-200">
                          <span className="flex items-center gap-1">
                            <Clock size={13} className="text-amber-700" /> Horário Agendado:
                          </span>
                          <span className="font-mono">{agendadoPara}</span>
                        </div>
                      )}
                    </div>

                    {/* Selected Payment Method */}
                    <div className="bg-white p-3 rounded-xl border border-amber-100 text-xs shadow-2xs space-y-1.5">
                      <div className="flex justify-between items-center">
                        <span className="text-stone-600 font-bold uppercase text-[11px]">Forma de Pagamento:</span>
                        <span className="font-bold text-emerald-900 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 text-xs">
                          {paymentMethod === 'PIX' && 'PIX Online'}
                          {paymentMethod === 'PixTransferencia' && 'Pagamento PIX Transferência'}
                          {paymentMethod === 'Dinheiro' && (trocoPara ? `Dinheiro (Troco para R$ ${trocoPara})` : 'Dinheiro na Entrega')}
                          {paymentMethod === 'Credito' && 'Cartão de Crédito'}
                          {paymentMethod === 'Debito' && 'Cartão de Débito'}
                        </span>
                      </div>
                      {paymentMethod === 'PixTransferencia' && (
                        <div className="text-[11px] text-emerald-800 bg-emerald-50/70 p-2 rounded-lg border border-emerald-200">
                          Transferência para: <strong>{settings.pixTransferenciaChave || 'Chave cadastrada'}</strong> ({settings.pixTransferenciaNome || settings.nomeLoja} - {settings.pixTransferenciaBanco || 'Banco'})
                        </div>
                      )}
                    </div>

                    {/* Item List Summary */}
                    <div className="bg-white p-3 rounded-xl border border-amber-100 text-xs space-y-2 shadow-2xs">
                      <span className="text-stone-500 font-bold text-[11px] uppercase tracking-wider block border-b border-stone-100 pb-1">
                        Itens do Pedido ({cart.reduce((s, i) => s + i.quantidade, 0)})
                      </span>
                      <div className="space-y-2 max-h-40 overflow-y-auto pr-1 divide-y divide-stone-100">
                        {cart.map((item, idx) => {
                          const itemComplements = Array.isArray(item.complementosSelecionados)
                            ? item.complementosSelecionados
                            : [];
                          const itemRemovedIngs = Array.isArray(item.ingredientesRemovidos)
                            ? item.ingredientesRemovidos
                            : [];
                          const compSum = itemComplements.reduce((s, c) => s + Number(c?.preco || 0), 0);
                          const itemTotal = (Number(item.precoUnitario || 0) + compSum) * Number(item.quantidade || 1);
                          return (
                            <div key={idx} className="pt-1.5 first:pt-0 flex justify-between items-start text-xs gap-2">
                              <div className="space-y-0.5">
                                <span className="font-bold text-stone-900">
                                  {item.quantidade}x {item.nomeProduto}
                                </span>
                                {itemComplements.length > 0 && (
                                  <p className="text-[10px] text-stone-500">
                                    + {itemComplements.map((c) => c.ingredienteNome).join(', ')}
                                  </p>
                                )}
                                {itemRemovedIngs.length > 0 && (
                                  <p className="text-[10px] text-red-600 font-medium">
                                    Sem: {itemRemovedIngs.join(', ')}
                                  </p>
                                )}
                                {item.observacao && (
                                  <p className="text-[10px] text-amber-800 italic">
                                    Obs: "{item.observacao}"
                                  </p>
                                )}
                              </div>
                              <span className="font-bold text-stone-800 shrink-0">
                                R$ {itemTotal.toFixed(2).replace('.', ',')}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Bag Complements Summary in Review */}
                      {cartComplements.length > 0 && (
                        <div className="pt-2 border-t border-stone-100 space-y-1">
                          <span className="text-[11px] font-bold text-amber-900 uppercase tracking-wider block">
                            🛍️ Adicionais da Sacola ({cartComplements.length}):
                          </span>
                          <div className="space-y-1 pl-1">
                            {(() => {
                              const grouped: Record<string, { nome: string; preco: number; count: number }> = {};
                              for (const comp of cartComplements) {
                                const key = `${comp.grupoId || ''}-${comp.ingredienteId || comp.ingredienteNome}`;
                                if (grouped[key]) {
                                  grouped[key].count += 1;
                                } else {
                                  grouped[key] = { nome: comp.ingredienteNome, preco: Number(comp.preco || 0), count: 1 };
                                }
                              }
                              return Object.values(grouped).map((g, cIdx) => {
                                const totalPreco = g.preco * g.count;
                                return (
                                  <div key={cIdx} className="flex justify-between text-stone-700 text-[11px]">
                                    <span>• {g.count > 1 ? `${g.count}x ` : ''}{g.nome}</span>
                                    <span className="font-semibold text-stone-900">
                                      {totalPreco > 0 ? `+ R$ ${totalPreco.toFixed(2).replace('.', ',')}` : '+ R$ 0,00'}
                                    </span>
                                  </div>
                                );
                              });
                            })()}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Financial Totals */}
                    <div className="bg-stone-900 text-white p-3.5 rounded-xl space-y-1.5 text-xs shadow-md">
                      <div className="flex justify-between text-stone-300">
                        <span>Subtotal dos Produtos:</span>
                        <span>R$ {cartItemsSubtotal.toFixed(2).replace('.', ',')}</span>
                      </div>
                      {cartComplementsTotal > 0 && (
                        <div className="flex justify-between text-amber-300 font-medium">
                          <span>Adicionais da Sacola:</span>
                          <span>+ R$ {Number(cartComplementsTotal || 0).toFixed(2).replace('.', ',')}</span>
                        </div>
                      )}
                      {orderType === 'delivery' && (
                        <div className="flex justify-between text-stone-300">
                          <span>Taxa de Entrega:</span>
                          <span>{isFeeCalculated ? `R$ ${Number(deliveryFee || 0).toFixed(2).replace('.', ',')}` : 'A calcular'}</span>
                        </div>
                      )}
                      <div className="flex justify-between pt-1.5 border-t border-stone-800 text-sm font-extrabold text-amber-400">
                        <span>Total a Pagar:</span>
                        <span>R$ {Number(isFeeCalculated || orderType === 'retirada' ? cartTotal : cartSubtotal || 0).toFixed(2).replace('.', ',')}</span>
                      </div>
                    </div>

                    {/* Anti-Duplicate Order Confirmation Prompt */}
                    {duplicateOrderConfirmMode &&
                      activeCustomerOrder &&
                      activeCustomerOrder.status === 'Aguardando Pagamento' && (
                        <div className="p-4 rounded-2xl bg-amber-50 border-2 border-amber-500 text-stone-900 space-y-3 shadow-md">
                          <div className="flex items-start gap-2.5">
                            <AlertTriangle size={20} className="text-amber-600 shrink-0 mt-0.5" />
                            <div className="text-xs space-y-1">
                              <h4 className="font-extrabold text-amber-950 text-sm">
                                Evite Pedido Duplicado!
                              </h4>
                              <p className="text-stone-700 leading-relaxed">
                                Você já enviou o <strong>Pedido {formatOrderNumber(activeCustomerOrder.senha)}</strong> (R${' '}
                                {Number(activeCustomerOrder?.total || 0).toFixed(2).replace('.', ',')}) que está aguardando pagamento PIX no caixa da loja. Como deseja prosseguir?
                              </p>
                            </div>
                          </div>

                          <div className="space-y-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleResumeActiveOrder(activeCustomerOrder, false)}
                              className="w-full py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                            >
                              <QrCode size={15} />
                              <span>Retomar e Pagar o Pedido {formatOrderNumber(activeCustomerOrder.senha)}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleFinalizeOrder({ replacePendingOrder: true })}
                              className="w-full py-2.5 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                            >
                              <RefreshCw size={14} />
                              <span>
                                Substituir o Pedido {formatOrderNumber(activeCustomerOrder.senha)} por este novo (Cancela o anterior)
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleFinalizeOrder({ forceSeparateOrder: true })}
                              className="w-full py-2 px-3 rounded-xl bg-white hover:bg-stone-100 text-stone-700 border border-stone-300 font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <span>Quero realmente fazer um 2º pedido separado</span>
                            </button>
                          </div>
                        </div>
                      )}
                  </div>
                </div>
              )}

              {/* Step 5: Success / Confirmation */}
              {checkoutStep === 'success' && (() => {
                const finalOrder = activeDisplayOrder || createdOrder;
                if (!finalOrder) {
                  return (
                    <div className="text-center py-8 space-y-4">
                      <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto shadow-inner ring-4 ring-emerald-50">
                        <CheckCircle2 size={36} />
                      </div>
                      <div>
                        <span className="text-xs font-bold uppercase tracking-widest text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full border border-emerald-300">
                          Pedido Registrado!
                        </span>
                        <h2 className="text-2xl font-serif font-extrabold text-stone-900 mt-2">
                          Pedido Recebido com Sucesso!
                        </h2>
                        <p className="text-xs text-stone-600 mt-1.5 max-w-sm mx-auto leading-relaxed">
                          Seu pedido foi registrado no sistema e já está sendo preparado pela nossa equipe.
                        </p>
                      </div>
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setIsCartOpen(false);
                            setCheckoutStep(null);
                          }}
                          className="w-full py-3 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors uppercase tracking-wider cursor-pointer"
                        >
                          Continuar no Cardápio
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="text-center py-4 space-y-5">
                    {/* Back Button / Exit Guard Prompt when PIX is still pending */}
                    {showBackExitPrompt && isCurrentOrderAwaitingPix && (
                      <div
                        id="pix-back-exit-guard-box"
                        className="p-4 rounded-2xl bg-amber-50 border-2 border-amber-500 text-left space-y-3 shadow-md animate-bounce-short"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="w-9 h-9 rounded-xl bg-amber-500 text-stone-950 flex items-center justify-center shrink-0 mt-0.5 font-bold">
                            <AlertTriangle size={20} />
                          </div>
                          <div className="space-y-1 text-xs">
                            <h4 className="font-extrabold text-stone-900 text-sm">
                              Seu Pedido {formatOrderNumber(finalOrder.senha)} já foi enviado para a loja!
                            </h4>
                            <p className="text-stone-700 leading-relaxed">
                              O pagamento PIX ainda não foi finalizado. <strong>Não faça o pedido novamente</strong> para não duplicar no caixa. Escolha o que deseja fazer:
                            </p>
                          </div>
                        </div>

                      <div className="grid grid-cols-1 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowBackExitPrompt(false)}
                          className="w-full py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                        >
                          <QrCode size={15} />
                          <span>Continuar na Tela do QR Code PIX</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowBackExitPrompt(false);
                            setShowInlineChangePayment(true);
                          }}
                          className="w-full py-2.5 px-3 rounded-xl bg-stone-900 hover:bg-black text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <CreditCard size={15} />
                          <span>Trocar Forma de Pagamento (Pagar na Entrega)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCancelAndRestoreToCart(finalOrder)}
                          className="w-full py-2.5 px-3 rounded-xl bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <RotateCcw size={14} className="text-amber-700" />
                          <span>Esqueci algo / Alterar Itens (Devolver p/ Sacola)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowBackExitPrompt(false);
                            setIsCartOpen(false);
                          }}
                          className="w-full py-2 px-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-600 font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <span>Minimizar tela (o pedido continuará salvo no topo do cardápio)</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Top Status Icon & Header */}
                  {isOrderCancelled ? (
                    <>
                      <div className="w-16 h-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto shadow-inner ring-4 ring-red-50">
                        <XCircle size={36} />
                      </div>
                      <div>
                        <span className="text-xs font-bold uppercase tracking-widest text-red-800 bg-red-100 px-3 py-1 rounded-full border border-red-300">
                          Pedido Cancelado
                        </span>
                        <h2 className="text-4xl font-serif font-extrabold text-stone-900 mt-2">
                          {formatOrderNumber(finalOrder.senha)}
                        </h2>
                        <p className="text-xs text-red-700 font-semibold mt-1">
                          Este pedido foi cancelado. Nenhuma cobrança pendente.
                        </p>
                      </div>
                    </>
                  ) : isOrderPaid ? (
                    <>
                      <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto shadow-inner ring-4 ring-emerald-50">
                        <CheckCircle2 size={36} />
                      </div>
                      <div>
                        <span className="text-xs font-bold uppercase tracking-widest text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full">
                          Pagamento Confirmado!
                        </span>
                        <h2 className="text-4xl font-serif font-extrabold text-stone-900 mt-2">
                          {formatOrderNumber(finalOrder.senha)}
                        </h2>
                        <p className="text-xs text-emerald-800 font-semibold mt-1">
                          ✅ Pagamento aprovado! Pedido enviado para a cozinha da loja.
                        </p>
                      </div>
                    </>
                  ) : (paymentMethod === 'PixTransferencia' || finalOrder.formaPagamentoDetalhe === 'Pagamento PIX Transferência') ? (
                    <>
                      <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto shadow-inner ring-4 ring-emerald-50">
                        <Building2 size={34} className="text-emerald-700" />
                      </div>
                      <div>
                        <span className="text-xs font-bold uppercase tracking-widest text-emerald-900 bg-emerald-100 px-3 py-1 rounded-full border border-emerald-300">
                          Aguardando Transferência PIX
                        </span>
                        <h2 className="text-4xl font-serif font-extrabold text-stone-900 mt-2">
                          {formatOrderNumber(finalOrder.senha)}
                        </h2>
                        <p className="text-xs text-stone-600 mt-1.5 max-w-sm mx-auto">
                          Pedido registrado no sistema! <strong>Efetue a transferência com os dados abaixo para o operador confirmar manualmente.</strong>
                        </p>
                      </div>
                    </>
                  ) : paymentMethod === 'PIX' ? (
                    <>
                      <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto shadow-inner ring-4 ring-amber-50 animate-pulse">
                        <Clock size={34} />
                      </div>
                      <div>
                        <span className="text-xs font-bold uppercase tracking-widest text-amber-800 bg-amber-100 px-3 py-1 rounded-full border border-amber-300">
                          Aguardando Pagamento PIX
                        </span>
                        <h2 className="text-4xl font-serif font-extrabold text-stone-900 mt-2">
                          {formatOrderNumber(finalOrder.senha)}
                        </h2>
                        <p className="text-xs text-stone-600 mt-1.5 max-w-sm mx-auto">
                          Pedido registrado no sistema! <strong>Efetue o pagamento PIX abaixo para liberar o envio para a cozinha.</strong>
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mx-auto shadow-inner">
                        <CheckCircle2 size={36} className="text-amber-700" />
                      </div>
                      <div>
                        <span className="text-xs font-bold uppercase tracking-widest text-stone-500">
                          Número do Pedido
                        </span>
                        <h2 className="text-4xl font-serif font-extrabold text-stone-900 mt-1">
                          {formatOrderNumber(finalOrder.senha)}
                        </h2>
                        <p className="text-xs text-stone-600 mt-1">
                          Pedido recebido! Pagamento na {finalOrder.tipoPedido === 'delivery' ? 'entrega' : 'retirada'}.
                        </p>
                      </div>
                    </>
                  )}

                  {/* PIX Transferência Manual Section */}
                  {(paymentMethod === 'PixTransferencia' || finalOrder.formaPagamentoDetalhe === 'Pagamento PIX Transferência') && (
                    <div className={`p-4 rounded-2xl border transition-all space-y-3 ${
                      isOrderCancelled
                        ? 'bg-red-50/80 border-red-200'
                        : isOrderPaid
                        ? 'bg-emerald-50/80 border-emerald-300'
                        : 'bg-emerald-50/80 border-emerald-300'
                    }`}>
                      {isOrderCancelled ? (
                        <div className="py-2 space-y-2 text-center">
                          <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto shadow-2xs">
                            <XCircle size={26} />
                          </div>
                          <h4 className="text-sm font-bold text-red-900">
                            Cobrança PIX Cancelada
                          </h4>
                          <p className="text-xs text-red-700">
                            O pedido foi cancelado. A transferência não é mais necessária.
                          </p>
                        </div>
                      ) : isOrderPaid ? (
                        <div className="py-2 space-y-2 text-center">
                          <div className="w-12 h-12 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto shadow-2xs">
                            <CheckCircle2 size={26} />
                          </div>
                          <h4 className="text-sm font-bold text-emerald-900">
                            PIX de R$ {(Number(finalOrder.total) || 0).toFixed(2).replace('.', ',')} Confirmado pelo Operador!
                          </h4>
                          <p className="text-xs text-emerald-800">
                            O pagamento foi conferido manualmente pela equipe e seu pedido já está liberado para produção na cozinha.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between border-b border-emerald-200 pb-2">
                            <h4 className="text-xs font-bold text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                              <Building2 size={16} className="text-emerald-700" /> Dados para Pagamento PIX Transferência
                            </h4>
                            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-200/80 px-2 py-0.5 rounded-full border border-emerald-300">
                              Aprovação Manual
                            </span>
                          </div>

                          <div className="bg-white p-3.5 rounded-xl border border-emerald-200 space-y-3 text-xs">
                            <div className="flex justify-between items-center pb-2 border-b border-stone-100">
                              <span className="text-stone-500 font-medium">Valor exato da transferência:</span>
                              <span className="text-base font-extrabold text-emerald-800 font-mono">
                                R$ {(Number(finalOrder.total) || 0).toFixed(2).replace('.', ',')}
                              </span>
                            </div>

                            {/* Chave PIX */}
                            <div className="space-y-1">
                              <span className="text-[11px] font-bold text-stone-600 block uppercase tracking-wider">
                                Chave PIX da Loja:
                              </span>
                              <div className="flex items-center gap-2">
                                <div className="flex-1 bg-stone-50 p-2.5 rounded-lg border border-stone-200 font-mono text-xs font-bold text-stone-900 break-all select-all">
                                  {finalOrder.pixTransferenciaInfo?.chave || settings.pixTransferenciaChave || 'Consulte a loja'}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleCopyPixTransferChave(finalOrder.pixTransferenciaInfo?.chave || settings.pixTransferenciaChave || '')}
                                  className={`px-3 py-2.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all shadow-2xs shrink-0 cursor-pointer ${
                                    copiedPixTransferChave
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-stone-900 hover:bg-stone-800 text-white'
                                  }`}
                                >
                                  {copiedPixTransferChave ? <Check size={14} /> : <Copy size={14} />}
                                  <span>{copiedPixTransferChave ? 'Copiado!' : 'Copiar Chave'}</span>
                                </button>
                              </div>
                            </div>

                            {/* Nome e Banco */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-stone-100 text-[11px]">
                              <div>
                                <span className="text-stone-500 block font-medium">Nome do Favorecido:</span>
                                <strong className="text-stone-900 font-bold block">
                                  {finalOrder.pixTransferenciaInfo?.nome || settings.pixTransferenciaNome || settings.nomeLoja}
                                </strong>
                              </div>
                              <div>
                                <span className="text-stone-500 block font-medium">Banco / Instituição:</span>
                                <strong className="text-stone-900 font-bold block">
                                  {finalOrder.pixTransferenciaInfo?.banco || settings.pixTransferenciaBanco || 'Informado pela loja'}
                                </strong>
                              </div>
                            </div>
                          </div>

                          <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-950 flex items-start gap-2">
                            <Info size={16} className="text-amber-700 shrink-0 mt-0.5" />
                            <div className="space-y-1 text-[11px] leading-snug">
                              <p className="font-semibold text-amber-900">
                                Como funciona a liberação do pedido?
                              </p>
                              <p>
                                1. Realize a transferência no aplicativo do seu banco com os dados acima.
                              </p>
                              <p>
                                2. Envie o comprovante pelo botão do WhatsApp abaixo.
                              </p>
                              <p>
                                3. O operador da loja conferirá o recebimento e marcará seu pedido como <strong>Pago</strong> manualmente no sistema para iniciar a preparação.
                              </p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* PIX Payment Section */}
                  {paymentMethod === 'PIX' && (
                    <div className={`p-4 rounded-2xl border transition-all space-y-3 ${
                      isOrderCancelled
                        ? 'bg-red-50/80 border-red-200'
                        : isOrderPaid
                        ? 'bg-emerald-50/80 border-emerald-300'
                        : 'bg-amber-50/80 border-amber-200'
                    }`}>
                      {isOrderCancelled ? (
                        <div className="py-2 space-y-2 text-center">
                          <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto shadow-2xs">
                            <XCircle size={26} />
                          </div>
                          <h4 className="text-sm font-bold text-red-900">
                            Cobrança PIX Cancelada
                          </h4>
                          <p className="text-xs text-red-700">
                            O pedido foi cancelado. O pagamento do PIX foi desativado e não é mais necessário.
                          </p>
                        </div>
                      ) : isOrderPaid ? (
                        <div className="py-2 space-y-2 text-center">
                          <div className="w-12 h-12 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto shadow-2xs">
                            <CheckCircle2 size={26} />
                          </div>
                          <h4 className="text-sm font-bold text-emerald-900">
                            PIX de R$ {(Number(finalOrder.total) || 0).toFixed(2).replace('.', ',')} Aprovado!
                          </h4>
                          <p className="text-xs text-emerald-800">
                            O pagamento foi recebido com sucesso e seu pedido já está liberado para produção na cozinha.
                          </p>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between border-b border-amber-200/80 pb-2">
                            <h4 className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                              <QrCode size={16} /> Pagamento via PIX
                            </h4>
                            <span className="text-[10px] font-bold text-amber-800 bg-amber-200/70 px-2 py-0.5 rounded-full animate-pulse">
                              Aguardando Pagamento
                            </span>
                          </div>

                          {pixLoading ? (
                            <div className="py-8 flex flex-col items-center justify-center text-amber-800 text-xs">
                              <Loader2 size={26} className="animate-spin mb-2 text-amber-600" />
                              <span className="font-semibold">Gerando QR Code PIX...</span>
                            </div>
                          ) : (
                            <div className="space-y-3">
                              {/* QR Code display */}
                              <div className="bg-white p-3 rounded-2xl border border-stone-200 inline-block mx-auto shadow-2xs">
                                {pixQrCodeBase64 ? (
                                  <img
                                    src={pixQrCodeBase64.startsWith('data:') ? pixQrCodeBase64 : `data:image/png;base64,${pixQrCodeBase64}`}
                                    alt="PIX QR Code"
                                    className="w-44 h-44 mx-auto rounded-xl object-contain"
                                  />
                                ) : pixCopyPaste ? (
                                  <img
                                    src={`https://api.qrserver.com/v1/create-qr-code/?data=${encodeURIComponent(pixCopyPaste)}&size=240x240`}
                                    alt="PIX QR Code"
                                    className="w-44 h-44 mx-auto rounded-xl object-contain"
                                  />
                                ) : (
                                  <div className="w-44 h-44 mx-auto bg-stone-50 rounded-xl flex items-center justify-center text-stone-400 p-2">
                                    <QrCode size={80} className="text-stone-700" />
                                  </div>
                                )}
                              </div>

                              {/* Status live badge */}
                              <div className="flex items-center justify-center gap-2 p-2.5 bg-amber-100/90 border border-amber-300 rounded-xl text-xs font-bold text-amber-900">
                                <Loader2 size={15} className="animate-spin text-amber-700 shrink-0" />
                                <span>Aguardando confirmação do pagamento em tempo real...</span>
                              </div>

                              {/* Copy & Paste Button */}
                              <button
                                type="button"
                                onClick={handleCopyPix}
                                className="w-full py-3 bg-stone-900 hover:bg-black active:scale-[0.98] text-white font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                              >
                                {copiedPix ? <Check size={16} className="text-emerald-400" /> : <Copy size={16} />}
                                <span>{copiedPix ? 'Copiado para a área de transferência!' : 'Copiar Código PIX Copia e Cola'}</span>
                              </button>

                              <p className="text-[11px] text-stone-500 text-center leading-relaxed">
                                Abra o aplicativo do seu banco, escolha <strong>Pagar via PIX</strong> e aponte a câmera ou use o código Copia e Cola. O sistema reconhece o pagamento automaticamente!
                              </p>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* Opções de Recuperação / Troca de Pagamento / Alteração de Itens quando o PIX está pendente */}
                  {isCurrentOrderAwaitingPix && (
                    <div className="space-y-3 text-left">
                      {showInlineChangePayment ? (
                        <div className="p-4 rounded-2xl bg-stone-100 border-2 border-stone-300 space-y-3 shadow-xs">
                          <div className="flex items-center justify-between border-b border-stone-200 pb-2">
                            <h4 className="text-xs font-extrabold text-stone-900 uppercase tracking-wider flex items-center gap-1.5">
                              <RefreshCw size={14} className="text-amber-700" />
                              <span>Trocar Forma de Pagamento ({formatOrderNumber(finalOrder.senha)})</span>
                            </h4>
                            <button
                              type="button"
                              onClick={() => setShowInlineChangePayment(false)}
                              className="text-stone-500 hover:text-stone-900 text-xs font-bold cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>

                          <p className="text-[11px] text-stone-600 leading-relaxed">
                            Escolha a nova forma de pagamento abaixo. O seu <strong>Pedido {formatOrderNumber(finalOrder.senha)}</strong> será atualizado na loja sem precisar criar outro pedido:
                          </p>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setInlineNewPayment('Credito')}
                              className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
                                inlineNewPayment === 'Credito'
                                  ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                                  : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                              }`}
                            >
                              <CreditCard size={15} />
                              <span>Cartão de Crédito</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setInlineNewPayment('Debito')}
                              className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
                                inlineNewPayment === 'Debito'
                                  ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                                  : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                              }`}
                            >
                              <CreditCard size={15} />
                              <span>Cartão de Débito</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setInlineNewPayment('Dinheiro')}
                              className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
                                inlineNewPayment === 'Dinheiro'
                                  ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                                  : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                              }`}
                            >
                              <Banknote size={15} />
                              <span>Dinheiro na Entrega</span>
                            </button>

                            {settings.pixTransferenciaAtivo && (
                              <button
                                type="button"
                                onClick={() => setInlineNewPayment('PixTransferencia')}
                                className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
                                  inlineNewPayment === 'PixTransferencia'
                                    ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
                                    : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                                }`}
                              >
                                <Building2 size={15} />
                                <span>PIX Chave Manual</span>
                              </button>
                            )}
                          </div>

                          {inlineNewPayment === 'Dinheiro' && (
                            <div className="pt-1">
                              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                                Precisa de troco para quanto? (deixe em branco se não precisar)
                              </label>
                              <input
                                type="text"
                                value={inlineNewTroco}
                                onChange={(e) => setInlineNewTroco(e.target.value)}
                                placeholder="Ex: 100,00"
                                className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900"
                              />
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={handleInlineSwitchPayment}
                            className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                          >
                            <Check size={15} />
                            <span>Confirmar Troca de Pagamento no Pedido {formatOrderNumber(finalOrder.senha)}</span>
                          </button>
                        </div>
                      ) : (
                        <div className="p-3.5 rounded-2xl bg-stone-100 border border-stone-200/90 space-y-2">
                          <span className="block text-[11px] font-bold text-stone-600 uppercase tracking-wider text-center">
                            Precisa alterar algo neste pedido sem duplicar?
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setShowInlineChangePayment(true)}
                              className="py-2.5 px-3 rounded-xl bg-white hover:bg-stone-50 text-stone-900 border border-stone-300 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                            >
                              <RefreshCw size={14} className="text-amber-700 shrink-0" />
                              <span>Trocar Forma de Pagamento</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCancelAndRestoreToCart(finalOrder)}
                              className="py-2.5 px-3 rounded-xl bg-white hover:bg-stone-50 text-stone-900 border border-stone-300 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                            >
                              <RotateCcw size={14} className="text-amber-700 shrink-0" />
                              <span>Alterar Itens na Sacola</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Order Overview Card */}
                  <div className="bg-stone-50 p-4 rounded-2xl border border-stone-200 text-left text-xs space-y-2">
                    <div className="flex justify-between border-b border-stone-200/80 pb-2">
                      <span className="text-stone-500 font-medium">Cliente:</span>
                      <span className="font-bold text-stone-900">{finalOrder.cliente}</span>
                    </div>

                    <div className="flex justify-between border-b border-stone-200/80 pb-2">
                      <span className="text-stone-500 font-medium">Tipo:</span>
                      <span className="font-bold text-amber-800">
                        {finalOrder.tipoPedido === 'delivery' ? 'Entrega em Casa' : 'Retirada na Loja'}
                      </span>
                    </div>

                    <div className="flex justify-between border-b border-stone-200/80 pb-2">
                      <span className="text-stone-500 font-medium">Forma de Pagamento:</span>
                      <span className="font-bold text-stone-900">
                        {paymentMethod === 'PIX'
                          ? (isOrderCancelled ? 'PIX Online (Cancelado)' : 'PIX Online')
                          : (paymentMethod === 'PixTransferencia' || finalOrder.formaPagamentoDetalhe === 'Pagamento PIX Transferência')
                          ? (isOrderCancelled ? 'PIX Transferência (Cancelado)' : 'Pagamento PIX Transferência')
                          : (isOrderCancelled
                              ? (finalOrder.formaPagamentoDetalhe || finalOrder.metodoPagamento).replace(/\(?\s*Aguardando Pagamento\s*\)?/gi, '').trim()
                              : finalOrder.formaPagamentoDetalhe || finalOrder.metodoPagamento)}
                      </span>
                    </div>

                    <div className="flex justify-between border-b border-stone-200/80 pb-2">
                      <span className="text-stone-500 font-medium">Status do Pagamento:</span>
                      <span className={`font-bold px-2 py-0.5 rounded-md text-[11px] ${
                        isOrderCancelled
                          ? 'bg-red-100 text-red-800 border border-red-300'
                          : isOrderPaid
                          ? 'bg-emerald-100 text-emerald-800'
                          : (paymentMethod === 'PixTransferencia' || finalOrder.formaPagamentoDetalhe === 'Pagamento PIX Transferência')
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : paymentMethod === 'PIX'
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : 'bg-stone-200 text-stone-800'
                      }`}>
                        {isOrderCancelled
                          ? '❌ Cancelado'
                          : isOrderPaid
                          ? '✅ Pago e Confirmado'
                          : (paymentMethod === 'PixTransferencia' || finalOrder.formaPagamentoDetalhe === 'Pagamento PIX Transferência')
                          ? '⏳ Aguardando Transferência e Liberação Manual'
                          : paymentMethod === 'PIX'
                          ? '⏳ Aguardando Pagamento Real'
                          : '💵 A Pagar na Entrega/Retirada'}
                      </span>
                    </div>

                    {finalOrder.isAgendado && (
                      <div className="flex justify-between border-b border-stone-200/80 pb-2 bg-amber-100/60 p-2 rounded-xl border border-amber-200">
                        <span className="text-amber-950 font-bold flex items-center gap-1">
                          <Clock size={13} className="text-amber-700" /> Pedido Agendado:
                        </span>
                        <span className="font-bold text-amber-900 font-mono">
                          {finalOrder.agendadoPara || 'Horário de Abertura'}
                        </span>
                      </div>
                    )}

                    {finalOrder.enderecoEntrega && (
                      <div className="border-b border-stone-200/80 pb-2 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-stone-500 font-medium">Endereço de Entrega:</span>
                        </div>
                        <span className="font-semibold text-stone-900 block">
                          {finalOrder.enderecoEntrega.rua}, {finalOrder.enderecoEntrega.numero} - {finalOrder.enderecoEntrega.bairro}
                          {finalOrder.enderecoEntrega.cidade && `, ${finalOrder.enderecoEntrega.cidade}`}
                          {finalOrder.enderecoEntrega.cep && ` (CEP: ${finalOrder.enderecoEntrega.cep})`}
                          {finalOrder.enderecoEntrega.complemento && ` (${finalOrder.enderecoEntrega.complemento})`}
                        </span>
                      </div>
                    )}
                    {/* Itens do Pedido */}
                    <div className="border-b border-stone-200/80 pb-2 space-y-1">
                      <span className="text-stone-500 font-medium block">Itens do Pedido:</span>
                      <div className="space-y-0.5">
                        {(finalOrder.itens || []).map((it, idx) => {
                          const compUnit = getOrderItemComplementsUnitPrice(it);
                          const itemTotal = getOrderItemTotal(it);
                          return (
                            <div key={idx} className="space-y-0.5">
                              <div className="flex justify-between text-stone-800 text-[11px] font-medium">
                                <span>{it.quantidade}x {it.nomeProduto}</span>
                                <span className="font-mono text-stone-700">
                                  R$ {itemTotal.toFixed(2).replace('.', ',')}
                                </span>
                              </div>
                              {compUnit > 0 && it.complementosSelecionados && it.complementosSelecionados.length > 0 && (
                                <div className="pl-2 text-[10px] text-stone-500">
                                  + {it.complementosSelecionados.map((c) => `${c.ingredienteNome}${Number(c.preco) > 0 ? ` (+R$ ${Number(c.preco).toFixed(2).replace('.', ',')})` : ''}`).join(', ')}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Complementos da Sacola / Checkout */}
                    {finalOrder.complementosPedido && finalOrder.complementosPedido.length > 0 && (
                      <div className="border-b border-stone-200/80 pb-2 space-y-1">
                        <span className="text-amber-900 font-bold block flex items-center gap-1">
                          🛍️ Opções Selecionadas na Sacola:
                        </span>
                        <div className="space-y-0.5">
                          {finalOrder.complementosPedido.map((c, idx) => {
                            const qty = Number(c.quantidade) || 1;
                            const price = Number(c.preco) || 0;
                            return (
                              <div key={idx} className="flex justify-between text-stone-800 text-[11px]">
                                <span>+ {qty > 1 ? `${qty}x ` : ''}{c.ingredienteNome || c.nome} {c.grupoNome && <span className="text-stone-400 text-[10px]">({c.grupoNome})</span>}</span>
                                <span className="font-mono text-stone-600">
                                  {price > 0 ? `R$ ${(price * qty).toFixed(2).replace('.', ',')}` : 'R$ 0,00'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex justify-between pt-1 font-bold text-stone-900 text-sm">
                      <span>Total do Pedido:</span>
                      <span className="font-serif text-amber-800">
                        R$ {(Number(finalOrder.total) || 0).toFixed(2).replace('.', ',')}
                      </span>
                    </div>
                  </div>

                  {/* WhatsApp Action Button & Acompanhar Pedido */}
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleSendWhatsAppConfirmation}
                      className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 uppercase tracking-wider cursor-pointer"
                    >
                      <MessageSquare size={16} /> Enviar Confirmação via WhatsApp
                    </button>

                    <a
                      href={`#acompanhar/${finalOrder.trackingToken || finalOrder.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        setCheckoutStep(null);
                        setIsCartOpen(false);
                        window.location.hash = `#acompanhar/${finalOrder.trackingToken || finalOrder.id}`;
                      }}
                      className="w-full py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs rounded-xl border border-stone-300 transition-colors flex items-center justify-center gap-2 tracking-wide text-center cursor-pointer"
                    >
                      <Compass size={15} className="text-amber-800" />
                      <span>Acompanhar Pedido em Tempo Real</span>
                    </a>
                  </div>

                  {gpsLocationUrl && (
                    <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-950 flex items-center justify-between gap-2 text-left">
                      <div className="truncate text-[11px] font-mono text-blue-800">{gpsLocationUrl}</div>
                      <a
                        href={gpsLocationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px] rounded-lg shadow-2xs"
                      >
                        Abrir Mapa
                      </a>
                    </div>
                  )}
                </div>
              );
            })()}
            </div>

            {/* Modal Footer Actions */}
            {checkoutStep !== 'success' && (
              <div className="p-4 bg-stone-50 border-t border-stone-200 flex items-center justify-between gap-3">
                {checkoutStep !== 'cart' ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (checkoutStep === 'details') setCheckoutStep('cart');
                      if (checkoutStep === 'payment') setCheckoutStep('details');
                      if (checkoutStep === 'review') setCheckoutStep('payment');
                    }}
                    className="px-4 py-2.5 rounded-xl border border-stone-300 text-stone-700 font-semibold text-xs hover:bg-stone-100 transition-colors cursor-pointer"
                  >
                    Voltar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsCartOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-stone-300 text-stone-700 font-semibold text-xs hover:bg-stone-100 transition-colors cursor-pointer"
                  >
                    Continuar Comprando
                  </button>
                )}

                {checkoutStep === 'cart' && (
                  <button
                    type="button"
                    onClick={() => {
                      setCheckoutError(null);
                      setCartComplementsError(null);
                      const minOrder = settings.pedidoMinimo ?? 0;
                      if (minOrder > 0 && cartSubtotal < minOrder) {
                        const diff = (minOrder - cartSubtotal).toFixed(2).replace('.', ',');
                        setCheckoutError(
                          `O pedido mínimo da loja é de R$ ${minOrder.toFixed(2).replace('.', ',')}. Adicione mais R$ ${diff} em produtos para continuar.`
                        );
                        return;
                      }
                      for (const grp of checkoutComplementGroups) {
                        if (grp.obrigatorio || (grp.minimo && grp.minimo > 0)) {
                          const minReq = grp.minimo && grp.minimo > 0 ? grp.minimo : 1;
                          const count = cartComplements.filter((c) => c.grupoId === grp.id).length;
                          if (count < minReq) {
                            setCartComplementsError(`Por favor, responda a opção obrigatória: "${grp.nome}".`);
                            setTimeout(() => {
                              const el = document.getElementById(`cart-complement-group-${grp.id}`);
                              if (el) {
                                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              }
                            }, 50);
                            return;
                          }
                        }
                      }
                      setCheckoutStep('details');
                    }}
                    className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Avançar p/ Entrega</span>
                    <ChevronRight size={14} />
                  </button>
                )}

                {checkoutStep === 'details' && (
                  <button
                    type="button"
                    onClick={() => {
                      setCheckoutError(null);
                      setScheduleTimeError(false);
                      setInvalidWhatsapp(false);
                      setInvalidName(false);
                      setInvalidAddress(false);
                      setInvalidComplemento(false);

                      // 1. Validate WhatsApp
                      if (!customerWhatsapp.trim()) {
                        setInvalidWhatsapp(true);
                        setCheckoutError('Por favor, informe seu telefone/WhatsApp.');
                        setTimeout(() => {
                          const el = document.getElementById('input-customer-whatsapp');
                          if (el) {
                            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            el.focus();
                          }
                        }, 50);
                        return;
                      }

                      // 2. Validate Customer Name
                      if (!customerName.trim()) {
                        setInvalidName(true);
                        setCheckoutError('Por favor, informe seu nome completo.');
                        setTimeout(() => {
                          const el = document.getElementById('input-customer-name');
                          if (el) {
                            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            el.focus();
                          }
                        }, 50);
                        return;
                      }

                      // 3. Validate Schedule Time
                      if ((isAgendado || !shiftStatus.isShiftActive) && !agendadoPara.trim()) {
                        setScheduleTimeError(true);
                        setCheckoutError(
                          `Por favor, escolha o horário de ${orderType === 'delivery' ? 'entrega' : 'retirada'}.`
                        );
                        setTimeout(() => {
                          const el = document.getElementById('agendado-para-input') || document.getElementById('scheduling-section');
                          if (el) {
                            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            if ('focus' in el) (el as HTMLElement).focus();
                          }
                        }, 50);
                        return;
                      }

                      // 4. Validate Delivery Address
                      if (orderType === 'delivery') {
                        const hasDetailed = addressRua.trim().length > 0 && addressNumero.trim().length > 0 && addressBairro.trim().length > 0;

                        // Auto-use previous address if available and fields are empty
                        if (
                          previousOrderForWhatsapp &&
                          !hasDetailed
                        ) {
                          if (previousOrderForWhatsapp.cliente && !customerName.trim()) {
                            setCustomerName(previousOrderForWhatsapp.cliente);
                          }
                          if (previousOrderForWhatsapp.enderecoEntrega) {
                            setAddressRua(previousOrderForWhatsapp.enderecoEntrega.rua || '');
                            setAddressNumero(previousOrderForWhatsapp.enderecoEntrega.numero || '');
                            setAddressBairro(previousOrderForWhatsapp.enderecoEntrega.bairro || '');
                            setAddressCidade(previousOrderForWhatsapp.enderecoEntrega.cidade || '');
                            setAddressCep(previousOrderForWhatsapp.enderecoEntrega.cep || '');
                            setAddressComplemento(previousOrderForWhatsapp.enderecoEntrega.complemento || '');
                          }
                          setIsSavedAddressConfirmed(true);
                        } else if (!hasDetailed) {
                          setInvalidAddress(true);
                          setCheckoutError('Por favor, informe seu endereço de entrega (Rua, Número e Bairro).');
                          
                          if (!isDetailedAddressOpen) {
                            setIsDetailedAddressOpen(true);
                          }

                          setTimeout(() => {
                            const el = document.getElementById('input-address-rua') || document.getElementById('input-address-bairro');
                            if (el) {
                              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              el.focus();
                            }
                          }, 50);
                          return;
                        }

                        if (radiusInfo.isOutOfZone) {
                          setCheckoutError(
                            `A loja não realiza entregas nessa região (distância estimada: ${radiusInfo.distanceKm} km, raio máximo: ${radiusInfo.maxTierKm} km). Escolha "Retirar na Loja" ou altere o endereço.`
                          );
                          setTimeout(() => {
                            const el = document.getElementById('input-address-rua');
                            if (el) {
                              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              el.focus();
                            }
                          }, 50);
                          return;
                        }

                        setIsFeeCalculated(true);
                      }

                      setCheckoutStep('payment');
                    }}
                    className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Avançar p/ Pagamento</span>
                    <ChevronRight size={14} />
                  </button>
                )}

                {checkoutStep === 'payment' && (
                  <button
                    type="button"
                    onClick={() => {
                      setCheckoutError(null);
                      if (!paymentMethod) {
                        setCheckoutError('Por favor, selecione uma forma de pagamento para continuar.');
                        return;
                      }
                      setCheckoutStep('review');
                    }}
                    className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Avançar p/ Resumo</span>
                    <ChevronRight size={14} />
                  </button>
                )}

                {checkoutStep === 'review' && (
                  <button
                    type="button"
                    onClick={() => handleFinalizeOrder()}
                    className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-xs transition-colors uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check size={16} />
                    <span>Confirmar & Finalizar Pedido</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Sobre a Loja & Endereço */}
      {isAboutModalOpen && (
        <div
          onClick={() => setIsAboutModalOpen(false)}
          className="fixed inset-0 z-50 bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-stone-200 flex flex-col cursor-default"
          >
            {/* Header */}
            <div className="bg-stone-900 text-white p-5 flex items-center justify-between relative">
              <div className="flex items-center gap-3">
                {settings.logoUrl ? (
                  <img
                    src={settings.logoUrl}
                    alt={settings.nomeLoja || 'Logo'}
                    className="w-12 h-12 rounded-xl object-cover border border-amber-500/40 shrink-0 bg-stone-800"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-amber-500 text-stone-950 flex items-center justify-center font-bold font-serif text-xl shrink-0">
                    <Store size={24} />
                  </div>
                )}
                <div>
                  <h3 className="text-lg font-serif font-bold text-white leading-tight">
                    {settings.nomeLoja || 'Nossa Loja'}
                  </h3>
                  <span className="text-[10px] font-bold text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded border border-amber-500/30 uppercase tracking-wider">
                    Informações da Loja
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAboutModalOpen(false)}
                className="w-8 h-8 rounded-full bg-stone-800 text-stone-300 hover:text-white flex items-center justify-center hover:bg-stone-700 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body Info */}
            <div className="p-5 space-y-4 text-stone-800 text-xs">
              {/* Endereço */}
              <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/90 space-y-2">
                <div className="flex items-center gap-2 text-amber-900 font-bold uppercase text-[11px] tracking-wider">
                  <MapPin size={16} className="text-amber-700 shrink-0" />
                  <span>Endereço da Loja</span>
                </div>
                <p className="text-stone-900 font-semibold text-sm leading-relaxed pl-6">
                  {settings.enderecoLoja || 'Av. Ana Costa, 123 - Gonzaga, Santos - SP'}
                </p>
                <div className="pt-1 pl-6 flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      const addr = settings.enderecoLoja || 'Av. Ana Costa, 123 - Gonzaga, Santos - SP';
                      window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}`, '_blank');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                  >
                    <Navigation size={13} />
                    <span>Ver no Google Maps</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const addr = settings.enderecoLoja || 'Av. Ana Costa, 123 - Gonzaga, Santos - SP';
                      navigator.clipboard.writeText(addr);
                      setAddressCopied(true);
                      setTimeout(() => setAddressCopied(false), 2000);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-stone-100 text-stone-800 font-bold text-[11px] border border-stone-300 flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {addressCopied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                    <span>{addressCopied ? 'Copiado!' : 'Copiar Endereço'}</span>
                  </button>
                </div>
              </div>

              {/* Contato e WhatsApp */}
              <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-2">
                <div className="flex items-center gap-2 text-stone-800 font-bold uppercase text-[11px] tracking-wider">
                  <Phone size={15} className="text-amber-700 shrink-0" />
                  <span>Atendimento & Contato</span>
                </div>
                <p className="text-stone-900 font-medium text-xs pl-6">
                  <strong>Telefone / WhatsApp:</strong> {settings.telefoneLoja || '(13) 99876-5432'}
                </p>
                {settings.telefoneLoja && (
                  <div className="pl-6 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const clean = settings.telefoneLoja?.replace(/\D/g, '') || '';
                        if (clean) window.open(`https://wa.me/55${clean}`, '_blank');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                    >
                      <MessageSquare size={13} />
                      <span>Falar no WhatsApp</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Horário de Funcionamento */}
              <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-2">
                <div className="flex items-center gap-2 text-stone-800 font-bold uppercase text-[11px] tracking-wider">
                  <Clock size={15} className="text-amber-700 shrink-0" />
                  <span>Horários de Atendimento</span>
                </div>
                <div className="pl-6 space-y-1 text-stone-700 text-xs">
                  <p>
                    <strong>Turno de Funcionamento:</strong> {settings.turno?.horarioInicio || '18:30'} às {settings.turno?.horarioFim || '00:30'}
                  </p>
                  <p className="text-stone-500 text-[11px]">
                    Atendimento de Segunda a Domingo. Faça seu pedido online e acompanhe o preparo em tempo real!
                  </p>
                </div>
              </div>

              {/* Entrega & Retirada */}
              <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-1.5 text-xs text-stone-700">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-stone-800">Pedido mínimo:</span>
                  <span className="font-bold text-amber-800">
                    {(settings.pedidoMinimo ?? 0) > 0
                      ? `R$ ${(settings.pedidoMinimo ?? 0).toFixed(2).replace('.', ',')}`
                      : 'Sem valor mínimo'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-stone-800">Tempo estimado de entrega:</span>
                  <span className="font-bold text-amber-800">{settings.deliveryTempoEstimado || '30-45 min'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-stone-800">Taxa de entrega a partir de:</span>
                  <span className="font-bold text-amber-800">
                    R$ {(
                      settings.deliveryTiers && settings.deliveryTiers.length > 0
                        ? Math.min(...settings.deliveryTiers.map((t) => t.taxa))
                        : (settings.deliveryTaxaFixa ?? 5)
                    ).toFixed(2).replace('.', ',')}
                  </span>
                </div>
                {settings.deliveryModoRetiradaAtivo && (
                  <div className="flex items-center justify-between text-emerald-700 font-bold pt-1 border-t border-stone-200/80">
                    <span>Opção de Retirada no Balcão:</span>
                    <span>Disponível (Taxa R$ 0,00)</span>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 bg-stone-50 border-t border-stone-200 flex justify-end">
              <button
                type="button"
                onClick={() => setIsAboutModalOpen(false)}
                className="px-5 py-2.5 bg-stone-900 hover:bg-black text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
