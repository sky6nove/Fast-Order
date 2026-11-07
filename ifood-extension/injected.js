/**
 * Fast-Order: Script Injetado no Contexto Principal do Gestor de Pedidos iFood
 * Intercepta requisições de rede (Fetch, XHR, WebSocket) para capturar novos pedidos em tempo real.
 */
(function () {
  console.log('[Fast-Order Extensão] Injetor de captura iFood ativo no Gestor de Pedidos!');

  const seenOrderIds = new Set();

  function isValidIfoodOrder(obj) {
    if (!obj || typeof obj !== 'object') return false;
    // Padrão de pedido individual do iFood
    const hasOrderFields = (
      (obj.id || obj.orderId) &&
      (obj.items || obj.total || obj.payments || obj.customer || obj.delivery)
    );
    if (hasOrderFields && (Array.isArray(obj.items) || obj.displayId || obj.orderType)) {
      return true;
    }
    return false;
  }

  function emitCapturedOrder(order, source) {
    if (!order) return;
    const orderId = String(order.id || order.orderId || '');
    if (!orderId) return;

    // Evita loop de reemissão do mesmo evento em milissegundos
    const key = `${orderId}-${order.status || ''}-${order.displayId || ''}`;
    if (seenOrderIds.has(key)) return;
    seenOrderIds.add(key);

    // Limita tamanho do cache em memória
    if (seenOrderIds.size > 500) {
      const iter = seenOrderIds.values();
      for (let i = 0; i < 100; i++) {
        seenOrderIds.delete(iter.next().value);
      }
    }

    console.log(`[Fast-Order Extensão] Pedido iFood capturado via ${source}:`, order.displayId || orderId);

    window.postMessage(
      {
        type: 'FAST_ORDER_IFOOD_ORDER_CAPTURED',
        source: source,
        timestamp: Date.now(),
        payload: order,
      },
      '*'
    );
  }

  function inspectData(data, source, url = '') {
    if (!data) return;

    try {
      // 1. Objeto direto de pedido
      if (isValidIfoodOrder(data)) {
        emitCapturedOrder(data, source);
        return;
      }

      // 2. Resposta envelopada (ex: { data: { order: ... } } ou { order: ... })
      if (data.order && isValidIfoodOrder(data.order)) {
        emitCapturedOrder(data.order, source);
        return;
      }
      if (data.data?.order && isValidIfoodOrder(data.data.order)) {
        emitCapturedOrder(data.data.order, source);
        return;
      }

      // 3. Lista de pedidos (ex: polling ou listagem inicial /orders)
      if (Array.isArray(data)) {
        data.forEach((item) => {
          if (isValidIfoodOrder(item)) {
            emitCapturedOrder(item, source);
          } else if (item.order && isValidIfoodOrder(item.order)) {
            emitCapturedOrder(item.order, source);
          } else if (item.payload && isValidIfoodOrder(item.payload)) {
            emitCapturedOrder(item.payload, source);
          }
        });
        return;
      }

      // 4. Estruturas com chave 'orders' ou 'events'
      if (Array.isArray(data.orders)) {
        data.orders.forEach((o) => isValidIfoodOrder(o) && emitCapturedOrder(o, source));
      }
      if (Array.isArray(data.data?.orders)) {
        data.data.orders.forEach((o) => isValidIfoodOrder(o) && emitCapturedOrder(o, source));
      }
      if (Array.isArray(data.events)) {
        data.events.forEach((ev) => {
          if (ev.order && isValidIfoodOrder(ev.order)) emitCapturedOrder(ev.order, source);
          if (ev.payload && isValidIfoodOrder(ev.payload)) emitCapturedOrder(ev.payload, source);
        });
      }
    } catch (err) {
      // Ignora dados não relacionados a pedidos
    }
  }

  // ==========================================
  // 1. INTERCEPTAÇÃO DE WINDOW.FETCH
  // ==========================================
  const originalFetch = window.fetch;
  window.fetch = async function (...args) {
    const response = await originalFetch.apply(this, args);
    try {
      const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
      // Focar em rotas potenciais do iFood
      if (
        url.includes('order') ||
        url.includes('orders') ||
        url.includes('event') ||
        url.includes('polling') ||
        url.includes('pos-order') ||
        url.includes('graphql')
      ) {
        const cloned = response.clone();
        cloned
          .json()
          .then((data) => {
            inspectData(data, 'fetch', url);
          })
          .catch(() => {});
      }
    } catch (e) {}
    return response;
  };

  // ==========================================
  // 2. INTERCEPTAÇÃO DE XMLHTTPREQUEST (XHR)
  // ==========================================
  const originalXhrOpen = XMLHttpRequest.prototype.open;
  const originalXhrSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this._fastOrderUrl = url;
    return originalXhrOpen.apply(this, [method, url, ...rest]);
  };

  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener('load', function () {
      try {
        const url = String(this._fastOrderUrl || '');
        if (
          url.includes('order') ||
          url.includes('orders') ||
          url.includes('event') ||
          url.includes('polling') ||
          url.includes('pos-order') ||
          url.includes('graphql')
        ) {
          if (this.responseText) {
            const data = JSON.parse(this.responseText);
            inspectData(data, 'xhr', url);
          }
        }
      } catch (e) {}
    });
    return originalXhrSend.apply(this, args);
  };

  // ==========================================
  // 3. INTERCEPTAÇÃO DE WEBSOCKET (SOCKETS IFOOD)
  // ==========================================
  const OriginalWebSocket = window.WebSocket;
  window.WebSocket = function (...args) {
    const ws = new OriginalWebSocket(...args);
    try {
      ws.addEventListener('message', function (event) {
        try {
          if (typeof event.data === 'string') {
            const parsed = JSON.parse(event.data);
            inspectData(parsed, 'websocket');
          }
        } catch (e) {}
      });
    } catch (e) {}
    return ws;
  };
  window.WebSocket.prototype = OriginalWebSocket.prototype;

  // ==========================================
  // 4. SCANNER AUXILIAR DE STORAGE & DOM
  // ==========================================
  function scanLocalStorage() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.includes('order') || key.includes('gestor') || key.includes('state'))) {
          try {
            const item = JSON.parse(localStorage.getItem(key) || '{}');
            inspectData(item, 'localStorage');
          } catch (e) {}
        }
      }
    } catch (e) {}
  }

  // Executa uma varredura inicial após o carregamento da página
  setTimeout(scanLocalStorage, 3000);
  setInterval(scanLocalStorage, 30000);

  // Notifica o content script que a injeção está pronta
  window.postMessage({ type: 'FAST_ORDER_INJECTOR_READY' }, '*');
})();
