import { DeliveryHexagonZone, DeliveryRadiusTier, DeliveryZoneMode } from '../types';
import { haversineDistanceCoords } from './addressUtils';

/**
 * Calculates the 6 vertices of a regular hexagon on the Earth's surface given a center (lat, lon) and radius in km.
 * Uses a 30-degree offset for the flat-topped honeycomb geometry.
 */
export function getHexagonVertices(
  centerLat: number,
  centerLon: number,
  radiusKm: number
): [number, number][] {
  const R = 6371; // Earth radius in km
  const vertices: [number, number][] = [];
  const latRad = (centerLat * Math.PI) / 180;

  for (let i = 0; i < 6; i++) {
    // 30, 90, 150, 210, 270, 330 degrees for regular hexagon
    const angleDeg = 30 + i * 60;
    const angleRad = (angleDeg * Math.PI) / 180;

    const dLat = (radiusKm / R) * (180 / Math.PI) * Math.cos(angleRad);
    const dLon = (radiusKm / (R * Math.cos(latRad))) * (180 / Math.PI) * Math.sin(angleRad);

    vertices.push([centerLat + dLat, centerLon + dLon]);
  }

  return vertices;
}

/**
 * Ray-casting algorithm to determine if a geographic point (lat, lon) is inside a polygon of vertices.
 * Point: [lat, lon]
 * Vertices: Array of [lat, lon]
 */
export function isPointInPolygon(
  point: [number, number],
  vertices: [number, number][]
): boolean {
  const [y, x] = point; // [lat, lon]
  let inside = false;

  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const [yi, xi] = vertices[i];
    const [yj, xj] = vertices[j];

    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;

    if (intersect) inside = !inside;
  }

  return inside;
}

/**
 * Checks if a coordinate (lat, lon) falls inside a specific hexagon zone.
 */
export function isPointInHexagon(
  lat: number,
  lon: number,
  hexagon: DeliveryHexagonZone
): boolean {
  if (!hexagon || !hexagon.ativa) return false;

  // First fast boundary check: distance from center must not exceed radiusKm * 1.15
  const distCenter = haversineDistanceCoords(hexagon.lat, hexagon.lon, lat, lon);
  if (distCenter > hexagon.raioKm * 1.15) {
    return false;
  }

  // Precise polygon ray-casting test
  const vertices = getHexagonVertices(hexagon.lat, hexagon.lon, hexagon.raioKm);
  return isPointInPolygon([lat, lon], vertices);
}

/**
 * Finds the first or most specific active hexagon that contains the point.
 */
export function findMatchingHexagon(
  lat: number,
  lon: number,
  hexagons?: DeliveryHexagonZone[]
): DeliveryHexagonZone | null {
  if (!hexagons || hexagons.length === 0) return null;

  const activeHexs = hexagons.filter((h) => h.ativa);
  for (const hex of activeHexs) {
    if (isPointInHexagon(lat, lon, hex)) {
      return hex;
    }
  }

  return null;
}

/**
 * Default sample hexagon zones demonstrating regional difficulty / special pricing in coastal / urban settings
 */
export const DEFAULT_HEXAGONS: DeliveryHexagonZone[] = [
  {
    id: 'hex-dificil-acesso',
    nome: 'Morro / Zona Alta Dificuldade',
    descricao: 'Subida íngreme com curvas estreitas e acesso restrito para motos',
    lat: -24.0880,
    lon: -46.6150,
    raioKm: 1.8,
    taxa: 14.0,
    tipoPreco: 'fixo',
    tempoMin: 55,
    bloqueado: false,
    cor: '#8B5CF6', // Roxo Violeta
    ativa: true,
  },
  {
    id: 'hex-centro-express',
    nome: 'Área Central / Alta Demanda',
    descricao: 'Região com taxa diferenciada por trânsito intenso e pedágio urbano',
    lat: -24.1020,
    lon: -46.6320,
    raioKm: 2.2,
    taxa: 6.0,
    tipoPreco: 'adicional',
    tempoMin: 45,
    bloqueado: false,
    cor: '#EF4444', // Vermelho Coral
    ativa: true,
  },
];

export interface GenerateHoneycombOptions {
  centerLat: number;
  centerLon: number;
  hexagonRadiusKm: number; // Raio do hexágono individual (ex: 1.0 km)
  circleRadiusKm: number; // Raio máximo do círculo a preencher (ex: 5.0 km)
  tiers: DeliveryRadiusTier[]; // Aros concêntricos para herdar preços e tempos
  initialActive?: boolean; // Se começam ativos ou inativos (para ativar ao clicar)
  namePrefix?: string;
}

/**
 * Estimates how many hexagons will be generated for a circle radius and hexagon radius
 */
