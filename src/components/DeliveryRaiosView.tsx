import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { DeliveryRadiusTier, DeliveryHexagonZone, DeliveryZoneMode } from '../types';
import { haversineDistanceCoords } from '../utils/addressUtils';
import {
  getHexagonVertices,
  isPointInHexagon,
  findMatchingHexagon,
  DEFAULT_HEXAGONS,
  estimateHoneycombCount,
  generateHexagonHoneycombGrid,
} from '../utils/hexagonUtils';
import {
  Compass,
  MapPin,
  Store,
  Crosshair,
  Search,
  Plus,
  Trash2,
  Edit2,
  Save,
  RotateCcw,
  Sliders,
  Layers,
  Sparkles,
  Info,
  Navigation,
  DollarSign,
  Clock,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  Maximize2,
  Minimize2,
  CheckCircle2,
  RefreshCw,
  Hexagon,
  Check,
  X,
  Lock,
  Unlock,
  Move,
  Map,
  Grid,
  SlidersHorizontal,
} from 'lucide-react';
import L from 'leaflet';

const PRESET_FOODY_TIERS: DeliveryRadiusTier[] = [
  { distanciaKm: 1.0, taxa: 5.0, tempoMin: 30, cor: '#F59E0B', nome: 'Aro 1 (Até 1 km)' },
  { distanciaKm: 2.0, taxa: 6.0, tempoMin: 35, cor: '#10B981', nome: 'Aro 2 (Até 2 km)' },
  { distanciaKm: 3.0, taxa: 8.0, tempoMin: 40, cor: '#EF4444', nome: 'Aro 3 (Até 3 km)' },
  { distanciaKm: 4.0, taxa: 9.0, tempoMin: 45, cor: '#06B6D4', nome: 'Aro 4 (Até 4 km)' },
  { distanciaKm: 5.0, taxa: 15.0, tempoMin: 50, cor: '#8B5CF6', nome: 'Aro 5 (Até 5 km)' },
];

const PRESET_URBANO_TIERS: DeliveryRadiusTier[] = [
  { distanciaKm: 1.0, taxa: 4.0, tempoMin: 25, cor: '#F59E0B', nome: 'Aro 1 (Até 1 km)' },
  { distanciaKm: 2.5, taxa: 6.5, tempoMin: 35, cor: '#10B981', nome: 'Aro 2 (Até 2.5 km)' },
  { distanciaKm: 4.0, taxa: 9.0, tempoMin: 45, cor: '#EF4444', nome: 'Aro 3 (Até 4 km)' },
  { distanciaKm: 6.0, taxa: 12.0, tempoMin: 55, cor: '#06B6D4', nome: 'Aro 4 (Até 6 km)' },
  { distanciaKm: 8.0, taxa: 16.0, tempoMin: 65, cor: '#8B5CF6', nome: 'Aro 5 (Até 8 km)' },
  { distanciaKm: 12.0, taxa: 22.0, tempoMin: 80, cor: '#EC4899', nome: 'Aro 6 (Até 12 km)' },
];

const DEFAULT_RING_COLORS = [
  '#F59E0B', // Âmbar
  '#10B981', // Esmeralda
  '#EF4444', // Vermelho Coral
  '#06B6D4', // Ciano
  '#8B5CF6', // Roxo Violeta
  '#EC4899', // Rosa
  '#6366F1', // Índigo
  '#14B8A6', // Verde Água
  '#F97316', // Laranja
  '#3B82F6', // Azul Royal
];

const HEXAGON_COLORS = [
  '#8B5CF6', // Roxo Violeta
  '#EF4444', // Vermelho
  '#F59E0B', // Âmbar
  '#10B981', // Esmeralda
  '#EC4899', // Rosa
  '#06B6D4', // Ciano
  '#6366F1', // Índigo
  '#14B8A6', // Teal
];

