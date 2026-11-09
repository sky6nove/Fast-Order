/**
 * Fast-Order: Script do Popup da Extensão com Suporte Multi-Lojas
 */

document.addEventListener('DOMContentLoaded', () => {
  const serverUrlInput = document.getElementById('serverUrl');
  const tenantSlugInput = document.getElementById('tenantSlug');
  const autoSyncCheckbox = document.getElementById('autoSync');
  const soundAlertCheckbox = document.getElementById('soundAlert');
  const btnSaveTest = document.getElementById('btnSaveTest');
  const btnOpenIfood = document.getElementById('btnOpenIfood');
  const statusDot = document.getElementById('statusDot');
  const statusText = document.getElementById('statusText');
  const syncStats = document.getElementById('syncStats');
  const feedback = document.getElementById('feedback');

  function showFeedback(msg, isSuccess) {
    feedback.textContent = msg;
    feedback.className = `feedback ${isSuccess ? 'success' : 'error'}`;
    setTimeout(() => {
      feedback.textContent = '';
      feedback.className = 'feedback';
    }, 4500);
  }

  // Decompõe inteligentemente qualquer URL digitada pelo usuário
  function parseServerAndSlug(rawUrl, existingSlug) {
    let clean = (rawUrl || '').trim();
    if (!clean) return { origin: 'http://localhost:3000', slug: (existingSlug || 'default').trim() };

    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      if (clean.includes('localhost') || clean.match(/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/)) {
        clean = `http://${clean}`;
      } else {
        clean = `https://${clean}`;
      }
    }

    try {
      const parsed = new URL(clean);
      const origin = parsed.origin;
      const parts = parsed.pathname.split('/').filter(Boolean);
      let detectedSlug = '';

      if (parts.length > 0) {
        if (['loja', 'empresa', 'tenant'].includes(parts[0].toLowerCase()) && parts[1]) {
          detectedSlug = parts[1].toLowerCase();
        } else if (!['api', 'assets', 'src'].includes(parts[0].toLowerCase())) {
          detectedSlug = parts[0].toLowerCase();
        }
      }

      return {
        origin,
        slug: detectedSlug || (existingSlug || 'default').trim(),
      };
    } catch {
      return { origin: clean.replace(/\/+$/, ''), slug: (existingSlug || 'default').trim() };
    }
  }

  // Auto-preenche o slug se o usuário colar o link completo da loja
  serverUrlInput.addEventListener('input', () => {
    const val = serverUrlInput.value.trim();
    if (val.includes('/') && (val.includes('http') || val.includes('.uk') || val.includes('.com') || val.includes('.br'))) {
      const parsed = parseServerAndSlug(val, tenantSlugInput.value);
      if (parsed.slug && parsed.slug !== 'default' && (!tenantSlugInput.value || tenantSlugInput.value === 'default')) {
        tenantSlugInput.value = parsed.slug;
      }
    }
  });

  // Carregar dados salvos
  chrome.storage.local.get(['serverUrl', 'tenantSlug', 'autoSync', 'soundAlert', 'stats'], (res) => {
    serverUrlInput.value = res.serverUrl || 'https://fastorder.vendabella.uk';
    tenantSlugInput.value = res.tenantSlug || 'horadolanche';
    autoSyncCheckbox.checked = res.autoSync !== false;
    soundAlertCheckbox.checked = res.soundAlert !== false;

    if (res.stats) {
      syncStats.textContent = `${res.stats.syncCount || 0} pedidos sincronizados`;
    }

    testConnection(serverUrlInput.value, tenantSlugInput.value);
  });

  async function testConnection(url, slug) {
    const parsed = parseServerAndSlug(url, slug);
    const cleanOrigin = parsed.origin;
    const finalSlug = (parsed.slug || 'default').toLowerCase().trim();

    statusDot.className = 'dot';
    statusText.textContent = 'Conectando ao Fast-Order...';

    // Headers multi-tenant completos
    const headers = {
      'x-tenant-slug': finalSlug,
      'x-tenant-id': finalSlug,
      'x-tenant': finalSlug,
      'x-store-slug': finalSlug,
    };

    // Tenta primeiro via rota prefixada direta da loja (ex: /horadolanche/api/...)
    // depois via rota padrão com header e query (?tenant=horadolanche)
    const endpointsToTry = [
      `${cleanOrigin}/${finalSlug}/api/ifood/extension/ping`,
      `${cleanOrigin}/api/ifood/extension/ping?tenant=${encodeURIComponent(finalSlug)}`,
    ];

    for (const endpoint of endpointsToTry) {
      try {
        const response = await fetch(endpoint, {
          method: 'GET',
          headers,
        });

        if (response.ok) {
          const data = await response.json();
          const confirmedStore = data.storeName || 'Loja';
          const confirmedTenant = data.tenant || finalSlug;

          statusDot.className = 'dot connected';
          statusText.textContent = `Online: ${confirmedStore} (${confirmedTenant})`;
          return { ok: true, storeName: confirmedStore, tenant: confirmedTenant };
        }
      } catch (err) {
        // Tenta próximo endpoint
      }
    }

    statusDot.className = 'dot disconnected';
    statusText.textContent = 'Offline / Servidor não responde';
    return { ok: false };
  }

  btnSaveTest.addEventListener('click', async () => {
    const rawUrl = serverUrlInput.value.trim();
    const rawSlug = tenantSlugInput.value.trim();
    const parsed = parseServerAndSlug(rawUrl, rawSlug);

    const serverUrl = parsed.origin;
    const tenantSlug = parsed.slug;

    // Atualiza os inputs com os valores formatados
    serverUrlInput.value = serverUrl;
    tenantSlugInput.value = tenantSlug;

    const autoSync = autoSyncCheckbox.checked;
    const soundAlert = soundAlertCheckbox.checked;

    chrome.storage.local.set({
      serverUrl,
      tenantSlug,
      autoSync,
      soundAlert,
    });

    const result = await testConnection(serverUrl, tenantSlug);
    if (result.ok) {
      showFeedback(`Conectado à loja [${result.tenant}] com sucesso! 🎉`, true);
    } else {
      showFeedback(`Configuração salva, mas o servidor não respondeu em ${serverUrl}. Verifique a URL e a conexão.`, false);
    }
  });

  autoSyncCheckbox.addEventListener('change', () => {
    chrome.storage.local.set({ autoSync: autoSyncCheckbox.checked });
  });

  soundAlertCheckbox.addEventListener('change', () => {
    chrome.storage.local.set({ soundAlert: soundAlertCheckbox.checked });
  });

  btnOpenIfood.addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://gestordepedidos.ifood.com.br' });
  });
});
