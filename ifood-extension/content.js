/**
 * Fast-Order: Content Script da Extensão Gestor de Pedidos iFood
 * Suporte Multi-Lojas / Multi-Tenant (ex: horadolanche)
 */

// 1. Injeta injected.js no contexto da página
function injectScript(file) {
  try {
    const s = document.createElement('script');
    s.setAttribute('type', 'text/javascript');
    s.setAttribute('src', chrome.runtime.getURL(file));
    (document.head || document.documentElement).appendChild(s);
  } catch (err) {
    console.error('[Fast-Order Extensão] Falha ao injetar script:', err);
  }
}
injectScript('injected.js');

// 2. Estado local da extensão
let config = {
  serverUrl: 'https://fastorder.vendabella.uk',
  tenantSlug: 'horadolanche',
  autoSync: true,
  soundAlert: true,
};

let stats = {
  syncCount: 0,
  lastSyncAt: null,
  lastOrderDisplayId: null,
  connected: false,
  storeName: '',
  tenant: '',
};

// Decompõe inteligentemente a URL configurada
function getResolvedConfig() {
  let raw = (config.serverUrl || '').trim();
  if (!raw.startsWith('http://') && !raw.startsWith('https://')) {
    if (raw.includes('localhost') || raw.match(/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/)) {
      raw = `http://${raw}`;
    } else {
      raw = `https://${raw}`;
    }
  }

  let origin = raw;
  let detectedSlug = '';
  try {
    const parsed = new URL(raw);
    origin = parsed.origin;
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length > 0) {
      if (['loja', 'empresa', 'tenant'].includes(parts[0].toLowerCase()) && parts[1]) {
        detectedSlug = parts[1].toLowerCase();
      } else if (!['api', 'assets', 'src'].includes(parts[0].toLowerCase())) {
        detectedSlug = parts[0].toLowerCase();
      }
    }
  } catch {}

  const finalSlug = (detectedSlug || config.tenantSlug || 'default').toLowerCase().trim();
  const cleanOrigin = origin.replace(/\/+$/, '');

  return {
    origin: cleanOrigin,
    slug: finalSlug,
    pingUrls: [
      `${cleanOrigin}/${finalSlug}/api/ifood/extension/ping`,
      `${cleanOrigin}/api/ifood/extension/ping?tenant=${encodeURIComponent(finalSlug)}`,
    ],
    orderUrls: [
      `${cleanOrigin}/${finalSlug}/api/ifood/extension/order`,
      `${cleanOrigin}/api/ifood/extension/order?tenant=${encodeURIComponent(finalSlug)}`,
    ],
  };
}

// Carrega configurações salvas no storage
function loadConfig(callback) {
  if (chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(['serverUrl', 'tenantSlug', 'autoSync', 'soundAlert', 'stats'], (res) => {
      if (res.serverUrl) config.serverUrl = res.serverUrl.trim();
      if (res.tenantSlug) config.tenantSlug = res.tenantSlug.trim();
      if (typeof res.autoSync === 'boolean') config.autoSync = res.autoSync;
      if (typeof res.soundAlert === 'boolean') config.soundAlert = res.soundAlert;
      if (res.stats) stats = { ...stats, ...res.stats };
      updateHud();
      if (callback) callback();
    });
  }
}

loadConfig(() => {
  checkServerConnection();
});

// Monitora alterações em tempo real nas configurações
if (chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local') {
      loadConfig();
    }
  });
}

// 3. Teste de conexão periódica com o Fast-Order
async function checkServerConnection() {
  const resolved = getResolvedConfig();
  const headers = {
    'x-tenant-slug': resolved.slug,
    'x-tenant-id': resolved.slug,
    'x-tenant': resolved.slug,
    'x-store-slug': resolved.slug,
  };

  let isOnline = false;
  for (const url of resolved.pingUrls) {
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers,
      });
      if (res.ok) {
        const data = await res.json();
        stats.connected = true;
        stats.storeName = data.storeName || 'Fast-Order';
        stats.tenant = data.tenant || resolved.slug;
        isOnline = true;
        break;
      }
    } catch (err) {}
  }

  if (!isOnline) {
    stats.connected = false;
  }
  updateHud();
}

setInterval(checkServerConnection, 15000);