export function estimateHoneycombCount(circleRadiusKm: number, hexagonRadiusKm: number): number {
  if (hexagonRadiusKm <= 0 || circleRadiusKm <= 0) return 0;
  // Area of circle = PI * R^2; Area of regular hexagon = (3 * sqrt(3) / 2) * r^2 (~2.598 * r^2)
  const hexArea = 2.598 * hexagonRadiusKm * hexagonRadiusKm;
  const circleArea = Math.PI * circleRadiusKm * circleRadiusKm;
  return Math.max(1, Math.round(circleArea / hexArea));
}

/**
 * Generates a seamless honeycomb hexagonal grid that tiles the area of a circle.
 * Each hexagon adopts the base fee (taxa) and estimated time of the concentric ring (tier) it falls into.
 */
export function generateHexagonHoneycombGrid(options: GenerateHoneycombOptions): DeliveryHexagonZone[] {
  const {
    centerLat,
    centerLon,
    hexagonRadiusKm,
    circleRadiusKm,
    tiers,
    initialActive = true,
  } = options;

  const R_EARTH = 6371; // Earth radius in km
  const r = Math.max(0.1, hexagonRadiusKm);
  const maxR = Math.max(r, circleRadiusKm);

  const latRad = (centerLat * Math.PI) / 180;
  const kmToLat = 180 / (Math.PI * R_EARTH);
  const kmToLon = 180 / (Math.PI * R_EARTH * Math.cos(latRad));

  // Flat-topped regular hexagon step sizes
  const deltaX = 1.5 * r; // Horizontal spacing between columns
  const deltaY = Math.sqrt(3) * r; // Vertical spacing between rows in the same column
  const halfDeltaY = deltaY / 2; // Vertical offset for alternate columns

  const maxCols = Math.ceil((maxR + r) / deltaX);
  const maxRows = Math.ceil((maxR + r) / deltaY);

  const sortedTiers = [...tiers].sort((a, b) => a.distanciaKm - b.distanciaKm);
  const fallbackTier: DeliveryRadiusTier = sortedTiers[sortedTiers.length - 1] || {
    distanciaKm: maxR,
    taxa: 12.0,
    tempoMin: 50,
    cor: '#8B5CF6',
    nome: 'Aro Padrão',
  };

  const results: DeliveryHexagonZone[] = [];
  const timestamp = Date.now().toString(36);
  let hexIndex = 1;

  for (let col = -maxCols; col <= maxCols; col++) {
    const xKm = col * deltaX;
    const colOffset = Math.abs(col) % 2 === 1 ? halfDeltaY : 0;

    for (let row = -maxRows; row <= maxRows; row++) {
      const yKm = row * deltaY + colOffset;
      const distFromCenterKm = Math.sqrt(xKm * xKm + yKm * yKm);

      // Only include hexagons whose center or boundary is within the circle coverage area
      if (distFromCenterKm > maxR + r * 0.15) {
        continue;
      }

      const hexLat = centerLat + yKm * kmToLat;
      const hexLon = centerLon + xKm * kmToLon;

      const realDistKm = haversineDistanceCoords(centerLat, centerLon, hexLat, hexLon);
      const roundedDist = Math.round(realDistKm * 10) / 10;

      // Find matching concentric ring (tier) for price inheritance
      const matchedTier = sortedTiers.find((t) => t.distanciaKm >= realDistKm) || fallbackTier;
      const tierIndex = matchedTier ? sortedTiers.indexOf(matchedTier) + 1 : sortedTiers.length;
      const tierName = matchedTier?.nome || `Aro ${tierIndex} (até ${matchedTier?.distanciaKm || roundedDist} km)`;

      const hexId = `hex-grid-${col}_${row}-${timestamp}`;
      const hexName = `⬢ Hex #${hexIndex} (${roundedDist} km)`;

      results.push({
        id: hexId,
        nome: hexName,
        descricao: `Hexágono no ${tierName} (${roundedDist} km da loja)`,
        lat: hexLat,
        lon: hexLon,
        raioKm: r,
        taxa: matchedTier ? matchedTier.taxa : fallbackTier.taxa,
        tipoPreco: 'fixo',
        tempoMin: matchedTier ? matchedTier.tempoMin : fallbackTier.tempoMin,
        bloqueado: false,
        cor: matchedTier?.cor || '#8B5CF6',
        ativa: initialActive,
        distanciaKm: roundedDist,
        aroOrigem: tierName,
        taxaOriginalAro: matchedTier ? matchedTier.taxa : fallbackTier.taxa,
      });

      hexIndex++;
    }
  }

  // Sort by distance from store so the closest hexagons appear first in lists
  results.sort((a, b) => (a.distanciaKm || 0) - (b.distanciaKm || 0));

  // Re-number names neatly in order of distance
  return results.map((h, idx) => ({
    ...h,
    nome: `⬢ Hexágono #${idx + 1} (${h.distanciaKm} km)`,
  }));
}

