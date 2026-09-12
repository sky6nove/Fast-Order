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
