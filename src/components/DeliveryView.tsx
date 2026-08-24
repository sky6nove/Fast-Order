import React, { useState, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { Product, OrderItem, SelectedComplement, PaymentMethod, Order, DeliveryRadiusTier, ComplementGroup, Ingredient } from '../types';
import { getAvailableProductsForCurrentShift, getAvailableScheduleSlots } from '../utils/shiftUtils';
import { calculateMeiaMeiaPrice, formatMeiaMeiaItemName, getEligibleHalfProducts } from '../utils/pizzaMeiaMeia';
import { parseAddressString, formatDeliveryAddress } from '../utils/addressUtils';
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
  Map,
  Home,
} from 'lucide-react';

interface DeliveryViewProps {
  onBackToAdmin?: () => void;
}

// Helper to extract CEP from explicit field or formatted 8-digit CEP in address
function extractValidCep(addressCep: string, combinedAddress: string): string {
  const explicitCep = addressCep.replace(/\D/g, '');
  if (explicitCep.length >= 5) {
    return explicitCep.slice(0, 8);
  }

  // Look for an explicit 8-digit CEP pattern (e.g. 11700-000, 11700 000, 11700000)
  const cepMatch = combinedAddress.match(/\b(\d{5})[-\s]?(\d{3})\b/);
  if (cepMatch) {
    return cepMatch[1] + cepMatch[2];
  }

  return '';
}

// Helper to normalize address text so "rua 15 de novembro" and "rua XV de novembro" match identically
function normalizeAddressForDistance(raw: string): string {
  let text = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, ''); // remove diacritics

  text = text
    .replace(/\bxxi\b/g, '21')
    .replace(/\bxx\b/g, '20')
    .replace(/\bxix\b/g, '19')
    .replace(/\bxviii\b/g, '18')
    .replace(/\bxvii\b/g, '17')
    .replace(/\bxvi\b/g, '16')
    .replace(/\bxv\b/g, '15')
    .replace(/\bxiv\b/g, '14')
    .replace(/\bxiii\b/g, '13')
    .replace(/\bxii\b/g, '12')
    .replace(/\bxi\b/g, '11')
    .replace(/\bx\b/g, '10')
    .replace(/\bix\b/g, '9')
    .replace(/\bviii\b/g, '8')
    .replace(/\bvii\b/g, '7')
    .replace(/\bvi\b/g, '6')
    .replace(/\bv\b/g, '5')
    .replace(/\biv\b/g, '4')
    .replace(/\biii\b/g, '3')
    .replace(/\bii\b/g, '2')
    .replace(/\bi\b/g, '1');

  text = text
    .replace(/\b(rua|r\.|avenida|av\.|alameda|al\.|praça|praca|pça|travessa|trv\.)\b/g, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

function isStreetPrefix(str: string) {
  const norm = (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  return /^(?:rua|r\b|r\.|avenida|av\b|av\.|alameda|al\b|al\.|travessa|trav\b|trav\.|praca|praça|prc\b|rodovia|rod\b|rod\.|estrada|estr\b|estr\.|largo|lrg\b|est\b)/i.test(norm);
}

function extractAddressCityAndState(raw: string) {
  if (!raw) return { city: '', state: 'SP' };
  const clean = raw.trim();

  let state = 'SP';
  const ufMatch = clean.match(/(?:[-–—,/]|\b)\s*([A-Za-z]{2})\s*(?:,\s*\d{5}|\s*-\s*\d{5}|$|\s*Brasil)/i);
  if (ufMatch) state = ufMatch[1].toUpperCase();

  let city = '';
  const cityUfMatch = clean.match(/[-–—,]\s*([^,-–—\d]+?)\s*[-–—/]\s*[A-Za-z]{2}\b/i);
  if (cityUfMatch) {
    const cand = cityUfMatch[1].trim();
    if (cand && cand.length >= 2 && !isStreetPrefix(cand)) city = cand;
  }

  if (!city) {
    const parts = clean.split(/[-–—,]/).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i].replace(/\d{5}.*$/, '').replace(/^[A-Z]{2}$/i, '').trim();
        if (p.length >= 3 && !/^\d+$/.test(p) && !/brasil/i.test(p) && !isStreetPrefix(p)) {
          city = p;
          break;
        }
      }
    }
  }

  return { city: city.toLowerCase(), state };
}

// Helper to calculate estimated distance and matched delivery tier
function getDeliveryRadiusInfo(
  fullAddress: string,
  addressRua: string,
  addressNumero: string,
  addressBairro: string,
  addressCidade: string,
  addressCep: string,
  tiers: DeliveryRadiusTier[],
  storeAddress: string = '',
  overrideDistanceKm?: number | null
) {
  const tiersList = tiers && tiers.length > 0 ? [...tiers].sort((a, b) => a.distanciaKm - b.distanciaKm) : [];
  const maxTierKm = tiersList.length > 0 ? tiersList[tiersList.length - 1].distanciaKm : 15;

  const combined = `${fullAddress} ${addressRua} ${addressNumero} ${addressBairro} ${addressCidade} ${addressCep}`.trim();

  if (!combined) {
    const firstTier = tiersList[0] || { distanciaKm: 0.5, tempoMin: 35, taxa: 3.99 };
    return {
      distanceKm: 0,
      matchedTier: firstTier,
      isOutOfZone: false,
      hasAddressInput: false,
      fee: firstTier.taxa,
      tempoMin: firstTier.tempoMin,
      maxTierKm,
    };
  }

  let distanceKm = 0;

  // 1. If explicit override from Real Map/OSRM API exists, prioritize it
  if (typeof overrideDistanceKm === 'number' && overrideDistanceKm > 0) {
    distanceKm = overrideDistanceKm;
  } else {
    // 2. Check if user typed explicit distance note (e.g., "5km", "1.2 km")
    const kmMatch = combined.match(/(\d+(?:[.,]\d+)?)\s*km\b/i);
    if (kmMatch) {
      distanceKm = parseFloat(kmMatch[1].replace(',', '.'));
    } else {
      const lower = combined.toLowerCase();
      const cepDigits = extractValidCep(addressCep, combined);

      // Extract street number for linear avenue distance estimation
      const numMatch = combined.match(/\b(\d{1,6})\b/);
      const streetNumber = numMatch ? parseInt(numMatch[1], 10) : 0;

      // Extract city of store dynamically from settings.enderecoLoja
      const parsedStore = extractAddressCityAndState(storeAddress);
      const parsedCustomer = extractAddressCityAndState(combined);

      const storeCity = parsedStore.city;
      const customerCity = parsedCustomer.city || storeCity;

      if (storeCity && customerCity && storeCity !== customerCity) {
        distanceKm = 18.0;
      } else {
        // Same city: calculate realistic municipal distance based on number / area
        if (streetNumber > 8000) {
          distanceKm = 6.3 + Math.min(2.0, (streetNumber - 8000) / 2000);
        } else if (streetNumber > 4000) {
          distanceKm = 4.5 + (streetNumber - 4000) / 2500;
        } else if (streetNumber > 1000) {
          distanceKm = 2.8 + (streetNumber - 1000) / 3000;
        } else if (cepDigits.length >= 8) {
          distanceKm = 2.0 + (parseInt(cepDigits.slice(5), 10) % 35) / 10;
        } else {
          distanceKm = 2.0;
        }
      }
    }
  }

  distanceKm = Math.round(distanceKm * 10) / 10;
  const matchedTier = tiersList.find((t) => t.distanciaKm >= distanceKm) || null;
  const isOutOfZone = distanceKm > maxTierKm || !matchedTier;
  const fee = matchedTier ? matchedTier.taxa : (tiersList[tiersList.length - 1]?.taxa || 24.99);
  const tempoMin = matchedTier ? matchedTier.tempoMin : 90;

  return {
    distanceKm,
    matchedTier,
    isOutOfZone,
    hasAddressInput: true,
    fee,
    tempoMin,
    maxTierKm,
  };
}