// 4. Envio de pedido capturado para o servidor Fast-Order na loja correta
async function sendOrderToFastOrder(orderPayload, source) {
  if (!config.autoSync) {
    console.log('[Fast-Order Extensão] Sincronização pausada pelo operador.');
    return;
  }

  const resolved = getResolvedConfig();
  const headers = {
    'Content-Type': 'application/json',
    'x-tenant-slug': resolved.slug,
    'x-tenant-id': resolved.slug,
    'x-tenant': resolved.slug,
    'x-store-slug': resolved.slug,
  };

  const bodyData = JSON.stringify({
    rawOrder: orderPayload,
    source: source || 'gestor_web_extension',
    tenantSlug: resolved.slug,
    tenant: resolved.slug,
    capturedAt: new Date().toISOString(),
  });

  let success = false;
  let lastResponseData = null;

  for (const url of resolved.orderUrls) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: bodyData,
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          success = true;
          lastResponseData = data;
          break;
        }
      }
    } catch (err) {
      console.warn(`[Fast-Order Extensão] Tentativa em ${url} falhou, tentando rota alternativa...`);
    }
  }

  if (success && lastResponseData) {
    stats.connected = true;
    stats.syncCount += 1;
    stats.lastSyncAt = new Date().toLocaleTimeString();
    stats.lastOrderDisplayId = lastResponseData.displayId || orderPayload.displayId || orderPayload.id;

    if (chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ stats });
    }

    playNotificationSound();
    const storeLabel = lastResponseData.storeName || resolved.slug;
    showToastNotification(`Pedido iFood #${stats.lastOrderDisplayId} sincronizado na loja [${storeLabel}]!`);
    updateHud();
  } else {
    console.error('[Fast-Order Extensão] Erro ao enviar pedido ao servidor Fast-Order.');
    stats.connected = false;
    updateHud();
  }
}

// 5. Escuta eventos enviados pelo script injetado
window.addEventListener('message', (event) => {
  if (event.source !== window || !event.data) return;

  if (event.data.type === 'FAST_ORDER_IFOOD_ORDER_CAPTURED') {
    sendOrderToFastOrder(event.data.payload, event.data.source);
  }
});

// 6. Alerta sonoro via Web Audio API leve
function playNotificationSound() {
  if (!config.soundAlert) return;
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, audioCtx.currentTime); // A5
    osc.frequency.exponentialRampToValueAtTime(1320, audioCtx.currentTime + 0.15); // E6
    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.35);
  } catch (e) {}
}

// 7. Notificação Flutuante (Toast)
function showToastNotification(msg) {
  let toast = document.getElementById('fast-order-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'fast-order-toast';
    toast.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #10B981;
      color: #FFFFFF;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      font-weight: bold;
      padding: 12px 20px;
      border-radius: 10px;
      box-shadow: 0 10px 25px rgba(0,0,0,0.3);
      z-index: 9999999;
      display: flex;
      align-items: center;
      gap: 10px;
      transition: all 0.3s ease;
      opacity: 0;
      transform: translateY(-20px);
    `;
    document.body.appendChild(toast);
  }

  toast.innerHTML = `<span>🛵</span> <span>${msg}</span>`;
  toast.style.opacity = '1';
  toast.style.transform = 'translateY(0)';

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-20px)';
  }, 4500);
}

// 8. HUD Discreto no canto da tela do Gestor
function createHud() {
  if (document.getElementById('fast-order-hud')) return;

  const hud = document.createElement('div');
  hud.id = 'fast-order-hud';
  hud.style.cssText = `
    position: fixed;
    bottom: 16px;
    right: 16px;
    background: #18181B;
    border: 1px solid #27272A;
    color: #FAFAFA;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 12px;
    padding: 8px 14px;
    border-radius: 9999px;
    box-shadow: 0 4px 14px rgba(0,0,0,0.4);
    z-index: 9999998;
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    user-select: none;
    transition: all 0.2s ease;
  `;

  hud.title = 'Clique para testar conexão com o Fast-Order';
  hud.onclick = () => {
    checkServerConnection();
    showToastNotification(stats.connected ? `Fast-Order [${stats.tenant || getResolvedConfig().slug}] Conectado e Ativo!` : 'Falha ao conectar no Fast-Order.');
  };

  document.body.appendChild(hud);
  updateHud();
}

function updateHud() {
  const hud = document.getElementById('fast-order-hud');
  if (!hud) {
    if (document.body) createHud();
    return;
  }

  const resolved = getResolvedConfig();
  const currentSlug = stats.tenant || resolved.slug;
  const dotColor = stats.connected ? '#10B981' : '#EF4444';
  const statusText = stats.connected ? `Fast-Order (${currentSlug})` : 'Fast-Order Desconectado';
  const countBadge = stats.syncCount > 0 ? ` • ${stats.syncCount} ped.` : '';

  hud.innerHTML = `
    <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:${dotColor}; box-shadow: 0 0 8px ${dotColor};"></span>
    <span style="font-weight: 600;">${statusText}${countBadge}</span>
  `;
}

// Inicializa o HUD assim que o DOM estiver pronto
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', createHud);
} else {
  createHud();
}