export const DeliveryRaiosView: React.FC = () => {
  const { settings, updateSettings, setActiveTab } = useStore();

  // Store details
  const realStoreAddress = (settings.enderecoLoja || '').trim();
  const realStoreNome = settings.nomeLoja || 'Pizzaria do Futuro';
  const storeLat = typeof settings.lojaLat === 'number' && !isNaN(settings.lojaLat) ? settings.lojaLat : -24.093557;
  const storeLon = typeof settings.lojaLon === 'number' && !isNaN(settings.lojaLon) ? settings.lojaLon : -46.620615;

  // Delivery Mode: 'aros' (padrão) | 'hexagono' (somente dentro) | 'hibrido' (aro + regras especiais de hexágono)
  const [modoZonas, setModoZonas] = useState<DeliveryZoneMode>(settings.deliveryModoZonas || 'aros');

  // Sync mode changes from settings
  useEffect(() => {
    if (settings.deliveryModoZonas) {
      setModoZonas(settings.deliveryModoZonas);
    }
  }, [settings.deliveryModoZonas]);

  // Concentric Rings state
  const [tiers, setTiers] = useState<DeliveryRadiusTier[]>(() => {
    if (Array.isArray(settings.deliveryTiers) && settings.deliveryTiers.length > 0) {
      return [...settings.deliveryTiers].sort((a, b) => a.distanciaKm - b.distanciaKm);
    }
    return PRESET_FOODY_TIERS;
  });

  // Hexagons state
  const [hexagons, setHexagons] = useState<DeliveryHexagonZone[]>(() => {
    if (Array.isArray(settings.deliveryHexagons)) {
      return settings.deliveryHexagons;
    }
    return DEFAULT_HEXAGONS;
  });
  const [confirmDeleteHexId, setConfirmDeleteHexId] = useState<string | null>(null);

  // Sync tiers / hexagons if settings update
  useEffect(() => {
    if (Array.isArray(settings.deliveryTiers) && settings.deliveryTiers.length > 0) {
      setTiers([...settings.deliveryTiers].sort((a, b) => a.distanciaKm - b.distanciaKm));
    }
  }, [settings.deliveryTiers]);

  useEffect(() => {
    if (Array.isArray(settings.deliveryHexagons)) {
      setHexagons(settings.deliveryHexagons);
    }
  }, [settings.deliveryHexagons]);

  // Sidebar active tab
  const [activeSideTab, setActiveSideTab] = useState<'simulador' | 'aros' | 'hexagonos'>('simulador');

  // Customer Pin simulation state
  const [searchAddress, setSearchAddress] = useState('');
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [customerPin, setCustomerPin] = useState<{
    lat: number;
    lon: number;
    address?: string;
  } | null>(null);

  const [simResult, setSimResult] = useState<{
    directKm: number;
    roadKm: number;
    matchedTier: DeliveryRadiusTier | null;
    matchedHexagon: DeliveryHexagonZone | null;
    isInsideHexagon: boolean;
    isBlockedByHexagon: boolean;
    isOutOfZone: boolean;
    fee: number;
    tempoMin: number;
    hexagonReason?: string;
  } | null>(null);

  // New Ring form state
  const [newRingKm, setNewRingKm] = useState('');
  const [newRingTaxa, setNewRingTaxa] = useState('');
  const [newRingTempo, setNewRingTempo] = useState('40');
  const [newRingCor, setNewRingCor] = useState(DEFAULT_RING_COLORS[0]);

  // Active Ring (Aro) Edit state
  const [editingTierKm, setEditingTierKm] = useState<number | null>(null);
  const [editTierKmInput, setEditTierKmInput] = useState<string>('');
  const [editTierTaxaInput, setEditTierTaxaInput] = useState<string>('');
  const [editTierTempoInput, setEditTierTempoInput] = useState<string>('');
  const [editTierCorInput, setEditTierCorInput] = useState<string>('');
  const [editTierNomeInput, setEditTierNomeInput] = useState<string>('');

  // Hexagon Form / Edit state
  const [isCreatingHexagon, setIsCreatingHexagon] = useState(false);
  const [editingHexId, setEditingHexId] = useState<string | null>(null);
  const [hexNome, setHexNome] = useState('');
  const [hexDescricao, setHexDescricao] = useState('');
  const [hexRaioKm, setHexRaioKm] = useState('2.0');
  const [hexTaxa, setHexTaxa] = useState('12.00');
  const [hexTipoPreco, setHexTipoPreco] = useState<'fixo' | 'adicional'>('fixo');
  const [hexTempoMin, setHexTempoMin] = useState('50');
  const [hexBloqueado, setHexBloqueado] = useState(false);
  const [hexCor, setHexCor] = useState(HEXAGON_COLORS[0]);
  const [hexLat, setHexLat] = useState<number | null>(null);
  const [hexLon, setHexLon] = useState<number | null>(null);
  const [isSelectingHexCenterOnMap, setIsSelectingHexCenterOnMap] = useState(false);

  // Honeycomb Auto-Fill Modal & Settings
  const [showFillHoneycombModal, setShowFillHoneycombModal] = useState(false);
  const [honeycombHexRadiusKm, setHoneycombHexRadiusKm] = useState<number>(1.0);
  const [honeycombCircleRadiusKm, setHoneycombCircleRadiusKm] = useState<number>(5.0);
  const [honeycombInitialActive, setHoneycombInitialActive] = useState(true);
  const [honeycombReplaceMode, setHoneycombReplaceMode] = useState<'replace' | 'append'>('replace');

  // Selected Hexagon on Map & Quick Price Editor
  const [selectedHexId, setSelectedHexId] = useState<string | null>(null);
  const [quickEditPrice, setQuickEditPrice] = useState<string>('');
  const [quickEditName, setQuickEditName] = useState<string>('');
  const [hexFilterStatus, setHexFilterStatus] = useState<'todos' | 'ativos' | 'inativos'>('todos');

  // Selected hex helper
  const selectedHex = useMemo(
    () => hexagons.find((h) => h.id === selectedHexId) || null,
    [hexagons, selectedHexId]
  );

  // Synchronize quick edit inputs when selectedHex changes
  useEffect(() => {
    if (selectedHex) {
      setQuickEditPrice(selectedHex.taxa.toFixed(2));
      setQuickEditName(selectedHex.nome);
    }
  }, [selectedHex]);

  // Keep honeycomb circle radius in sync with maximum tier distance if tiers change
  useEffect(() => {
    if (tiers.length > 0) {
      const maxDist = Math.max(...tiers.map((t) => t.distanciaKm));
      setHoneycombCircleRadiusKm((prev) => (prev <= 0 ? maxDist : prev));
    }
  }, [tiers]);

  // View UI states
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [mapTheme, setMapTheme] = useState<'proprietario' | 'radar_vidro' | 'satelite' | 'escuro'>('proprietario');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isGeocodingStore, setIsGeocodingStore] = useState(false);

  // Leaflet refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const circlesLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const labelsLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const hexagonsLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const storeMarkerRef = useRef<L.Marker | null>(null);
  const customerMarkerRef = useRef<L.Marker | null>(null);
  const distanceLineRef = useRef<L.Polyline | null>(null);

  // Ref to hold selectingHex state inside map click listener
  const isSelectingHexRef = useRef(isSelectingHexCenterOnMap);
  useEffect(() => {
    isSelectingHexRef.current = isSelectingHexCenterOnMap;
  }, [isSelectingHexCenterOnMap]);

  // Ref to track activeSideTab inside map click listener
  const activeSideTabRef = useRef(activeSideTab);
  useEffect(() => {
    activeSideTabRef.current = activeSideTab;
  }, [activeSideTab]);

  // Sync Store GPS with Address
  const syncStoreWithRealAddress = async (force: boolean = false) => {
    if (!realStoreAddress || isGeocodingStore) return;

    setIsGeocodingStore(true);
    try {
      const res = await fetch('/api/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: realStoreAddress }),
      });

      const data = await res.json();
      if (data && typeof data.lat === 'number' && typeof data.lon === 'number') {
        updateSettings({
          lojaLat: data.lat,
          lojaLon: data.lon,
        });

        if (leafletMapRef.current) {
          leafletMapRef.current.flyTo([data.lat, data.lon], 14, { duration: 1.5 });
        }
        setSaveSuccessMsg(`Localização da loja sincronizada com: ${realStoreAddress}`);
        setTimeout(() => setSaveSuccessMsg(null), 4000);
      } else if (force) {
        alert(`Não foi possível localizar as coordenadas para o endereço: "${realStoreAddress}". Você pode arrastar o pino azul da loja no mapa para a posição desejada.`);
      }
    } catch (err) {
      console.warn('Falha ao sincronizar endereço da loja:', err);
    } finally {
      setIsGeocodingStore(false);
    }
  };

  // Map Tile Engine
  const applyMapTheme = (theme: 'proprietario' | 'radar_vidro' | 'satelite' | 'escuro') => {
    const map = leafletMapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
      tileLayerRef.current = null;
    }

    if (theme === 'proprietario') {
      const tile = L.tileLayer('/api/map/tiles/{z}/{x}/{y}.png', {
        attribution: 'FastOrder Delivery &bull; Sistema de Aros Proprietário',
        maxZoom: 19,
        className: 'proprietario-tiles',
      }).addTo(map);
      tile.bringToBack();
      tileLayerRef.current = tile;
    } else if (theme === 'satelite') {
      const tile = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Satélite &bull; FastOrder',
        maxZoom: 18,
      }).addTo(map);
      tile.bringToBack();
      tileLayerRef.current = tile;
    } else if (theme === 'escuro') {
      const tile = L.tileLayer('/api/map/tiles/{z}/{x}/{y}.png', {
        attribution: 'FastOrder Delivery &bull; Radar Noturno',
        maxZoom: 19,
        className: 'dark-radar-tiles',
      }).addTo(map);
      tile.bringToBack();
      tileLayerRef.current = tile;
    }
  };

  useEffect(() => {
    applyMapTheme(mapTheme);
  }, [mapTheme]);

  // Main Calculation: combines Aros and Hexagon zones according to ModoZonas
  const calculateResultForCoords = (
    cLat: number,
    cLon: number,
    addressStr?: string,
    overrideMode?: DeliveryZoneMode,
    overrideHexagons?: DeliveryHexagonZone[],
    overrideTiers?: DeliveryRadiusTier[]
  ) => {
    const activeMode = overrideMode || modoZonas;
    const currentHexs = overrideHexagons || hexagons;
    const currentTiers = overrideTiers || tiers;

    const directKm = Math.round(haversineDistanceCoords(storeLat, storeLon, cLat, cLon) * 10) / 10;
    const sorted = [...currentTiers].sort((a, b) => a.distanciaKm - b.distanciaKm);
    const matchedRing = sorted.find((t) => t.distanciaKm >= directKm) || null;
    const maxTier = sorted[sorted.length - 1];

    const baseFee = matchedRing ? matchedRing.taxa : (maxTier ? maxTier.taxa : 25);
    const baseTempo = matchedRing ? matchedRing.tempoMin : (maxTier ? maxTier.tempoMin : 60);
    const isRingOutOfZone = !matchedRing;

    // Check Hexagons
    const matchedHex = findMatchingHexagon(cLat, cLon, currentHexs);

    let finalFee = baseFee;
    let finalTempo = baseTempo;
    let isOutOfZone = isRingOutOfZone;
    let isInsideHex = false;
    let isBlockedByHex = false;
    let hexReason: string | undefined = undefined;

    if (activeMode === 'aros') {
      // Clássico: aros circulares
      isOutOfZone = isRingOutOfZone;
      finalFee = baseFee;
      finalTempo = baseTempo;
      if (matchedHex) {
        isInsideHex = true;
        hexReason = `Ponto sobrepõe o hexágono ${matchedHex.nome}, mas o modo está em Aros Padrão.`;
      }
    } else if (activeMode === 'hexagono') {
      // Somente Hexágono: o aro circula normalmente no mapa, mas SOMENTE entrega dentro do hexágono!
      if (matchedHex) {
        isInsideHex = true;
        if (matchedHex.bloqueado) {
          isOutOfZone = true;
          isBlockedByHex = true;
          finalFee = 0;
          hexReason = `Região ${matchedHex.nome} bloqueada para entregas`;
        } else {
          isOutOfZone = false;
          finalFee = matchedHex.taxa;
          finalTempo = matchedHex.tempoMin || 50;
          hexReason = `Entregue dentro do Hexágono: ${matchedHex.nome} (Taxa: R$ ${matchedHex.taxa.toFixed(2).replace('.', ',')})`;
        }
      } else {
        // Fora de qualquer hexágono
        isOutOfZone = true;
        finalFee = 0;
        hexReason = 'Ponto fora de qualquer hexágono ativo. Entrega não permitida nesta modalidade.';
      }
    } else if (activeMode === 'hibrido') {
      // Híbrido: aro calcula normalmente, MAS se entrar no hexágono cobra a regra do hexágono!
      if (matchedHex) {
        isInsideHex = true;
        if (matchedHex.bloqueado) {
          isOutOfZone = true;
          isBlockedByHex = true;
          hexReason = `Região ${matchedHex.nome} com entrega bloqueada`;
        } else if (matchedHex.tipoPreco === 'adicional') {
          finalFee = baseFee + matchedHex.taxa;
          finalTempo = Math.max(baseTempo, matchedHex.tempoMin || baseTempo);
          isOutOfZone = false;
          hexReason = `Aro (R$ ${baseFee.toFixed(2).replace('.', ',')}) + Sobretaxa Regional ${matchedHex.nome} (+R$ ${matchedHex.taxa.toFixed(2).replace('.', ',')})`;
        } else {
          // Preço fixo regional
          finalFee = matchedHex.taxa;
          finalTempo = matchedHex.tempoMin || baseTempo;
          isOutOfZone = false;
          hexReason = `Taxa Especial da Região ${matchedHex.nome}: R$ ${matchedHex.taxa.toFixed(2).replace('.', ',')}`;
        }
      } else {
        // Fora do hexágono: usa o cálculo normal do aro
        isOutOfZone = isRingOutOfZone;
        finalFee = baseFee;
        finalTempo = baseTempo;
        hexReason = 'Fora dos hexágonos regionais: taxa calculada pelo aro padrão.';
      }
    }

    setCustomerPin({ lat: cLat, lon: cLon, address: addressStr });
    setSimResult({
      directKm,
      roadKm: Math.round(directKm * 1.38 * 10) / 10,
      matchedTier: matchedRing,
      matchedHexagon: matchedHex,
      isInsideHexagon: isInsideHex,
      isBlockedByHexagon: isBlockedByHex,
      isOutOfZone,
      fee: finalFee,
      tempoMin: finalTempo,
      hexagonReason: hexReason,
    });
  };

  // Re-calculate simulation when mode, hexagons, or tiers change
  useEffect(() => {
    if (customerPin) {
      calculateResultForCoords(customerPin.lat, customerPin.lon, customerPin.address);
    }
  }, [modoZonas, hexagons, tiers]);

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!leafletMapRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [storeLat, storeLon],
        zoom: 13,
        zoomControl: false,
      });

      L.control.zoom({ position: 'topright' }).addTo(map);

      // Layer Groups
      const circlesGroup = L.layerGroup().addTo(map);
      const labelsGroup = L.layerGroup().addTo(map);
      const hexGroup = L.layerGroup().addTo(map);

      circlesLayerGroupRef.current = circlesGroup;
      labelsLayerGroupRef.current = labelsGroup;
      hexagonsLayerGroupRef.current = hexGroup;
      leafletMapRef.current = map;

      applyMapTheme(mapTheme);

      // Map Click Handler
      map.on('click', (e: L.LeafletMouseEvent) => {
        const { lat, lng } = e.latlng;

        // If user is defining hexagon center
        if (isSelectingHexRef.current) {
          setHexLat(lat);
          setHexLon(lng);
          setIsSelectingHexCenterOnMap(false);
          setSaveSuccessMsg(`Centro do hexágono marcado em (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
          setTimeout(() => setSaveSuccessMsg(null), 3000);
          return;
        }

        // Regular click: only simulate pin if currently in the 'simulador' tab
        if (activeSideTabRef.current === 'simulador') {
          calculateResultForCoords(lat, lng, `Ponto no Mapa (${lat.toFixed(5)}, ${lng.toFixed(5)})`);
        } else if (activeSideTabRef.current === 'hexagonos') {
          setSelectedHexId(null);
        }
      });
    }

    return () => {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
    };
  }, []);

  // Update Store Marker & Center
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map) return;

    map.setView([storeLat, storeLon], 13);

    if (storeMarkerRef.current) {
      storeMarkerRef.current.remove();
    }

    const storeHtmlIcon = L.divIcon({
      className: 'custom-store-pin',
      html: `
        <div style="position: relative; display: flex; align-items: center; justify-content: center;">
          <div style="position: absolute; width: 44px; height: 44px; border-radius: 9999px; background: rgba(59, 130, 246, 0.25); animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
          <div style="width: 38px; height: 38px; border-radius: 50%; background: #2563EB; border: 3px solid #FFFFFF; box-shadow: 0 4px 14px rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center; color: white;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
          </div>
        </div>
      `,
      iconSize: [44, 44],
      iconAnchor: [22, 22],
    });

    const storeMarker = L.marker([storeLat, storeLon], {
      icon: storeHtmlIcon,
      draggable: true,
      title: realStoreNome,
    }).addTo(map);

    storeMarker.bindPopup(`
      <div style="font-family: sans-serif; padding: 4px; min-width: 180px;">
        <strong style="font-size: 13px; color: #1E293B;">🏢 ${realStoreNome}</strong>
        <p style="font-size: 11px; color: #64748B; margin: 3px 0 6px 0;">${realStoreAddress || 'Endereço da Loja'}</p>
        <span style="font-size: 10px; background: #EFF6FF; color: #2563EB; padding: 2px 8px; border-radius: 9999px; font-weight: 700;">
          Centro dos Aros de Entrega
        </span>
      </div>
    `);

    // Drag store marker to adjust coordinates
    storeMarker.on('dragend', (e) => {
      const newPos = (e.target as L.Marker).getLatLng();
      updateSettings({
        lojaLat: newPos.lat,
        lojaLon: newPos.lng,
      });
      setSaveSuccessMsg(`Localização da loja atualizada: (${newPos.lat.toFixed(5)}, ${newPos.lng.toFixed(5)})`);
      setTimeout(() => setSaveSuccessMsg(null), 3500);
    });

    storeMarkerRef.current = storeMarker;
  }, [storeLat, storeLon, realStoreNome, realStoreAddress]);

  // Render Concentric Circular Rings
  useEffect(() => {
    const map = leafletMapRef.current;
    const circlesGroup = circlesLayerGroupRef.current;
    const labelsGroup = labelsLayerGroupRef.current;
    if (!map || !circlesGroup || !labelsGroup) return;

    circlesGroup.clearLayers();
    labelsGroup.clearLayers();

    const sortedTiers = [...tiers].sort((a, b) => a.distanciaKm - b.distanciaKm);
    const reversed = [...sortedTiers].reverse();

    reversed.forEach((tier) => {
      const radiusMeters = tier.distanciaKm * 1000;
      const color = tier.cor || DEFAULT_RING_COLORS[sortedTiers.indexOf(tier) % DEFAULT_RING_COLORS.length];

      // Circular ring
      const circle = L.circle([storeLat, storeLon], {
        radius: radiusMeters,
        color: color,
        weight: 2.5,
        opacity: modoZonas === 'hexagono' ? 0.45 : 0.9,
        dashArray: modoZonas === 'hexagono' ? '6, 6' : undefined,
        fillColor: color,
        fillOpacity: modoZonas === 'hexagono' ? 0.05 : 0.12,
        interactive: false,
      });

      circle.addTo(circlesGroup);
    });

    // Draw Label Badges along horizontal axis
    sortedTiers.forEach((tier, index) => {
      const color = tier.cor || DEFAULT_RING_COLORS[index % DEFAULT_RING_COLORS.length];
      const radiusMeters = tier.distanciaKm * 1000;

      const latRad = (storeLat * Math.PI) / 180;
      const metersPerDegreeLon = 111320 * Math.cos(latRad);
      const deltaLon = radiusMeters / metersPerDegreeLon;

      const labelLat = storeLat;
      const labelLon = storeLon + deltaLon;

      const labelIcon = L.divIcon({
        className: 'custom-aro-badge',
        html: `
          <div style="
            transform: translate(-50%, -50%);
            display: inline-flex;
            align-items: center;
            background: #FFFFFF;
            border: 2px solid ${color};
            border-radius: 9999px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.18);
            padding: 3px 10px;
            font-family: sans-serif;
            white-space: nowrap;
            gap: 6px;
            cursor: pointer;
            opacity: ${modoZonas === 'hexagono' ? 0.6 : 1};
          ">
            <span style="font-size: 11px; font-weight: 800; color: #1E293B;">
              ${tier.distanciaKm.toLocaleString('pt-BR', { minimumFractionDigits: tier.distanciaKm % 1 === 0 ? 0 : 1 })} KM
            </span>
            <span style="font-size: 11px; font-weight: 900; color: ${color}; background: ${color}15; padding: 1px 6px; border-radius: 6px;">
              R$ ${tier.taxa.toFixed(2).replace('.', ',')}
            </span>
          </div>
        `,
        iconSize: [0, 0],
      });

      const labelMarker = L.marker([labelLat, labelLon], {
        icon: labelIcon,
        interactive: true,
      });

      labelMarker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        handleStartEditRing(tier);
        setActiveSideTab('aros');
      });

      labelMarker.bindTooltip(
        `<strong>${tier.nome || `Aro de ${tier.distanciaKm} km`}</strong><br/>Taxa: R$ ${tier.taxa.toFixed(2).replace('.', ',')}<br/>Tempo: ${tier.tempoMin} min<br/><span style="color:#f59e0b;font-weight:bold;font-size:10px;">✎ Clique para editar este aro</span>`,
        { direction: 'top' }
      );

      labelMarker.addTo(labelsGroup);
    });
  }, [tiers, storeLat, storeLon, modoZonas]);

  // Render Hexagons on Map
  useEffect(() => {
    const map = leafletMapRef.current;
    const hexGroup = hexagonsLayerGroupRef.current;
    if (!map || !hexGroup) return;

    hexGroup.clearLayers();

    hexagons.forEach((hex) => {
      const vertices = getHexagonVertices(hex.lat, hex.lon, hex.raioKm);
      const isSelected = hex.id === selectedHexId;
      const isEditing = hex.id === editingHexId;

      // Hexagon Polygon
      const polygon = L.polygon(vertices, {
        color: isSelected ? '#F59E0B' : hex.cor,
        weight: isSelected ? 4 : isEditing ? 3.5 : hex.ativa ? 2.5 : 1.5,
        opacity: isSelected ? 1 : hex.ativa ? 0.95 : 0.45,
        fillColor: isSelected ? '#F59E0B' : hex.cor,
        fillOpacity: isSelected
          ? 0.35
          : hex.ativa
          ? (hex.bloqueado ? 0.35 : 0.22)
          : 0.05,
        dashArray: hex.bloqueado ? '8, 6' : (!hex.ativa ? '5, 5' : undefined),
      });

      polygon.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        handleHexagonMapClick(hex);
      });

      polygon.bindTooltip(
        `<strong>${hex.nome}</strong><br/>Taxa: R$ ${hex.taxa.toFixed(2).replace('.', ',')}<br/>${
          hex.ativa ? '✓ Ativo (Clique para selecionar/editar)' : '✕ Inativo (Clique para ativar)'
        }`,
        { sticky: true }
      );

      polygon.addTo(hexGroup);

      // Center Handle: Clean and discrete, WITHOUT the price text cluttering the map visual
      const centerIcon = isSelected
        ? L.divIcon({
            className: 'custom-hex-center-handle-selected',
            html: `
              <div style="
                transform: translate(-50%, -50%);
                display: inline-flex;
                align-items: center;
                background: #FFFFFF;
                border: 2px solid #F59E0B;
                border-radius: 9999px;
                box-shadow: 0 4px 12px rgba(245, 158, 11, 0.45);
                padding: 2px 8px;
                gap: 4px;
                white-space: nowrap;
                font-family: sans-serif;
                cursor: pointer;
              ">
                <span style="font-size: 10px; color: #F59E0B; font-weight: 900;">⬢</span>
                <span style="font-size: 11px; font-weight: 800; color: #1E293B;">${hex.nome}</span>
              </div>
            `,
            iconSize: [0, 0],
          })
        : L.divIcon({
            className: 'custom-hex-center-handle',
            html: hex.bloqueado
              ? `
                <div style="
                  transform: translate(-50%, -50%);
                  width: 16px;
                  height: 16px;
                  border-radius: 50%;
                  background: #EF4444;
                  border: 2px solid #FFFFFF;
                  box-shadow: 0 1px 4px rgba(0,0,0,0.25);
                  display: flex;
                  align-items: center;
                  justify-content: center;
                  color: #FFFFFF;
                  font-size: 9px;
                  font-weight: 900;
                  cursor: pointer;
                " title="Área Bloqueada">✕</div>
              `
              : `
                <div style="
                  transform: translate(-50%, -50%);
                  width: 10px;
                  height: 10px;
                  border-radius: 50%;
                  background: ${hex.ativa ? hex.cor : '#94A3B8'};
                  border: 1.5px solid #FFFFFF;
                  box-shadow: 0 1px 4px rgba(0,0,0,0.2);
                  opacity: ${hex.ativa ? 0.85 : 0.35};
                  cursor: pointer;
                "></div>
              `,
            iconSize: [0, 0],
          });

      const centerMarker = L.marker([hex.lat, hex.lon], {
        icon: centerIcon,
        draggable: true,
        title: `Hexágono: ${hex.nome} (Clique para selecionar/editar)`,
      });

      centerMarker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        handleHexagonMapClick(hex);
      });

      // Drag center to move hexagon
      centerMarker.on('dragend', (e) => {
        const newPos = (e.target as L.Marker).getLatLng();
        handleUpdateHexagonCoords(hex.id, newPos.lat, newPos.lng);
      });

      centerMarker.addTo(hexGroup);
    });
  }, [hexagons, editingHexId, selectedHexId]);

  // Customer Pin & Connection Line (only visible when in 'simulador' tab)
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map) return;

    if (!customerPin || activeSideTab !== 'simulador') {
      if (customerMarkerRef.current) {
        customerMarkerRef.current.remove();
        customerMarkerRef.current = null;
      }
      if (distanceLineRef.current) {
        distanceLineRef.current.remove();
        distanceLineRef.current = null;
      }
      return;
    }

    const custHtmlIcon = L.divIcon({
      className: 'custom-customer-pin',
      html: `
        <div style="position: relative; display: flex; align-items: center; justify-content: center;">
          <div style="position: absolute; width: 36px; height: 36px; border-radius: 9999px; background: rgba(239, 68, 68, 0.35); animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
          <div style="width: 32px; height: 32px; border-radius: 50%; background: #EF4444; border: 3px solid #FFFFFF; box-shadow: 0 4px 14px rgba(239,68,68,0.4); display: flex; align-items: center; justify-content: center; color: white;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
          </div>
        </div>
      `,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });

    if (customerMarkerRef.current) {
      customerMarkerRef.current.setLatLng([customerPin.lat, customerPin.lon]);
    } else {
      customerMarkerRef.current = L.marker([customerPin.lat, customerPin.lon], {
        icon: custHtmlIcon,
        draggable: true,
      }).addTo(map);

      customerMarkerRef.current.on('dragend', (e) => {
        const newPos = (e.target as L.Marker).getLatLng();
        calculateResultForCoords(newPos.lat, newPos.lng, `Ponto Manual (${newPos.lat.toFixed(5)}, ${newPos.lng.toFixed(5)})`);
      });
    }

    // Line from Store to Customer Pin
    if (distanceLineRef.current) {
      distanceLineRef.current.setLatLngs([
        [storeLat, storeLon],
        [customerPin.lat, customerPin.lon],
      ]);
    } else {
      distanceLineRef.current = L.polyline(
        [
          [storeLat, storeLon],
          [customerPin.lat, customerPin.lon],
        ],
        {
          color: '#EF4444',
          weight: 2.5,
          dashArray: '6, 8',
          opacity: 0.8,
        }
      ).addTo(map);
    }
  }, [customerPin, storeLat, storeLon, activeSideTab]);

  // Geocode address in simulation
  const handleSearchCustomerAddress = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchAddress.trim()) return;

    setIsGeocoding(true);
    try {
      const res = await fetch('/api/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: searchAddress }),
      });

      const data = await res.json();
      if (data && data.lat && data.lon) {
        calculateResultForCoords(data.lat, data.lon, data.name || searchAddress);

        const map = leafletMapRef.current;
        if (map) {
          const bounds = L.latLngBounds([
            [storeLat, storeLon],
            [data.lat, data.lon],
          ]);
          map.fitBounds(bounds, { padding: [60, 60], maxZoom: 15 });
        }
      } else {
        alert('Endereço não localizado com precisão. Tente incluir rua, número, bairro e cidade, ou clique diretamente no mapa para marcar o pino.');
      }
    } catch (err) {
      console.error('Erro na geocodificação:', err);
      alert('Não foi possível geocodificar o endereço neste momento. Clique diretamente no mapa para testar.');
    } finally {
      setIsGeocoding(false);
    }
  };

  // Center on store
  const handleCenterOnStore = async () => {
    const map = leafletMapRef.current;
    if (map) {
      map.flyTo([storeLat, storeLon], 14, { duration: 1.2 });
    }
  };

  // Locate current GPS
  const handleLocateMe = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          calculateResultForCoords(latitude, longitude, 'Minha Localização GPS Atual');
          if (leafletMapRef.current) {
            leafletMapRef.current.flyTo([latitude, longitude], 15);
          }
        },
        (err) => {
          alert(`Erro ao obter localização GPS: ${err.message}`);
        }
      );
    } else {
      alert('Geolocalização não suportada no seu navegador.');
    }
  };

  // Add new Ring
  const handleAddRing = (e: React.FormEvent) => {
    e.preventDefault();
    const km = parseFloat(newRingKm.replace(',', '.'));
    const taxa = parseFloat(newRingTaxa.replace(',', '.'));
    const tempo = parseInt(newRingTempo, 10) || 35;

    if (isNaN(km) || km <= 0) {
      alert('Informe uma distância válida em KM.');
      return;
    }
    if (isNaN(taxa) || taxa < 0) {
      alert('Informe um valor de taxa válido.');
      return;
    }

    const exists = tiers.some((t) => Math.abs(t.distanciaKm - km) < 0.05);
    if (exists) {
      alert(`Já existe um aro configurado para aproximadamente ${km} km.`);
      return;
    }

    const newTier: DeliveryRadiusTier = {
      distanciaKm: km,
      taxa,
      tempoMin: tempo,
      cor: newRingCor,
      nome: `Aro ${tiers.length + 1} (Até ${km} km)`,
    };

    const updated = [...tiers, newTier].sort((a, b) => a.distanciaKm - b.distanciaKm);
    setTiers(updated);
    setNewRingKm('');
    setNewRingTaxa('');

    const nextColorIndex = updated.length % DEFAULT_RING_COLORS.length;
    setNewRingCor(DEFAULT_RING_COLORS[nextColorIndex]);
  };

  const handleRemoveRing = (distanciaKm: number) => {
    if (tiers.length <= 1) {
      setSaveSuccessMsg('Atenção: É necessário manter pelo menos 1 aro de entrega.');
      setTimeout(() => setSaveSuccessMsg(null), 3000);
      return;
    }
    const updated = tiers.filter((t) => t.distanciaKm !== distanciaKm);
    setTiers(updated);
    updateSettings({ deliveryTiers: updated });
    if (editingTierKm === distanciaKm) {
      setEditingTierKm(null);
    }
    setSaveSuccessMsg('Aro de entrega removido!');
    setTimeout(() => setSaveSuccessMsg(null), 2500);
  };

  // Start Editing an Active Ring (Aro)
  const handleStartEditRing = (tier: DeliveryRadiusTier) => {
    setEditingTierKm(tier.distanciaKm);
    setEditTierKmInput(tier.distanciaKm.toString());
    setEditTierTaxaInput(tier.taxa.toFixed(2));
    setEditTierTempoInput(tier.tempoMin.toString());
    setEditTierCorInput(tier.cor || DEFAULT_RING_COLORS[0]);
    setEditTierNomeInput(tier.nome || `Aro (Até ${tier.distanciaKm} km)`);
  };

  // Cancel Editing Ring
  const handleCancelEditRing = () => {
    setEditingTierKm(null);
  };

  // Save Edited Active Ring
  const handleSaveEditRing = () => {
    if (editingTierKm === null) return;
    const newKm = parseFloat(editTierKmInput.replace(',', '.'));
    const newTaxa = parseFloat(editTierTaxaInput.replace(',', '.'));
    const newTempo = parseInt(editTierTempoInput, 10);

    if (isNaN(newKm) || newKm <= 0) {
      alert('Por favor, informe uma distância válida maior que 0.');
      return;
    }
    if (isNaN(newTaxa) || newTaxa < 0) {
      alert('Por favor, informe uma taxa de entrega válida.');
      return;
    }

    // Conflict check if distance was changed to another existing tier's distance
    const hasConflict = tiers.some((t) => Math.abs(t.distanciaKm - newKm) < 0.05 && Math.abs(t.distanciaKm - editingTierKm) >= 0.05);
    if (hasConflict) {
      alert(`Já existe um aro configurado para ${newKm} KM. Escolha uma distância diferente.`);
      return;
    }

    const updated = tiers.map((t) => {
      if (Math.abs(t.distanciaKm - editingTierKm) < 0.05) {
        return {
          ...t,
          distanciaKm: newKm,
          taxa: newTaxa,
          tempoMin: isNaN(newTempo) || newTempo <= 0 ? 40 : newTempo,
          cor: editTierCorInput || t.cor,
          nome: editTierNomeInput.trim() || `Aro (Até ${newKm} km)`,
        };
      }
      return t;
    }).sort((a, b) => a.distanciaKm - b.distanciaKm);

    setTiers(updated);
    updateSettings({ deliveryTiers: updated });
    setEditingTierKm(null);
    setSaveSuccessMsg(`Aro de ${newKm} KM atualizado com sucesso!`);
    setTimeout(() => setSaveSuccessMsg(null), 3000);
  };

  // Delete all inactive hexagons in one click
  const handleRemoveInactiveHexagons = () => {
    const inactives = hexagons.filter((h) => !h.ativa);
    if (inactives.length === 0) {
      alert('Não há hexágonos inativos no momento.');
      return;
    }

    if (!confirm(`Deseja remover definitivamente todos os ${inactives.length} hexágono(s) inativo(s)?`)) {
      return;
    }

    const remaining = hexagons.filter((h) => h.ativa);
    setHexagons(remaining);
    updateSettings({ deliveryHexagons: remaining });

    if (selectedHexId && inactives.some((h) => h.id === selectedHexId)) {
      setSelectedHexId(null);
    }

    setSaveSuccessMsg(`${inactives.length} hexágono(s) inativo(s) removido(s) com sucesso!`);
    setTimeout(() => setSaveSuccessMsg(null), 3000);
  };

  const handleLoadPreset = (preset: 'foody' | 'urbano') => {
    const selected = preset === 'foody' ? PRESET_FOODY_TIERS : PRESET_URBANO_TIERS;
    setTiers(selected);
  };

  // Change Delivery Mode
  const handleSetModoZonas = (newMode: DeliveryZoneMode) => {
    setModoZonas(newMode);
    updateSettings({ deliveryModoZonas: newMode });
    setSaveSuccessMsg(
      newMode === 'aros'
        ? 'Modo Aros Circulares ativado!'
        : newMode === 'hexagono'
        ? 'Modo Somente Hexágonos ativado (entregas restritas aos hexágonos)!'
        : 'Modo Híbrido ativado (Aro circular + sobretaxa/regras de hexágono)!'
    );
    setTimeout(() => setSaveSuccessMsg(null), 3500);
  };

  // Update Hexagon Coordinates on Drag
  const handleUpdateHexagonCoords = (hexId: string, newLat: number, newLon: number) => {
    const updated = hexagons.map((h) => (h.id === hexId ? { ...h, lat: newLat, lon: newLon } : h));
    setHexagons(updated);
    updateSettings({ deliveryHexagons: updated });
    setSaveSuccessMsg('Posição do hexágono atualizada!');
    setTimeout(() => setSaveSuccessMsg(null), 2500);
  };

  // Toggle Hexagon active status
  const handleToggleHexagonActive = (hexId: string, forceState?: boolean) => {
    const updated = hexagons.map((h) =>
      h.id === hexId ? { ...h, ativa: forceState !== undefined ? forceState : !h.ativa } : h
    );
    setHexagons(updated);
    updateSettings({ deliveryHexagons: updated });
    const target = updated.find((h) => h.id === hexId);
    if (target) {
      setSaveSuccessMsg(`${target.nome} ${target.ativa ? 'ATIVADO' : 'DESATIVADO'}`);
      setTimeout(() => setSaveSuccessMsg(null), 2000);
    }
  };

  // Hexagon click on map: activates if inactive, opens quick inspector
  const handleHexagonMapClick = (hex: DeliveryHexagonZone) => {
    setSelectedHexId(hex.id);
    setQuickEditPrice(hex.taxa.toFixed(2));
    setQuickEditName(hex.nome);

    // If currently inactive, activate immediately: "ao clicar eles vai ativando"
    if (!hex.ativa) {
      const updated = hexagons.map((h) => (h.id === hex.id ? { ...h, ativa: true } : h));
      setHexagons(updated);
      updateSettings({ deliveryHexagons: updated });
      setSaveSuccessMsg(`⬢ ${hex.nome} ATIVADO para entregas! (Taxa: R$ ${hex.taxa.toFixed(2).replace('.', ',')})`);
      setTimeout(() => setSaveSuccessMsg(null), 2500);
    }
  };

  // Quick price update for selected hexagon: "mas ao clicar nele deve ter a possibilidade de trocar o valor do hexágono selecionado"
  const handleUpdateSelectedHexPrice = (newPriceNum: number) => {
    if (!selectedHexId) return;
    const rounded = Math.max(0, Math.round(newPriceNum * 100) / 100);
    const updated = hexagons.map((h) =>
      h.id === selectedHexId ? { ...h, taxa: rounded } : h
    );
    setHexagons(updated);
    updateSettings({ deliveryHexagons: updated });
    setQuickEditPrice(rounded.toFixed(2));
    setSaveSuccessMsg(`Valor do hexágono atualizado para R$ ${rounded.toFixed(2).replace('.', ',')}`);
    setTimeout(() => setSaveSuccessMsg(null), 2500);
  };

  const handleSaveQuickPrice = () => {
    if (!selectedHexId) return;
    const parsed = parseFloat(quickEditPrice.replace(',', '.'));
    if (isNaN(parsed) || parsed < 0) {
      alert('Informe um valor de taxa válido.');
      return;
    }
    handleUpdateSelectedHexPrice(parsed);
  };

  const handleStepSelectedHexPrice = (delta: number) => {
    if (!selectedHex) return;
    handleUpdateSelectedHexPrice(Math.max(0, selectedHex.taxa + delta));
  };

  const handleRestoreHexRingPrice = (hex: DeliveryHexagonZone) => {
    let targetPrice = hex.taxaOriginalAro;
    if (targetPrice === undefined) {
      const dist = haversineDistanceCoords(storeLat, storeLon, hex.lat, hex.lon);
      const sortedTiers = [...tiers].sort((a, b) => a.distanciaKm - b.distanciaKm);
      const matched = sortedTiers.find((t) => t.distanciaKm >= dist) || sortedTiers[sortedTiers.length - 1];
      targetPrice = matched ? matched.taxa : 10;
    }
    handleUpdateSelectedHexPrice(targetPrice);
    setSaveSuccessMsg(`Preço restaurado para o padrão do aro (R$ ${targetPrice.toFixed(2).replace('.', ',')})`);
    setTimeout(() => setSaveSuccessMsg(null), 2500);
  };

  const handleExecuteGenerateHoneycomb = () => {
    const generated = generateHexagonHoneycombGrid({
      centerLat: storeLat,
      centerLon: storeLon,
      hexagonRadiusKm: honeycombHexRadiusKm,
      circleRadiusKm: honeycombCircleRadiusKm,
      tiers: tiers,
      initialActive: honeycombInitialActive,
    });

    if (generated.length === 0) {
      alert('Nenhum hexágono pôde ser gerado com estes parâmetros.');
      return;
    }

    const finalList = honeycombReplaceMode === 'replace' ? generated : [...hexagons, ...generated];

    setHexagons(finalList);
    updateSettings({
      deliveryHexagons: finalList,
      deliveryModoZonas: 'hexagono',
    });
    setModoZonas('hexagono');
    setShowFillHoneycombModal(false);
    setActiveSideTab('hexagonos');

    setSaveSuccessMsg(
      `Grade gerada com ${generated.length} hexágonos cobrindo a área de ${honeycombCircleRadiusKm} km! Modo Somente Hexágono ativo.`
    );
    setTimeout(() => setSaveSuccessMsg(null), 4000);
  };

  const handleActivateAllHexagons = () => {
    const updated = hexagons.map((h) => ({ ...h, ativa: true }));
    setHexagons(updated);
    updateSettings({ deliveryHexagons: updated });
    setSaveSuccessMsg(`Todos os ${hexagons.length} hexágonos foram ATIVADOS!`);
    setTimeout(() => setSaveSuccessMsg(null), 2500);
  };

  const handleDeactivateAllHexagons = () => {
    const updated = hexagons.map((h) => ({ ...h, ativa: false }));
    setHexagons(updated);
    updateSettings({ deliveryHexagons: updated });
    setSaveSuccessMsg(`Todos os ${hexagons.length} hexágonos foram DESATIVADOS!`);
    setTimeout(() => setSaveSuccessMsg(null), 2500);
  };

  const handleResetAllHexagonsToRingPrices = () => {
    const sortedTiers = [...tiers].sort((a, b) => a.distanciaKm - b.distanciaKm);
    const updated = hexagons.map((h) => {
      let defaultFee = h.taxaOriginalAro;
      if (defaultFee === undefined) {
        const dist = haversineDistanceCoords(storeLat, storeLon, h.lat, h.lon);
        const matched = sortedTiers.find((t) => t.distanciaKm >= dist) || sortedTiers[sortedTiers.length - 1];
        defaultFee = matched ? matched.taxa : 10;
      }
      return { ...h, taxa: defaultFee };
    });
    setHexagons(updated);
    updateSettings({ deliveryHexagons: updated });
    setSaveSuccessMsg(`Todos os hexágonos foram restaurados para o padrão de preço dos aros!`);
    setTimeout(() => setSaveSuccessMsg(null), 3000);
  };

  const handleClearAllHexagons = () => {
    if (!confirm('Deseja excluir todos os hexágonos cadastrados?')) return;
    setHexagons([]);
    updateSettings({ deliveryHexagons: [] });
    setSelectedHexId(null);
    setSaveSuccessMsg('Todos os hexágonos foram excluídos.');
    setTimeout(() => setSaveSuccessMsg(null), 2500);
  };

  // Delete Hexagon
  const handleDeleteHexagon = (hexId: string) => {
    const updated = hexagons.filter((h) => h.id !== hexId);
    setHexagons(updated);
    updateSettings({ deliveryHexagons: updated });
    if (editingHexId === hexId) {
      handleCancelHexForm();
    }
    setConfirmDeleteHexId(null);
    setSaveSuccessMsg('Zona hexagonal excluída com sucesso!');
    setTimeout(() => setSaveSuccessMsg(null), 3000);
  };

  // Focus Hexagon on Map
  const handleFocusHexagon = (hex: DeliveryHexagonZone) => {
    if (leafletMapRef.current) {
      leafletMapRef.current.flyTo([hex.lat, hex.lon], 14, { duration: 1.2 });
    }
  };

  // Start Hexagon Form (Create or Edit)
  const handleOpenCreateHexagon = () => {
    setIsCreatingHexagon(true);
    setEditingHexId(null);
    setHexNome('');
    setHexDescricao('');
    setHexRaioKm('2.0');
    setHexTaxa('12.00');
    setHexTipoPreco('fixo');
    setHexTempoMin('50');
    setHexBloqueado(false);
    setHexCor(HEXAGON_COLORS[hexagons.length % HEXAGON_COLORS.length]);
    // default center near store with small offset
    setHexLat(storeLat + 0.008);
    setHexLon(storeLon + 0.008);
    setIsSelectingHexCenterOnMap(false);
  };

  const handleOpenEditHexagon = (hex: DeliveryHexagonZone) => {
    setIsCreatingHexagon(true);
    setEditingHexId(hex.id);
    setHexNome(hex.nome);
    setHexDescricao(hex.descricao || '');
    setHexRaioKm(hex.raioKm.toString());
    setHexTaxa(hex.taxa.toFixed(2));
    setHexTipoPreco(hex.tipoPreco);
    setHexTempoMin(hex.tempoMin ? hex.tempoMin.toString() : '50');
    setHexBloqueado(!!hex.bloqueado);
    setHexCor(hex.cor);
    setHexLat(hex.lat);
    setHexLon(hex.lon);
    setIsSelectingHexCenterOnMap(false);
    handleFocusHexagon(hex);
  };

  const handleCancelHexForm = () => {
    setIsCreatingHexagon(false);
    setEditingHexId(null);
    setIsSelectingHexCenterOnMap(false);
  };

  // Save Hexagon
  const handleSaveHexagon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hexNome.trim()) {
      alert('Informe um nome para a região hexagonal.');
      return;
    }

    const raio = parseFloat(hexRaioKm.replace(',', '.'));
    const taxa = parseFloat(hexTaxa.replace(',', '.'));
    const tempo = parseInt(hexTempoMin, 10) || 45;

    if (isNaN(raio) || raio <= 0) {
      alert('Informe um raio válido em KM.');
      return;
    }
    if (isNaN(taxa) || taxa < 0) {
      alert('Informe um valor de taxa válido.');
      return;
    }

    const finalLat = hexLat !== null ? hexLat : storeLat;
    const finalLon = hexLon !== null ? hexLon : storeLon;

    let updatedList: DeliveryHexagonZone[];

    if (editingHexId) {
      updatedList = hexagons.map((h) =>
        h.id === editingHexId
          ? {
              ...h,
              nome: hexNome.trim(),
              descricao: hexDescricao.trim() || undefined,
              raioKm: raio,
              taxa,
              tipoPreco: hexTipoPreco,
              tempoMin: tempo,
              bloqueado: hexBloqueado,
              cor: hexCor,
              lat: finalLat,
              lon: finalLon,
            }
          : h
      );
    } else {
      const newHex: DeliveryHexagonZone = {
        id: `hex-${Date.now()}`,
        nome: hexNome.trim(),
        descricao: hexDescricao.trim() || undefined,
        raioKm: raio,
        taxa,
        tipoPreco: hexTipoPreco,
        tempoMin: tempo,
        bloqueado: hexBloqueado,
        cor: hexCor,
        lat: finalLat,
        lon: finalLon,
        ativa: true,
      };
      updatedList = [...hexagons, newHex];
    }

    setHexagons(updatedList);
    updateSettings({ deliveryHexagons: updatedList });
    handleCancelHexForm();
    setSaveSuccessMsg(editingHexId ? 'Hexágono atualizado com sucesso!' : 'Novo hexágono criado com sucesso!');
    setTimeout(() => setSaveSuccessMsg(null), 3000);
  };

  // Save All (Tiers & Hexagons & Mode) to Settings
  const handleSaveAllSettings = () => {
    setIsSaving(true);
    updateSettings({
      deliveryTiers: tiers,
      deliveryHexagons: hexagons,
      deliveryModoZonas: modoZonas,
    });
    setTimeout(() => {
      setIsSaving(false);
      setSaveSuccessMsg('Todas as configurações de aros e hexágonos foram salvas!');
      setTimeout(() => setSaveSuccessMsg(null), 3000);
    }, 400);
  };

  return (
    <div className="flex flex-col h-full bg-stone-100 overflow-hidden select-none">
      {/* Top Header Controls Bar */}
      <header className="bg-white border-b border-stone-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-2xs z-20">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center font-black">
            <Layers size={18} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold text-stone-900 leading-none">
                Aros & Hexágonos de Entrega
              </h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 uppercase tracking-wider">
                Geozonas
              </span>
            </div>
            <p className="text-[11px] text-stone-500 mt-0.5 truncate max-w-sm">
              Cobrança por KM circular ou zonas hexagonais para dificuldades regionais
            </p>
          </div>
        </div>

        {/* Mode Selector Pill */}
        <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-xl border border-stone-200">
          <span className="text-[10px] uppercase font-bold text-stone-500 px-2 flex items-center gap-1">
            Modo:
          </span>
          <button
            type="button"
            onClick={() => handleSetModoZonas('aros')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              modoZonas === 'aros'
                ? 'bg-amber-600 text-white shadow-2xs'
                : 'text-stone-600 hover:text-stone-900 bg-white/60'
            }`}
            title="Aros Circulares: Cobrança clássica por KM concêntrico"
          >
            <span>⭕ Aros</span>
          </button>
          <button
            type="button"
            onClick={() => handleSetModoZonas('hexagono')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              modoZonas === 'hexagono'
                ? 'bg-purple-600 text-white shadow-2xs'
                : 'text-stone-600 hover:text-stone-900 bg-white/60'
            }`}
            title="Somente Hexágono: Circula com o aro normalmente mas SOMENTE realiza entregas dentro dos hexágonos cadastrados"
          >
            <span>⬢ Somente Hexágono</span>
          </button>
          <button
            type="button"
            onClick={() => handleSetModoZonas('hibrido')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              modoZonas === 'hibrido'
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'text-stone-600 hover:text-stone-900 bg-white/60'
            }`}
            title="Híbrido: Aro calcula normalmente, mas se o pino entrar no hexágono cobra a regra e taxa especial configurada"
          >
            <span>⚡ Híbrido (Aro + Hexágono)</span>
          </button>
        </div>

        {/* Map Layers Engine Switcher & Utility Actions */}
        <div className="flex items-center gap-2">
          {/* Map theme switcher */}
          <div className="flex items-center bg-stone-100 p-1 rounded-xl border border-stone-200">
            <button
              type="button"
              onClick={() => setMapTheme('proprietario')}
              className={`px-2 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${
                mapTheme === 'proprietario'
                  ? 'bg-white text-stone-900 shadow-2xs font-bold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
              title="Mapa Claro"
            >
              Padrão
            </button>
            <button
              type="button"
              onClick={() => setMapTheme('radar_vidro')}
              className={`px-2 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${
                mapTheme === 'radar_vidro'
                  ? 'bg-amber-600 text-white shadow-2xs font-bold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
              title="Radar de Vidro Puro"
            >
              Radar Vidro
            </button>
            <button
              type="button"
              onClick={() => setMapTheme('satelite')}
              className={`px-2 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${
                mapTheme === 'satelite'
                  ? 'bg-white text-stone-900 shadow-2xs font-bold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
              title="Visão de Satélite"
            >
              Satélite
            </button>
            <button
              type="button"
              onClick={() => setMapTheme('escuro')}
              className={`px-2 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${
                mapTheme === 'escuro'
                  ? 'bg-stone-900 text-white shadow-2xs font-bold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
              title="Radar Noturno"
            >
              Escuro
            </button>
          </div>

          <button
            onClick={handleCenterOnStore}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-stone-50 text-stone-700 border border-stone-300 text-xs font-semibold transition-colors cursor-pointer shadow-xs"
            title="Centralizar o mapa na localização da loja"
          >
            <Crosshair size={14} className="text-blue-600" />
            <span>Centralizar Loja</span>
          </button>

          <button
            onClick={() => syncStoreWithRealAddress(true)}
            disabled={isGeocodingStore || !realStoreAddress}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-semibold transition-colors cursor-pointer shadow-xs disabled:opacity-50"
            title="Re-sincronizar coordenadas geográficas com os Dados da Loja"
          >
            <RefreshCw size={13} className={`text-amber-700 ${isGeocodingStore ? 'animate-spin' : ''}`} />
            <span>Sincronizar Endereço</span>
          </button>

          <button
            onClick={handleLocateMe}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-stone-50 text-stone-700 border border-stone-300 text-xs font-semibold transition-colors cursor-pointer shadow-xs"
            title="Sua localização atual via GPS"
          >
            <Navigation size={14} className="text-emerald-600" />
            <span>Meu GPS</span>
          </button>

          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-1.5 rounded-xl bg-white hover:bg-stone-100 text-stone-600 border border-stone-200 text-xs transition-colors cursor-pointer"
            title={isFullscreen ? 'Reduzir tela' : 'Tela cheia'}
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>
      </header>

      {/* Save Success Alert Banner */}
      {saveSuccessMsg && (
        <div className="bg-emerald-600 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between shadow-sm shrink-0 animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} />
            <span>{saveSuccessMsg}</span>
          </div>
          <button onClick={() => setSaveSuccessMsg(null)} className="text-emerald-100 hover:text-white cursor-pointer">
            &times;
          </button>
        </div>
      )}

      {/* Selecting Hexagon Center Floating Banner */}
      {isSelectingHexCenterOnMap && (
        <div className="bg-purple-700 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between shadow-md shrink-0 animate-pulse">
          <div className="flex items-center gap-2">
            <MapPin size={16} />
            <span>📍 Modo de Posicionamento: Clique em qualquer local do mapa para definir o centro do hexágono!</span>
          </div>
          <button
            onClick={() => setIsSelectingHexCenterOnMap(false)}
            className="px-2 py-0.5 rounded-md bg-purple-900/60 hover:bg-purple-900 text-white text-[11px] cursor-pointer"
          >
            Cancelar
          </button>
        </div>
      )}

      {/* Main Workspace Layout (Map + Sidebar) */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* Left / Main: The Interactive Leaflet Map */}
        <div
          className={`flex-1 h-full w-full relative transition-colors duration-300 flex flex-col ${
            mapTheme === 'radar_vidro'
              ? 'glass-radar-container'
              : mapTheme === 'escuro'
              ? 'bg-slate-950'
              : 'bg-stone-100'
          }`}
        >
          {/* Top Banner when in Hexagon Only Mode */}
          {modoZonas === 'hexagono' && (
            <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-purple-950 text-white px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2 border-b border-purple-700/60 shrink-0 z-[1001] shadow-sm">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-400 animate-ping shrink-0" />
                <span className="font-black text-purple-200 uppercase tracking-wider text-[11px]">
                  Modo Somente Hexágono:
                </span>
                <span className="text-purple-100 text-[11px] hidden sm:inline">
                  O aro circula normalmente, mas a entrega é autorizada <strong>exclusivamente</strong> dentro dos hexágonos cadastrados!
                </span>
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setShowFillHoneycombModal(true)}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-900 font-extrabold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer transition-all hover:scale-105"
                >
                  <Sparkles size={13} className="text-stone-900" />
                  <span>Preencher Círculo com Hexágonos</span>
                </button>
              </div>
            </div>
          )}

          <div className="flex-1 w-full h-full relative">
            <div ref={mapContainerRef} className="w-full h-full" style={{ minHeight: '400px' }} />

            {/* Floating Instruction Chip over Map */}
            <div className="absolute top-3 left-3 z-[1000] pointer-events-none">
              <div className="bg-white/95 backdrop-blur-md px-3.5 py-2 rounded-xl shadow-md border border-stone-200/80 text-xs font-medium text-stone-700 flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 animate-pulse ${
                    modoZonas === 'hexagono'
                      ? 'bg-purple-600'
                      : modoZonas === 'hibrido'
                      ? 'bg-emerald-600'
                      : 'bg-amber-500'
                  }`}
                />
                <span>
                  {modoZonas === 'hexagono'
                    ? '⬢ Clique em qualquer hexágono para ativá-lo ou alterar seu valor.'
                    : '💡 Clique no mapa para testar um pino de cliente ou use a busca ao lado.'}
                </span>
              </div>
            </div>

            {/* Floating Selected Hexagon Inspector over Map */}
            {selectedHex ? (
              <div className="absolute bottom-4 left-4 z-[1000] bg-white/98 backdrop-blur-md p-3.5 rounded-2xl shadow-2xl border-2 border-amber-400 max-w-sm w-[340px] space-y-2.5 animate-fade-in">
                <div className="flex items-center justify-between pb-2 border-b border-stone-100">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-5 h-5 rounded-md flex items-center justify-center text-white text-[11px] font-black shrink-0 shadow-xs"
                      style={{ backgroundColor: selectedHex.cor }}
                    >
                      ⬢
                    </span>
                    <div>
                      <h4 className="text-xs font-bold text-stone-900 leading-tight">
                        {selectedHex.nome}
                      </h4>
                      <span className="text-[10px] text-stone-500 block">
                        {selectedHex.aroOrigem ? `${selectedHex.aroOrigem}` : 'Raio concêntrico'}
                        {selectedHex.distanciaKm ? ` • ${selectedHex.distanciaKm.toFixed(1)} km da loja` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleHexagonActive(selectedHex.id)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                        selectedHex.ativa
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                          : 'bg-stone-100 text-stone-500 border-stone-300 hover:bg-stone-200'
                      }`}
                      title="Ativar/Desativar este hexágono para entregas"
                    >
                      {selectedHex.ativa ? '✓ Ativo' : '✕ Inativo'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedHexId(null)}
                      className="text-stone-400 hover:text-stone-700 p-1 cursor-pointer"
                      title="Fechar inspetor"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>

                {/* Price Override Controls */}
                <div className="bg-amber-50/70 p-2.5 rounded-xl border border-amber-200/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-stone-800 flex items-center gap-1">
                      <DollarSign size={13} className="text-amber-600" />
                      Valor da Entrega:
                    </span>
                    {selectedHex.taxaOriginalAro !== undefined &&
                      Math.abs(selectedHex.taxa - selectedHex.taxaOriginalAro) > 0.01 && (
                        <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-200 text-amber-900">
                          Preço Alterado
                        </span>
                      )}
                  </div>

                  {/* Price input + Quick Steppers */}
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-stone-400">
                        R$
                      </span>
                      <input
                        type="text"
                        value={quickEditPrice}
                        onChange={(e) => setQuickEditPrice(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveQuickPrice();
                          }
                        }}
                        className="w-full pl-8 pr-2 py-1 rounded-lg border border-amber-300 text-sm font-black text-stone-900 bg-white focus:ring-1 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={handleSaveQuickPrice}
                      className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-stone-900 font-bold text-xs cursor-pointer shadow-xs transition-colors"
                    >
                      Salvar
                    </button>
                  </div>

                  {/* Increment / Decrement Stepper Buttons */}
                  <div className="grid grid-cols-4 gap-1">
                    <button
                      type="button"
                      onClick={() => handleStepSelectedHexPrice(-1.0)}
                      className="py-1 px-1.5 rounded bg-white hover:bg-stone-50 border border-stone-200 text-[10px] font-bold text-stone-700 cursor-pointer text-center"
                      title="Diminuir R$ 1,00"
                    >
                      - R$ 1,00
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStepSelectedHexPrice(-0.5)}
                      className="py-1 px-1.5 rounded bg-white hover:bg-stone-50 border border-stone-200 text-[10px] font-bold text-stone-700 cursor-pointer text-center"
                      title="Diminuir R$ 0,50"
                    >
                      - R$ 0,50
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStepSelectedHexPrice(+0.5)}
                      className="py-1 px-1.5 rounded bg-white hover:bg-stone-50 border border-stone-200 text-[10px] font-bold text-stone-700 cursor-pointer text-center"
                      title="Aumentar R$ 0,50"
                    >
                      + R$ 0,50
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStepSelectedHexPrice(+1.0)}
                      className="py-1 px-1.5 rounded bg-white hover:bg-stone-50 border border-stone-200 text-[10px] font-bold text-stone-700 cursor-pointer text-center"
                      title="Aumentar R$ 1,00"
                    >
                      + R$ 1,00
                    </button>
                  </div>

                  {/* Restore Circle Ring Pattern Button */}
                  {selectedHex.taxaOriginalAro !== undefined &&
                    Math.abs(selectedHex.taxa - selectedHex.taxaOriginalAro) > 0.01 && (
                      <button
                        type="button"
                        onClick={() => handleRestoreHexRingPrice(selectedHex)}
                        className="w-full py-1 px-2 rounded-lg bg-amber-100/70 hover:bg-amber-100 text-amber-900 border border-amber-300/80 text-[10px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <RotateCcw size={11} />
                        <span>
                          Restaurar Preço Padrão do Aro (R$ {selectedHex.taxaOriginalAro.toFixed(2).replace('.', ',')})
                        </span>
                      </button>
                    )}
                </div>

                <div className="flex items-center justify-between text-[10px] text-stone-500 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleOpenEditHexagon(selectedHex)}
                    className="text-purple-700 hover:text-purple-900 font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Edit2 size={11} />
                    <span>Editar Detalhes</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteHexagon(selectedHex.id)}
                    className="text-stone-400 hover:text-red-600 flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 size={11} />
                    <span>Excluir</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Floating Mode Status Chip bottom-left when nothing is selected */
              <div className="absolute bottom-4 left-4 z-[1000] bg-white/95 backdrop-blur-md p-3 rounded-2xl shadow-lg border border-stone-200/90 max-w-sm space-y-2">
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-stone-100">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                    <Layers size={13} className="text-amber-500" />
                    Modo: {modoZonas === 'aros' ? '⭕ Aros Padrão' : modoZonas === 'hexagono' ? '⬢ Somente Hexágono' : '⚡ Híbrido'}
                  </span>
                  <span className="text-[10px] font-semibold text-stone-400">
                    {hexagons.filter((h) => h.ativa).length} hexágono(s) ativo(s)
                  </span>
                </div>

                <p className="text-[11px] text-stone-500 leading-snug">
                  {modoZonas === 'aros' && 'O frete é calculado puramente pelos aros concêntricos em KM.'}
                  {modoZonas === 'hexagono' && 'O aro circula normalmente, mas SOMENTE entrega dentro dos hexágonos cadastrados! Clique em qualquer hexágono para ativá-lo ou alterar seu valor.'}
                  {modoZonas === 'hibrido' && 'Calcula pelos aros, mas aplica o preço diferenciado se o pino entrar em um hexágono!'}
                </p>

                {/* Quick actions row */}
                <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowFillHoneycombModal(true)}
                    className="flex-1 py-1 px-2 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                  >
                    <Grid size={11} />
                    <span>Preencher com Hexágonos</span>
                  </button>
                  {hexagons.some((h) => !h.ativa) && (
                    <button
                      type="button"
                      onClick={handleRemoveInactiveHexagons}
                      className="py-1 px-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                      title="Remover definitivamente todos os hexágonos inativos"
                    >
                      <Trash2 size={11} />
                      <span>Remover Inativos ({hexagons.filter((h) => !h.ativa).length})</span>
                    </button>
                  )}
                  {hexagons.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveSideTab('hexagonos')}
                      className="py-1 px-2 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-[10px] font-bold cursor-pointer transition-colors"
                    >
                      Gerenciar ({hexagons.length})
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right / Sidebar Control Panel */}
        <div
          className={`${
            isFullscreen ? 'hidden' : 'w-full lg:w-96'
          } bg-white border-l border-stone-200 flex flex-col h-full shrink-0 shadow-lg z-10`}
        >
          {/* Tabs Navigation (Simulador, Aros, Hexágonos) */}
          <div className="flex border-b border-stone-200 bg-stone-50/70 p-1.5 gap-1 shrink-0">
            <button
              onClick={() => setActiveSideTab('simulador')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeSideTab === 'simulador'
                  ? 'bg-white text-stone-900 shadow-xs border border-stone-200/80'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              <Search size={14} className={activeSideTab === 'simulador' ? 'text-red-500' : ''} />
              <span>Simulador</span>
            </button>

            <button
              onClick={() => setActiveSideTab('aros')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeSideTab === 'aros'
                  ? 'bg-white text-stone-900 shadow-xs border border-stone-200/80'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              <Sliders size={14} className={activeSideTab === 'aros' ? 'text-amber-500' : ''} />
              <span>Aros</span>
            </button>

            <button
              onClick={() => setActiveSideTab('hexagonos')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeSideTab === 'hexagonos'
                  ? 'bg-white text-stone-900 shadow-xs border border-stone-200/80'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              <Hexagon size={14} className={activeSideTab === 'hexagonos' ? 'text-purple-600' : ''} />
              <span>Hexágonos ({hexagons.length})</span>
            </button>
          </div>

          {/* Tab Content Container */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* TAB 1: SIMULADOR DE ENTREGA */}
            {activeSideTab === 'simulador' && (
              <div className="space-y-4 animate-fade-in">
                {/* Store Origin Summary */}
                <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-stone-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Store size={13} className="text-amber-600" />
                      Origem da Loja
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('settings')}
                      className="text-[11px] text-amber-700 hover:text-amber-900 font-semibold underline underline-offset-2 transition-colors cursor-pointer"
                    >
                      Editar Dados
                    </button>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-stone-900 truncate">{realStoreNome}</div>
                    <div className="text-[11px] text-stone-600 mt-0.5 leading-snug">
                      📍 {realStoreAddress || 'Endereço da Loja'}
                    </div>
                    <div className="text-[10px] font-mono text-stone-400 mt-1 flex items-center gap-1.5">
                      <span>Coordenadas: {storeLat.toFixed(4)}, {storeLon.toFixed(4)}</span>
                      {isGeocodingStore && (
                        <span className="text-amber-600 font-sans animate-pulse font-medium">• Buscando GPS...</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Mode Selector Notice inside Simulator */}
                <div
                  className={`p-3 rounded-xl border text-xs leading-snug ${
                    modoZonas === 'aros'
                      ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                      : modoZonas === 'hexagono'
                      ? 'bg-purple-50/70 border-purple-200 text-purple-900'
                      : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5 mb-1">
                    {modoZonas === 'aros' && <Layers size={14} className="text-amber-600" />}
                    {modoZonas === 'hexagono' && <Hexagon size={14} className="text-purple-600" />}
                    {modoZonas === 'hibrido' && <Sparkles size={14} className="text-emerald-600" />}
                    <span>Modo Vigente: {modoZonas === 'aros' ? 'Aros Circulares' : modoZonas === 'hexagono' ? 'Somente Hexágono' : 'Híbrido (Aro + Hexágono)'}</span>
                  </div>
                  <p className="text-[11px] opacity-90">
                    {modoZonas === 'aros' && 'O valor final é cobrado pela faixa de KM em que o cliente estiver.'}
                    {modoZonas === 'hexagono' && 'O aro circula no mapa normalmente, mas a entrega SOMENTE ocorre se o cliente estiver dentro de um hexágono ativo.'}
                    {modoZonas === 'hibrido' && 'Se o cliente entrar no hexágono com dificuldade regional, aplica a taxa do hexágono. Fora dele, cobra pelo aro circular.'}
                  </p>
                </div>

                {/* Address Search Form */}
                <form onSubmit={handleSearchCustomerAddress} className="space-y-2">
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Ex: Rua das Flores, 120, Bairro - Cidade"
                      value={searchAddress}
                      onChange={(e) => setSearchAddress(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-stone-300 text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 shadow-2xs"
                    />
                    <Search size={15} className="absolute left-3 top-3 text-stone-400" />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={isGeocoding || !searchAddress.trim()}
                      className="flex-1 inline-flex items-center justify-center gap-2 bg-[#D94B2B] hover:bg-[#b83b1e] text-white py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                    >
                      {isGeocoding ? (
                        <>
                          <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          <span>Localizando...</span>
                        </>
                      ) : (
                        <>
                          <Search size={14} />
                          <span>Localizar & Marcar Pino</span>
                        </>
                      )}
                    </button>

                    {customerPin && (
                      <button
                        type="button"
                        onClick={() => {
                          setCustomerPin(null);
                          setSimResult(null);
                          setSearchAddress('');
                        }}
                        className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl border border-stone-200 transition-colors"
                        title="Limpar pino de teste"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </form>

                {/* Simulation Result Card */}
                {simResult ? (
                  <div className="p-4 rounded-2xl border bg-white shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                        <Sparkles size={14} className="text-amber-500" />
                        Resultado da Análise
                      </span>
                      {simResult.isOutOfZone ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 border border-red-200">
                          <AlertTriangle size={12} />
                          Fora da Cobertura
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 shadow-2xs">
                          <ShieldCheck size={12} />
                          {simResult.isInsideHexagon ? 'Dentro do Hexágono' : 'Dentro do Aro'}
                        </span>
                      )}
                    </div>

                    {/* Regional Hexagon Highlight Banner if matched */}
                    {simResult.matchedHexagon && (
                      <div
                        className="p-3 rounded-xl border flex items-start gap-2.5"
                        style={{
                          borderColor: simResult.matchedHexagon.cor,
                          backgroundColor: `${simResult.matchedHexagon.cor}12`,
                        }}
                      >
                        <span className="text-lg leading-none" style={{ color: simResult.matchedHexagon.cor }}>
                          ⬢
                        </span>
                        <div className="flex-1">
                          <div className="text-xs font-bold text-stone-900 flex items-center justify-between">
                            <span>Região Hexagonal: {simResult.matchedHexagon.nome}</span>
                            {simResult.matchedHexagon.bloqueado && (
                              <span className="text-[10px] font-bold bg-red-600 text-white px-1.5 py-0.5 rounded">
                                Bloqueada
                              </span>
                            )}
                          </div>
                          {simResult.matchedHexagon.descricao && (
                            <p className="text-[11px] text-stone-600 mt-0.5">
                              {simResult.matchedHexagon.descricao}
                            </p>
                          )}
                          <div className="text-[10px] font-semibold text-stone-700 mt-1">
                            {simResult.matchedHexagon.tipoPreco === 'adicional'
                              ? `Sobretaxa Regional: +R$ ${simResult.matchedHexagon.taxa.toFixed(2).replace('.', ',')}`
                              : `Preço Especial Regional: R$ ${simResult.matchedHexagon.taxa.toFixed(2).replace('.', ',')}`}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Mode-specific Explanatory Notice */}
                    {simResult.hexagonReason && (
                      <div className="text-[11px] bg-stone-50 p-2.5 rounded-xl border border-stone-200 text-stone-700 leading-snug">
                        <strong>Regra Aplicada:</strong> {simResult.hexagonReason}
                      </div>
                    )}

                    {/* Metrics Grid */}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200/80 shadow-2xs">
                        <span className="text-[11px] text-stone-500 block">Taxa de Frete:</span>
                        <span className="text-base font-black text-stone-900">
                          {simResult.isOutOfZone && modoZonas === 'hexagono'
                            ? 'Indisponível'
                            : `R$ ${simResult.fee.toFixed(2).replace('.', ',')}`}
                        </span>
                      </div>
                      <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200/80 shadow-2xs">
                        <span className="text-[11px] text-stone-500 block">Tempo Estimado:</span>
                        <span className="text-base font-bold text-stone-900">
                          {simResult.tempoMin} min
                        </span>
                      </div>
                    </div>

                    {/* Distance Details */}
                    <div className="bg-stone-50/70 p-2.5 rounded-xl border border-stone-200/60 text-[11px] space-y-1">
                      <div className="flex justify-between text-stone-600">
                        <span>Raio Direto (Linha Reta):</span>
                        <strong className="text-stone-900">{simResult.directKm} km</strong>
                      </div>
                      {simResult.roadKm && (
                        <div className="flex justify-between text-stone-600">
                          <span>Distância Viária Estimada:</span>
                          <strong className="text-stone-900">~{simResult.roadKm} km</strong>
                        </div>
                      )}
                      {simResult.matchedTier && (
                        <div className="flex justify-between text-stone-600">
                          <span>Aro Mais Próximo:</span>
                          <strong className="text-stone-900">{simResult.matchedTier.nome || `${simResult.matchedTier.distanciaKm} km`}</strong>
                        </div>
                      )}
                    </div>

                    <button
                      onClick={() => setActiveTab('pdv')}
                      className="w-full mt-2 inline-flex items-center justify-center gap-2 bg-stone-900 hover:bg-stone-800 text-white py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
                    >
                      <span>Lançar Pedido no PDV</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                ) : (
                  <div className="p-5 rounded-2xl bg-stone-50 border border-stone-200 text-center">
                    <div className="w-10 h-10 rounded-full bg-stone-200 text-stone-500 flex items-center justify-center mx-auto mb-2">
                      <Compass size={20} />
                    </div>
                    <p className="text-xs font-semibold text-stone-700">Nenhum ponto testado</p>
                    <p className="text-[11px] text-stone-400 mt-1 max-w-xs mx-auto">
                      Digite um endereço ou clique em qualquer lugar do mapa para ver se o pino cai nos aros ou nos hexágonos regionais.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: CONFIGURAR AROS CIRCULARES */}
            {activeSideTab === 'aros' && (
              <div className="space-y-4 animate-fade-in">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-stone-900">Aros Concêntricos (KM)</h3>
                    <p className="text-xs text-stone-500">Defina os raios em KM e os preços correspondentes.</p>
                  </div>
                  <button
                    onClick={handleSaveAllSettings}
                    disabled={isSaving}
                    className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    <Save size={14} />
                    <span>{isSaving ? 'Salvando...' : 'Salvar Aros'}</span>
                  </button>
                </div>

                {/* Presets Row */}
                <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-1.5">
                    Modelos Rápidos (Presets):
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleLoadPreset('foody')}
                      className="flex-1 py-1.5 px-2 rounded-lg bg-white border border-stone-200 text-[11px] font-bold text-stone-700 hover:bg-amber-50 hover:border-amber-300 hover:text-amber-900 transition-colors shadow-2xs"
                    >
                      Padrão 1 a 5 km
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadPreset('urbano')}
                      className="flex-1 py-1.5 px-2 rounded-lg bg-white border border-stone-200 text-[11px] font-bold text-stone-700 hover:bg-amber-50 hover:border-amber-300 hover:text-amber-900 transition-colors shadow-2xs"
                    >
                      Urbano 1 a 12 km
                    </button>
                  </div>
                </div>

                {/* Form to Add a New Ring */}
                <form onSubmit={handleAddRing} className="bg-amber-500/5 p-3 rounded-xl border border-amber-500/20 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                    <Plus size={14} className="text-amber-600" />
                    <span>Adicionar Novo Aro Circular</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] font-semibold text-stone-600 block mb-1">Raio (KM):</label>
                      <input
                        type="text"
                        placeholder="Ex: 3.5"
                        value={newRingKm}
                        onChange={(e) => setNewRingKm(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-bold text-stone-800 focus:outline-none focus:ring-1 focus:ring-amber-500 bg-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-stone-600 block mb-1">Taxa (R$):</label>
                      <input
                        type="text"
                        placeholder="Ex: 8.50"
                        value={newRingTaxa}
                        onChange={(e) => setNewRingTaxa(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-bold text-stone-800 focus:outline-none focus:ring-1 focus:ring-amber-500 bg-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-stone-600 block mb-1">Tempo (min):</label>
                      <input
                        type="number"
                        placeholder="45"
                        value={newRingTempo}
                        onChange={(e) => setNewRingTempo(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-bold text-stone-800 focus:outline-none focus:ring-1 focus:ring-amber-500 bg-white"
                      />
                    </div>
                  </div>

                  {/* Color Selector */}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-semibold text-stone-600">Cor do Aro:</span>
                    <div className="flex items-center gap-1.5">
                      {DEFAULT_RING_COLORS.slice(0, 6).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setNewRingCor(c)}
                          className={`w-5 h-5 rounded-full transition-transform ${
                            newRingCor === c ? 'scale-125 ring-2 ring-stone-900' : 'hover:scale-110'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs"
                  >
                    + Incluir Aro no Mapa
                  </button>
                </form>

                {/* List of Configured Rings */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                      Aros Ativos ({tiers.length})
                    </span>
                    <span className="text-[10px] text-amber-600 font-medium">
                      Clique no lápis para editar
                    </span>
                  </div>

                  {tiers.map((tier, idx) => {
                    const color = tier.cor || DEFAULT_RING_COLORS[idx % DEFAULT_RING_COLORS.length];
                    const isEditingThisTier = editingTierKm === tier.distanciaKm;

                    if (isEditingThisTier) {
                      return (
                        <div
                          key={`editing-${tier.distanciaKm}`}
                          className="p-3 rounded-xl bg-amber-50/90 border-2 border-amber-400 shadow-sm space-y-3 animate-fade-in"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                              <Edit2 size={13} className="text-amber-700" />
                              <span>Editar Aro: {tier.distanciaKm} KM</span>
                            </span>
                            <button
                              type="button"
                              onClick={handleCancelEditRing}
                              className="text-stone-400 hover:text-stone-700 p-0.5 cursor-pointer"
                              title="Cancelar edição"
                            >
                              <X size={15} />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[10px] font-bold text-stone-600 uppercase">Distância (KM)</label>
                              <div className="relative mt-0.5">
                                <input
                                  type="number"
                                  step="0.1"
                                  min="0.5"
                                  max="100"
                                  value={editTierKmInput}
                                  onChange={(e) => setEditTierKmInput(e.target.value)}
                                  className="w-full pl-2 pr-7 py-1.5 rounded-lg border border-stone-300 text-xs font-bold bg-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                                />
                                <span className="absolute right-2 top-1.5 text-[10px] text-stone-400 font-bold">KM</span>
                              </div>
                            </div>

                            <div>
                              <label className="text-[10px] font-bold text-stone-600 uppercase">Taxa de Frete (R$)</label>
                              <div className="relative mt-0.5">
                                <span className="absolute left-2 top-1.5 text-[10px] text-stone-400 font-bold">R$</span>
                                <input
                                  type="number"
                                  step="0.5"
                                  min="0"
                                  value={editTierTaxaInput}
                                  onChange={(e) => setEditTierTaxaInput(e.target.value)}
                                  className="w-full pl-7 pr-2 py-1.5 rounded-lg border border-stone-300 text-xs font-bold bg-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[10px] font-bold text-stone-600 uppercase">Tempo Médio (min)</label>
                              <input
                                type="number"
                                min="5"
                                max="300"
                                value={editTierTempoInput}
                                onChange={(e) => setEditTierTempoInput(e.target.value)}
                                className="w-full px-2 py-1.5 rounded-lg border border-stone-300 text-xs font-bold bg-white mt-0.5 focus:outline-none focus:ring-1 focus:ring-amber-500"
                              />
                            </div>

                            <div>
                              <label className="text-[10px] font-bold text-stone-600 uppercase">Nome / Rótulo</label>
                              <input
                                type="text"
                                value={editTierNomeInput}
                                onChange={(e) => setEditTierNomeInput(e.target.value)}
                                placeholder={`Aro ${idx + 1}`}
                                className="w-full px-2 py-1.5 rounded-lg border border-stone-300 text-xs bg-white mt-0.5 focus:outline-none focus:ring-1 focus:ring-amber-500"
                              />
                            </div>
                          </div>

                          {/* Color Selector */}
                          <div>
                            <label className="text-[10px] font-bold text-stone-600 uppercase block mb-1">Cor do Aro</label>
                            <div className="flex flex-wrap gap-1.5">
                              {DEFAULT_RING_COLORS.map((c) => (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() => setEditTierCorInput(c)}
                                  style={{ backgroundColor: c }}
                                  className={`w-5 h-5 rounded-full transition-transform cursor-pointer ${
                                    editTierCorInput === c ? 'ring-2 ring-stone-900 ring-offset-1 scale-110' : 'opacity-80 hover:opacity-100 hover:scale-105'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>

                          {/* Save & Cancel */}
                          <div className="flex items-center justify-end gap-2 pt-1 border-t border-amber-200">
                            <button
                              type="button"
                              onClick={handleCancelEditRing}
                              className="px-2.5 py-1 text-xs font-semibold text-stone-600 hover:text-stone-900 bg-white border border-stone-200 rounded-lg cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={handleSaveEditRing}
                              className="px-3 py-1 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg flex items-center gap-1 shadow-xs cursor-pointer"
                            >
                              <Check size={13} />
                              <span>Salvar Alterações</span>
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={tier.distanciaKm}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-stone-200 shadow-2xs hover:border-stone-300 transition-colors"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs" style={{ backgroundColor: color }} />
                          <div>
                            <span className="text-xs font-bold text-stone-900">
                              {tier.nome || `Até ${tier.distanciaKm.toLocaleString('pt-BR', { minimumFractionDigits: tier.distanciaKm % 1 === 0 ? 0 : 1 })} KM`}
                            </span>
                            <span className="text-[10px] text-stone-400 block">
                              Prazo ~{tier.tempoMin} min • Raio {tier.distanciaKm} km
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                            R$ {tier.taxa.toFixed(2).replace('.', ',')}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleStartEditRing(tier)}
                            className="text-stone-400 hover:text-amber-600 hover:bg-amber-50 p-1.5 rounded-lg transition-colors cursor-pointer"
                            title="Editar este aro ativo"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveRing(tier.distanciaKm)}
                            className="text-stone-300 hover:text-red-600 hover:bg-red-50 p-1.5 rounded-lg transition-colors cursor-pointer"
                            title="Remover aro"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: ZONAS HEXAGONAIS (PREÇOS DIFERENCIADOS & DIFICULDADES REGIONAIS) */}
            {activeSideTab === 'hexagonos' && (
              <div className="space-y-4 animate-fade-in">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                      <Hexagon size={16} className="text-purple-600" />
                      <span>Zonas Hexagonais</span>
                    </h3>
                    <p className="text-xs text-stone-500">
                      Cobre preços diferenciados em regiões específicas (morros, trânsito ou dificuldades locais).
                    </p>
                  </div>
                  <button
                    onClick={handleSaveAllSettings}
                    disabled={isSaving}
                    className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    <Save size={14} />
                    <span>{isSaving ? 'Salvando...' : 'Salvar Tudo'}</span>
                  </button>
                </div>

                {/* Mode Selector Card inside Hexagons Tab */}
                <div className="bg-purple-50/70 p-3 rounded-xl border border-purple-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-purple-900">Como funciona nesta loja:</span>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-purple-200 text-purple-800">
                      {modoZonas.toUpperCase()}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1 pt-1">
                    <button
                      type="button"
                      onClick={() => handleSetModoZonas('aros')}
                      className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border transition-colors ${
                        modoZonas === 'aros'
                          ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                          : 'bg-white text-stone-700 border-stone-200 hover:bg-purple-50'
                      }`}
                    >
                      Aros Apenas
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetModoZonas('hexagono')}
                      className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border transition-colors ${
                        modoZonas === 'hexagono'
                          ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                          : 'bg-white text-stone-700 border-stone-200 hover:bg-purple-50'
                      }`}
                    >
                      Só Hexágono
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetModoZonas('hibrido')}
                      className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border transition-colors ${
                        modoZonas === 'hibrido'
                          ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                          : 'bg-white text-stone-700 border-stone-200 hover:bg-purple-50'
                      }`}
                    >
                      ⚡ Híbrido
                    </button>
                  </div>

                  <p className="text-[10px] text-purple-800/80 leading-relaxed italic">
                    💡 Dica: No modo Híbrido, o sistema calcula o aro normal, mas quando o pino cai dentro de um hexágono ele assume a taxa configurada naquele hexágono!
                  </p>
                </div>

                {/* Action Buttons: Auto-Fill Honeycomb Grid & Manual Add */}
                {!isCreatingHexagon ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setShowFillHoneycombModal(true)}
                      className="w-full py-3 px-3.5 rounded-xl bg-gradient-to-r from-purple-700 via-purple-600 to-indigo-700 hover:from-purple-800 hover:to-indigo-800 text-white text-xs font-black transition-all cursor-pointer shadow-md flex items-center justify-center gap-2 hover:scale-[1.01]"
                    >
                      <Sparkles size={16} className="text-amber-300" />
                      <span>Preencher Círculo com Grade de Hexágonos</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenCreateHexagon}
                      className="w-full py-2 px-3 rounded-xl border border-dashed border-purple-300 hover:border-purple-400 bg-purple-50/40 text-purple-800 text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2"
                    >
                      <Plus size={15} />
                      <span>+ Criar Hexágono Manual</span>
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSaveHexagon} className="bg-stone-50 p-3.5 rounded-xl border border-purple-300 space-y-3 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-purple-950 flex items-center gap-1.5">
                        <Hexagon size={14} className="text-purple-600" />
                        <span>{editingHexId ? 'Editar Hexágono' : 'Novo Hexágono Regional'}</span>
                      </span>
                      <button
                        type="button"
                        onClick={handleCancelHexForm}
                        className="text-stone-400 hover:text-stone-600 text-xs cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-stone-600 block mb-1">Nome da Região:</label>
                      <input
                        type="text"
                        placeholder="Ex: Morro / Zona Alta Dificuldade"
                        value={hexNome}
                        onChange={(e) => setHexNome(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold text-stone-800 bg-white focus:ring-1 focus:ring-purple-500 focus:outline-none"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-stone-600 block mb-1">Motivo / Descrição Regional:</label>
                      <input
                        type="text"
                        placeholder="Ex: Subida íngreme, acesso restrito para motos"
                        value={hexDescricao}
                        onChange={(e) => setHexDescricao(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs text-stone-700 bg-white focus:ring-1 focus:ring-purple-500 focus:outline-none"
                      />
                    </div>

                    {/* Pricing Mode: Fixo vs Adicional */}
                    <div>
                      <label className="text-[10px] font-semibold text-stone-600 block mb-1">Modelo de Cobrança:</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setHexTipoPreco('fixo')}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-colors ${
                            hexTipoPreco === 'fixo'
                              ? 'bg-purple-600 text-white border-purple-600 shadow-2xs'
                              : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                          }`}
                        >
                          Taxa Fixa da Região
                        </button>
                        <button
                          type="button"
                          onClick={() => setHexTipoPreco('adicional')}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-colors ${
                            hexTipoPreco === 'adicional'
                              ? 'bg-purple-600 text-white border-purple-600 shadow-2xs'
                              : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                          }`}
                        >
                          + Sobretaxa no Aro
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-[10px] font-semibold text-stone-600 block mb-1">Raio (KM):</label>
                        <input
                          type="text"
                          placeholder="2.0"
                          value={hexRaioKm}
                          onChange={(e) => setHexRaioKm(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-bold text-stone-800 bg-white focus:ring-1 focus:ring-purple-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-stone-600 block mb-1">
                          {hexTipoPreco === 'adicional' ? 'Sobretaxa (R$):' : 'Taxa Fixa (R$):'}
                        </label>
                        <input
                          type="text"
                          placeholder="14.00"
                          value={hexTaxa}
                          onChange={(e) => setHexTaxa(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-bold text-stone-800 bg-white focus:ring-1 focus:ring-purple-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-stone-600 block mb-1">Tempo (min):</label>
                        <input
                          type="number"
                          placeholder="50"
                          value={hexTempoMin}
                          onChange={(e) => setHexTempoMin(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-bold text-stone-800 bg-white focus:ring-1 focus:ring-purple-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Position on Map */}
                    <div className="bg-white p-2.5 rounded-lg border border-stone-200 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold text-stone-600">Centro do Hexágono:</span>
                        <span className="text-[10px] font-mono text-stone-400">
                          {hexLat ? `${hexLat.toFixed(4)}, ${hexLon?.toFixed(4)}` : 'Usando centro da loja'}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setIsSelectingHexCenterOnMap(true)}
                          className={`flex-1 py-1.5 px-2 rounded-md text-[11px] font-bold border transition-all flex items-center justify-center gap-1 cursor-pointer ${
                            isSelectingHexCenterOnMap
                              ? 'bg-purple-600 text-white border-purple-600 animate-pulse'
                              : 'bg-purple-50 hover:bg-purple-100 text-purple-900 border-purple-200'
                          }`}
                        >
                          <MapPin size={13} />
                          <span>{isSelectingHexCenterOnMap ? 'Clique no Mapa...' : 'Marcar Centro no Mapa'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHexLat(storeLat);
                            setHexLon(storeLon);
                          }}
                          className="py-1.5 px-2 rounded-md text-[11px] font-semibold bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200 transition-colors cursor-pointer"
                        >
                          Centro da Loja
                        </button>
                      </div>
                    </div>

                    {/* Block Deliveries Toggle */}
                    <label className="flex items-center gap-2 p-2 rounded-lg bg-red-50/70 border border-red-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hexBloqueado}
                        onChange={(e) => setHexBloqueado(e.target.checked)}
                        className="rounded text-red-600 focus:ring-red-500"
                      />
                      <span className="text-[11px] font-bold text-red-900 flex items-center gap-1.5">
                        <AlertTriangle size={13} className="text-red-600" />
                        Bloquear entregas nesta região (Área de Risco / Não Atendida)
                      </span>
                    </label>

                    {/* Color Selector */}
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] font-semibold text-stone-600">Cor no Mapa:</span>
                      <div className="flex items-center gap-1.5">
                        {HEXAGON_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setHexCor(c)}
                            className={`w-5 h-5 rounded-full transition-transform ${
                              hexCor === c ? 'scale-125 ring-2 ring-stone-900' : 'hover:scale-110'
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="submit"
                        className="flex-1 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs"
                      >
                        {editingHexId ? 'Atualizar Hexágono' : '+ Salvar Hexágono'}
                      </button>
                      {editingHexId && (
                        <button
                          type="button"
                          onClick={() => handleDeleteHexagon(editingHexId)}
                          className="py-2 px-3 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1 shrink-0"
                          title="Excluir este hexágono"
                        >
                          <Trash2 size={13} />
                          <span>Excluir</span>
                        </button>
                      )}
                    </div>
                  </form>
                )}

                {/* Mass Actions & Filters Bar */}
                {hexagons.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <div className="flex items-center gap-1 bg-stone-100 p-0.5 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setHexFilterStatus('todos')}
                          className={`px-2 py-1 rounded-md font-bold transition-colors ${
                            hexFilterStatus === 'todos' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-500'
                          }`}
                        >
                          Todos ({hexagons.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setHexFilterStatus('ativos')}
                          className={`px-2 py-1 rounded-md font-bold transition-colors ${
                            hexFilterStatus === 'ativos' ? 'bg-emerald-50 text-emerald-800 shadow-2xs' : 'text-stone-500'
                          }`}
                        >
                          Ativos ({hexagons.filter((h) => h.ativa).length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setHexFilterStatus('inativos')}
                          className={`px-2 py-1 rounded-md font-bold transition-colors ${
                            hexFilterStatus === 'inativos' ? 'bg-stone-200 text-stone-800 shadow-2xs' : 'text-stone-500'
                          }`}
                        >
                          Inativos ({hexagons.filter((h) => !h.ativa).length})
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handleResetAllHexagonsToRingPrices}
                        className="text-purple-700 hover:text-purple-900 font-bold px-1.5 py-1 rounded hover:bg-purple-50 transition-colors"
                        title="Restaura todos os valores para as taxas originais dos aros"
                      >
                        Restaurar Preços
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-stone-500 px-0.5 pt-0.5 border-t border-stone-100 flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleActivateAllHexagons}
                          className="hover:text-emerald-700 font-semibold cursor-pointer underline"
                        >
                          Ativar Todos
                        </button>
                        <span>•</span>
                        <button
                          type="button"
                          onClick={handleDeactivateAllHexagons}
                          className="hover:text-amber-700 font-semibold cursor-pointer underline"
                        >
                          Desativar Todos
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        {hexagons.some((h) => !h.ativa) && (
                          <button
                            type="button"
                            onClick={handleRemoveInactiveHexagons}
                            className="text-red-600 hover:text-red-800 bg-red-50 hover:bg-red-100 border border-red-200 px-2 py-0.5 rounded font-bold cursor-pointer flex items-center gap-1 transition-colors"
                            title="Remover todos os hexágonos inativos da grade"
                          >
                            <Trash2 size={11} />
                            <span>Remover Inativos ({hexagons.filter((h) => !h.ativa).length})</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleClearAllHexagons}
                          className="text-stone-400 hover:text-red-600 font-semibold cursor-pointer underline"
                        >
                          Limpar Grade
                        </button>
                      </div>
                    </div>

                    {/* Dedicated Inactive Filter Helper Banner */}
                    {hexFilterStatus === 'inativos' && hexagons.some((h) => !h.ativa) && (
                      <div className="p-2.5 rounded-xl bg-red-50/80 border border-red-200 flex items-center justify-between gap-2 animate-fade-in mt-1">
                        <div className="text-[11px] text-red-900 leading-tight">
                          <strong className="font-bold">{hexagons.filter((h) => !h.ativa).length}</strong> hexágono(s) inativo(s) encontrados.
                        </div>
                        <button
                          type="button"
                          onClick={handleRemoveInactiveHexagons}
                          className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-lg flex items-center gap-1 shadow-2xs transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 size={12} />
                          <span>Excluir Todos Inativos</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* List of Configured Hexagons */}
                <div className="space-y-2">
                  {hexagons.length === 0 ? (
                    <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 text-center text-xs text-stone-500 space-y-2">
                      <Hexagon size={24} className="mx-auto text-stone-300" />
                      <p>Nenhum hexágono cadastrado no momento.</p>
                      <button
                        type="button"
                        onClick={() => setShowFillHoneycombModal(true)}
                        className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs"
                      >
                        Preencher Círculo Automaticamente
                      </button>
                    </div>
                  ) : (
                    hexagons
                      .filter((hex) => {
                        if (hexFilterStatus === 'ativos') return hex.ativa;
                        if (hexFilterStatus === 'inativos') return !hex.ativa;
                        return true;
                      })
                      .map((hex) => {
                        const isSelected = hex.id === selectedHexId;
                        const isModified =
                          hex.taxaOriginalAro !== undefined &&
                          Math.abs(hex.taxa - hex.taxaOriginalAro) > 0.01;

                        return (
                          <div
                            key={hex.id}
                            onClick={() => {
                              setSelectedHexId(hex.id);
                              handleFocusHexagon(hex);
                            }}
                            className={`p-3 rounded-xl border transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-amber-50/70 border-amber-400 ring-2 ring-amber-400/40 shadow-sm'
                                : hex.id === editingHexId
                                ? 'bg-purple-50/60 border-purple-400 ring-2 ring-purple-400/30'
                                : hex.ativa
                                ? 'bg-white border-stone-200 shadow-2xs hover:border-stone-300 hover:bg-stone-50/50'
                                : 'bg-stone-50 border-stone-200 opacity-60'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2 mb-1.5">
                              <div className="flex items-center gap-2">
                                <span
                                  className="w-4 h-4 rounded-md flex items-center justify-center text-white text-[10px] font-black shrink-0"
                                  style={{ backgroundColor: hex.cor }}
                                >
                                  ⬢
                                </span>
                                <div>
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-bold text-stone-900 block">{hex.nome}</span>
                                    {isModified && (
                                      <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-200">
                                        Personalizado
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[10px] text-stone-400 block leading-tight">
                                    {hex.aroOrigem ? `${hex.aroOrigem}` : 'Aro correspondente'}
                                    {hex.distanciaKm ? ` • ${hex.distanciaKm.toFixed(1)} km` : ''}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => handleToggleHexagonActive(hex.id)}
                                  className={`p-1 rounded-md transition-colors cursor-pointer ${
                                    hex.ativa
                                      ? 'text-emerald-600 bg-emerald-50 hover:bg-emerald-100'
                                      : 'text-stone-400 hover:bg-stone-200'
                                  }`}
                                  title={hex.ativa ? 'Desativar este hexágono' : 'Ativar este hexágono'}
                                >
                                  <Check size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleFocusHexagon(hex)}
                                  className="p-1 rounded-md text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
                                  title="Focar no mapa"
                                >
                                  <Crosshair size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditHexagon(hex)}
                                  className="p-1 rounded-md text-stone-400 hover:text-purple-700 hover:bg-purple-50 transition-colors cursor-pointer"
                                  title="Editar"
                                >
                                  <Edit2 size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteHexId(confirmDeleteHexId === hex.id ? null : hex.id)}
                                  className={`p-1 rounded-md transition-colors cursor-pointer ${
                                    confirmDeleteHexId === hex.id
                                      ? 'text-red-700 bg-red-100'
                                      : 'text-stone-400 hover:text-red-600 hover:bg-red-50'
                                  }`}
                                  title="Excluir hexágono"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>

                            {/* Hexagon Details Pill Row & Quick Price Adjuster */}
                            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 text-[10px]">
                              <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                                <span
                                  className="font-bold px-2 py-0.5 rounded-md border"
                                  style={{
                                    borderColor: `${hex.cor}60`,
                                    backgroundColor: `${hex.cor}15`,
                                    color: hex.cor,
                                  }}
                                >
                                  {hex.bloqueado
                                    ? '🚨 BLOQUEADO'
                                    : hex.tipoPreco === 'adicional'
                                    ? `+R$ ${hex.taxa.toFixed(2).replace('.', ',')}`
                                    : `R$ ${hex.taxa.toFixed(2).replace('.', ',')}`}
                                </span>

                                {/* Quick Stepper buttons inline in sidebar */}
                                <div className="flex items-center gap-0.5 bg-stone-100 rounded-md p-0.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const updated = hexagons.map((h) =>
                                        h.id === hex.id ? { ...h, taxa: Math.max(0, h.taxa - 1) } : h
                                      );
                                      setHexagons(updated);
                                      updateSettings({ deliveryHexagons: updated });
                                    }}
                                    className="px-1.5 py-0.5 rounded bg-white hover:bg-stone-50 text-[9px] font-bold text-stone-700 border border-stone-200"
                                    title="Reduzir R$ 1,00"
                                  >
                                    -1
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const updated = hexagons.map((h) =>
                                        h.id === hex.id ? { ...h, taxa: h.taxa + 1 } : h
                                      );
                                      setHexagons(updated);
                                      updateSettings({ deliveryHexagons: updated });
                                    }}
                                    className="px-1.5 py-0.5 rounded bg-white hover:bg-stone-50 text-[9px] font-bold text-stone-700 border border-stone-200"
                                    title="Aumentar R$ 1,00"
                                  >
                                    +1
                                  </button>
                                </div>

                                {isModified && (
                                  <button
                                    type="button"
                                    onClick={() => handleRestoreHexRingPrice(hex)}
                                    className="text-[9px] font-bold text-amber-800 hover:underline flex items-center gap-0.5"
                                    title="Restaurar valor original do aro"
                                  >
                                    <RotateCcw size={9} />
                                    <span>Padrão (R$ {hex.taxaOriginalAro?.toFixed(2).replace('.', ',')})</span>
                                  </button>
                                )}
                              </div>

                              <span className="bg-stone-100 text-stone-700 px-2 py-0.5 rounded-md font-semibold">
                                {hex.raioKm} km
                              </span>
                            </div>

                            {/* Inline Delete Confirmation */}
                            {confirmDeleteHexId === hex.id && (
                              <div
                                className="mt-2.5 pt-2 border-t border-red-200/70 flex items-center justify-between gap-2 bg-red-50/90 -mx-3 -mb-3 p-2.5 rounded-b-xl animate-in fade-in"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="text-red-800 font-bold text-[11px] flex items-center gap-1.5">
                                  <AlertTriangle size={13} className="text-red-600 shrink-0" />
                                  <span>Excluir este hexágono?</span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteHexagon(hex.id)}
                                    className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded-md font-bold text-[11px] cursor-pointer shadow-xs transition-colors"
                                  >
                                    Sim, Excluir
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteHexId(null)}
                                    className="px-2 py-1 bg-white hover:bg-stone-100 text-stone-700 border border-stone-300 rounded-md font-medium text-[11px] cursor-pointer transition-colors"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal: Preencher Círculo com Grade de Hexágonos */}
      {showFillHoneycombModal && (
        <div className="fixed inset-0 z-[2000] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-stone-200 max-w-lg w-full overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-purple-800 via-indigo-800 to-purple-900 text-white p-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center text-amber-300">
                  <Sparkles size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">Preencher Círculo com Hexágonos</h3>
                  <p className="text-[11px] text-purple-200">
                    Gera malha contínua no círculo e herda o padrão de preços dos aros concêntricos.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowFillHoneycombModal(false)}
                className="text-purple-200 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 space-y-4 overflow-y-auto">
              {/* Radius of Hexagons */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-stone-800 flex items-center justify-between">
                  <span>Tamanho de cada Hexágono (Raio em KM):</span>
                  <span className="text-purple-700 font-black">{honeycombHexRadiusKm} km</span>
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[0.5, 0.8, 1.0, 1.5, 2.0].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setHoneycombHexRadiusKm(r)}
                      className={`py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer text-center ${
                        honeycombHexRadiusKm === r
                          ? 'bg-purple-600 text-white border-purple-600 shadow-2xs'
                          : 'bg-stone-50 hover:bg-stone-100 text-stone-700 border-stone-200'
                      }`}
                    >
                      {r} km
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-[11px] text-stone-500">Ou digite um valor customizado:</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0.2"
                    max="10"
                    value={honeycombHexRadiusKm}
                    onChange={(e) => setHoneycombHexRadiusKm(Math.max(0.2, parseFloat(e.target.value) || 0.5))}
                    className="w-20 px-2 py-1 rounded-lg border border-stone-300 text-xs font-bold text-stone-800 bg-white"
                  />
                  <span className="text-xs text-stone-600">km</span>
                </div>
              </div>

              {/* Coverage Circle Area */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-stone-800 flex items-center justify-between">
                  <span>Área do Círculo a Preencher (Raio da Loja):</span>
                  <span className="text-purple-700 font-black">{honeycombCircleRadiusKm} km</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {tiers.map((t) => (
                    <button
                      key={t.distanciaKm}
                      type="button"
                      onClick={() => setHoneycombCircleRadiusKm(t.distanciaKm)}
                      className={`py-1.5 px-3 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        honeycombCircleRadiusKm === t.distanciaKm
                          ? 'bg-purple-600 text-white border-purple-600 shadow-2xs'
                          : 'bg-stone-50 hover:bg-stone-100 text-stone-700 border-stone-200'
                      }`}
                    >
                      {t.nome || `Até ${t.distanciaKm} km`}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-[11px] text-stone-500">Ou limite customizado:</span>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="50"
                    value={honeycombCircleRadiusKm}
                    onChange={(e) => setHoneycombCircleRadiusKm(Math.max(0.5, parseFloat(e.target.value) || 5))}
                    className="w-20 px-2 py-1 rounded-lg border border-stone-300 text-xs font-bold text-stone-800 bg-white"
                  />
                  <span className="text-xs text-stone-600">km</span>
                </div>
              </div>

              {/* Initial Activation Option */}
              <div className="space-y-1.5 bg-stone-50 p-3 rounded-xl border border-stone-200">
                <span className="text-xs font-bold text-stone-800 block">Status Inicial dos Hexágonos:</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setHoneycombInitialActive(true)}
                    className={`p-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer text-left ${
                      honeycombInitialActive
                        ? 'bg-emerald-50 text-emerald-900 border-emerald-400 ring-2 ring-emerald-400/30 shadow-2xs'
                        : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    <span className="block font-black">✓ Ativar Todos Imediatamente</span>
                    <span className="text-[10px] font-normal text-stone-500 block leading-tight">
                      Pronto para entrega imediata em toda a malha.
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setHoneycombInitialActive(false)}
                    className={`p-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer text-left ${
                      !honeycombInitialActive
                        ? 'bg-purple-50 text-purple-900 border-purple-400 ring-2 ring-purple-400/30 shadow-2xs'
                        : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    <span className="block font-black">○ Iniciar Inativos</span>
                    <span className="text-[10px] font-normal text-stone-500 block leading-tight">
                      Hexágonos aparecem no mapa e vão sendo ativados ao clicar!
                    </span>
                  </button>
                </div>
              </div>

              {/* Replace vs Append */}
              <div className="flex items-center justify-between text-xs bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                <span className="font-semibold text-stone-700">Se já existirem hexágonos:</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setHoneycombReplaceMode('replace')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                      honeycombReplaceMode === 'replace' ? 'bg-purple-700 text-white' : 'text-stone-600 hover:bg-stone-200'
                    }`}
                  >
                    Substituir Grade
                  </button>
                  <button
                    type="button"
                    onClick={() => setHoneycombReplaceMode('append')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                      honeycombReplaceMode === 'append' ? 'bg-purple-700 text-white' : 'text-stone-600 hover:bg-stone-200'
                    }`}
                  >
                    Somar aos Existentes
                  </button>
                </div>
              </div>

              {/* Estimation Badge & Info */}
              <div className="bg-purple-50 p-3 rounded-xl border border-purple-200 text-xs text-purple-900 space-y-1">
                <div className="flex items-center justify-between font-bold">
                  <span className="flex items-center gap-1.5">
                    <Layers size={14} className="text-purple-700" />
                    <span>Estimativa de Geração:</span>
                  </span>
                  <span className="text-sm font-black text-purple-800">
                    ~{estimateHoneycombCount(honeycombCircleRadiusKm, honeycombHexRadiusKm)} hexágonos
                  </span>
                </div>
                <p className="text-[11px] text-purple-800/80 leading-relaxed">
                  💡 No modo <strong>Somente Hexágono</strong>, os aros concêntricos continuam visíveis normalmente no mapa, mas a entrega só é permitida dentro dos hexágonos ativos. Cada hexágono herda o preço do seu aro e você pode clicar nele para ativar ou trocar o valor a qualquer momento.
                </p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-stone-50 border-t border-stone-200 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowFillHoneycombModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 hover:bg-stone-200 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleExecuteGenerateHoneycomb}
                className="px-5 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-purple-700 to-indigo-700 hover:from-purple-800 hover:to-indigo-800 text-white shadow-md transition-all cursor-pointer flex items-center gap-1.5 hover:scale-105"
              >
                <Sparkles size={14} className="text-amber-300" />
                <span>Gerar Grade de Hexágonos</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DeliveryRaiosView;
