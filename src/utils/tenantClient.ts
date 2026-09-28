// Multi-Tenant Client Resolution & Fetch Interceptor

const TENANT_SESSION_KEY = 'fastorder_active_tenant_slug';

export function sanitizeTenantSlug(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return 'default';
  const cleaned = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'default';
}

function syncTenantCookie(slug: string): void {
  if (typeof document === 'undefined') return;
  try {
    document.cookie = `fastorder_tenant=${encodeURIComponent(slug)}; path=/; max-age=86400; SameSite=Lax`;
  } catch {}
}

/**
 * Resolves the active tenant slug from URL query params (?empresa=, ?loja=, ?tenant=),
 * hash query params, pathname (/loja/:slug), or sessionStorage.
 */
export function getActiveTenantSlug(): string {
  if (typeof window === 'undefined') return 'default';

  try {
    const url = new URL(window.location.href);
    const fromSearch =
      url.searchParams.get('empresa') ||
      url.searchParams.get('loja') ||
      url.searchParams.get('tenant');

    if (fromSearch) {
      const slug = sanitizeTenantSlug(fromSearch);
      try {
        sessionStorage.setItem(TENANT_SESSION_KEY, slug);
      } catch {}
      syncTenantCookie(slug);
      return slug;
    }

    // Check URL hash query params (e.g. #/delivery?empresa=pizzaria)
    if (window.location.hash && window.location.hash.includes('?')) {
      const queryPart = window.location.hash.split('?')[1];
      if (queryPart) {
        const hashParams = new URLSearchParams(queryPart);
        const fromHash =
          hashParams.get('empresa') ||
          hashParams.get('loja') ||
          hashParams.get('tenant');
        if (fromHash) {
          const slug = sanitizeTenantSlug(fromHash);
          try {
            sessionStorage.setItem(TENANT_SESSION_KEY, slug);
          } catch {}
          syncTenantCookie(slug);
          return slug;
        }
      }
    }

    // Check pathname /loja/:slug or /empresa/:slug
    const pathMatch = window.location.pathname.match(/^\/(?:loja|empresa|tenant)\/([a-zA-Z0-9-_]+)/i);
    if (pathMatch && pathMatch[1]) {
      const slug = sanitizeTenantSlug(pathMatch[1]);
      try {
        sessionStorage.setItem(TENANT_SESSION_KEY, slug);
      } catch {}
      syncTenantCookie(slug);
      return slug;
    }

    // Fallback to sessionStorage for this browser tab
    const saved = sessionStorage.getItem(TENANT_SESSION_KEY);
    if (saved) {
      const slug = sanitizeTenantSlug(saved);
      syncTenantCookie(slug);
      return slug;
    }
  } catch (e) {
    // ignore URL parse errors
  }

  syncTenantCookie('default');
  return 'default';
}

/**
 * Switches the active tenant in the current browser tab and optionally reloads or navigates.
 */
export function setActiveTenantSlug(slug: string, reload = true): void {
  if (typeof window === 'undefined') return;
  const clean = sanitizeTenantSlug(slug);
  try {
    sessionStorage.setItem(TENANT_SESSION_KEY, clean);
  } catch {}
  syncTenantCookie(clean);

  if (reload) {
    const url = new URL(window.location.href);
    // Clear operational view params when switching store from admin
    url.searchParams.delete('view');
    url.searchParams.delete('modulo');
    url.searchParams.delete('token');
    url.searchParams.delete('totem');
    url.searchParams.delete('cozinha');
    url.searchParams.delete('painel');
    url.searchParams.delete('delivery');
    url.searchParams.delete('entregador');
    url.searchParams.delete('loja');
    url.searchParams.delete('tenant');

    if (clean === 'default') {
      url.searchParams.delete('empresa');
    } else {
      url.searchParams.set('empresa', clean);
    }
    url.hash = '#dashboard';
    window.location.href = url.toString();
  }
}

/**
 * Namespaces a localStorage key by tenant slug so multiple companies never collide in the same browser.
 * Preserves exact original keys for 'default' tenant for 100% backwards compatibility.
 */
export function getTenantStorageKey(baseKey: string, explicitSlug?: string): string {
  const slug = explicitSlug ? sanitizeTenantSlug(explicitSlug) : getActiveTenantSlug();
  if (slug === 'default') return baseKey;
  return `${baseKey}__tenant_${slug}`;
}

/**
 * Builds a full URL for a specific tenant.
 */
export function buildTenantUrl(
  slug: string,
  extraParams?: Record<string, string>,
  hash?: string
): string {
  if (typeof window === 'undefined') return '/';
  const clean = sanitizeTenantSlug(slug);
  const url = new URL(window.location.origin + window.location.pathname);
  if (clean !== 'default') {
    url.searchParams.set('empresa', clean);
  }
  if (extraParams) {
    for (const [k, v] of Object.entries(extraParams)) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, v);
      }
    }
  }
  if (hash) {
    url.hash = hash.startsWith('#') ? hash : `#${hash}`;
  }
  return url.toString();
}

let fetchInterceptorInstalled = false;

/**
 * Helper to perform a fetch request that always includes the 'x-tenant-id' header.
 */
export async function tenantFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const tenantSlug = getActiveTenantSlug();
  const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
  if (!headers.has('x-tenant-id')) {
    headers.set('x-tenant-id', tenantSlug);
  }
  return window.fetch(input, {
    ...init,
    headers,
  });
}

/**
 * Safely attempts to intercept window.fetch when configurable, without throwing in restricted iframe environments.
 */
export function installTenantFetchInterceptor(): void {
  if (typeof window === 'undefined' || fetchInterceptorInstalled) return;
  fetchInterceptorInstalled = true;

  try {
    const originalFetch = window.fetch.bind(window);

    const wrappedFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      try {
        const urlStr =
          typeof input === 'string'
            ? input
            : input instanceof URL
            ? input.toString()
            : input?.url || '';

        const isApiCall =
          urlStr.startsWith('/api/') ||
          urlStr.includes(`${window.location.origin}/api/`);

        if (isApiCall) {
          const tenantSlug = getActiveTenantSlug();
          const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
          if (!headers.has('x-tenant-id')) {
            headers.set('x-tenant-id', tenantSlug);
          }
          return originalFetch(input, {
            ...init,
            headers,
          });
        }
      } catch {
        // Fallback to unmodified fetch
      }
      return originalFetch(input, init);
    };

    Object.defineProperty(window, 'fetch', {
      value: wrappedFetch,
      configurable: true,
      writable: true,
    });
  } catch {
    // In environments where window.fetch cannot be redefined via defineProperty,
    // the server resolves the tenant from x-tenant-id, Referer query params, or fastorder_tenant cookie.
  }
}
