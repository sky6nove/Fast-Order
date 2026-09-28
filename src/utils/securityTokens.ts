import { StoreSettings } from '../types';
import { getActiveTenantSlug, sanitizeTenantSlug } from './tenantClient';

export type OperationalModule = 'totem' | 'cozinha' | 'painel' | 'delivery' | 'entregador';

/**
 * Generate a cryptographically strong, non-guessable token for operational views.
 * Format: prefix_randomHex (e.g. ttm_9f83a8b2c4e1f7a0b3c6d9e2f5a8c1)
 */
export function generateSecureToken(prefix: 'ttm' | 'kds' | 'pnl' | 'dlv' | 'ent'): string {
  if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
    const array = new Uint8Array(16);
    window.crypto.getRandomValues(array);
    const hex = Array.from(array, (byte) => byte.toString(16).padStart(2, '0')).join('');
    return `${prefix}_${hex}`;
  }
  // Fallback
  const rand = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
  return `${prefix}_${rand}`;
}

export interface OperationalTokenValidationResult {
  isOperationalRoute: boolean;
  module: OperationalModule | null;
  isValid: boolean;
  providedToken: string | null;
  expectedToken: string | null;
  error?: string;
}

/**
 * Parse URL search params & hash to validate if an operational direct link is being used.
 */
export function checkOperationalTokenAccess(settings: StoreSettings): OperationalTokenValidationResult {
  if (typeof window === 'undefined') {
    return { isOperationalRoute: false, module: null, isValid: false, providedToken: null, expectedToken: null };
  }

  try {
    const url = new URL(window.location.href);
    const searchParams = url.searchParams;

    // Also parse hash params in case of /#/totem?token=...
    let hashView: string | null = null;
    let hashToken: string | null = null;

    if (window.location.hash) {
      const hashStr = window.location.hash.replace(/^#\/?/, '');
      const [pathPart, queryPart] = hashStr.split('?');
      if (queryPart) {
        if (['totem', 'cozinha', 'painel', 'delivery', 'entregador'].includes(pathPart.toLowerCase())) {
          hashView = pathPart.toLowerCase();
        }
        const hashParams = new URLSearchParams(queryPart);
        hashToken = hashParams.get('token') || hashParams.get('key') || hashParams.get('auth') || hashParams.get('t');
        if (!hashView) {
          const v = hashParams.get('view') || hashParams.get('modulo') || hashParams.get('v');
          if (v && ['totem', 'cozinha', 'painel', 'delivery', 'entregador'].includes(v.toLowerCase())) {
            hashView = v.toLowerCase();
          }
        }
      }
    }

    // Direct search param checks
    const queryView = searchParams.get('view') || searchParams.get('modulo') || searchParams.get('v') || hashView;
    const queryToken =
      searchParams.get('token') ||
      searchParams.get('key') ||
      searchParams.get('auth') ||
      searchParams.get('t') ||
      searchParams.get('k') ||
      hashToken;

    // Check shorthand params like ?totem=TOKEN or ?delivery=TOKEN
    let targetModule: OperationalModule | null = null;
    let tokenFromParam: string | null = queryToken;

    if (queryView && ['totem', 'cozinha', 'painel', 'delivery', 'entregador'].includes(queryView.toLowerCase())) {
      // Only treat as operational route if queryToken or view param with token is present
      if (queryToken || searchParams.has('totem') || searchParams.has('cozinha') || searchParams.has('painel') || searchParams.has('delivery') || (searchParams.has('entregador') && searchParams.get('entregador'))) {
        targetModule = queryView.toLowerCase() as OperationalModule;
      }
    } else if (searchParams.has('totem')) {
      targetModule = 'totem';
      tokenFromParam = searchParams.get('totem') || queryToken;
    } else if (searchParams.has('cozinha')) {
      targetModule = 'cozinha';
      tokenFromParam = searchParams.get('cozinha') || queryToken;
    } else if (searchParams.has('painel')) {
      targetModule = 'painel';
      tokenFromParam = searchParams.get('painel') || queryToken;
    } else if (searchParams.has('delivery')) {
      targetModule = 'delivery';
      tokenFromParam = searchParams.get('delivery') || queryToken;
    } else if (searchParams.has('entregador') && searchParams.get('entregador')) {
      targetModule = 'entregador';
      tokenFromParam = searchParams.get('entregador') || queryToken;
    }

    if (!targetModule || !tokenFromParam) {
      return { isOperationalRoute: false, module: null, isValid: false, providedToken: null, expectedToken: null };
    }

    // Get configured token for this module
    let expectedToken = '';
    if (targetModule === 'totem') expectedToken = settings.totemToken || 'ttm_8f93a7c2b5e1d4a0f6b3c9e2d5a8';
    if (targetModule === 'cozinha') expectedToken = settings.cozinhaToken || 'kds_7e1b4c9a2f6d8b0c5e3f1a7b9c2';
    if (targetModule === 'painel') expectedToken = settings.painelToken || 'pnl_3a9f2b8c7d1e5a0f4b6c9d2e5a7';
    if (targetModule === 'delivery') expectedToken = settings.deliveryToken || 'dlv_6b4c8e2a0f1d9e5b7c3a1f4e5b8';
    if (targetModule === 'entregador') expectedToken = settings.entregadoresToken || 'ent_5b8c3a1f4e2d7f9a0c6b3e1f4d8';

    const cleanProvided = (tokenFromParam || '').trim();
    const cleanExpected = (expectedToken || '').trim();

    const isValid = Boolean(cleanProvided && cleanExpected && cleanProvided === cleanExpected);

    return {
      isOperationalRoute: true,
      module: targetModule,
      isValid,
      providedToken: cleanProvided || null,
      expectedToken: cleanExpected || null,
      error: !cleanProvided
        ? 'Token de segurança não informado no link.'
        : !isValid
        ? 'Token de acesso inválido ou expirado.'
        : undefined,
    };
  } catch (e) {
    return { isOperationalRoute: false, module: null, isValid: false, providedToken: null, expectedToken: null };
  }
}

/**
 * Builds the full external complex access URL for an operational module.
 */
export function getOperationalUrl(module: OperationalModule, token: string, explicitTenantSlug?: string): string {
  const tenantSlug = explicitTenantSlug ? sanitizeTenantSlug(explicitTenantSlug) : getActiveTenantSlug();
  const tenantQuery = tenantSlug !== 'default' ? `empresa=${encodeURIComponent(tenantSlug)}&` : '';

  if (typeof window === 'undefined') {
    return `/?${tenantQuery}view=${module}&token=${token}`;
  }

  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?${tenantQuery}view=${module}&token=${encodeURIComponent(token)}`;
}
