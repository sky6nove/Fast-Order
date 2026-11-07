/**
 * Fast-Order: Content Script da Extensão Gestor de Pedidos iFood
 * Gerencia a comunicação entre o script injetado, o storage e o servidor local do Fast-Order.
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
  serverUrl: 'http://localhost:3000',
  tenantSlug: 'default',
  autoSync: true,
  soundAlert: true,
};

let stats = {
  syncCount: 0,
  lastSyncAt: null,
  lastOrderDisplayId: null,
  connected: false,
};

// Carrega configurações salvas no storage
function loadConfig(callback) {
  if (chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(['serverUrl', 'tenantSlug', 'autoSync', 'soundAlert', 'stats'], (res) => {
      if (res.serverUrl) config.serverUrl = res.serverUrl.replace(/\/+$/, '');
      if (res.tenantSlug) config.tenantSlug = res.tenantSlug;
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
  try {
    const res = await fetch(`${config.serverUrl}/api/ifood/extension/ping`, {
      method: 'GET',
      headers: {
        'x-tenant-slug': config.tenantSlug,
      },
    });
    if (res.ok) {
      const data = await res.json();
      stats.connected = true;
      stats.storeName = data.storeName || 'Fast-Order';
    } else {
      stats.connected = false;
    }
  } catch (err) {
    stats.connected = false;
  }
  updateHud();
}

setInterval(checkServerConnection, 15000);

// 4. Envio de pedido capturado para o servidor Fast-Order
async function sendOrderToFastOrder(orderPayload, source) {
  if (!config.autoSync) {
    console.log('[Fast-Order Extensão] Sincronização pausada pelo operador.');
    return;
  }

  try {
    const res = await fetch(`${config.serverUrl}/api/ifood/extension/order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tenant-slug': config.tenantSlug,
      },
      body: JSON.stringify({
        rawOrder: orderPayload,
        source: source || 'gestor_web_extension',
        capturedAt: new Date().toISOString(),
      }),
    });

    const data = await res.json();
    if (data.success) {
      stats.connected = true;
      stats.syncCount += 1;
      stats.lastSyncAt = new Date().toLocaleTimeString();
      stats.lastOrderDisplayId = data.displayId || orderPayload.displayId || orderPayload.id;

      // Salva estatísticas
      if (chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ stats });
      }

      playNotificationSound();
      showToastNotification(`Pedido iFood #${stats.lastOrderDisplayId} sincronizado no Fast-Order!`);
      updateHud();
    }
  } catch (err) {
    console.error('[Fast-Order Extensão] Erro ao enviar pedido ao servidor Fast-Order:', err);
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
    showToastNotification(stats.connected ? 'Fast-Order Conectado e Ativo!' : 'Falha ao conectar no Fast-Order.');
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

  const dotColor = stats.connected ? '#10B981' : '#EF4444';
  const statusText = stats.connected ? 'Fast-Order Conectado' : 'Fast-Order Desconectado';
  const countBadge = stats.syncCount > 0 ? ` (${stats.syncCount} pedidos)` : '';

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