export const DeliveryView: React.FC<DeliveryViewProps> = ({ onBackToAdmin }) => {
  const { categories, products, complementGroups, ingredients, settings, createOrder, orders } = useStore();

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [cart, setCart] = useState<OrderItem[]>([]);

  // Customization Modal State
  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(null);
  const [removedDefaultIngs, setRemovedDefaultIngs] = useState<string[]>([]);
  const [selectedComplements, setSelectedComplements] = useState<SelectedComplement[]>([]);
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

  // Customer & Delivery Address Details
  const [customerName, setCustomerName] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [orderType, setOrderType] = useState<'delivery' | 'retirada'>(
    settings.deliveryModoRetiradaAtivo ? 'delivery' : 'delivery'
  );

  const [addressRua, setAddressRua] = useState('');
  const [addressNumero, setAddressNumero] = useState('');
  const [addressBairro, setAddressBairro] = useState('');
  const [addressCidade, setAddressCidade] = useState('');
  const [addressCep, setAddressCep] = useState('');
  const [addressComplemento, setAddressComplemento] = useState('');
  const [cepLoading, setCepLoading] = useState(false);
  const [isDetailedAddressOpen, setIsDetailedAddressOpen] = useState(false);
  const [isFeeCalculated, setIsFeeCalculated] = useState(false);
  const [isCalculatingFee, setIsCalculatingFee] = useState(false);
  const [preciseDistanceKm, setPreciseDistanceKm] = useState<number | null>(null);
  const [isMiniMapOpen, setIsMiniMapOpen] = useState(false);
  const [invalidWhatsapp, setInvalidWhatsapp] = useState(false);
  const [invalidName, setInvalidName] = useState(false);
  const [invalidAddress, setInvalidAddress] = useState(false);
  const [noComplemento, setNoComplemento] = useState(false);
  const [invalidComplemento, setInvalidComplemento] = useState(false);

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
    if (addressCidade.trim()) parts.push(addressCidade.trim());
    if (addressCep.trim()) parts.push(addressCep.trim());
    return parts.join(' - ');
  }, [fullAddress, addressRua, addressNumero, addressBairro, addressCidade, addressCep]);

  // Function to call precise Geocoding and routing backend API
  const fetchRealDistance = async (customDest?: string) => {
    const dest = (customDest || fullAddress || formattedAddressForMap).trim();
    if (!dest || dest.length < 3) return null;

    try {
      const res = await fetch('/api/delivery/calculate-distance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeAddress: settings.enderecoLoja || '',
          customerAddress: dest,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data && data.success && typeof data.distanceKm === 'number') {
          setPreciseDistanceKm(data.distanceKm);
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

  // Dynamic Radius Tier & Fee Calculation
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
      preciseDistanceKm
    );
  }, [fullAddress, addressRua, addressNumero, addressBairro, addressCidade, addressCep, settings.deliveryTiers, settings.enderecoLoja, preciseDistanceKm]);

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

  // Payment Details
  const [paymentMethod, setPaymentMethod] = useState<'PIX' | 'Dinheiro' | 'Credito' | 'Debito' | ''>('');
  const [trocoPara, setTrocoPara] = useState('');

  // Generated Order & PIX State
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [pixCopyPaste, setPixCopyPaste] = useState<string>('');
  const [pixQrCodeBase64, setPixQrCodeBase64] = useState<string>('');
  const [pixLoading, setPixLoading] = useState<boolean>(false);
  const [copiedPix, setCopiedPix] = useState<boolean>(false);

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
      categories
    );
  }, [products, settings.turno, categories]);

  const filteredProducts = useMemo(() => {
    return shiftProducts.filter((p) => {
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

  const scheduleSlots = getAvailableScheduleSlots(
    settings.turno,
    settings.deliveryMinutosAposAberto,
    settings.deliveryMinutosAntesFechar
  );

  // Final of order / Bag Complements state
  const [cartComplements, setCartComplements] = useState<SelectedComplement[]>([]);
  const [cartComplementsError, setCartComplementsError] = useState<string | null>(null);

  const checkoutComplementGroups = useMemo(() => {
    return complementGroups.filter((g) => g.ativo && g.finalPedido);
  }, [complementGroups]);

  // Calculate Delivery Fee and Subtotals
  const deliveryFee = orderType === 'delivery' && !radiusInfo.isOutOfZone ? radiusInfo.fee : 0;
  
  const cartItemsSubtotal = cart.reduce((acc, item) => {
    const complementSum = item.complementosSelecionados.reduce((sum, c) => sum + c.preco, 0);
    return acc + (item.precoUnitario + complementSum) * item.quantidade;
  }, 0);

  const cartComplementsTotal = cartComplements.reduce((sum, c) => sum + c.preco, 0);
  const cartSubtotal = cartItemsSubtotal + cartComplementsTotal;
  const cartTotal = cartSubtotal + deliveryFee;

  const handleToggleCartComplement = (group: ComplementGroup, ing: Ingredient) => {
    setCartComplementsError(null);
    const isSelected = cartComplements.some(
      (c) => c.grupoId === group.id && c.ingredienteId === ing.id
    );

    if (isSelected) {
      // If it's single selection and mandatory, don't allow unchecking if it would drop below minimum
      if (group.maximo === 1 && (group.obrigatorio || group.minimo >= 1)) {
        return; // keeps selected
      }
      setCartComplements((prev) =>
        prev.filter((c) => !(c.grupoId === group.id && c.ingredienteId === ing.id))
      );
    } else {
      const inGroup = cartComplements.filter((c) => c.grupoId === group.id);
      if (group.maximo === 1) {
        // Replace selection in this group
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
      } else {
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
    }
  };

  // Product Customization Handlers
  const [isMeiaMeiaMode, setIsMeiaMeiaMode] = useState(false);
  const [secondHalfProduct, setSecondHalfProduct] = useState<Product | null>(null);
  const [secondHalfRemovedIngs, setSecondHalfRemovedIngs] = useState<string[]>([]);
  const [secondHalfSearch, setSecondHalfSearch] = useState('');
  const [meiaMeiaError, setMeiaMeiaError] = useState<string | null>(null);

  const eligibleSecondHalves = useMemo(() => {
    if (!customizingProduct) return [];
    const eligible = getEligibleHalfProducts(customizingProduct, shiftProducts);
    if (!secondHalfSearch.trim()) return eligible;
    const term = secondHalfSearch.toLowerCase();
    return eligible.filter(
      (p) => p.nome.toLowerCase().includes(term) || p.descricao.toLowerCase().includes(term)
    );
  }, [customizingProduct, shiftProducts, secondHalfSearch]);

  const calculatedMeiaMeiaUnitPrice = useMemo(() => {
    if (!customizingProduct) return 0;
    if (!isMeiaMeiaMode || !secondHalfProduct) {
      return customizingProduct.preco;
    }
    return calculateMeiaMeiaPrice(
      customizingProduct.preco,
      secondHalfProduct.preco,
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
    max: number
  ) => {
    // Clear missing validation indicator for this group if selected
    setMissingGroupIds((prev) => prev.filter((id) => id !== grupoId));

    const existing = selectedComplements.filter((c) => c.grupoId === grupoId);
    const isAlreadySelected = existing.some((c) => c.ingredienteId === ing.id);

    if (isAlreadySelected) {
      setSelectedComplements((prev) =>
        prev.filter((c) => !(c.grupoId === grupoId && c.ingredienteId === ing.id))
      );
    } else {
      if (existing.length >= max && max > 0) {
        if (max === 1) {
          setSelectedComplements((prev) => [
            ...prev.filter((c) => c.grupoId !== grupoId),
            {
              grupoId,
              grupoNome,
              ingredienteId: ing.id,
              ingredienteNome: ing.nome,
              preco: ing.precoAdicional,
            },
          ]);
        }
        return;
      }
      setSelectedComplements((prev) => [
        ...prev,
        {
          grupoId,
          grupoNome,
          ingredienteId: ing.id,
          ingredienteNome: ing.nome,
          preco: ing.precoAdicional,
        },
      ]);
    }
  };

  const handleAddToCart = () => {
    if (!customizingProduct) return;
    setMeiaMeiaError(null);

    if (isMeiaMeiaMode && !secondHalfProduct) {
      setMeiaMeiaError('Por favor, selecione o 2º sabor da sua Pizza Meio a Meio antes de adicionar.');
      return;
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

    const unitPrice = isMeiaMeiaMode && secondHalfProduct
      ? calculatedMeiaMeiaUnitPrice
      : customizingProduct.preco;

    const itemName = isMeiaMeiaMode && secondHalfProduct
      ? formatMeiaMeiaItemName(customizingProduct.nome, secondHalfProduct.nome)
      : customizingProduct.nome;

    const newItem: OrderItem = {
      id: 'item-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
      produtoId: customizingProduct.id,
      nomeProduto: itemName,
      precoUnitario: unitPrice,
      quantidade: itemQuantity,
      ingredientesRemovidos: removedDefaultIngs,
      complementosSelecionados: selectedComplements,
      observacao: itemNotes.trim() || undefined,
      isMeiaMeia: isMeiaMeiaMode && Boolean(secondHalfProduct),
      meia1: isMeiaMeiaMode && secondHalfProduct
        ? {
            produtoId: customizingProduct.id,
            nome: customizingProduct.nome,
            precoOriginal: customizingProduct.preco,
            ingredientesRemovidos: removedDefaultIngs,
          }
        : undefined,
      meia2: isMeiaMeiaMode && secondHalfProduct
        ? {
            produtoId: secondHalfProduct.id,
            nome: secondHalfProduct.nome,
            precoOriginal: secondHalfProduct.preco,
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

  // Generate PIX QR Code if Mercado Pago token is set
  const generatePixPayment = async (amount: number, orderSenha: string) => {
    setPixLoading(true);
    setPixCopyPaste('');
    setPixQrCodeBase64('');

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
        }),
      });

      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data && (data.copyPaste || data.qrCode)) {
          setPixCopyPaste(data.copyPaste || data.qrCode);
          setPixQrCodeBase64(data.qrCodeBase64 || '');
          setPixLoading(false);
          return;
        }
      }
    } catch (e) {
      console.error('Erro ao gerar PIX MP:', e);
    }

    // Fallback Simulated PIX
    const mockPix = `00020126580014BR.GOV.BCB.PIX0136fastorder-delivery-${Date.now()}520400005303986540${amount
      .toFixed(2)
      .replace('.', '')}5802BR5915${(settings.nomeLoja || 'FastOrder').slice(0, 15)}6009SAO PAULO62070503***6304`;
    setPixCopyPaste(mockPix);
    setPixLoading(false);
  };

  // Finalize Order Execution
  const handleFinalizeOrder = async () => {
    setCheckoutError(null);

    if (cart.length === 0) {
      setCheckoutError('Sua sacola está vazia.');
      return;
    }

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
      const hasFull = fullAddress.trim().length > 0;
      const hasDetailed = addressRua.trim().length > 0 && addressNumero.trim().length > 0 && addressBairro.trim().length > 0;
      const hasSaved = Boolean(previousOrderForWhatsapp) || isSavedAddressConfirmed;

      if (!hasFull && !hasDetailed && !hasSaved) {
        setCheckoutError('Por favor, informe seu endereço de entrega (no campo "Endereço Completo" ou preencha Rua, Número e Bairro).');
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

      if (!noComplemento && !addressComplemento.trim()) {
        setInvalidComplemento(true);
        setCheckoutError('Por favor, informe o complemento (ex: Apto, Casa 2, Fundos) ou marque a opção "Sem Complemento".');
        setCheckoutStep('details');
        return;
      }
    }

    let finalRua = '';
    let finalNumero = '';
    let finalBairro = '';
    let finalCidade = addressCidade.trim();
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
      detailLabel = 'PIX Online Delivery';
      isPendente = false; // or pending until confirmed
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

    const orderOptions = {
      formaPagamentoDetalhe: detailLabel,
      pagamentoPendente: isPendente,
      status: (isPendente ? 'Aguardando Pagamento' : 'Pago') as any,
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
              taxaEntrega: deliveryFee,
            }
          : undefined,
      trocoPara: paymentMethod === 'Dinheiro' && trocoPara ? trocoPara : undefined,
    };

    try {
      const newOrder = createOrder(
        customerName,
        customerWhatsapp,
        cart,
        cartTotal,
        paymentMethodCode,
        orderOptions
      );

      setCreatedOrder(newOrder);

      if (paymentMethod === 'PIX') {
        generatePixPayment(cartTotal, newOrder.senha);
      }

      setCheckoutStep('success');
      setCart([]);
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
    if (!createdOrder) return;
    setGpsLoading(true);

    const fullAddr = createdOrder.enderecoEntrega
      ? `${createdOrder.enderecoEntrega.rua}, ${createdOrder.enderecoEntrega.numero} - ${createdOrder.enderecoEntrega.bairro}${
          createdOrder.enderecoEntrega.cidade ? `, ${createdOrder.enderecoEntrega.cidade}` : ''
        }`
      : '';

    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setGpsLoading(false);
          const { latitude, longitude } = position.coords;
          const mapsUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;
          setGpsLocationUrl(mapsUrl);

          let msg = `📍 *LOCALIZAÇÃO GPS PARA ENTREGA (Pedido #${createdOrder.senha})*\n\n`;
          msg += `*Cliente:* ${createdOrder.cliente}\n`;
          msg += `*Link Google Maps:* ${mapsUrl}\n`;
          if (fullAddr) msg += `*Endereço:* ${fullAddr}\n`;

          const encoded = encodeURIComponent(msg);
          window.open(`https://wa.me/?text=${encoded}`, '_blank');
        },
        (error) => {
          setGpsLoading(false);
          console.warn('Geolocation error / permission denied:', error);
          const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddr || 'Brasil')}`;
          setGpsLocationUrl(mapsUrl);

          let msg = `📍 *LOCALIZAÇÃO DE ENTREGA (Pedido #${createdOrder.senha})*\n\n`;
          msg += `*Cliente:* ${createdOrder.cliente}\n`;
          msg += `*Link Google Maps:* ${mapsUrl}\n`;
          if (fullAddr) msg += `*Endereço:* ${fullAddr}\n`;

          const encoded = encodeURIComponent(msg);
          window.open(`https://wa.me/?text=${encoded}`, '_blank');
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    } else {
      setGpsLoading(false);
      const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddr || 'Brasil')}`;
      setGpsLocationUrl(mapsUrl);

      let msg = `📍 *LOCALIZAÇÃO DE ENTREGA (Pedido #${createdOrder.senha})*\n\n`;
      msg += `*Cliente:* ${createdOrder.cliente}\n`;
      msg += `*Link Google Maps:* ${mapsUrl}\n`;
      if (fullAddr) msg += `*Endereço:* ${fullAddr}\n`;

      const encoded = encodeURIComponent(msg);
      window.open(`https://wa.me/?text=${encoded}`, '_blank');
    }
  };

  const handleCopyPix = () => {
    if (!pixCopyPaste) return;
    navigator.clipboard.writeText(pixCopyPaste);
    setCopiedPix(true);
    setTimeout(() => setCopiedPix(false), 2500);
  };

  const handleSendWhatsAppConfirmation = () => {
    if (!createdOrder) return;
    const itemsText = createdOrder.itens
      .map((it) => `• ${it.quantidade}x ${it.nomeProduto} (R$ ${it.precoUnitario.toFixed(2)})`)
      .join('\n');

    let complementsBagText = '';
    if (createdOrder.complementosPedido && createdOrder.complementosPedido.length > 0) {
      complementsBagText = `\n*Adicionais da Sacola / Pedido:*\n` +
        createdOrder.complementosPedido
          .map((c) => `• ${c.ingredienteNome}${c.preco > 0 ? ` (+R$ ${c.preco.toFixed(2).replace('.', ',')})` : ' (Grátis)'}`)
          .join('\n') + `\n`;
    }

    let msg = `* NOVO PEDIDO DELIVERY #${createdOrder.senha}*\n\n`;
    msg += `*Cliente:* ${createdOrder.cliente}\n`;
    msg += `*Telefone:* ${createdOrder.whatsapp}\n`;
    msg += `*Tipo:* ${createdOrder.tipoPedido === 'delivery' ? 'Entrega em Casa' : 'Retirada na Loja'}\n`;

    if (createdOrder.enderecoEntrega) {
      msg += `*Endereço:* ${createdOrder.enderecoEntrega.rua}, ${createdOrder.enderecoEntrega.numero} - ${createdOrder.enderecoEntrega.bairro}`;
      if (createdOrder.enderecoEntrega.cidade) msg += `, ${createdOrder.enderecoEntrega.cidade}`;
      if (createdOrder.enderecoEntrega.cep) msg += ` (CEP: ${createdOrder.enderecoEntrega.cep})`;
      if (createdOrder.enderecoEntrega.complemento) msg += ` (${createdOrder.enderecoEntrega.complemento})`;
      msg += `\n*Taxa de Entrega:* R$ ${createdOrder.enderecoEntrega.taxaEntrega.toFixed(2)}\n`;
    }

    msg += `\n*Itens:*\n${itemsText}\n`;
    if (complementsBagText) msg += complementsBagText;
    msg += `\n*Pagamento:* ${createdOrder.formaPagamentoDetalhe || createdOrder.metodoPagamento}\n`;
    msg += `*TOTAL:* R$ ${createdOrder.total.toFixed(2).replace('.', ',')}\n\n`;
    msg += `Aguardando confirmação da loja!`;

    const encoded = encodeURIComponent(msg);
    window.open(`https://wa.me/?text=${encoded}`, '_blank');
  };

  return (
    <div className="w-full min-h-full bg-[#F8F7F5] text-stone-900 pb-28 flex flex-col">
      {/* Hero Welcome Banner */}
      <div className="relative overflow-hidden shadow-inner bg-stone-900 text-white min-h-[140px] flex items-center">
        {settings.bannerUrl ? (
          <div className="absolute inset-0 z-0">
            <img
              src={settings.bannerUrl}
              alt={settings.nomeLoja || 'Banner da Loja'}
              className="w-full h-full object-cover opacity-85 scale-100"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/20" />
          </div>
        ) : (
          <div className="absolute inset-0 z-0 bg-gradient-to-r from-amber-900 via-stone-900 to-amber-950" />
        )}

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-6 w-full flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt="Logo da Loja"
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-amber-400 shadow-xl shrink-0 bg-stone-800"
              />
            ) : (
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-amber-500 text-stone-950 flex items-center justify-center font-serif font-extrabold text-xl shadow-xl shrink-0 border-2 border-amber-400">
                {settings.nomeLoja ? settings.nomeLoja.slice(0, 2).toUpperCase() : 'HL'}
              </div>
            )}
            <div>
              <h2 className="text-xl sm:text-2xl font-serif font-bold text-amber-100 flex items-center gap-2 drop-shadow-md">
                {settings.nomeLoja || 'Faça seu pedido em casa'} <Sparkles size={20} className="text-amber-400 shrink-0" />
              </h2>
              <p className="text-stone-200 text-xs sm:text-sm mt-1 max-w-xl drop-shadow-sm font-medium">
                Escolha seus lanches, personalize do seu jeito e pague na entrega ou via PIX!
              </p>
              <button
                type="button"
                onClick={() => setIsAboutModalOpen(true)}
                className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 bg-stone-900/80 hover:bg-black/90 px-3 py-1.5 rounded-xl border border-amber-500/40 hover:border-amber-400 transition-all cursor-pointer shadow-sm backdrop-blur-xs active:scale-95"
              >
                <MapPin size={13} className="text-amber-400" />
                <span>Sobre a Loja & Endereço</span>
                <ChevronRight size={13} className="text-amber-400" />
              </button>
            </div>
          </div>

          {settings.deliveryModoRetiradaAtivo && (
            <div className="bg-stone-900/80 backdrop-blur-xs px-3.5 py-2 rounded-xl border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2 shrink-0 shadow-sm">
              <Store size={16} className="text-amber-400" />
              <span>Opção de <strong>Retirada na Loja</strong> disponível</span>
            </div>
          )}
        </div>
      </div>

      {/* Main Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 flex-1 w-full space-y-6">
        {/* Banner de Status de Turno / Loja Fechada & Agendamento */}
        {!shiftStatus.isShiftActive ? (
          <div className="bg-stone-900 text-white p-4 rounded-2xl shadow-md border border-stone-800 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-amber-500/20 text-amber-300 text-lg border border-amber-500/30">
                  🏪
                </span>
                <div>
                  <h3 className="font-bold text-sm text-white flex items-center gap-2">
                    Loja Fechada no Momento
                    {settings.deliveryAceitaAgendamento !== false && (
                      <span className="bg-amber-500/20 text-amber-300 text-[10px] px-2 py-0.5 rounded-full border border-amber-500/30 font-semibold uppercase tracking-wider">
                        📅 Aceitando Agendamentos
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-stone-300 mt-0.5 leading-relaxed">
                    {shiftStatus.message}.
                    {settings.deliveryAceitaAgendamento !== false
                      ? ' Você pode fazer seu pedido agora e escolher o horário para entrega/retirada quando a loja abrir!'
                      : ' No momento a loja não está recebendo novos pedidos.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : shiftStatus.mode === 'especial' ? (
          <div className="bg-amber-500 text-stone-950 p-3.5 sm:p-4 rounded-2xl shadow-sm border border-amber-400 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-2xl">⭐</span>
              <div>
                <strong className="font-bold text-sm text-stone-950">Turno Especial</strong>
              </div>
            </div>
            <span className="bg-white text-amber-950 px-3 py-1.5 rounded-xl font-extrabold text-xs uppercase tracking-wider shrink-0 shadow-2xs">
              CARDÁPIO ESPECIAL
            </span>
          </div>
        ) : null}

        {/* Search & Categories Bar */}
        <div className="space-y-4">
          <div className="relative">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar pelo nome do produto ou ingrediente..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-900 text-sm font-medium focus:outline-none focus:border-amber-600 shadow-2xs"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
              >
                <X size={16} />
              </button>
            )}
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            <button
              onClick={() => setSelectedCategoryId('all')}
              className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                selectedCategoryId === 'all'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
              }`}
            >
              Todos os Produtos
            </button>
            {categories
              .filter((c) => c.ativa)
              .sort((a, b) => a.display_order - b.display_order)
              .map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    selectedCategoryId === cat.id
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  {cat.nome}
                </button>
              ))}
          </div>
        </div>

        {/* Product Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProducts.map((prod) => (
            <div
              key={prod.id}
              onClick={() => handleOpenCustomization(prod)}
              className="bg-white rounded-2xl border border-stone-200/90 shadow-2xs overflow-hidden flex flex-col justify-between hover:border-amber-300 hover:shadow-md transition-all group cursor-pointer"
            >
              <div className="p-4 flex gap-3">
                {prod.imagem ? (
                  <img
                    src={prod.imagem}
                    alt={prod.nome}
                    className="w-20 h-20 rounded-xl object-cover shrink-0 border border-stone-100"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-xl bg-stone-100 flex items-center justify-center text-stone-400 shrink-0 border border-stone-100">
                    <ShoppingBag size={24} />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-1">
                    <h3 className="text-sm font-bold text-stone-900 group-hover:text-amber-800 transition-colors truncate">
                      {prod.nome}
                    </h3>
                  </div>
                  <p className="text-xs text-stone-500 line-clamp-2 mt-1 leading-relaxed">
                    {prod.descricao}
                  </p>
                  <div className="text-amber-800 font-serif font-bold text-sm mt-2">
                    R$ {prod.preco.toFixed(2).replace('.', ',')}
                  </div>
                </div>
              </div>

              <div className="px-4 pb-4 pt-0">
                <button
                  onClick={() => handleOpenCustomization(prod)}
                  className="w-full py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-2xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer uppercase tracking-wider"
                >
                  <Plus size={14} /> Adicionar
                </button>
              </div>
            </div>
          ))}

          {filteredProducts.length === 0 && (
            <div className="col-span-full py-12 text-center text-stone-500">
              <ShoppingBag size={40} className="mx-auto text-stone-300 mb-2" />
              <p className="text-sm font-semibold">Nenhum produto encontrado nesta categoria.</p>
            </div>
          )}
        </div>
      </main>

      {/* Floating Cart Button (when items in cart) */}
      {cart.length > 0 && !isCartOpen && (
        <div className="fixed bottom-4 left-0 right-0 z-30 px-4">
          <div className="max-w-xl mx-auto">
            <button
              onClick={() => {
                setIsCartOpen(true);
                setCheckoutStep('cart');
              }}
              className="w-full py-3.5 px-5 bg-stone-900 hover:bg-black text-white rounded-2xl shadow-xl flex items-center justify-between border border-amber-500/30 cursor-pointer animate-bounce-short"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-amber-500 text-stone-950 font-extrabold text-xs flex items-center justify-center shadow-2xs">
                  {cart.reduce((a, b) => a + b.quantidade, 0)}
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
            className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-stone-200 flex flex-col max-h-[90vh] cursor-default"
          >
            <div className="relative">
              {customizingProduct.imagem ? (
                <img
                  src={customizingProduct.imagem}
                  alt={customizingProduct.nome}
                  className="w-full h-44 object-cover"
                />
              ) : (
                <div className="w-full h-32 bg-stone-100 flex items-center justify-center text-stone-400">
                  <ShoppingBag size={48} />
                </div>
              )}
              <button
                onClick={() => setCustomizingProduct(null)}
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-stone-900/80 text-white flex items-center justify-center hover:bg-black cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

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
                      : customizingProduct.preco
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
                        R$ {customizingProduct.preco.toFixed(2).replace('.', ',')}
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
                            R$ {customizingProduct.preco.toFixed(2).replace('.', ',')}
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
                                    R$ {p.preco.toFixed(2).replace('.', ',')}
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
                                ? `Média entre R$ ${customizingProduct.preco.toFixed(2).replace('.', ',')} e R$ ${secondHalfProduct.preco.toFixed(2).replace('.', ',')} = R$ ${calculatedMeiaMeiaUnitPrice.toFixed(2).replace('.', ',')}`
                                : `Maior valor entre R$ ${customizingProduct.preco.toFixed(2).replace('.', ',')} e R$ ${secondHalfProduct.preco.toFixed(2).replace('.', ',')} = R$ ${calculatedMeiaMeiaUnitPrice.toFixed(2).replace('.', ',')}`}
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
                    const group = complementGroups.find((g) => g.id === gId && g.ativo);
                    if (!group) return null;
                    const groupIngs = ingredients.filter((i) => i.grupoId === group.id && i.ativo);
                    if (groupIngs.length === 0) return null;

                    const isMissing = missingGroupIds.includes(group.id);
                    const minReq = group.minimo && group.minimo > 0 ? group.minimo : 1;
                    const isRequired = group.obrigatorio || group.minimo > 0;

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

                        <div className="space-y-1.5">
                          {groupIngs.map((ing) => {
                            const isSelected = selectedComplements.some(
                              (c) => c.grupoId === group.id && c.ingredienteId === ing.id
                            );

                            return (
                              <button
                                key={ing.id}
                                type="button"
                                onClick={() =>
                                  handleSelectComplement(group.id, group.nome, ing, group.maximo)
                                }
                                className={`w-full p-2.5 rounded-xl text-xs font-medium border flex items-center justify-between transition-all cursor-pointer ${
                                  isSelected
                                    ? 'bg-amber-500 text-stone-950 font-bold border-amber-600 shadow-xs'
                                    : isMissing
                                    ? 'bg-white border-red-300 text-stone-800 hover:border-red-500 hover:bg-red-50/60'
                                    : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                                }`}
                              >
                                <span>{ing.nome}</span>
                                <span className={isSelected ? 'text-stone-950 font-bold' : 'text-amber-800 font-serif'}>
                                  {ing.precoAdicional > 0
                                    ? `+ R$ ${ing.precoAdicional.toFixed(2).replace('.', ',')}`
                                    : 'Grátis'}
                                </span>
                              </button>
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
          onClick={() => setIsCartOpen(false)}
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
                  {checkoutStep === 'success' && 'Pedido Concluído!'}
                </h3>
              </div>
              <button
                onClick={() => setIsCartOpen(false)}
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
              {/* Step 1: Cart Items */}
              {checkoutStep === 'cart' && (
                <div className="space-y-4">
                  <div className="divide-y divide-stone-100">
                    {cart.map((item, idx) => {
                      const complementSum = item.complementosSelecionados.reduce(
                        (sum, c) => sum + c.preco,
                        0
                      );
                      const unitTotal = item.precoUnitario + complementSum;

                      return (
                        <div key={item.id} className="py-3 flex items-start justify-between gap-3">
                          <div className="flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h4 className="text-xs font-bold text-stone-900">
                                {item.quantidade}x {item.nomeProduto}
                              </h4>
                              {item.isMeiaMeia && (
                                <span className="text-[10px] font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full border border-amber-200">
                                  🍕 2 Sabores
                                </span>
                              )}
                            </div>

                            {item.isMeiaMeia && item.meia1 && item.meia2 && (
                              <div className="text-[11px] text-stone-600 bg-amber-50/70 p-2 rounded-lg border border-amber-200/80 my-1 space-y-0.5">
                                <div>• <strong>½ {item.meia1.nome}</strong> (R$ {item.meia1.precoOriginal.toFixed(2).replace('.', ',')})</div>
                                {item.meia1.ingredientesRemovidos && item.meia1.ingredientesRemovidos.length > 0 && (
                                  <div className="text-rose-600 text-[10px] pl-2">Sem: {item.meia1.ingredientesRemovidos.join(', ')}</div>
                                )}
                                <div>• <strong>½ {item.meia2.nome}</strong> (R$ {item.meia2.precoOriginal.toFixed(2).replace('.', ',')})</div>
                                {item.meia2.ingredientesRemovidos && item.meia2.ingredientesRemovidos.length > 0 && (
                                  <div className="text-rose-600 text-[10px] pl-2">Sem: {item.meia2.ingredientesRemovidos.join(', ')}</div>
                                )}
                                <div className="text-[10px] text-stone-500 italic pt-0.5 border-t border-amber-200/60">
                                  Regra: {item.tipoCalculoMeia === 'media' ? 'Valor Médio' : 'Maior Valor'}
                                </div>
                              </div>
                            )}

                            {!item.isMeiaMeia && item.ingredientesRemovidos.length > 0 && (
                              <p className="text-[11px] text-rose-600 mt-0.5">
                                Sem: {item.ingredientesRemovidos.join(', ')}
                              </p>
                            )}

                            {item.complementosSelecionados.length > 0 && (
                              <p className="text-[11px] text-stone-500 mt-0.5">
                                + {item.complementosSelecionados.map((c) => c.ingredienteNome).join(', ')}
                              </p>
                            )}

                            {item.observacao && (
                              <p className="text-[11px] text-amber-800 italic mt-0.5">
                                "{item.observacao}"
                              </p>
                            )}

                            <div className="text-xs font-serif font-bold text-amber-800 mt-1">
                              R$ {(unitTotal * item.quantidade).toFixed(2).replace('.', ',')}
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

                                <span className="text-[10px] font-bold text-stone-400 shrink-0">
                                  {grp.maximo === 1 ? 'Escolha 1' : `Até ${grp.maximo}`}
                                </span>
                              </div>

                              <div className="grid grid-cols-1 gap-1.5 pt-1">
                                {groupItems.map((ing) => {
                                  const isSelected = selectedInGrp.some((c) => c.ingredienteId === ing.id);
                                  return (
                                    <button
                                      key={ing.id}
                                      type="button"
                                      onClick={() => handleToggleCartComplement(grp, ing)}
                                      className={`w-full p-2 rounded-lg border text-left flex items-center justify-between text-xs transition-all cursor-pointer ${
                                        isSelected
                                          ? 'bg-amber-50/80 border-amber-400 text-amber-950 font-bold shadow-2xs'
                                          : 'bg-stone-50/60 border-stone-200 text-stone-700 hover:bg-stone-100/80 font-medium'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <div
                                          className={`w-4 h-4 rounded-${grp.maximo === 1 ? 'full' : 'md'} border flex items-center justify-center text-[10px] shrink-0 ${
                                            isSelected
                                              ? 'bg-amber-600 border-amber-600 text-white'
                                              : 'bg-white border-stone-300'
                                          }`}
                                        >
                                          {isSelected && <Check size={10} strokeWidth={3} />}
                                        </div>
                                        <span className="truncate">{ing.nome}</span>
                                      </div>

                                      <span
                                        className={`text-[11px] shrink-0 font-bold ${
                                          ing.precoAdicional > 0 ? 'text-amber-800' : 'text-stone-500 font-normal'
                                        }`}
                                      >
                                        {ing.precoAdicional > 0
                                          ? `+ R$ ${ing.precoAdicional.toFixed(2).replace('.', ',')}`
                                          : 'Grátis'}
                                      </span>
                                    </button>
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

                    {orderType === 'delivery' && (
                      <div className="pt-1">
                        <label className="block text-xs font-bold text-stone-900 uppercase tracking-wider mb-1 flex items-center justify-between flex-wrap gap-1">
                          <span className="flex items-center gap-1.5 text-amber-950">
                            <MapPin size={14} className="text-[#D94B2B]" />
                            Endereço Completo (Digitação Direta / Busca no Mapa)
                          </span>
                          {invalidAddress ? (
                            <span className="text-[10px] font-black text-red-600 bg-red-100 px-2 py-0.5 rounded border border-red-300 flex items-center gap-1 animate-pulse">
                              <AlertCircle size={11} /> Endereço Obrigatório
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-200">
                              Praticidade Total
                            </span>
                          )}
                        </label>
                        <input
                          id="input-full-address"
                          type="text"
                          value={fullAddress}
                          onChange={(e) => {
                            setFullAddress(e.target.value);
                            if (e.target.value.trim()) {
                              setInvalidAddress(false);
                            }
                          }}
                          placeholder="Digite seu endereço inteiro (ex: Av. Ana Costa, 123, Gonzaga, Santos - SP)"
                          className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold text-stone-900 focus:outline-none shadow-2xs transition-all ${
                            invalidAddress
                              ? 'border-2 border-red-600 bg-red-50/50 ring-4 ring-red-400/30 text-red-950'
                              : 'border-2 border-amber-400 bg-amber-50/40 focus:ring-2 focus:ring-amber-500 focus:bg-white'
                          }`}
                        />
                        {invalidAddress ? (
                          <p className="text-[11px] font-extrabold text-red-600 mt-1 flex items-center gap-1 leading-tight">
                            <AlertCircle size={13} className="shrink-0" />
                            <span>Informe seu endereço completo acima ou preencha o Endereço Detalhado abaixo.</span>
                          </p>
                        ) : (
                          <p className="text-[10px] text-stone-500 mt-1 leading-tight">
                            💡 <strong>Facilidade:</strong> Se digitar seu endereço completo aqui, os campos detalhados de Rua, Número e Bairro abaixo <u>não serão mais obrigatórios</u>!
                          </p>
                        )}

                        {/* Complemento Obrigatório com Checkbox Sem Complemento */}
                        <div className="mt-3 pt-3 border-t border-stone-200/80">
                          <label className="block text-xs font-bold text-stone-900 uppercase tracking-wider mb-1.5 flex items-center justify-between flex-wrap gap-1">
                            <span className="flex items-center gap-1.5 text-stone-900">
                              <Home size={14} className="text-amber-600" />
                              <span>Complemento</span>
                              <span className="text-red-600 font-extrabold">*</span>
                              <span className="text-[10px] text-stone-500 font-normal lowercase">(apto, casa 2, bloco, fundos, etc.)</span>
                            </span>
                            {noComplemento ? (
                              <span className="text-[10px] font-bold text-stone-700 bg-stone-200/80 px-2 py-0.5 rounded border border-stone-300">
                                Marcado: Sem Complemento
                              </span>
                            ) : invalidComplemento && !addressComplemento.trim() ? (
                              <span className="text-[10px] font-black text-red-600 bg-red-100 px-2 py-0.5 rounded border border-red-300 flex items-center gap-1 animate-pulse">
                                <AlertCircle size={11} /> Complemento Obrigatório
                              </span>
                            ) : null}
                          </label>

                          <div className="flex items-center gap-2">
                            <div className="relative flex-1">
                              <input
                                id="input-address-complemento-main"
                                type="text"
                                value={addressComplemento}
                                disabled={noComplemento}
                                onChange={(e) => {
                                  setAddressComplemento(e.target.value);
                                  if (e.target.value.trim()) {
                                    setInvalidComplemento(false);
                                    setNoComplemento(false);
                                  }
                                }}
                                placeholder={noComplemento ? 'Sem complemento informado' : 'Ex: Apto 42, Bloco B, Casa 2, Fundos...'}
                                className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold focus:outline-none shadow-2xs transition-all ${
                                  noComplemento
                                    ? 'bg-stone-100/90 text-stone-400 border border-stone-200 cursor-not-allowed italic'
                                    : invalidComplemento && !addressComplemento.trim()
                                    ? 'border-2 border-red-600 bg-red-50/50 ring-4 ring-red-400/30 text-red-950 font-bold'
                                    : 'border border-stone-300 bg-white text-stone-900 focus:ring-2 focus:ring-amber-500 focus:border-amber-500'
                                }`}
                              />
                            </div>

                            <label
                              htmlFor="checkbox-sem-complemento"
                              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-all select-none cursor-pointer shrink-0 shadow-2xs ${
                                noComplemento
                                  ? 'bg-amber-100 border-amber-400 text-amber-950 ring-1 ring-amber-400 font-extrabold'
                                  : 'bg-stone-50 hover:bg-stone-100 border-stone-300 text-stone-700'
                              }`}
                            >
                              <input
                                type="checkbox"
                                id="checkbox-sem-complemento"
                                checked={noComplemento}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setNoComplemento(checked);
                                  if (checked) {
                                    setAddressComplemento('');
                                    setInvalidComplemento(false);
                                  }
                                }}
                                className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 cursor-pointer accent-amber-600"
                              />
                              <span>Sem Complemento</span>
                            </label>
                          </div>

                          {invalidComplemento && !noComplemento && !addressComplemento.trim() ? (
                            <p className="text-[11px] font-extrabold text-red-600 mt-1.5 flex items-center gap-1 leading-tight">
                              <AlertCircle size={13} className="shrink-0" />
                              <span>Por favor, informe o complemento (ex: Apto, Casa 2, Fundos) ou marque a opção "Sem Complemento".</span>
                            </p>
                          ) : (
                            <p className="text-[10px] text-stone-500 mt-1 leading-tight">
                              ℹ️ Caso resida em casa térrea sem complemento, marque a caixinha <strong>"Sem Complemento"</strong>.
                            </p>
                          )}
                        </div>
                      </div>
                    )}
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
                                  if (previousOrderForWhatsapp.enderecoEntrega.complemento && previousOrderForWhatsapp.enderecoEntrega.complemento.trim() && previousOrderForWhatsapp.enderecoEntrega.complemento.toLowerCase() !== 'sem complemento') {
                                    setAddressComplemento(previousOrderForWhatsapp.enderecoEntrega.complemento);
                                    setNoComplemento(false);
                                  } else {
                                    setAddressComplemento('');
                                    setNoComplemento(true);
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
                          invalidAddress && !fullAddress.trim()
                            ? 'bg-red-50/80 border-red-400 text-red-950 ring-2 ring-red-400/30'
                            : 'bg-stone-100 hover:bg-stone-200/80 border-stone-200 text-stone-800'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <MapPin size={14} className={invalidAddress && !fullAddress.trim() ? 'text-red-600' : 'text-amber-600'} />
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
                                Cidade {fullAddress.trim() ? '(Opcional)' : '*'}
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
                                className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium focus:ring-1 focus:ring-amber-500 focus:outline-none"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <div className="col-span-2">
                              <label className="block text-[10px] font-bold text-stone-600 uppercase mb-0.5">
                                Rua / Avenida {fullAddress.trim() ? '(Opcional)' : '*'}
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
                                  invalidAddress && !addressRua.trim() && !fullAddress.trim()
                                    ? 'border-2 border-red-500 bg-red-50/40 text-red-950 ring-2 ring-red-400/30'
                                    : 'border border-stone-300'
                                }`}
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-stone-600 uppercase mb-0.5">
                                Número {fullAddress.trim() ? '(Opcional)' : '*'}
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
                                  invalidAddress && !addressNumero.trim() && !fullAddress.trim()
                                    ? 'border-2 border-red-500 bg-red-50/40 text-red-950 ring-2 ring-red-400/30'
                                    : 'border border-stone-300'
                                }`}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-stone-600 uppercase mb-0.5">
                                Bairro {fullAddress.trim() ? '(Opcional)' : '*'}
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
                                  invalidAddress && !addressBairro.trim() && !fullAddress.trim()
                                    ? 'border-2 border-red-500 bg-red-50/40 text-red-950 ring-2 ring-red-400/30'
                                    : 'border border-stone-300'
                                }`}
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-stone-600 uppercase mb-0.5 flex items-center justify-between">
                                <span>Complemento {noComplemento ? '(Sem comp.)' : '*'}</span>
                              </label>
                              <input
                                id="input-address-complemento"
                                type="text"
                                disabled={noComplemento}
                                value={addressComplemento}
                                onChange={(e) => {
                                  setAddressComplemento(e.target.value);
                                  if (e.target.value.trim()) {
                                    setInvalidComplemento(false);
                                    setNoComplemento(false);
                                  }
                                }}
                                placeholder={noComplemento ? 'Sem complemento' : 'Apt 4B / Bloco 2 / Casa 2'}
                                className={`w-full px-3 py-1.5 rounded-lg text-xs font-medium ${
                                  noComplemento
                                    ? 'bg-stone-100 text-stone-400 border border-stone-200 cursor-not-allowed italic'
                                    : 'border border-stone-300'
                                }`}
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
                                <span>Calculando Rota & Distância Real...</span>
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
                                  <div className="grid grid-cols-2 gap-2 text-[11px] font-semibold text-red-900 bg-white/80 p-2 rounded-xl border border-red-200">
                                    <div>
                                      <span className="block text-[9px] text-stone-500 uppercase font-normal">Sua Distância</span>
                                      <span className="font-extrabold text-red-700 text-xs">{radiusInfo.distanceKm} km</span>
                                    </div>
                                    <div>
                                      <span className="block text-[9px] text-stone-500 uppercase font-normal">Raio Máximo Atendido</span>
                                      <span className="font-extrabold text-stone-800 text-xs">{radiusInfo.maxTierKm} km</span>
                                    </div>
                                  </div>
                                  <p className="text-[11px] text-stone-700 font-medium pt-0.5">
                                    💡 Dica: Você pode escolher a opção <strong>"Retirar na Loja"</strong> para fazer o pedido sem custo.
                                  </p>
                                </div>
                              ) : (
                                <div className="p-3.5 bg-gradient-to-r from-emerald-50 via-amber-50/50 to-emerald-50 border-2 border-emerald-400 rounded-2xl space-y-2.5 shadow-2xs">
                                  <div className="flex items-center justify-between border-b border-emerald-200/80 pb-2">
                                    <span className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-950 uppercase tracking-wider">
                                      <Truck size={16} className="text-emerald-700" />
                                      Taxa de Entrega
                                    </span>
                                    <span className="text-xs font-black text-white bg-emerald-700 px-3 py-1 rounded-xl shadow-2xs uppercase tracking-wider">
                                      R$ {radiusInfo.fee.toFixed(2).replace('.', ',')}
                                    </span>
                                  </div>

                                  <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
                                    <div className="p-2 bg-white/90 rounded-xl border border-emerald-200 shadow-2xs">
                                      <span className="block text-[9px] font-bold text-stone-500 uppercase">Distância</span>
                                      <span className="font-extrabold text-emerald-950 text-xs">{radiusInfo.distanceKm} km</span>
                                    </div>
                                    <div className="p-2 bg-white/90 rounded-xl border border-emerald-200 shadow-2xs">
                                      <span className="block text-[9px] font-bold text-stone-500 uppercase">Tempo Estimado</span>
                                      <span className="font-extrabold text-stone-900 text-xs">{radiusInfo.tempoMin} min</span>
                                    </div>
                                    <div className="p-2 bg-white/90 rounded-xl border border-emerald-200 shadow-2xs">
                                      <span className="block text-[9px] font-bold text-stone-500 uppercase">Taxa de Frete</span>
                                      <span className="font-extrabold text-emerald-900 text-xs">
                                        R$ {radiusInfo.fee.toFixed(2).replace('.', ',')}
                                      </span>
                                    </div>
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
                                      <Map size={13} className="text-amber-700" />
                                      <span>{isMiniMapOpen ? 'Ocultar Mapa' : 'Descolapsar Mapa'}</span>
                                      {isMiniMapOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                    </span>
                                  </button>

                                  {isMiniMapOpen && (
                                    <div className="p-2.5 bg-white rounded-2xl border-2 border-amber-300 space-y-2 shadow-sm animate-fade-in">
                                      <div className="flex justify-between items-center px-1">
                                        <span className="text-[11px] font-extrabold text-stone-800 flex items-center gap-1">
                                          📍 Confirmação Visual do Local
                                        </span>
                                        <span className="text-[10px] text-stone-500 font-medium truncate max-w-[180px]">
                                          {formattedAddressForMap}
                                        </span>
                                      </div>
                                      <div className="relative w-full h-48 rounded-xl overflow-hidden border border-stone-200 bg-stone-100 shadow-inner">
                                        <iframe
                                          title="Mini Mapa de Entrega"
                                          width="100%"
                                          height="100%"
                                          frameBorder="0"
                                          scrolling="no"
                                          marginHeight={0}
                                          marginWidth={0}
                                          src={`https://maps.google.com/maps?q=${encodeURIComponent(formattedAddressForMap)}&t=&z=15&ie=UTF8&iwloc=&output=embed`}
                                          className="w-full h-full border-0"
                                        />
                                      </div>
                                      <p className="text-[10px] text-stone-500 text-center font-medium">
                                        💡 Verifique se a marcação no mapa está no local correto da sua entrega.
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
                              <span>Distância: <strong>{radiusInfo.distanceKm} km</strong> (~{radiusInfo.tempoMin} min)</span>
                              <span>Taxa de Entrega: <strong>R$ {radiusInfo.fee.toFixed(2).replace('.', ',')}</strong></span>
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
                    <div className="bg-white p-3 rounded-xl border border-amber-100 text-xs shadow-2xs flex justify-between items-center">
                      <span className="text-stone-600 font-bold uppercase text-[11px]">Forma de Pagamento:</span>
                      <span className="font-bold text-emerald-900 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 text-xs">
                        {paymentMethod === 'PIX' && 'PIX Online'}
                        {paymentMethod === 'Dinheiro' && (trocoPara ? `Dinheiro (Troco para R$ ${trocoPara})` : 'Dinheiro na Entrega')}
                        {paymentMethod === 'Credito' && 'Cartão de Crédito'}
                        {paymentMethod === 'Debito' && 'Cartão de Débito'}
                      </span>
                    </div>

                    {/* Item List Summary */}
                    <div className="bg-white p-3 rounded-xl border border-amber-100 text-xs space-y-2 shadow-2xs">
                      <span className="text-stone-500 font-bold text-[11px] uppercase tracking-wider block border-b border-stone-100 pb-1">
                        Itens do Pedido ({cart.reduce((s, i) => s + i.quantidade, 0)})
                      </span>
                      <div className="space-y-2 max-h-40 overflow-y-auto pr-1 divide-y divide-stone-100">
                        {cart.map((item, idx) => {
                          const compSum = item.complementosSelecionados.reduce((s, c) => s + c.preco, 0);
                          const itemTotal = (item.precoUnitario + compSum) * item.quantidade;
                          return (
                            <div key={idx} className="pt-1.5 first:pt-0 flex justify-between items-start text-xs gap-2">
                              <div className="space-y-0.5">
                                <span className="font-bold text-stone-900">
                                  {item.quantidade}x {item.nomeProduto}
                                </span>
                                {item.complementosSelecionados.length > 0 && (
                                  <p className="text-[10px] text-stone-500">
                                    + {item.complementosSelecionados.map((c) => c.ingredienteNome).join(', ')}
                                  </p>
                                )}
                                {item.ingredientesRemovidos.length > 0 && (
                                  <p className="text-[10px] text-red-600 font-medium">
                                    Sem: {item.ingredientesRemovidos.join(', ')}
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
                            {cartComplements.map((comp, cIdx) => (
                              <div key={cIdx} className="flex justify-between text-stone-700 text-[11px]">
                                <span>• {comp.ingredienteNome}</span>
                                <span className="font-semibold text-stone-900">
                                  {comp.preco > 0 ? `+ R$ ${comp.preco.toFixed(2).replace('.', ',')}` : 'Grátis'}
                                </span>
                              </div>
                            ))}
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
                          <span>+ R$ {cartComplementsTotal.toFixed(2).replace('.', ',')}</span>
                        </div>
                      )}
                      {orderType === 'delivery' && (
                        <div className="flex justify-between text-stone-300">
                          <span>Taxa de Entrega:</span>
                          <span>{isFeeCalculated ? `R$ ${deliveryFee.toFixed(2).replace('.', ',')}` : 'A calcular'}</span>
                        </div>
                      )}
                      <div className="flex justify-between pt-1.5 border-t border-stone-800 text-sm font-extrabold text-amber-400">
                        <span>Total a Pagar:</span>
                        <span>R$ {(isFeeCalculated || orderType === 'retirada' ? cartTotal : cartSubtotal).toFixed(2).replace('.', ',')}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 5: Success / Confirmation */}
              {checkoutStep === 'success' && createdOrder && (
                <div className="text-center py-4 space-y-5">
                  <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto shadow-inner">
                    <CheckCircle2 size={36} />
                  </div>

                  <div>
                    <span className="text-xs font-bold uppercase tracking-widest text-stone-500">
                      Número do Pedido
                    </span>
                    <h2 className="text-4xl font-serif font-extrabold text-amber-900 mt-1">
                      {createdOrder.senha}
                    </h2>
                    <p className="text-xs text-stone-600 mt-1">
                      Pedido recebido e enviado para a cozinha da loja!
                    </p>
                  </div>

                  {/* PIX QR Code if PIX payment */}
                  {paymentMethod === 'PIX' && (
                    <div className="bg-amber-50/80 p-4 rounded-2xl border border-amber-200 space-y-3">
                      <h4 className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center justify-center gap-1.5">
                        <QrCode size={16} /> Pagamento via PIX
                      </h4>

                      {pixLoading ? (
                        <div className="py-6 flex flex-col items-center justify-center text-amber-800 text-xs">
                          <Loader2 size={24} className="animate-spin mb-2" />
                          <span>Gerando código PIX...</span>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {pixQrCodeBase64 ? (
                            <img
                              src={`data:image/png;base64,${pixQrCodeBase64}`}
                              alt="PIX QR Code"
                              className="w-40 h-40 mx-auto rounded-xl border border-stone-200 shadow-2xs"
                            />
                          ) : (
                            <div className="w-36 h-36 mx-auto bg-white rounded-xl border border-stone-200 flex items-center justify-center text-stone-400 p-2">
                              <QrCode size={80} className="text-stone-800" />
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={handleCopyPix}
                            className="w-full py-2.5 bg-stone-900 hover:bg-black text-white font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                          >
                            {copiedPix ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                            {copiedPix ? 'Copiado para a área de transferência!' : 'Copiar Código PIX Copia e Cola'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Order Overview Card */}
                  <div className="bg-stone-50 p-4 rounded-2xl border border-stone-200 text-left text-xs space-y-2">
                    <div className="flex justify-between border-b border-stone-200/80 pb-2">
                      <span className="text-stone-500 font-medium">Cliente:</span>
                      <span className="font-bold text-stone-900">{createdOrder.cliente}</span>
                    </div>

                    <div className="flex justify-between border-b border-stone-200/80 pb-2">
                      <span className="text-stone-500 font-medium">Tipo:</span>
                      <span className="font-bold text-amber-800">
                        {createdOrder.tipoPedido === 'delivery' ? 'Entrega em Casa' : 'Retirada na Loja'}
                      </span>
                    </div>

                    {createdOrder.isAgendado && (
                      <div className="flex justify-between border-b border-stone-200/80 pb-2 bg-amber-100/60 p-2 rounded-xl border border-amber-200">
                        <span className="text-amber-950 font-bold flex items-center gap-1">
                          <Clock size={13} className="text-amber-700" /> Pedido Agendado:
                        </span>
                        <span className="font-bold text-amber-900 font-mono">
                          {createdOrder.agendadoPara || 'Horário de Abertura'}
                        </span>
                      </div>
                    )}

                    {createdOrder.enderecoEntrega && (
                      <div className="border-b border-stone-200/80 pb-2 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-stone-500 font-medium">Endereço de Entrega:</span>
                        </div>
                        <span className="font-semibold text-stone-900 block">
                          {createdOrder.enderecoEntrega.rua}, {createdOrder.enderecoEntrega.numero} - {createdOrder.enderecoEntrega.bairro}
                          {createdOrder.enderecoEntrega.cidade && `, ${createdOrder.enderecoEntrega.cidade}`}
                          {createdOrder.enderecoEntrega.cep && ` (CEP: ${createdOrder.enderecoEntrega.cep})`}
                          {createdOrder.enderecoEntrega.complemento && ` (${createdOrder.enderecoEntrega.complemento})`}
                        </span>
                      </div>
                    )}

                    <div className="flex justify-between pt-1 font-bold text-stone-900 text-sm">
                      <span>Total do Pedido:</span>
                      <span className="font-serif text-amber-800">
                        R$ {createdOrder.total.toFixed(2).replace('.', ',')}
                      </span>
                    </div>
                  </div>

                  {/* WhatsApp Action Button */}
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleSendWhatsAppConfirmation}
                      className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 uppercase tracking-wider cursor-pointer"
                    >
                      <MessageSquare size={16} /> Enviar Confirmação via WhatsApp
                    </button>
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
              )}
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
                      setCartComplementsError(null);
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
                        const hasFull = fullAddress.trim().length > 0;
                        const hasDetailed = addressRua.trim().length > 0 && addressNumero.trim().length > 0 && addressBairro.trim().length > 0;

                        // Auto-use previous address if available and fields are empty
                        if (
                          previousOrderForWhatsapp &&
                          !hasFull &&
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
                        } else if (!hasFull && !hasDetailed) {
                          setInvalidAddress(true);
                          setCheckoutError('Por favor, informe seu endereço de entrega (no campo "Endereço Completo" ou em Endereço Detalhado).');
                          
                          if (!isDetailedAddressOpen && !hasFull) {
                            setIsDetailedAddressOpen(true);
                          }

                          setTimeout(() => {
                            const el = document.getElementById('input-full-address') || document.getElementById('input-address-rua');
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
                            const el = document.getElementById('input-full-address');
                            if (el) {
                              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              el.focus();
                            }
                          }, 50);
                          return;
                        }
                        // 5. Validate Complemento (mandatory unless "Sem Complemento" is checked)
                        if (!noComplemento && !addressComplemento.trim()) {
                          setInvalidComplemento(true);
                          setCheckoutError('Por favor, informe o complemento (ex: Apto, Casa 2, Fundos) ou marque a opção "Sem Complemento".');
                          setTimeout(() => {
                            const el = document.getElementById('input-address-complemento-main') || document.getElementById('input-address-complemento');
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
                    onClick={handleFinalizeOrder}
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
