import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { DeliveryRadiusTier, BranchStore } from '../types';
import { haversineDistanceCoords } from '../utils/addressUtils';
import {
  Compass,
  MapPin,
  Store,
  Crosshair,
  Search,
  Plus,
  Trash2,
  Edit2,
  Check,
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
  Building2,
  ArrowRight,
  Maximize2,
  Minimize2,
  Eye,
  CheckCircle2,
  RefreshCw,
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
  '#F59E0B', // Âmbar / Laranja
  '#10B981', // Verde Esmeralda
  '#EF4444', // Vermelho Coral
  '#06B6D4', // Ciano
  '#8B5CF6', // Roxo Violeta
  '#EC4899', // Rosa
  '#6366F1', // Índigo
  '#14B8A6', // Verde Água
  '#F97316', // Laranja Escuro
  '#3B82F6', // Azul Royal
];

export const DeliveryRaiosView: React.FC = () => {
  const { settings, updateSettings, setActiveTab } = useStore();

  // Real Store details from system settings ("Dados da Loja")
  const realStoreAddress = (settings.enderecoLoja || '').trim();
  const realStoreNome = settings.nomeLoja || 'Loja Principal';

  // Active Branch or Fallback to Store
  const filiais = useMemo(() => {
    const rawBranches = Array.isArray(settings.filiais) && settings.filiais.length > 0 ? settings.filiais : [];
    // Filter out mock test branches so they don't replace or confuse the user's real store
    const validBranches = rawBranches.filter((b) => b.id !== 'branch-macae' && b.id !== 'branch-santos');

    const matrizIdx = validBranches.findIndex((b) => b.id === 'branch-matriz');
    if (matrizIdx >= 0) {
      const matriz = validBranches[matrizIdx];
      const isSameAddr = matriz.endereco === realStoreAddress;
      validBranches[matrizIdx] = {
        ...matriz,
        nome: `${realStoreNome} (Matriz)`,
        endereco: realStoreAddress || matriz.endereco,
        telefone: settings.telefoneLoja || matriz.telefone,
        lat: isSameAddr ? (matriz.lat ?? settings.lojaLat) : (settings.lojaLat ?? matriz.lat),
        lon: isSameAddr ? (matriz.lon ?? settings.lojaLon) : (settings.lojaLon ?? matriz.lon),
      };
      return validBranches;
    }

    return [
      {
        id: 'branch-matriz',
        nome: `${realStoreNome} (Matriz)`,
        endereco: realStoreAddress || 'Endereço da Loja',
        telefone: settings.telefoneLoja || '',
        lat: settings.lojaLat,
        lon: settings.lojaLon,
        ativa: true,
      },
      ...validBranches,
    ];
  }, [settings.filiais, realStoreAddress, realStoreNome, settings.telefoneLoja, settings.lojaLat, settings.lojaLon]);

  const activeBranchId = settings.filialAtivaId || filiais[0]?.id || 'branch-matriz';
  const currentBranch = filiais.find((f) => f.id === activeBranchId) || filiais[0];

  // Active Store Coordinates: prioritize real settings.lojaLat / currentBranch.lat
  const storeLat = currentBranch.lat ?? (settings.lojaLat ?? -23.9688);
  const storeLon = currentBranch.lon ?? (settings.lojaLon ?? -46.3339);

  // Update Branch Coordinates helper
  const handleUpdateBranchCoords = (lat: number, lon: number, branchId?: string) => {
    const bId = branchId || currentBranch.id;
    const updatedFiliais = filiais.map((f) => {
      if (f.id === bId) {
        return { ...f, lat, lon };
      }
      return f;
    });

    updateSettings({
      filiais: updatedFiliais,
      lojaLat: bId === 'branch-matriz' ? lat : settings.lojaLat,
      lojaLon: bId === 'branch-matriz' ? lon : settings.lojaLon,
    });

    const targetBranch = filiais.find((f) => f.id === bId);
    setSaveSuccessMsg(`Coordenadas de "${targetBranch?.nome || 'Loja'}" atualizadas!`);
    setTimeout(() => setSaveSuccessMsg(null), 3000);
  };

  // Real store auto-geocoding and centralization
  const [isGeocodingStore, setIsGeocodingStore] = useState(false);
  const [geocodingStoreMsg, setGeocodingStoreMsg] = useState<string | null>(null);

  const syncStoreWithRealAddress = async (force = false) => {
    const targetAddr = (currentBranch.id === 'branch-matriz' ? realStoreAddress : currentBranch.endereco) || realStoreAddress;
    if (!targetAddr || targetAddr.length < 3) return;

    // Detect if current coordinates are old test coordinates (-24.093557, -46.620615) while address is not Mongaguá
    const isMockCoords = Math.abs(storeLat - (-24.093557)) < 0.005 && Math.abs(storeLon - (-46.620615)) < 0.005 && !targetAddr.toLowerCase().includes('mongagua');
    const needsGeocoding = force || !currentBranch.lat || !currentBranch.lon || (currentBranch.id === 'branch-matriz' && (!settings.lojaLat || !settings.lojaLon)) || isMockCoords;

    if (!needsGeocoding) return;

    setIsGeocodingStore(true);
    setGeocodingStoreMsg('Centralizando mapa no endereço real da loja...');
    try {
      const res = await fetch('/api/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: targetAddr }),
      });
      const data = await res.json();
      if (data && data.success && typeof data.lat === 'number' && typeof data.lon === 'number') {
        const { lat, lon } = data;
        handleUpdateBranchCoords(lat, lon, currentBranch.id);
        if (currentBranch.id === 'branch-matriz') {
          updateSettings({ lojaLat: lat, lojaLon: lon });
        }
        if (leafletMapRef.current) {
          leafletMapRef.current.flyTo([lat, lon], 14, { duration: 1.2 });
        }
        setGeocodingStoreMsg(`Localização centralizada: ${data.name || targetAddr}`);
      } else {
        setGeocodingStoreMsg('Aviso: Verifique o endereço em Dados da Loja');
      }
    } catch (e) {
      console.warn('Erro ao sincronizar localização da loja:', e);
    } finally {
      setIsGeocodingStore(false);
      setTimeout(() => setGeocodingStoreMsg(null), 4000);
    }
  };

  useEffect(() => {
    syncStoreWithRealAddress(false);
  }, [currentBranch.id, realStoreAddress]);

  // Delivery Tiers
  const [tiers, setTiers] = useState<DeliveryRadiusTier[]>(() => {
    if (settings.deliveryTiers && settings.deliveryTiers.length > 0) {
      return [...settings.deliveryTiers].sort((a, b) => a.distanciaKm - b.distanciaKm);
    }
    return PRESET_FOODY_TIERS;
  });

  // Keep local tiers in sync if updated from external settings
  useEffect(() => {
    if (settings.deliveryTiers && settings.deliveryTiers.length > 0) {
      setTiers([...settings.deliveryTiers].sort((a, b) => a.distanciaKm - b.distanciaKm));
    }
  }, [settings.deliveryTiers]);

  // UI State
  const [activeSideTab, setActiveSideTab] = useState<'simulador' | 'aros' | 'filiais'>('simulador');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [mapTheme, setMapTheme] = useState<'proprietario' | 'radar_vidro' | 'satelite' | 'escuro'>('proprietario');

  // Customer Test Simulation State
  const [searchAddress, setSearchAddress] = useState('');
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [customerPin, setCustomerPin] = useState<{ lat: number; lon: number; address?: string } | null>(null);
  const [simResult, setSimResult] = useState<{
    directKm: number;
    roadKm?: number;
    matchedTier: DeliveryRadiusTier | null;
    isOutOfZone: boolean;
    fee: number;
    tempoMin: number;
  } | null>(null);

  // New Ring Form State
  const [newRingKm, setNewRingKm] = useState('');
  const [newRingTaxa, setNewRingTaxa] = useState('');
  const [newRingTempo, setNewRingTempo] = useState('40');
  const [newRingCor, setNewRingCor] = useState('#F59E0B');

  // Branch Editing State
  const [isAddingBranch, setIsAddingBranch] = useState(false);
  const [newBranchNome, setNewBranchNome] = useState('');
  const [newBranchEndereco, setNewBranchEndereco] = useState('');
  const [newBranchTelefone, setNewBranchTelefone] = useState('');
  const [isGeocodingBranch, setIsGeocodingBranch] = useState(false);

  // Leaflet Map & Layer Refs
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const storeMarkerRef = useRef<L.Marker | null>(null);
  const customerMarkerRef = useRef<L.Marker | null>(null);
  const circlesLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const labelsLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const distanceLineRef = useRef<L.Polyline | null>(null);

  // Switch Map Layer Engine (Proprietary / Radar Glass / Satellite / Dark)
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
    // If 'radar_vidro', no raster tileLayer is mounted: container renders pure glass radar grid
  };

  // Keep map theme updated
  useEffect(() => {
    applyMapTheme(mapTheme);
  }, [mapTheme]);

  // Calculate Distance & Matched Ring
  const calculateResultForCoords = (cLat: number, cLon: number, addressStr?: string) => {
    const directKm = Math.round(haversineDistanceCoords(storeLat, storeLon, cLat, cLon) * 10) / 10;
    const sorted = [...tiers].sort((a, b) => a.distanciaKm - b.distanciaKm);
    const matched = sorted.find((t) => t.distanciaKm >= directKm) || null;
    const maxTier = sorted[sorted.length - 1];

    const isOutOfZone = !matched;
    const fee = matched ? matched.taxa : (maxTier ? maxTier.taxa : 25);
    const tempoMin = matched ? matched.tempoMin : (maxTier ? maxTier.tempoMin : 60);

    setCustomerPin({ lat: cLat, lon: cLon, address: addressStr });
    setSimResult({
      directKm,
      roadKm: Math.round(directKm * 1.38 * 10) / 10,
      matchedTier: matched,
      isOutOfZone,
      fee,
      tempoMin,
    });
  };

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!leafletMapRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [storeLat, storeLon],
        zoom: 13,
        zoomControl: false,
      });

      // Add Zoom Control to Top Right
      L.control.zoom({ position: 'topright' }).addTo(map);

      // Create Layer Groups
      const circlesGroup = L.layerGroup().addTo(map);
      const labelsGroup = L.layerGroup().addTo(map);

      circlesLayerGroupRef.current = circlesGroup;
      labelsLayerGroupRef.current = labelsGroup;
      leafletMapRef.current = map;

      // Apply initial proprietary tile layer
      applyMapTheme(mapTheme);

      // Handle Map Click: Drop Customer Pin & Calculate Aro
      map.on('click', (e: L.LeafletMouseEvent) => {
        const { lat, lng } = e.latlng;
        calculateResultForCoords(lat, lng, `Ponto no Mapa (${lat.toFixed(5)}, ${lng.toFixed(5)})`);
      });
    }

    return () => {
      // Cleanup map on unmount
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
    };
  }, []);

  // Update Store Center & Markers when storeLat / storeLon changes
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map) return;

    map.setView([storeLat, storeLon], 13);

    // Remove old store marker if exists
    if (storeMarkerRef.current) {
      storeMarkerRef.current.remove();
    }

    // Custom Store Marker Icon (Blue pin with home / store motif)
    const storeHtmlIcon = L.divIcon({
      className: 'custom-store-pin',
      html: `
        <div style="position: relative; display: flex; align-items: center; justify-content: center;">
          <div style="position: absolute; width: 42px; height: 42px; border-radius: 9999px; background: rgba(59, 130, 246, 0.25); animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
          <div style="width: 38px; height: 38px; border-radius: 50%; background: #2563EB; border: 3px solid #FFFFFF; box-shadow: 0 4px 14px rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center; color: white;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
          </div>
        </div>
      `,
      iconSize: [42, 42],
      iconAnchor: [21, 21],
    });

    const storeMarker = L.marker([storeLat, storeLon], {
      icon: storeHtmlIcon,
      draggable: true,
      title: currentBranch.nome,
    }).addTo(map);

    storeMarker.bindPopup(`
      <div style="font-family: sans-serif; padding: 4px;">
        <strong style="font-size: 14px; color: #1E293B;">🏢 ${currentBranch.nome}</strong>
        <p style="font-size: 12px; color: #64748B; margin: 4px 0 6px 0;">${currentBranch.endereco}</p>
        <span style="font-size: 10px; background: #EFF6FF; color: #2563EB; padding: 2px 8px; border-radius: 9999px; font-weight: 600;">
          Centro dos Aros de Entrega
        </span>
      </div>
    `);

    // Allow dragging store marker to relocate center
    storeMarker.on('dragend', (e) => {
      const newPos = (e.target as L.Marker).getLatLng();
      if (window.confirm(`Deseja atualizar a localização central da filial "${currentBranch.nome}" para as coordenadas (${newPos.lat.toFixed(6)}, ${newPos.lng.toFixed(6)})?`)) {
        handleUpdateBranchCoords(newPos.lat, newPos.lng);
      } else {
        storeMarker.setLatLng([storeLat, storeLon]);
      }
    });

    storeMarkerRef.current = storeMarker;
  }, [storeLat, storeLon, currentBranch.nome, currentBranch.endereco]);

  // Render Concentric Glass Rings (Aros de Raio) and Label Badges
  useEffect(() => {
    const map = leafletMapRef.current;
    const circlesGroup = circlesLayerGroupRef.current;
    const labelsGroup = labelsLayerGroupRef.current;
    if (!map || !circlesGroup || !labelsGroup) return;

    circlesGroup.clearLayers();
    labelsGroup.clearLayers();

    const sortedTiers = [...tiers].sort((a, b) => a.distanciaKm - b.distanciaKm);

    // Draw concentric circles from largest to smallest so smaller rings stay hoverable/clickable
    // Or from smallest to largest with correct pointer interaction
    const reversed = [...sortedTiers].reverse();

    reversed.forEach((tier) => {
      const radiusMeters = tier.distanciaKm * 1000;
      const color = tier.cor || DEFAULT_RING_COLORS[sortedTiers.indexOf(tier) % DEFAULT_RING_COLORS.length];

      // Concentric circular ring ("Aro desenhado no vidro")
      const circle = L.circle([storeLat, storeLon], {
        radius: radiusMeters,
        color: color,
        weight: 2.5,
        opacity: 0.9,
        fillColor: color,
        fillOpacity: 0.14,
        interactive: false, // let clicks pass through to map
      });

      circle.addTo(circlesGroup);
    });

    // Draw Label Badges along the horizontal East axis (like in the Foody Delivery screenshot!)
    sortedTiers.forEach((tier, index) => {
      const color = tier.cor || DEFAULT_RING_COLORS[index % DEFAULT_RING_COLORS.length];
      const radiusMeters = tier.distanciaKm * 1000;

      // Project East point from store center: 1 degree lon ~ 111,320m * cos(lat)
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
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            white-space: nowrap;
            gap: 6px;
            cursor: pointer;
            transition: all 0.2s ease;
          ">
            <span style="
              font-size: 11px;
              font-weight: 800;
              color: #1E293B;
              letter-spacing: 0.02em;
            ">${tier.distanciaKm.toLocaleString('pt-BR', { minimumFractionDigits: tier.distanciaKm % 1 === 0 ? 0 : 1 })} KM</span>
            <span style="
              font-size: 11px;
              font-weight: 900;
              color: ${color};
              background: ${color}15;
              padding: 1px 6px;
              border-radius: 6px;
            ">R$ ${tier.taxa.toFixed(2).replace('.', ',')}</span>
          </div>
        `,
        iconSize: [0, 0],
      });

      const labelMarker = L.marker([labelLat, labelLon], {
        icon: labelIcon,
        interactive: true,
      });

      labelMarker.bindTooltip(
        `<strong>${tier.nome || `Aro de ${tier.distanciaKm} km`}</strong><br/>Taxa: R$ ${tier.taxa.toFixed(2).replace('.', ',')}<br/>Tempo estimado: ${tier.tempoMin} min`,
        { direction: 'top' }
      );

      labelMarker.addTo(labelsGroup);
    });
  }, [tiers, storeLat, storeLon]);

  // Update Customer Pin Marker and Connection Line
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map) return;

    if (!customerPin) {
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

    // Customer Pin Icon (Red/Amber target pin)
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

    customerMarkerRef.current.bindPopup(`
      <div style="font-family: sans-serif; padding: 4px;">
        <strong style="font-size: 13px; color: #1E293B;">📍 Pino do Cliente</strong>
        <p style="font-size: 11px; color: #64748B; margin: 3px 0;">${customerPin.address || 'Local selecionado'}</p>
        <span style="font-size: 10px; background: #FEE2E2; color: #DC2626; padding: 2px 8px; border-radius: 9999px; font-weight: 700;">
          ${simResult ? `${simResult.directKm} km da Loja` : ''}
        </span>
      </div>
    `).openPopup();

    // Dotted line connecting Store Pin to Customer Pin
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
  }, [customerPin, storeLat, storeLon, simResult]);

  // Geocode Address Search in Simulation Tab
  const handleSearchCustomerAddress = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchAddress.trim()) return;

    setIsGeocoding(true);
    try {
      // 1. Call geocode endpoint with store address context
      const res = await fetch('/api/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: searchAddress,
        }),
      });

      const data = await res.json();
      if (data && data.lat && data.lon) {
        calculateResultForCoords(data.lat, data.lon, data.name || searchAddress);

        // Smooth fly to customer location with both store and customer in view
        const map = leafletMapRef.current;
        if (map) {
          const bounds = L.latLngBounds([
            [storeLat, storeLon],
            [data.lat, data.lon],
          ]);
          map.fitBounds(bounds, { padding: [60, 60], maxZoom: 15 });
        }
      } else {
        alert('Endereço não localizado com precisão. Tente incluir rua, número, bairro e cidade, ou clique diretamente no mapa para posicionar o pino.');
      }
    } catch (err: any) {
      console.error('Erro na geocodificação:', err);
      alert('Não foi possível geocodificar o endereço neste momento. Você pode clicar diretamente no mapa para marcar o pino do cliente.');
    } finally {
      setIsGeocoding(false);
    }
  };

  // Center map on store pin or re-sync with real address
  const handleCenterOnStore = async () => {
    const map = leafletMapRef.current;
    const targetAddr = (currentBranch.id === 'branch-matriz' ? realStoreAddress : currentBranch.endereco) || realStoreAddress;
    const isMockCoords = Math.abs(storeLat - (-24.093557)) < 0.005 && Math.abs(storeLon - (-46.620615)) < 0.005 && targetAddr && !targetAddr.toLowerCase().includes('mongagua');

    if (targetAddr && (!storeLat || !storeLon || isMockCoords)) {
      await syncStoreWithRealAddress(true);
      return;
    }

    if (map) {
      map.flyTo([storeLat, storeLon], 14, { duration: 1.2 });
    }
  };

  // Locate current user via GPS
  const handleLocateMe = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          calculateResultForCoords(latitude, longitude, 'Minha Localização GPS Atual');
          const map = leafletMapRef.current;
          if (map) {
            map.flyTo([latitude, longitude], 15);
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

  // Add new ring to tiers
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

    // Select next color in palette
    const nextColorIndex = updated.length % DEFAULT_RING_COLORS.length;
    setNewRingCor(DEFAULT_RING_COLORS[nextColorIndex]);
  };

  // Remove ring from tiers
  const handleRemoveRing = (distanciaKm: number) => {
    if (tiers.length <= 1) {
      alert('Você precisa manter pelo menos 1 aro de entrega configurado.');
      return;
    }
    const updated = tiers.filter((t) => t.distanciaKm !== distanciaKm);
    setTiers(updated);
  };

  // Load Preset (Foody Delivery or Urban)
  const handleLoadPreset = (preset: 'foody' | 'urbano') => {
    const selected = preset === 'foody' ? PRESET_FOODY_TIERS : PRESET_URBANO_TIERS;
    setTiers(selected);
  };

  // Save Tiers to Global Settings
  const handleSaveTiers = () => {
    setIsSaving(true);
    updateSettings({
      deliveryTiers: tiers,
    });
    setTimeout(() => {
      setIsSaving(false);
      setSaveSuccessMsg('Aros de entrega salvos com sucesso!');
      setTimeout(() => setSaveSuccessMsg(null), 3000);
    }, 400);
  };

  // Switch Active Branch
  const handleSelectBranch = (branchId: string) => {
    updateSettings({ filialAtivaId: branchId });
    const target = filiais.find((f) => f.id === branchId);
    if (target && target.lat && target.lon && leafletMapRef.current) {
      leafletMapRef.current.flyTo([target.lat, target.lon], 13, { duration: 1.2 });
    }
  };

  // Add New Branch with Geocoding
  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBranchNome.trim() || !newBranchEndereco.trim()) {
      alert('Preencha o nome e o endereço da nova filial.');
      return;
    }

    setIsGeocodingBranch(true);
    let lat = storeLat;
    let lon = storeLon;

    try {
      const res = await fetch('/api/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: newBranchEndereco }),
      });
      const data = await res.json();
      if (data && data.lat && data.lon) {
        lat = data.lat;
        lon = data.lon;
      }
    } catch (e) {
      console.warn('Geocode branch error, using current coords:', e);
    } finally {
      setIsGeocodingBranch(false);
    }

    const newBranch: BranchStore = {
      id: `branch-${Date.now()}`,
      nome: newBranchNome.trim(),
      endereco: newBranchEndereco.trim(),
      telefone: newBranchTelefone.trim(),
      lat,
      lon,
      ativa: true,
    };

    const updated = [...filiais, newBranch];
    updateSettings({
      filiais: updated,
      filialAtivaId: newBranch.id,
    });

    setIsAddingBranch(false);
    setNewBranchNome('');
    setNewBranchEndereco('');
    setNewBranchTelefone('');
    setSaveSuccessMsg(`Filial "${newBranch.nome}" cadastrada com sucesso!`);
    setTimeout(() => setSaveSuccessMsg(null), 3000);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-2px)] bg-stone-50 overflow-hidden select-none">
      {/* Top Header Bar */}
      <header className="bg-white border-b border-stone-200 px-5 py-3 flex flex-wrap items-center justify-between gap-4 shrink-0 shadow-sm z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 flex items-center justify-center shrink-0 shadow-sm">
            <Compass size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-serif font-bold text-stone-900 leading-none">
                Aros & Raios de Entrega
              </h1>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200">
                Visualização de Vidro
              </span>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                <ShieldCheck size={12} className="text-emerald-600" />
                Motor Proprietário
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
              <span>Centralize sua loja e verifique o frete em aros concêntricos</span>
              <span className="text-stone-300">•</span>
              <span className="text-stone-800 font-semibold truncate max-w-sm flex items-center gap-1 bg-stone-100 px-2 py-0.5 rounded-md border border-stone-200">
                <Store size={12} className="text-amber-600 shrink-0" />
                <span className="truncate">{realStoreAddress || currentBranch.endereco}</span>
              </span>
              {isGeocodingStore && (
                <span className="text-xs text-amber-600 font-medium animate-pulse flex items-center gap-1">
                  <RefreshCw size={11} className="animate-spin" />
                  Sincronizando GPS...
                </span>
              )}
              {geocodingStoreMsg && !isGeocodingStore && (
                <span className="text-[11px] text-emerald-700 font-medium bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                  {geocodingStoreMsg}
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Branch Selector & Actions */}
        <div className="flex items-center gap-2">
          {/* Map Layer Mode Switcher */}
          <div className="hidden sm:flex items-center gap-1 bg-stone-100 p-1 rounded-xl border border-stone-200 text-xs">
            <Layers size={13} className="text-stone-500 ml-1.5 mr-0.5" />
            <button
              type="button"
              onClick={() => setMapTheme('proprietario')}
              className={`px-2 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${
                mapTheme === 'proprietario'
                  ? 'bg-white text-stone-900 shadow-2xs font-bold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
              title="Mapa de Ruas Proprietário (Sem API Key)"
            >
              Mapa Proprietário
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

          {/* Filial Selector */}
          <div className="flex items-center gap-2 bg-stone-100 p-1 rounded-xl border border-stone-200">
            <Building2 size={16} className="text-stone-500 ml-2" />
            <select
              value={activeBranchId}
              onChange={(e) => handleSelectBranch(e.target.value)}
              className="bg-transparent text-xs font-semibold text-stone-800 pr-3 py-1 cursor-pointer focus:outline-none"
            >
              {filiais.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome} {f.id === 'branch-matriz' ? '(Matriz)' : ''}
                </option>
              ))}
            </select>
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

      {/* Main Workspace Layout (Map + HUD Panel) */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* Left / Main: The Interactive Leaflet Map with Glass Rings */}
        <div className={`flex-1 h-full w-full relative transition-colors duration-300 ${
          mapTheme === 'radar_vidro'
            ? 'glass-radar-container'
            : mapTheme === 'escuro'
            ? 'bg-slate-950'
            : 'bg-stone-100'
        }`}>
          <div ref={mapContainerRef} className="w-full h-full" style={{ minHeight: '400px' }} />

          {/* Floating Instruction Chip over Map */}
          <div className="absolute top-3 left-3 z-[1000] pointer-events-none">
            <div className="bg-white/95 backdrop-blur-md px-3.5 py-2 rounded-xl shadow-md border border-stone-200/80 text-xs font-medium text-stone-700 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse shrink-0"></span>
              <span>
                💡 <strong>Clique no mapa</strong> para posicionar o pino do cliente ou use a busca ao lado.
              </span>
            </div>
          </div>

          {/* Floating Ring Legend overlay in bottom left */}
          <div className="absolute bottom-4 left-4 z-[1000] bg-white/95 backdrop-blur-md p-3 rounded-2xl shadow-lg border border-stone-200/90 max-w-xs">
            <div className="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-stone-100">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                <Layers size={13} className="text-amber-500" />
                Aros Ativos ({tiers.length})
              </span>
              <span className="text-[10px] font-semibold text-stone-400">
                Raio Máx: {tiers[tiers.length - 1]?.distanciaKm || 0} km
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
              {tiers.map((t, idx) => {
                const color = t.cor || DEFAULT_RING_COLORS[idx % DEFAULT_RING_COLORS.length];
                const isMatched = simResult?.matchedTier?.distanciaKm === t.distanciaKm;
                return (
                  <div
                    key={t.distanciaKm}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all ${
                      isMatched
                        ? 'bg-amber-50 border-amber-400 text-stone-900 ring-2 ring-amber-400/40 shadow-xs'
                        : 'bg-stone-50 border-stone-200 text-stone-700'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                    <span>{t.distanciaKm} km:</span>
                    <span className="font-bold text-stone-900">R$ {t.taxa.toFixed(2).replace('.', ',')}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right / Sidebar Control Panel */}
        <div
          className={`${
            isFullscreen ? 'hidden' : 'w-full lg:w-96'
          } bg-white border-l border-stone-200 flex flex-col h-full shrink-0 shadow-lg z-10`}
        >
          {/* Tabs Navigation */}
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
              <span>Configurar Aros</span>
            </button>
            <button
              onClick={() => setActiveSideTab('filiais')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeSideTab === 'filiais'
                  ? 'bg-white text-stone-900 shadow-xs border border-stone-200/80'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              <Building2 size={14} className={activeSideTab === 'filiais' ? 'text-blue-500' : ''} />
              <span>Filiais</span>
            </button>
          </div>

          {/* Tab Content Container */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* TAB 1: SIMULADOR DE ENTREGA */}
            {activeSideTab === 'simulador' && (
              <div className="space-y-4 animate-fade-in">
                {/* Real Store Origin Card */}
                <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-stone-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Store size={13} className="text-amber-600" />
                      Origem da Loja (Dados Reais)
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('settings')}
                      className="text-[11px] text-amber-700 hover:text-amber-900 font-semibold underline underline-offset-2 transition-colors cursor-pointer"
                    >
                      Alterar Endereço
                    </button>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-stone-900 truncate">
                      {currentBranch.nome}
                    </div>
                    <div className="text-[11px] text-stone-600 mt-0.5 leading-snug">
                      📍 {realStoreAddress || currentBranch.endereco || 'Endereço da Loja'}
                    </div>
                    <div className="text-[10px] font-mono text-stone-500 mt-1 flex items-center gap-1.5">
                      <span>Coordenadas: {storeLat.toFixed(4)}, {storeLon.toFixed(4)}</span>
                      {isGeocodingStore && (
                        <span className="text-amber-600 font-sans animate-pulse font-medium">• Buscando GPS...</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1 border-t border-stone-200">
                    <button
                      type="button"
                      onClick={handleCenterOnStore}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 text-[11px] font-semibold transition-all cursor-pointer shadow-2xs"
                    >
                      <Crosshair size={12} className="text-blue-600" />
                      <span>Ver Centro no Mapa</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => syncStoreWithRealAddress(true)}
                      disabled={isGeocodingStore || !realStoreAddress}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold transition-all cursor-pointer shadow-2xs disabled:opacity-50"
                      title="Sincronizar com endereço dos Dados da Loja"
                    >
                      <RefreshCw size={12} className={isGeocodingStore ? 'animate-spin' : ''} />
                      <span>Sincronizar GPS</span>
                    </button>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-stone-900 mb-1 flex items-center gap-1.5">
                    <MapPin size={16} className="text-red-500" />
                    Testar Endereço do Cliente
                  </h3>
                  <p className="text-xs text-stone-500 leading-relaxed">
                    Digite um endereço de destino para projetar o pino dentro dos aros e calcular a taxa exata.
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
                          <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                          <span>Buscando no mapa...</span>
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
                  <div
                    className="p-4 rounded-2xl border transition-all shadow-sm"
                    style={{
                      borderColor: simResult.matchedTier?.cor || '#CBD5E1',
                      backgroundColor: simResult.matchedTier ? `${simResult.matchedTier.cor}10` : '#F8FAFC',
                    }}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                        <Sparkles size={14} className="text-amber-500" />
                        Resultado do Cálculo
                      </span>
                      {simResult.isOutOfZone ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 border border-red-200">
                          <AlertTriangle size={12} />
                          Fora da Cobertura
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white shadow-xs"
                          style={{ backgroundColor: simResult.matchedTier?.cor || '#10B981' }}
                        >
                          <ShieldCheck size={12} />
                          Dentro do Aro
                        </span>
                      )}
                    </div>

                    {/* Matched Ring Big Banner */}
                    <div className="bg-white p-3.5 rounded-xl border border-stone-200/80 mb-3 shadow-2xs">
                      <div className="text-xs text-stone-500 mb-0.5">Aro Detectado no Vidro:</div>
                      <div className="text-lg font-bold text-stone-900 flex items-center gap-2">
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0"
                          style={{ backgroundColor: simResult.matchedTier?.cor || '#CBD5E1' }}
                        />
                        <span>
                          {simResult.matchedTier?.nome ||
                            (simResult.matchedTier ? `Aro de ${simResult.matchedTier.distanciaKm} km` : 'Acima do Raio Máximo')}
                        </span>
                      </div>
                    </div>

                    {/* Metrics Grid */}
                    <div className="grid grid-cols-2 gap-2 mb-3">
                      <div className="bg-white p-2.5 rounded-xl border border-stone-200/80 shadow-2xs">
                        <span className="text-[11px] text-stone-500 block">Taxa de Frete:</span>
                        <span className="text-base font-black text-stone-900">
                          R$ {simResult.fee.toFixed(2).replace('.', ',')}
                        </span>
                      </div>
                      <div className="bg-white p-2.5 rounded-xl border border-stone-200/80 shadow-2xs">
                        <span className="text-[11px] text-stone-500 block">Tempo Estimado:</span>
                        <span className="text-base font-bold text-stone-900">
                          {simResult.tempoMin} min
                        </span>
                      </div>
                    </div>

                    {/* Distance Details */}
                    <div className="bg-white/70 p-2.5 rounded-xl border border-stone-200/60 text-[11px] space-y-1">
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
                      <div className="flex justify-between text-stone-600 truncate">
                        <span>Ponto Selecionado:</span>
                        <span className="text-stone-700 truncate max-w-[170px]" title={customerPin?.address}>
                          {customerPin?.address || 'Coordenadas no mapa'}
                        </span>
                      </div>
                    </div>

                    {/* Action Button */}
                    <button
                      onClick={() => setActiveTab('pdv')}
                      className="w-full mt-3 inline-flex items-center justify-center gap-2 bg-stone-900 hover:bg-stone-800 text-white py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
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
                      Digite um endereço ou clique em qualquer lugar do mapa para ver o pino dentro dos aros e calcular o valor.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: CONFIGURAR AROS DE ENTREGA */}
            {activeSideTab === 'aros' && (
              <div className="space-y-4 animate-fade-in">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-stone-900">Aros & Taxas de Entrega</h3>
                    <p className="text-xs text-stone-500">Defina os raios em KM e os preços correspondentes.</p>
                  </div>
                  <button
                    onClick={handleSaveTiers}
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
                    <span>Adicionar Novo Aro</span>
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
                    <span className="text-[10px] font-semibold text-stone-600">Cor do Aro no Vidro:</span>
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
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                    Aros Configurados ({tiers.length})
                  </span>
                  {tiers.map((tier, idx) => {
                    const color = tier.cor || DEFAULT_RING_COLORS[idx % DEFAULT_RING_COLORS.length];
                    return (
                      <div
                        key={tier.distanciaKm}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-stone-200 shadow-2xs hover:border-stone-300 transition-colors"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs" style={{ backgroundColor: color }} />
                          <div>
                            <span className="text-xs font-bold text-stone-900">
                              Até {tier.distanciaKm.toLocaleString('pt-BR', { minimumFractionDigits: tier.distanciaKm % 1 === 0 ? 0 : 1 })} KM
                            </span>
                            <span className="text-[10px] text-stone-400 block">
                              Prazo ~{tier.tempoMin} min
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-xs font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                            R$ {tier.taxa.toFixed(2).replace('.', ',')}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveRing(tier.distanciaKm)}
                            className="text-stone-300 hover:text-red-600 transition-colors p-1"
                            title="Remover aro"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: GESTÃO DE FILIAIS & CENTRALIZAÇÃO */}
            {activeSideTab === 'filiais' && (
              <div className="space-y-4 animate-fade-in">
                <div>
                  <h3 className="text-sm font-bold text-stone-900 mb-1 flex items-center gap-1.5">
                    <Building2 size={16} className="text-blue-600" />
                    Filiais & Centralização da Loja
                  </h3>
                  <p className="text-xs text-stone-500 leading-relaxed">
                    O sistema suporta múltiplas filiais em cidades e estados diferentes. Selecione qual unidade é o centro ativo do mapa.
                  </p>
                </div>

                {/* Current Active Branch Coordinates Card */}
                <div className="bg-blue-50/60 p-3.5 rounded-xl border border-blue-200/70 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-blue-900">{currentBranch.nome}</span>
                    <span className="text-[10px] uppercase font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-md">
                      Ativa
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-600 leading-relaxed">
                    {currentBranch.id === 'branch-matriz' ? (realStoreAddress || currentBranch.endereco) : currentBranch.endereco}
                  </p>

                  <div className="grid grid-cols-2 gap-2 text-[10px] text-stone-500 pt-1 border-t border-blue-200/50">
                    <div>
                      <span>Latitude:</span>
                      <strong className="block text-stone-800">{storeLat.toFixed(6)}</strong>
                    </div>
                    <div>
                      <span>Longitude:</span>
                      <strong className="block text-stone-800">{storeLon.toFixed(6)}</strong>
                    </div>
                  </div>

                  {currentBranch.id === 'branch-matriz' && (
                    <div className="pt-2 border-t border-blue-200/50 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-blue-800 font-semibold flex items-center gap-1">
                        <Store size={12} />
                        Vinculado aos Dados da Loja
                      </span>
                      <button
                        type="button"
                        onClick={() => syncStoreWithRealAddress(true)}
                        disabled={isGeocodingStore || !realStoreAddress}
                        className="text-[10px] font-bold text-blue-700 bg-white hover:bg-blue-100 border border-blue-300 px-2 py-1 rounded-md transition-colors flex items-center gap-1 disabled:opacity-50"
                      >
                        <RefreshCw size={10} className={isGeocodingStore ? 'animate-spin' : ''} />
                        Sincronizar Coordenadas
                      </button>
                    </div>
                  )}

                  <p className="text-[10px] text-blue-700 italic">
                    💡 Dica: Você pode arrastar o pino azul da loja diretamente no mapa para ajustar as coordenadas exatas!
                  </p>
                </div>

                {/* Add Branch Button / Form */}
                {!isAddingBranch ? (
                  <button
                    type="button"
                    onClick={() => setIsAddingBranch(true)}
                    className="w-full py-2.5 px-3 rounded-xl border-2 border-dashed border-stone-300 hover:border-stone-400 text-stone-600 text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Plus size={15} />
                    <span>Cadastrar Nova Filial</span>
                  </button>
                ) : (
                  <form onSubmit={handleCreateBranch} className="bg-stone-50 p-3.5 rounded-xl border border-stone-300 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-stone-900">Nova Filial</span>
                      <button
                        type="button"
                        onClick={() => setIsAddingBranch(false)}
                        className="text-stone-400 hover:text-stone-600 text-xs"
                      >
                        Cancelar
                      </button>
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-stone-600 block mb-1">Nome da Filial:</label>
                      <input
                        type="text"
                        placeholder="Ex: Filial Macaé (Centro)"
                        value={newBranchNome}
                        onChange={(e) => setNewBranchNome(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-medium text-stone-800 bg-white"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-stone-600 block mb-1">Endereço Completo:</label>
                      <input
                        type="text"
                        placeholder="Ex: Av. Rui Barbosa, 1000 - Centro, Macaé - RJ"
                        value={newBranchEndereco}
                        onChange={(e) => setNewBranchEndereco(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-medium text-stone-800 bg-white"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-stone-600 block mb-1">Telefone / WhatsApp:</label>
                      <input
                        type="text"
                        placeholder="Ex: (22) 99876-5432"
                        value={newBranchTelefone}
                        onChange={(e) => setNewBranchTelefone(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-medium text-stone-800 bg-white"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isGeocodingBranch}
                      className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                    >
                      {isGeocodingBranch ? 'Localizando no mapa...' : 'Salvar e Centralizar'}
                    </button>
                  </form>
                )}

                {/* Branch Listing */}
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                    Filiais Cadastradas ({filiais.length})
                  </span>
                  {filiais.map((branch) => {
                    const isSelected = branch.id === currentBranch.id;
                    return (
                      <div
                        key={branch.id}
                        onClick={() => handleSelectBranch(branch.id)}
                        className={`p-2.5 rounded-xl border cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-blue-50/70 border-blue-400 shadow-xs'
                            : 'bg-white border-stone-200 hover:border-stone-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-stone-900">{branch.nome}</span>
                          {isSelected && (
                            <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-md">
                              Selecionada
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-stone-500 mt-1 truncate">{branch.endereco}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DeliveryRaiosView;
