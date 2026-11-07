/**
 * Fast-Order: Script do Popup da Extensão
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
    }, 4000);
  }

  // Carregar dados salvos
  chrome.storage.local.get(['serverUrl', 'tenantSlug', 'autoSync', 'soundAlert', 'stats'], (res) => {
    serverUrlInput.value = res.serverUrl || 'http://localhost:3000';
    tenantSlugInput.value = res.tenantSlug || 'default';
    autoSyncCheckbox.checked = res.autoSync !== false;
    soundAlertCheckbox.checked = res.soundAlert !== false;

    if (res.stats) {
      syncStats.textContent = `${res.stats.syncCount || 0} pedidos sincronizados`;
    }

    testConnection(serverUrlInput.value, tenantSlugInput.value);
  });

  async function testConnection(url, slug) {
    const cleanUrl = url.trim().replace(/\/+$/, '');
    statusDot.className = 'dot';
    statusText.textContent = 'Conectando...';

    try {
      const response = await fetch(`${cleanUrl}/api/ifood/extension/ping`, {
        method: 'GET',
        headers: {
          'x-tenant-slug': slug.trim() || 'default',
        },
      });

      if (response.ok) {
        const data = await response.json();
        statusDot.className = 'dot connected';
        statusText.textContent = `Online (${data.storeName || 'Fast-Order'})`;
        return true;
      } else {
        statusDot.className = 'dot disconnected';
        statusText.textContent = `Erro (${response.status})`;
        return false;
      }
    } catch (err) {
      statusDot.className = 'dot disconnected';
      statusText.textContent = 'Offline / Servidor não responde';
      return false;
    }
  }

  btnSaveTest.addEventListener('click', async () => {
    const serverUrl = serverUrlInput.value.trim().replace(/\/+$/, '');
    const tenantSlug = tenantSlugInput.value.trim() || 'default';
    const autoSync = autoSyncCheckbox.checked;
    const soundAlert = soundAlertCheckbox.checked;

    chrome.storage.local.set({
      serverUrl,
      tenantSlug,
      autoSync,
      soundAlert,
    });

    const ok = await testConnection(serverUrl, tenantSlug);
    if (ok) {
      showFeedback('Configuração salva! Conectado com sucesso.', true);
    } else {
      showFeedback('Configuração salva, mas o servidor não respondeu.', false);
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
