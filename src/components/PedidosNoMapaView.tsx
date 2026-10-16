import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { Order, DeliveryDriver } from '../types';
import { formatOrderNumber, getOrderCodigoLocalizador, getOrderTimestamp } from '../utils/orderUtils';
import { getGoogleMapsUrl, getWazeUrl } from '../utils/addressUtils';
import {
  MapPin,
  Store as StoreIcon,
  Bike,
  Search,
  Crosshair,
  Navigation,
  Layers,
  X,
  Package,
} from 'lucide-react';
import L from 'leaflet';

interface OrderWithCoords {
  order: Order;
  lat: number;
  lng: number;
  isApproximate?: boolean;
}

interface DriverWithCoords {
  driver: DeliveryDriver;
  lat: number;
  lng: number;
  isLive?: boolean;
  activeOrdersCount: number;
  orders: Order[];
}

export const PedidosNoMapaView: React.FC = () => {
  const {
    settings,
    orders,
    assignOrderDriver,
    updateOrderStatus,
    markOutForDelivery,
    confirmOrderDelivery,
  } = useStore();

  const drivers = settings.deliveryDrivers || [];

  // Default store coordinates (Mongaguá, SP fallback matching applet and user reference image)
  const storeLat =
    typeof settings.lojaLat === 'number' && !isNaN(settings.lojaLat) ? settings.lojaLat : -24.093557;
  const storeLon =
    typeof settings.lojaLon === 'number' && !isNaN(settings.lojaLon) ? settings.lojaLon : -46.620615;
  const storeNome = settings.nomeLoja || 'Minha Loja';
  const storeEndereco = settings.enderecoLoja || 'Centro';

  // Filters state
  const [statusFilter, setStatusFilter] = useState<'all_active' | 'aceito' | 'pronto' | 'saiu' | 'entregue' | 'all'>('all_active');
  const [driverFilter, setDriverFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showRoutes, setShowRoutes] = useState(true);
  const [showSidePanel, setShowSidePanel] = useState(true);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  // Geocoded cache for order addresses: key = "rua-numero-bairro-cidade", value = { lat, lng }
  const [coordsCache, setCoordsCache] = useState<Record<string, { lat: number; lng: number }>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const saved = localStorage.getItem('fastorder_order_coords_cache');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const saveCoordsCache = (addressKey: string, lat: number, lng: number) => {
    setCoordsCache((prev) => {
      const next = { ...prev, [addressKey]: { lat, lng } };
      try {
        localStorage.setItem('fastorder_order_coords_cache', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // 72h Delivery Orders Base Pool
  const MS_72H = 72 * 60 * 60 * 1000;
  const deliveryOrders = useMemo(() => {
    const now = Date.now();
    return orders.filter((o) => {
      if (o.tipoPedido !== 'delivery') return false;
      if (o.status === 'Cancelado') return false;
      const orderTs = getOrderTimestamp(o);
      return now - orderTs <= MS_72H;
    });
  }, [orders]);

  // Derive deterministic pseudo-coords around the store based on address text hash
  const getDeterministicCoordsAroundStore = (orderId: string, addressText: string): { lat: number; lng: number } => {
    let hash = 0;
    const str = `${orderId}-${addressText}`;
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0;
    }
    const angle = ((Math.abs(hash) % 360) * Math.PI) / 180;
    // Radius between 0.005 and 0.025 degrees (~500m to 2.5km)
    const distDeg = 0.005 + ((Math.abs(hash >> 3) % 200) / 10000);
    return {
      lat: storeLat + distDeg * Math.sin(angle),
      lng: storeLon + distDeg * Math.cos(angle) * 1.1,
    };
  };

  // Async geocode unresolved orders in background
  useEffect(() => {
    const unresolved = deliveryOrders.filter((o) => {
      if (o.status === 'Entregue' || o.status === 'Cancelado') return false;
      const directLat = o.enderecoEntrega?.latitude;
      const directLng = o.enderecoEntrega?.longitude;
      if (typeof directLat === 'number' && typeof directLng === 'number' && !isNaN(directLat) && !isNaN(directLng)) {
        return false;
      }
      const addrKey = [
        o.enderecoEntrega?.rua,
        o.enderecoEntrega?.numero,
        o.enderecoEntrega?.bairro,
        o.enderecoEntrega?.cidade || 'Mongaguá',
      ]
        .filter(Boolean)
        .join(', ');
      return !coordsCache[addrKey];
    });

    if (unresolved.length === 0) return;

    let isMounted = true;
    const geocodeBatch = async () => {
      for (const order of unresolved.slice(0, 5)) {
        if (!isMounted) break;
        const addr = order.enderecoEntrega;
        if (!addr || !addr.rua) continue;
        const addressStr = `${addr.rua}, ${addr.numero || 's/n'} - ${addr.bairro || ''}, ${addr.cidade || 'Mongaguá'} - SP`;
        const addrKey = [addr.rua, addr.numero, addr.bairro, addr.cidade || 'Mongaguá'].filter(Boolean).join(', ');

        try {
          const res = await fetch('/api/geocode', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              address: addressStr,
              details: {
                street: addr.rua,
                number: addr.numero,
                neighborhood: addr.bairro,
                city: addr.cidade || 'Mongaguá',
                state: 'SP',
                cep: addr.cep,
              },
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data && typeof data.lat === 'number' && typeof data.lon === 'number') {
              if (isMounted) {
                saveCoordsCache(addrKey, data.lat, data.lon);
              }
            }
          }
        } catch {
          // Ignore network or rate limit errors
        }
      }
    };

    geocodeBatch();

    return () => {
      isMounted = false;
    };
  }, [deliveryOrders, coordsCache]);

  // Compute resolved coordinates for delivery orders
  const ordersWithCoords: OrderWithCoords[] = useMemo(() => {
    return deliveryOrders.map((order) => {
      const addr = order.enderecoEntrega;
      const addrKey = addr
        ? [addr.rua, addr.numero, addr.bairro, addr.cidade || 'Mongaguá'].filter(Boolean).join(', ')
        : '';

      const lat = addr?.latitude;
      const lng = addr?.longitude;

      if (typeof lat === 'number' && typeof lng === 'number' && !isNaN(lat) && !isNaN(lng) && Math.abs(lat) > 0.1) {
        // Direct coordinates
        return { order, lat, lng, isApproximate: false };
      }

      if (addrKey && coordsCache[addrKey]) {
        return { order, lat: coordsCache[addrKey].lat, lng: coordsCache[addrKey].lng, isApproximate: false };
      }

      // Deterministic approximate coordinate fallback
      const approx = getDeterministicCoordsAroundStore(order.id, addrKey || order.cliente || 'Pedido');
      return { order, lat: approx.lat, lng: approx.lng, isApproximate: true };
    });
  }, [deliveryOrders, coordsCache, storeLat, storeLon]);

  // Filter orders according to user filters
  const filteredOrdersWithCoords = useMemo(() => {
    return ordersWithCoords.filter(({ order }) => {
      const isOut = order.saiuParaEntrega || order.status === 'Saiu para Entrega';
      const isReady = !isOut && (order.prontoCozinha || order.status === 'Pronto');
      const isDelivered = order.status === 'Entregue';

      // Status filter
      if (statusFilter === 'all_active') {
        if (isDelivered || order.status === 'Cancelado') return false;
      } else if (statusFilter === 'aceito') {
        if (isDelivered || order.status === 'Cancelado' || isReady || isOut) return false;
      } else if (statusFilter === 'pronto') {
        if (isDelivered || order.status === 'Cancelado' || isOut || !isReady) return false;
      } else if (statusFilter === 'saiu') {
        if (isDelivered || order.status === 'Cancelado' || !isOut) return false;
      } else if (statusFilter === 'entregue') {
        if (!isDelivered) return false;
      }

      // Driver filter
      if (driverFilter !== 'all') {
        if (driverFilter === 'unassigned') {
          if (order.deliveryDriverId) return false;
        } else if (order.deliveryDriverId !== driverFilter) {
          return false;
        }
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const senha = (order.senha || '').toLowerCase();
        const loc = getOrderCodigoLocalizador(order).toLowerCase();
        const nome = (order.cliente || '').toLowerCase();
        const rua = (order.enderecoEntrega?.rua || '').toLowerCase();
        const bairro = (order.enderecoEntrega?.bairro || '').toLowerCase();
        const tel = ((order.whatsapp || order.telefone) || '').toLowerCase();
        return (
          senha.includes(q) ||
          loc.includes(q) ||
          nome.includes(q) ||
          rua.includes(q) ||
          bairro.includes(q) ||
          tel.includes(q)
        );
      }

      return true;
    });
  }, [ordersWithCoords, statusFilter, driverFilter, searchQuery]);

  // Compute motoboys locations
  const motoboysWithCoords: DriverWithCoords[] = useMemo(() => {
    return drivers.map((driver, index) => {
      // Find active orders assigned to this driver
      const assignedActive = ordersWithCoords.filter(
        (oc) => oc.order.deliveryDriverId === driver.id && oc.order.status !== 'Entregue' && oc.order.status !== 'Cancelado'
      );
      const isOutOnDelivery = assignedActive.some(
        (oc) => oc.order.saiuParaEntrega || oc.order.status === 'Saiu para Entrega'
      );

      // Check if driver has real reported GPS location
      if (
        driver.ultimaLocalizacao &&
        typeof driver.ultimaLocalizacao.lat === 'number' &&
        typeof driver.ultimaLocalizacao.lng === 'number' &&
        !isNaN(driver.ultimaLocalizacao.lat) &&
        !isNaN(driver.ultimaLocalizacao.lng)
      ) {
        return {
          driver,
          lat: driver.ultimaLocalizacao.lat,
          lng: driver.ultimaLocalizacao.lng,
          isLive: true,
          activeOrdersCount: assignedActive.length,
          orders: assignedActive.map((oc) => oc.order),
        };
      }

      // If out on delivery and has an active order, place motoboy along the path towards the first order
      if (isOutOnDelivery && assignedActive.length > 0) {
        const targetOrder = assignedActive[0];
        // 58% distance from store to customer
        const lat = storeLat + (targetOrder.lat - storeLat) * 0.58;
        const lng = storeLon + (targetOrder.lng - storeLon) * 0.58;
        return {
          driver,
          lat,
          lng,
          isLive: false,
          activeOrdersCount: assignedActive.length,
          orders: assignedActive.map((oc) => oc.order),
        };
      }

      // Otherwise, position near store in waiting bay
      const angle = (index * (360 / Math.max(drivers.length, 1)) * Math.PI) / 180;
      const lat = storeLat + 0.0018 * Math.sin(angle);
      const lng = storeLon + 0.0022 * Math.cos(angle);
      return {
        driver,
        lat,
        lng,
        isLive: false,
        activeOrdersCount: assignedActive.length,
        orders: assignedActive.map((oc) => oc.order),
      };
    });
  }, [drivers, ordersWithCoords, storeLat, storeLon]);

  // Filter motoboys by driverFilter
  const filteredMotoboys = useMemo(() => {
    if (driverFilter === 'all') return motoboysWithCoords;
    if (driverFilter === 'unassigned') return [];
    return motoboysWithCoords.filter((m) => m.driver.id === driverFilter);
  }, [motoboysWithCoords, driverFilter]);

  // Counts for legend & summary header
  const counts = useMemo(() => {
    let aceitos = 0;
    let prontos = 0;
    let saiu = 0;
    let entregues = 0;

    ordersWithCoords.forEach(({ order }) => {
      const isOut = order.saiuParaEntrega || order.status === 'Saiu para Entrega';
      const isReady = !isOut && (order.prontoCozinha || order.status === 'Pronto');
      const isDelivered = order.status === 'Entregue';

      if (isDelivered) {
        entregues++;
      } else if (isOut) {
        saiu++;
      } else if (isReady) {
        prontos++;
      } else {
        aceitos++;
      }
    });

    const activeTotal = aceitos + prontos + saiu;
    const activeMotoboys = motoboysWithCoords.filter((m) => m.activeOrdersCount > 0).length;

    return { aceitos, prontos, saiu, entregues, activeTotal, activeMotoboys };
  }, [ordersWithCoords, motoboysWithCoords]);

  // Leaflet Map Refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const ordersLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const driversLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const routesLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const storeMarkerRef = useRef<L.Marker | null>(null);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (leafletMapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [storeLat, storeLon],
      zoom: 14,
      zoomControl: true,
      attributionControl: true,
    });

    // High quality OpenStreetMap / Carto tiles
    const tileUrl = '/api/map/tiles/{z}/{x}/{y}.png';
    const tileLayer = L.tileLayer(tileUrl, {
      attribution: '&copy; OpenStreetMap contributors &bull; FastOrder Maps',
      maxZoom: 19,
    });

    tileLayer.on('tileerror', () => {
      // Fallback to direct OSM if local proxy encounters transient error
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
      }).addTo(map);
    });

    tileLayer.addTo(map);

    ordersLayerGroupRef.current = L.layerGroup().addTo(map);
    driversLayerGroupRef.current = L.layerGroup().addTo(map);
    routesLayerGroupRef.current = L.layerGroup().addTo(map);

    // Loja (Store) Marker 🔵
    const storeIconHtml = `
      <div class="relative flex items-center justify-center cursor-pointer group">
        <div class="absolute -inset-2 bg-blue-500/20 rounded-full animate-ping"></div>
        <div class="w-10 h-10 rounded-full bg-blue-600 border-2 border-white text-white flex items-center justify-center shadow-lg transform transition-transform group-hover:scale-110">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/>
            <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>
            <path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/>
            <path d="M2 7h20"/>
            <path d="M22 7v3a2 2 0 0 1-2 2v0a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12v0a2 2 0 0 1-2-2V7"/>
          </svg>
        </div>
        <div class="absolute -bottom-5 px-2 py-0.5 bg-blue-900 text-white font-extrabold text-[10px] rounded-md shadow whitespace-nowrap border border-blue-400">
          LOJA
        </div>
      </div>
    `;

    const storeIcon = L.divIcon({
      html: storeIconHtml,
      className: 'custom-store-pin',
      iconSize: [40, 40],
      iconAnchor: [20, 20],
      popupAnchor: [0, -22],
    });

    const storeMarker = L.marker([storeLat, storeLon], {
      icon: storeIcon,
      zIndexOffset: 1000,
    }).addTo(map);

    storeMarker.bindPopup(`
      <div style="font-family: inherit; min-width: 200px; padding: 4px;">
        <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
          <div style="width: 28px; height: 28px; border-radius: 8px; background: #2563eb; color: white; display: flex; align-items: center; justify-content: center; font-weight: bold;">
            🏪
          </div>
          <div>
            <strong style="font-size: 14px; color: #1e293b; display: block;">${storeNome}</strong>
            <span style="font-size: 11px; color: #64748b;">Central de Entregas &bull; Mongaguá</span>
          </div>
        </div>
        <p style="font-size: 11px; color: #475569; margin: 4px 0 8px 0; border-top: 1px solid #e2e8f0; padding-top: 6px;">
          📍 ${storeEndereco}
        </p>
        <div style="background: #eff6ff; border-radius: 8px; padding: 6px 8px; font-size: 11px; color: #1d4ed8; font-weight: 600;">
          Total de Pedidos Ativos: <strong>${counts.activeTotal}</strong>
        </div>
      </div>
    `);

    storeMarkerRef.current = storeMarker;
    leafletMapRef.current = map;

    return () => {
      map.remove();
      leafletMapRef.current = null;
    };
  }, [storeLat, storeLon, storeNome, storeEndereco]);

  // Update Store Marker Position if coordinates change
  useEffect(() => {
    if (storeMarkerRef.current) {
      storeMarkerRef.current.setLatLng([storeLat, storeLon]);
    }
  }, [storeLat, storeLon]);

  // Render Orders and Motoboys Markers on Map
  useEffect(() => {
    const map = leafletMapRef.current;
    const ordersLayer = ordersLayerGroupRef.current;
    const driversLayer = driversLayerGroupRef.current;
    const routesLayer = routesLayerGroupRef.current;

    if (!map || !ordersLayer || !driversLayer || !routesLayer) return;

    ordersLayer.clearLayers();
    driversLayer.clearLayers();
    routesLayer.clearLayers();

    // 1. Render Order Pins
    filteredOrdersWithCoords.forEach(({ order, lat, lng, isApproximate }) => {
      const isDelivered = order.status === 'Entregue';
      const isOut = order.saiuParaEntrega || order.status === 'Saiu para Entrega';
      const isReady = !isOut && (order.prontoCozinha || order.status === 'Pronto');

      // Color mapping matching user reference:
      // 🔴 Pedido Aceito (Red: #dc2626)
      // 🟡 Pedido Pronto (Yellow/Amber: #f59e0b)
      // 🟢 Pedido saiu (Green: #16a34a)
      // ⚪ Concluído (Gray: #64748b)
      let pinColor = '#dc2626'; // Aceito (Red)
      let pinStatusText = 'Pedido Aceito';
      let pinBgClass = 'bg-red-600 text-white border-white';

      if (isDelivered) {
        pinColor = '#64748b';
        pinStatusText = 'Pedido Entregue';
        pinBgClass = 'bg-stone-600 text-white border-white';
      } else if (isOut) {
        pinColor = '#16a34a'; // Saiu (Green)
        pinStatusText = 'Pedido Saiu';
        pinBgClass = 'bg-emerald-600 text-white border-white';
      } else if (isReady) {
        pinColor = '#f59e0b'; // Pronto (Yellow/Amber)
        pinStatusText = 'Pedido Pronto';
        pinBgClass = 'bg-amber-500 text-stone-950 border-white';
      }

      const assignedDriver = drivers.find((d) => d.id === order.deliveryDriverId);
      const shortSenha = formatOrderNumber(order.senha || '');
      const clientName = order.cliente || 'Cliente';
      const street = order.enderecoEntrega?.rua || 'Endereço não informado';
      const num = order.enderecoEntrega?.numero ? `nº ${order.enderecoEntrega.numero}` : '';
      const bairro = order.enderecoEntrega?.bairro ? `(${order.enderecoEntrega.bairro})` : '';
      const totalFmt = `R$ ${Number(order.total || 0).toFixed(2).replace('.', ',')}`;

      // Pin HTML
      const pinHtml = `
        <div class="relative flex flex-col items-center cursor-pointer group select-none">
          <div class="w-8 h-8 rounded-full ${pinBgClass} border-2 shadow-lg flex items-center justify-center font-black text-[11px] transform transition-transform group-hover:scale-125 z-10">
            ${shortSenha}
          </div>
          <div class="w-2 h-2 rotate-45 -mt-1 shadow-sm" style="background-color: ${pinColor}"></div>
          <div class="absolute -top-5 px-1.5 py-0.5 rounded text-[9px] font-bold text-white shadow-xs whitespace-nowrap opacity-90 group-hover:opacity-100" style="background-color: ${pinColor}">
            ${shortSenha}
          </div>
        </div>
      `;

      const customIcon = L.divIcon({
        html: pinHtml,
        className: 'custom-order-pin',
        iconSize: [32, 38],
        iconAnchor: [16, 38],
        popupAnchor: [0, -36],
      });

      const marker = L.marker([lat, lng], {
        icon: customIcon,
        title: `${shortSenha} - ${clientName}`,
      });

      // Interactive Popup content
      const mapsUrl = getGoogleMapsUrl(order.enderecoEntrega);
      const wazeUrl = getWazeUrl(order.enderecoEntrega);

      const popupHtml = `
        <div style="font-family: inherit; min-width: 240px; max-width: 280px; padding: 2px;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; border-bottom: 1px solid #f1f5f9; padding-bottom: 6px;">
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="display: inline-block; width: 10px; height: 10px; border-radius: 50%; background-color: ${pinColor};"></span>
              <strong style="font-size: 15px; color: #0f172a;">Pedido ${shortSenha}</strong>
            </div>
            <span style="font-size: 10px; font-weight: 700; color: ${pinColor}; background: ${pinColor}15; padding: 2px 6px; border-radius: 9999px;">
              ${pinStatusText}
            </span>
          </div>

          <div style="font-size: 12px; color: #334155; margin-bottom: 8px;">
            <div style="font-weight: 700; color: #0f172a; margin-bottom: 2px;">👤 ${clientName}</div>
            <div style="font-size: 11px; color: #64748b;">📍 ${street} ${num} ${bairro}</div>
            ${order.enderecoEntrega?.complemento ? `<div style="font-size: 10px; color: #94a3b8;">Compl: ${order.enderecoEntrega.complemento}</div>` : ''}
            ${order.enderecoEntrega?.referencia ? `<div style="font-size: 10px; color: #d97706;">Ref: ${order.enderecoEntrega.referencia}</div>` : ''}
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; background: #f8fafc; border-radius: 8px; padding: 6px 8px; margin-bottom: 8px; font-size: 11px;">
            <span style="color: #64748b;">Valor Total:</span>
            <strong style="color: #0f172a; font-size: 12px;">${totalFmt}</strong>
          </div>

          <div style="font-size: 11px; color: #475569; margin-bottom: 8px; display: flex; align-items: center; gap: 4px;">
            <span>🏍️ Entregador:</span>
            <strong style="color: #0f172a;">${assignedDriver ? assignedDriver.nome : '<span style="color: #ea580c;">Não Atribuído</span>'}</strong>
          </div>

          ${isApproximate ? `
            <div style="font-size: 9px; color: #d97706; background: #fef3c7; border-radius: 4px; padding: 3px 6px; margin-bottom: 8px;">
              ⚠️ Localização baseada no bairro/rua (aproximada).
            </div>
          ` : ''}

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 6px;">
            <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" style="display: block; text-align: center; background: #f1f5f9; color: #334155; font-size: 11px; font-weight: 600; padding: 5px; border-radius: 6px; text-decoration: none; border: 1px solid #e2e8f0;">
              Google Maps
            </a>
            <a href="${wazeUrl}" target="_blank" rel="noopener noreferrer" style="display: block; text-align: center; background: #38bdf8; color: #082f49; font-size: 11px; font-weight: 700; padding: 5px; border-radius: 6px; text-decoration: none;">
              Waze
            </a>
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml);
      marker.on('click', () => {
        setSelectedOrderId(order.id);
      });

      marker.addTo(ordersLayer);

      // Route Polyline from store or motoboy to order
      if (showRoutes && !isDelivered) {
        let routeStart: [number, number] = [storeLat, storeLon];
        const assignedMotoboy = motoboysWithCoords.find((m) => m.driver.id === order.deliveryDriverId);

        if (assignedMotoboy && isOut) {
          routeStart = [assignedMotoboy.lat, assignedMotoboy.lng];
        }

        const polyline = L.polyline([routeStart, [lat, lng]], {
          color: pinColor,
          weight: 2.5,
          opacity: 0.65,
          dashArray: '4, 8',
          interactive: false,
        });
        polyline.addTo(routesLayer);
      }
    });

    // 2. Render Motoboys Pins 🏍️ (matching reference: green motorcycle icon/badge)
    filteredMotoboys.forEach(({ driver, lat, lng, isLive, activeOrdersCount, orders: driverOrders }) => {
      const isBusy = activeOrdersCount > 0;
      const motoboyHtml = `
        <div class="relative flex items-center justify-center cursor-pointer group">
          ${isLive ? '<div class="absolute -inset-2 bg-emerald-500/30 rounded-full animate-ping"></div>' : ''}
          <div class="w-9 h-9 rounded-full bg-emerald-600 border-2 border-white text-white flex items-center justify-center shadow-lg transform transition-transform group-hover:scale-115">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="18.5" cy="17.5" r="3.5"/>
              <circle cx="5.5" cy="17.5" r="3.5"/>
              <circle cx="15" cy="5" r="1"/>
              <path d="M12 17.5V14l-3-3 4-3 2 3h2"/>
            </svg>
          </div>
          <div class="absolute -bottom-5 px-1.5 py-0.5 bg-emerald-950 text-white font-bold text-[9px] rounded-md shadow whitespace-nowrap border border-emerald-500 flex items-center gap-1">
            <span>${driver.nome.split(' ')[0]}</span>
            ${isBusy ? `<span class="bg-emerald-500 text-stone-950 px-1 rounded-full text-[8px] font-extrabold">${activeOrdersCount}</span>` : ''}
          </div>
        </div>
      `;

      const motoboyIcon = L.divIcon({
        html: motoboyHtml,
        className: 'custom-motoboy-pin',
        iconSize: [36, 36],
        iconAnchor: [18, 18],
        popupAnchor: [0, -20],
      });

      const motoboyMarker = L.marker([lat, lng], {
        icon: motoboyIcon,
        zIndexOffset: 900,
        title: `Motoboy: ${driver.nome}`,
      });

      const ordersListHtml = driverOrders.length > 0
        ? driverOrders
            .map(
              (o) => `
                <div style="font-size: 11px; padding: 4px 6px; background: #f8fafc; border-radius: 4px; margin-bottom: 4px; display: flex; justify-content: space-between;">
                  <span><strong>${formatOrderNumber(o.senha)}</strong> &bull; ${o.cliente || 'Cliente'}</span>
                  <span style="font-weight: 700; color: #16a34a;">R$ ${Number(o.total || 0).toFixed(2).replace('.', ',')}</span>
                </div>
              `
            )
            .join('')
        : '<div style="font-size: 11px; color: #64748b; font-style: italic;">Nenhum pedido vinculado no momento</div>';

      const motoboyPopup = `
        <div style="font-family: inherit; min-width: 220px; padding: 2px;">
          <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
            <div style="width: 28px; height: 28px; border-radius: 8px; background: #16a34a; color: white; display: flex; align-items: center; justify-content: center; font-size: 14px;">
              🏍️
            </div>
            <div>
              <strong style="font-size: 13px; color: #0f172a; display: block;">${driver.nome}</strong>
              <span style="font-size: 10px; color: ${isLive ? '#16a34a' : '#64748b'}; font-weight: 600;">
                ${isLive ? '🟢 GPS Ativo em Tempo Real' : '📍 Última Localização Conhecida'}
              </span>
            </div>
          </div>

          <div style="font-size: 11px; color: #475569; margin: 4px 0 8px 0; border-top: 1px solid #e2e8f0; padding-top: 6px;">
            📞 ${driver.telefone || 'Telefone não cadastrado'}
          </div>

          <div style="margin-bottom: 6px;">
            <div style="font-size: 11px; font-weight: 700; color: #0f172a; margin-bottom: 4px;">
              Entregas em Andamento (${activeOrdersCount}):
            </div>
            ${ordersListHtml}
          </div>
        </div>
      `;

      motoboyMarker.bindPopup(motoboyPopup);
      motoboyMarker.addTo(driversLayer);
    });
  }, [
    filteredOrdersWithCoords,
    filteredMotoboys,
    showRoutes,
    storeLat,
    storeLon,
    drivers,
    motoboysWithCoords,
  ]);

  // Center on Store button
  const handleCenterStore = () => {
    if (leafletMapRef.current) {
      leafletMapRef.current.flyTo([storeLat, storeLon], 15, { duration: 1.2 });
    }
  };

  // Fit bounds to show all markers
  const handleFitAll = () => {
    const map = leafletMapRef.current;
    if (!map) return;

    const boundsPoints: [number, number][] = [[storeLat, storeLon]];
    filteredOrdersWithCoords.forEach((o) => boundsPoints.push([o.lat, o.lng]));
    filteredMotoboys.forEach((m) => boundsPoints.push([m.lat, m.lng]));

    if (boundsPoints.length > 1) {
      const bounds = L.latLngBounds(boundsPoints);
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 16 });
    } else {
      map.flyTo([storeLat, storeLon], 14);
    }
  };

  // Fly to specific order
  const handleFlyToOrder = (orderId: string) => {
    const target = ordersWithCoords.find((oc) => oc.order.id === orderId);
    if (target && leafletMapRef.current) {
      setSelectedOrderId(orderId);
      leafletMapRef.current.flyTo([target.lat, target.lng], 16, { duration: 1.0 });
    }
  };

  return (
    <div className="space-y-4">
      {/* ========================================================================= */}
      {/* 1. Header & Legend (Fiel à referência do usuário) */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-serif font-bold text-stone-900 tracking-tight">
              Ver pedidos no mapa
            </h1>
            <p className="text-xs text-stone-500 mt-0.5">
              Acompanhamento geográfico em tempo real dos pedidos delivery e localização dos motoboys
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCenterStore}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              title="Centralizar na Loja"
            >
              <StoreIcon size={14} className="text-blue-600" />
              <span>Loja</span>
            </button>

            <button
              onClick={handleFitAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              title="Enquadrar todos os pedidos"
            >
              <Crosshair size={14} className="text-[#D94B2B]" />
              <span>Ver Todos</span>
            </button>

            <button
              onClick={() => setShowRoutes(!showRoutes)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
                showRoutes
                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                  : 'bg-stone-100 text-stone-600 border-stone-200'
              }`}
              title="Mostrar ou ocultar linhas de trajeto"
            >
              <Navigation size={13} />
              <span>{showRoutes ? 'Rotas Ativas' : 'Ocultar Linhas'}</span>
            </button>

            <button
              onClick={() => setShowSidePanel(!showSidePanel)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
                showSidePanel
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-stone-100 text-stone-700 border-stone-200'
              }`}
            >
              <Layers size={13} />
              <span>{showSidePanel ? 'Ocultar Lista' : 'Ver Lista'}</span>
            </button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* LEGENDA (Exatamente como na imagem de referência) */}
        {/* 🔴 Pedido Aceito | 🟡 Pedido Pronto | 🟢 Pedido saiu | 🔵 Loja | 🏍️ Motoboy (última localização) */}
        {/* ========================================================================= */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 border-t border-stone-100 text-xs text-stone-700 font-medium">
          {/* 🔴 Pedido Aceito */}
          <div
            onClick={() => setStatusFilter(statusFilter === 'aceito' ? 'all_active' : 'aceito')}
            className={`flex items-center gap-2 cursor-pointer px-2 py-1 rounded-lg transition-all ${
              statusFilter === 'aceito' ? 'bg-red-100/80 ring-2 ring-red-400 font-bold' : 'hover:bg-stone-100'
            }`}
          >
            <span className="w-3.5 h-3.5 rounded-full bg-red-600 shadow-xs flex items-center justify-center text-white text-[8px] font-black">
              •
            </span>
            <span>Pedido Aceito</span>
            <span className="px-1.5 py-0.2 rounded-full bg-red-100 text-red-700 text-[10px] font-bold">
              {counts.aceitos}
            </span>
          </div>

          {/* 🟡 Pedido Pronto */}
          <div
            onClick={() => setStatusFilter(statusFilter === 'pronto' ? 'all_active' : 'pronto')}
            className={`flex items-center gap-2 cursor-pointer px-2 py-1 rounded-lg transition-all ${
              statusFilter === 'pronto' ? 'bg-amber-100/80 ring-2 ring-amber-400 font-bold' : 'hover:bg-stone-100'
            }`}
          >
            <span className="w-3.5 h-3.5 rounded-full bg-amber-500 shadow-xs flex items-center justify-center text-white text-[8px] font-black">
              •
            </span>
            <span>Pedido Pronto</span>
            <span className="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
              {counts.prontos}
            </span>
          </div>

          {/* 🟢 Pedido saiu */}
          <div
            onClick={() => setStatusFilter(statusFilter === 'saiu' ? 'all_active' : 'saiu')}
            className={`flex items-center gap-2 cursor-pointer px-2 py-1 rounded-lg transition-all ${
              statusFilter === 'saiu' ? 'bg-emerald-100/80 ring-2 ring-emerald-400 font-bold' : 'hover:bg-stone-100'
            }`}
          >
            <span className="w-3.5 h-3.5 rounded-full bg-emerald-600 shadow-xs flex items-center justify-center text-white text-[8px] font-black">
              •
            </span>
            <span>Pedido saiu</span>
            <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
              {counts.saiu}
            </span>
          </div>

          {/* 🔵 Loja */}
          <div
            onClick={handleCenterStore}
            className="flex items-center gap-2 cursor-pointer px-2 py-1 rounded-lg hover:bg-stone-100 transition-all"
          >
            <span className="w-3.5 h-3.5 rounded-full bg-blue-600 shadow-xs flex items-center justify-center text-white text-[8px] font-black">
              •
            </span>
            <span>Loja</span>
          </div>

          {/* 🏍️ Motoboy (última localização) */}
          <div className="flex items-center gap-2 px-2 py-1 rounded-lg bg-stone-50 border border-stone-200">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px]">
              <Bike size={12} />
            </span>
            <span>Motoboy (última localização)</span>
            <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
              {filteredMotoboys.length}
            </span>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* BARRA DE FILTROS (Status do Pedido e Entregador) */}
        {/* ========================================================================= */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-stone-100">
          {/* Filtro Status */}
          <div className="md:col-span-4 flex items-center gap-2">
            <span className="text-xs font-bold text-stone-600 whitespace-nowrap">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="w-full text-xs font-semibold bg-stone-50 border border-stone-300 rounded-xl px-3 py-2 text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#D94B2B]"
            >
              <option value="all_active">Todos em Andamento ({counts.activeTotal})</option>
              <option value="aceito">🔴 Pedido Aceito / Em Preparo ({counts.aceitos})</option>
              <option value="pronto">🟡 Pedido Pronto ({counts.prontos})</option>
              <option value="saiu">🟢 Pedido Saiu para Entrega ({counts.saiu})</option>
              <option value="entregue">⚪ Concluídos Recentemente ({counts.entregues})</option>
              <option value="all">Ver Todos (Ativos + Concluídos)</option>
            </select>
          </div>

          {/* Filtro Entregadores */}
          <div className="md:col-span-4 flex items-center gap-2">
            <span className="text-xs font-bold text-stone-600 whitespace-nowrap">Entregador:</span>
            <select
              value={driverFilter}
              onChange={(e) => setDriverFilter(e.target.value)}
              className="w-full text-xs font-semibold bg-stone-50 border border-stone-300 rounded-xl px-3 py-2 text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#D94B2B]"
            >
              <option value="all">Todos os Entregadores ({drivers.length})</option>
              <option value="unassigned">Sem entregador vinculado</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  🏍️ {d.nome} {d.ativo ? '' : '(Inativo)'}
                </option>
              ))}
            </select>
          </div>

          {/* Busca Rápida */}
          <div className="md:col-span-4 relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              placeholder="Buscar senha, cliente ou rua..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl text-stone-900 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-[#D94B2B]"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. Map Canvas & Side Panel Container */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Mapa Leaflet Interativo */}
        <div
          className={`${
            showSidePanel ? 'lg:col-span-8 xl:col-span-9' : 'lg:col-span-12'
          } transition-all duration-300`}
        >
          <div className="bg-white rounded-2xl border border-stone-200/90 shadow-sm overflow-hidden relative">
            <div
              ref={mapContainerRef}
              className="w-full h-[620px] bg-stone-100 z-0"
              style={{ minHeight: '520px' }}
            />

            {/* Quick Floating Map HUD Overlay */}
            <div className="absolute top-3 right-3 z-[400] flex flex-col gap-2">
              <div className="bg-white/95 backdrop-blur-md px-3 py-2 rounded-xl shadow-md border border-stone-200/80 text-[11px] font-semibold text-stone-700 space-y-1">
                <div className="flex items-center justify-between gap-3 text-stone-900 font-bold border-b border-stone-100 pb-1">
                  <span>No Mapa:</span>
                  <span className="text-[#D94B2B]">{filteredOrdersWithCoords.length} pedidos</span>
                </div>
                <div className="flex items-center gap-2 text-[10px]">
                  <span className="w-2 h-2 rounded-full bg-red-600"></span>
                  <span>{counts.aceitos} Aceitos</span>
                </div>
                <div className="flex items-center gap-2 text-[10px]">
                  <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                  <span>{counts.prontos} Prontos</span>
                </div>
                <div className="flex items-center gap-2 text-[10px]">
                  <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                  <span>{counts.saiu} A Caminho</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Side Panel: Lista de Pedidos em Andamento no Mapa */}
        {showSidePanel && (
          <div className="lg:col-span-4 xl:col-span-3 space-y-3">
            <div className="bg-white rounded-2xl p-4 border border-stone-200/80 shadow-xs flex flex-col h-[620px]">
              <div className="flex items-center justify-between pb-3 border-b border-stone-100">
                <div className="flex items-center gap-2">
                  <Package size={16} className="text-[#D94B2B]" />
                  <h3 className="font-bold text-xs text-stone-900 uppercase tracking-wider">
                    Pedidos Filtrados ({filteredOrdersWithCoords.length})
                  </h3>
                </div>
                <span className="text-[10px] font-medium text-stone-400">Clique para focar</span>
              </div>

              {/* Lista com scroll sutil */}
              <div className="flex-1 overflow-y-auto space-y-2.5 py-3 pr-1">
                {filteredOrdersWithCoords.length === 0 ? (
                  <div className="text-center py-12 text-stone-400 space-y-2">
                    <MapPin size={28} className="mx-auto text-stone-300" />
                    <p className="text-xs">Nenhum pedido encontrado com os filtros ativos.</p>
                  </div>
                ) : (
                  filteredOrdersWithCoords.map(({ order }) => {
                    const isDelivered = order.status === 'Entregue';
                    const isOut = order.saiuParaEntrega || order.status === 'Saiu para Entrega';
                    const isReady = !isOut && (order.prontoCozinha || order.status === 'Pronto');

                    let statusDot = 'bg-red-600';
                    let statusLabel = 'Aceito';
                    let statusBg = 'bg-red-50 text-red-700 border-red-200';

                    if (isDelivered) {
                      statusDot = 'bg-stone-500';
                      statusLabel = 'Entregue';
                      statusBg = 'bg-stone-100 text-stone-700 border-stone-200';
                    } else if (isOut) {
                      statusDot = 'bg-emerald-600';
                      statusLabel = 'Saiu';
                      statusBg = 'bg-emerald-50 text-emerald-800 border-emerald-200';
                    } else if (isReady) {
                      statusDot = 'bg-amber-500';
                      statusLabel = 'Pronto';
                      statusBg = 'bg-amber-50 text-amber-900 border-amber-200';
                    }

                    const driver = drivers.find((d) => d.id === order.deliveryDriverId);
                    const isSelected = selectedOrderId === order.id;

                    return (
                      <div
                        key={order.id}
                        onClick={() => handleFlyToOrder(order.id)}
                        className={`p-3 rounded-xl border text-xs transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-amber-50/80 border-[#D94B2B] shadow-xs ring-1 ring-[#D94B2B]'
                            : 'bg-stone-50/60 hover:bg-stone-100/80 border-stone-200'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-1.5">
                            <span className={`w-2.5 h-2.5 rounded-full ${statusDot} shrink-0`}></span>
                            <span className="font-bold text-stone-900">
                              {formatOrderNumber(order.senha)}
                            </span>
                            <span className="text-stone-400">&bull;</span>
                            <span className="font-medium text-stone-700 truncate max-w-[110px]">
                              {order.cliente || 'Cliente'}
                            </span>
                          </div>

                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${statusBg}`}
                          >
                            {statusLabel}
                          </span>
                        </div>

                        <div className="text-[11px] text-stone-600 truncate mb-1.5">
                          📍 {order.enderecoEntrega?.rua || 'Endereço'} {order.enderecoEntrega?.numero || ''}{' '}
                          {order.enderecoEntrega?.bairro ? `(${order.enderecoEntrega.bairro})` : ''}
                        </div>

                        <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-stone-200/60">
                          <div className="flex items-center gap-1 text-stone-500 truncate max-w-[130px]">
                            <Bike size={12} className={driver ? 'text-emerald-600' : 'text-stone-400'} />
                            <span className={driver ? 'text-stone-800 font-semibold' : 'italic text-amber-700'}>
                              {driver ? driver.nome : 'Sem motoboy'}
                            </span>
                          </div>

                          <span className="font-extrabold text-stone-900">
                            R$ {Number(order.total || 0).toFixed(2).replace('.', ',')}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
