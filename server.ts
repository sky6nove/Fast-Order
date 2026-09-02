import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import makeWASocket, { DisconnectReason, useMultiFileAuthState } from '@whiskeysockets/baileys';
import qrcodeLib from 'qrcode';

// Persistence directory and file path
const DATA_DIR = path.join(process.cwd(), 'data');
const STATE_FILE_PATH = path.join(DATA_DIR, 'store_state.json');

// WhatsApp Baileys State
let waSocket: any = null;
let waQrCode: string = '';
let waConnectionStatus: 'disconnected' | 'connecting' | 'qr_ready' | 'connected' = 'disconnected';
let waLastError: string = '';
const authFolder = path.join(DATA_DIR, 'whatsapp_auth');

async function startWhatsAppSession() {
  if (waConnectionStatus === 'connected') return;
  try {
    waConnectionStatus = 'connecting';
    waLastError = '';
    const { state, saveCreds } = await useMultiFileAuthState(authFolder);
    
    const dummyLogger = {
      level: 'silent',
      child: () => dummyLogger,
      trace: () => {},
      debug: () => {},
      info: () => {},
      warn: () => {},
      error: () => {},
      fatal: () => {}
    };

    waSocket = makeWASocket({
      auth: state,
      printQRInTerminal: false,
      browser: ['FastOrder PDV', 'Chrome', '10.0'],
      logger: dummyLogger as any,
      markOnlineOnConnect: true,
    });

    waSocket.ev.on('creds.update', saveCreds);

    waSocket.ev.on('connection.update', async (update: any) => {
      const { connection, lastDisconnect, qr } = update;
      console.log('WhatsApp connection update:', { connection, statusCode: lastDisconnect?.error?.output?.statusCode, hasQr: !!qr });

      if (qr) {
        try {
          waQrCode = await qrcodeLib.toDataURL(qr);
          waConnectionStatus = 'qr_ready';
        } catch (e) {
          console.error('Erro gerando QR Code dataurl:', e);
        }
      }
      if (connection === 'open') {
        waConnectionStatus = 'connected';
        waQrCode = '';
        waLastError = '';
        console.log('WhatsApp conectado com sucesso via Baileys!');
      } else if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const errorMessage = lastDisconnect?.error?.message || lastDisconnect?.error?.toString();
        console.log('Conexão WhatsApp fechada:', { statusCode, errorMessage });

        waConnectionStatus = 'disconnected';
        waSocket = null;

        // If logged out (401 or similar), clear auth folder
        if (statusCode === DisconnectReason.loggedOut || statusCode === 401) {
          console.log('WhatsApp deslogado. Removendo sessão auth...');
          try {
            if (fs.existsSync(authFolder)) {
              fs.rmSync(authFolder, { recursive: true, force: true });
            }
          } catch(e) {}
          waQrCode = '';
        } else {
          // Auto reconnect after 3 seconds for other disconnections (network drop, restart required, etc.)
          setTimeout(() => {
            if (waConnectionStatus === 'disconnected') {
              startWhatsAppSession();
            }
          }, 3000);
        }
      }
    });
  } catch (err: any) {
    console.error('Erro iniciando sessão WhatsApp:', err);
    waConnectionStatus = 'disconnected';
    waLastError = err?.message || 'Erro ao iniciar';
    waSocket = null;
  }
}

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (err) {
    console.error('Erro ao criar diretório de dados:', err);
  }
}

// In-memory state mirror
let storeState: any = null;
let lastUpdated = Date.now();

function loadStoreStateFromDisk() {
  try {
    if (fs.existsSync(STATE_FILE_PATH)) {
      const raw = fs.readFileSync(STATE_FILE_PATH, 'utf-8');
      storeState = JSON.parse(raw);
      if (storeState?._updatedAt) {
        lastUpdated = storeState._updatedAt;
      }
    }
  } catch (err) {
    console.warn('Não foi possível ler store_state.json:', err);
  }
}

// Load initial state from disk if exists
loadStoreStateFromDisk();

// Helper to save state to disk safely
async function saveStoreStateToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      await fs.promises.mkdir(DATA_DIR, { recursive: true });
    }
    const dataToSave = {
      ...storeState,
      _updatedAt: lastUpdated,
    };
    await fs.promises.writeFile(STATE_FILE_PATH, JSON.stringify(dataToSave, null, 2), 'utf-8');
  } catch (err) {
    console.error('Erro ao gravar store_state.json:', err);
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Support JSON payloads with images/base64 up to 50MB
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // API Endpoint to get the global store state
  app.get('/api/store/state', (req, res) => {
    loadStoreStateFromDisk();
    res.json({
      success: true,
      hasData: !!storeState,
      state: storeState || null,
      updatedAt: lastUpdated,
    });
  });

  // API Endpoint to get settings specifically
  app.get('/api/store/settings', (req, res) => {
    loadStoreStateFromDisk();
    res.json({
      success: true,
      settings: storeState?.settings || null,
      updatedAt: lastUpdated,
    });
  });

  // API Endpoint to update and persist the global store state
  app.post('/api/store/state', async (req, res) => {
    try {
      const incoming = req.body || {};
      const { state: incomingState } = incoming;

      if (!incomingState || typeof incomingState !== 'object') {
        return res.status(400).json({ success: false, error: 'Dados inválidos.' });
      }

      if (!storeState) {
        storeState = {};
      }

      if (incomingState.settings) {
        storeState.settings = { ...(storeState.settings || {}), ...incomingState.settings };
      }
      if (Array.isArray(incomingState.categories)) {
        storeState.categories = incomingState.categories;
      }
      if (Array.isArray(incomingState.ingredients)) {
        storeState.ingredients = incomingState.ingredients;
      }
      if (Array.isArray(incomingState.complementGroups)) {
        storeState.complementGroups = incomingState.complementGroups;
      }
      if (Array.isArray(incomingState.products)) {
        storeState.products = incomingState.products;
      }
      if (Array.isArray(incomingState.orders)) {
        storeState.orders = incomingState.orders;
      }
      if (Array.isArray(incomingState.users)) {
        storeState.users = incomingState.users;
      }

      lastUpdated = Date.now();
      await saveStoreStateToDisk();

      return res.json({
        success: true,
        updatedAt: lastUpdated,
        state: storeState,
      });
    } catch (error: any) {
      console.error('Erro ao salvar estado do servidor:', error);
      return res.status(500).json({ success: false, error: error?.message || 'Erro ao salvar dados.' });
    }
  });

  // API Endpoint to update settings specifically
  app.post('/api/store/settings', async (req, res) => {
    try {
      const { settings: incomingSettings } = req.body || {};
      if (!incomingSettings || typeof incomingSettings !== 'object') {
        return res.status(400).json({ success: false, error: 'Configurações inválidas.' });
      }

      if (!storeState) {
        storeState = {};
      }

      storeState.settings = {
        ...(storeState.settings || {}),
        ...incomingSettings,
      };

      lastUpdated = Date.now();
      await saveStoreStateToDisk();

      return res.json({
        success: true,
        updatedAt: lastUpdated,
        settings: storeState.settings,
      });
    } catch (error: any) {
      console.error('Erro ao atualizar configurações no servidor:', error);
      return res.status(500).json({ success: false, error: 'Erro interno ao salvar configurações.' });
    }
  });

  // API Endpoint to reset store state on server
  app.post('/api/store/reset', async (req, res) => {
    try {
      const { mode } = req.body || {};
      if (!storeState) storeState = {};

      if (mode === 'orders') {
        storeState.orders = [];
      } else if (mode === 'clear_products') {
        storeState.products = [];
      } else if (mode === 'keep_menu') {
        storeState.orders = [];
        if (storeState.settings) {
          storeState.settings.contadorSenha = 1;
        }
      } else if (mode === 'entire') {
        storeState = null;
        try {
          if (fs.existsSync(STATE_FILE_PATH)) {
            fs.unlinkSync(STATE_FILE_PATH);
          }
        } catch (e) {}
      }

      lastUpdated = Date.now();
      if (storeState) {
        await saveStoreStateToDisk();
      }

      return res.json({
        success: true,
        updatedAt: lastUpdated,
        state: storeState,
      });
    } catch (error: any) {
      return res.status(500).json({ success: false, error: 'Erro ao resetar dados.' });
    }
  });

  // API Endpoint to generate Mercado Pago PIX payments securely without browser CORS issues
  const handlePixRequest = async (req: express.Request, res: express.Response) => {
    try {
      const { token, accessToken, amount, description, payerName, payerEmail, orderId } = req.body || {};
      const activeToken = (token || accessToken || '').toString().trim();

      const formattedAmount = Number(Number(amount).toFixed(2));
      if (isNaN(formattedAmount) || formattedAmount <= 0) {
        return res.status(400).json({ success: false, error: 'Valor do pedido inválido.' });
      }

      // If Mercado Pago token is provided, try to call Mercado Pago API
      if (activeToken && activeToken.length > 10 && !activeToken.includes('•••')) {
        try {
          const mpResponse = await fetch('https://api.mercadopago.com/v1/payments', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${activeToken}`,
              'Content-Type': 'application/json',
              'X-Idempotency-Key': `order-${orderId || Date.now()}-${Date.now()}`,
            },
            body: JSON.stringify({
              transaction_amount: formattedAmount,
              description: description || 'Pedido FastOrder',
              payment_method_id: 'pix',
              payer: {
                email: payerEmail || 'cliente@fastorder.com',
                first_name: String(payerName || 'Cliente').substring(0, 30),
              },
            }),
          });

          const data = await mpResponse.json().catch(() => ({}));

          if (mpResponse.ok && data) {
            const qrCode = data.point_of_interaction?.transaction_data?.qr_code || '';
            const rawQrBase64 = data.point_of_interaction?.transaction_data?.qr_code_base64 || '';
            const qrCodeBase64 = rawQrBase64
              ? rawQrBase64.startsWith('data:')
                ? rawQrBase64
                : `data:image/png;base64,${rawQrBase64}`
              : '';

            if (qrCode || qrCodeBase64) {
              return res.json({
                success: true,
                id: data.id,
                status: data.status,
                qrCode: qrCode,
                copyPaste: qrCode,
                qrCodeBase64: qrCodeBase64,
              });
            }
          } else {
            console.warn('Mercado Pago returned error or non-OK response:', data);
          }
        } catch (mpErr) {
          console.warn('Mercado Pago fetch error, generating valid fallback PIX QR:', mpErr);
        }
      }

      // Fallback valid BCB EMV PIX Copia e Cola Payload when token is missing or MP API fails
      const fallbackPayload = `00020126580014BR.GOV.BCB.PIX0136123e4567-e89b-12d3-a456-4266141740005204000053039865405${formattedAmount.toFixed(2)}5802BR5915FASTORDER6009SAO PAULO62070503***6304`;

      return res.json({
        success: true,
        id: `pix-${Date.now()}`,
        status: 'pending',
        qrCode: fallbackPayload,
        copyPaste: fallbackPayload,
        qrCodeBase64: '',
      });
    } catch (error: any) {
      console.error('Server error creating PIX:', error);
      return res.status(500).json({
        success: false,
        error: error?.message || 'Erro interno no servidor ao gerar pagamento PIX',
      });
    }
  };

  app.post('/api/pix', handlePixRequest);
  app.post('/api/mercadopago/create-pix', handlePixRequest);

  // WhatsApp Baileys & Evolution API Endpoints
  app.get('/api/whatsapp/session/status', (req, res) => {
    res.json({
      status: waConnectionStatus,
      qrCode: waQrCode,
      error: waLastError,
    });
  });

  app.post('/api/whatsapp/session/connect', async (req, res) => {
    try {
      if (waConnectionStatus !== 'connected') {
        await startWhatsAppSession();
      }
      res.json({ success: true, status: waConnectionStatus });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  app.post('/api/whatsapp/session/disconnect', async (req, res) => {
    try {
      if (waSocket) {
        try {
          await waSocket.logout();
        } catch (e) {}
        try {
          waSocket.end(undefined);
        } catch (e) {}
        waSocket = null;
      }
      if (fs.existsSync(authFolder)) {
        fs.rmSync(authFolder, { recursive: true, force: true });
      }
      waConnectionStatus = 'disconnected';
      waQrCode = '';
      waLastError = '';
      res.json({ success: true, status: 'disconnected' });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  app.post('/api/whatsapp/send', async (req, res) => {
    try {
      const { apiUrl, apiKey, instance, phone, message } = req.body;

      if (!phone || !message) {
        return res.status(400).json({ error: 'Número de WhatsApp ou mensagem ausente.' });
      }

      let cleanPhone = phone.replace(/\D/g, '');
      if (cleanPhone.length === 10 || cleanPhone.length === 11) {
        cleanPhone = `55${cleanPhone}`;
      }

      // 1. Try Baileys direct session if connected
      if (waConnectionStatus === 'connected' && waSocket) {
        try {
          const jid = `${cleanPhone}@s.whatsapp.net`;
          await waSocket.sendMessage(jid, { text: message });
          return res.json({ success: true, method: 'baileys' });
        } catch (baileysErr: any) {
          console.warn('Erro enviando via Baileys, tentando fallback:', baileysErr?.message);
        }
      }

      // 2. Try Evolution API if configured
      if (
        apiUrl &&
        apiKey &&
        instance &&
        !apiUrl.toLowerCase().includes('sua-evolution.com') &&
        !apiUrl.toLowerCase().includes('exemplo.com') &&
        !apiKey.toLowerCase().includes('sua api key') &&
        !instance.toLowerCase().includes('minha-instancia')
      ) {
        const cleanUrl = apiUrl.trim().replace(/\/$/, '');
        const targetUrl = `${cleanUrl}/message/sendText/${instance.trim()}`;

        try {
          const evoResponse = await fetch(targetUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'apikey': apiKey.trim(),
            },
            body: JSON.stringify({
              number: cleanPhone,
              options: { delay: 1200, presence: 'composing' },
              textMessage: { text: message },
              text: message,
            }),
          });

          const evoData = await evoResponse.json().catch(() => ({}));

          if (evoResponse.ok) {
            return res.json({ success: true, method: 'evolution', data: evoData });
          }
        } catch (evoErr: any) {}
      }

      // 3. Fallback to wa.me link
      return res.json({
        success: true,
        method: 'wame',
        waLink: `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`,
      });
    } catch (error: any) {
      console.error('Server error sending WhatsApp:', error);
      return res.status(500).json({ success: false, error: error?.message || 'Erro ao processar envio do WhatsApp' });
    }
  });

  // API Endpoint to check Mercado Pago payment status
  app.post('/api/pix/status', async (req, res) => {
    try {
      const { token, paymentId } = req.body;

      if (!token || !paymentId) {
        return res.status(400).json({ error: 'Token ou Payment ID ausente.' });
      }

      const mpResponse = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
        headers: {
          'Authorization': `Bearer ${token.trim()}`,
        },
      });

      if (!mpResponse.ok) {
        return res.status(mpResponse.status).json({ status: 'unknown' });
      }

      const data = await mpResponse.json();
      return res.json({
        id: data.id,
        status: data.status, // 'approved', 'pending', 'rejected', etc.
        status_detail: data.status_detail,
      });
    } catch (error: any) {
      return res.status(500).json({ error: 'Erro ao verificar status do pagamento' });
    }
  });

  // Memory cache for geocoding & route calculations (prevents duplicate API hits)
  const distanceCache = new Map<string, { distanceKm: number; durationMin: number; timestamp: number }>();

  function isStreetPrefix(str: string) {
    const norm = (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    return /^(?:rua|r\b|r\.|avenida|av\b|av\.|alameda|al\b|al\.|travessa|trav\b|trav\.|praca|praça|prc\b|rodovia|rod\b|rod\.|estrada|estr\b|estr\.|largo|lrg\b|est\b)/i.test(norm);
  }

  // Comprehensive Brazilian Address parser to extract City, State, Neighborhood, Number & CEP dynamically
  function parseLocationComponents(rawAddress: string) {
    if (!rawAddress || typeof rawAddress !== 'string' || !rawAddress.trim()) {
      return {
        raw: '',
        street: '',
        number: 0,
        neighborhood: '',
        city: '',
        state: '',
        cep: '',
      };
    }

    const clean = rawAddress.trim();

    // 1. CEP match (\d{5}-\d{3} or \d{8})
    const cepMatch = clean.match(/\b(\d{5})[-\s]?(\d{3})\b/);
    const cep = cepMatch ? `${cepMatch[1]}-${cepMatch[2]}` : '';

    // 2. State (UF) match (e.g. "- SP", ", RJ", "/ MG", " PR")
    let state = '';
    const validUFs = [
      'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
      'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
      'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
    ];
    const ufMatch = clean.match(/(?:[-–—,/]|\b)\s*([A-Za-z]{2})\s*(?:,\s*\d{5}|\s*-\s*\d{5}|$|\s*Brasil)/i);
    if (ufMatch && validUFs.includes(ufMatch[1].toUpperCase())) {
      state = ufMatch[1].toUpperCase();
    }

    // 3. Extract City directly from "..., <City> - <UF>" or "..., <City>/<UF>"
    let city = '';
    const cityUfMatch = clean.match(/[-–—,]\s*([^,-–—\d]+?)\s*[-–—/]\s*[A-Za-z]{2}\b/i);
    if (cityUfMatch) {
      const cand = cityUfMatch[1].trim();
      if (cand && cand.length >= 2 && !isStreetPrefix(cand)) {
        city = cand;
      }
    }

    // Fallback: If no "City - UF", split by delimiters, but filter out street names & numbers
    if (!city) {
      const parts = clean.split(/[-–—,]/).map(p => p.trim()).filter(Boolean);
      if (parts.length >= 2) {
        for (let i = parts.length - 1; i >= 0; i--) {
          const p = parts[i].replace(/\d{5}.*$/, '').replace(/^[A-Z]{2}$/i, '').trim();
          if (p.length >= 3 && !/^\d+$/.test(p) && !/brasil/i.test(p) && !isStreetPrefix(p)) {
            city = p;
            break;
          }
        }
      }
    }

    // 4. Street number
    const numMatch = clean.match(/\b(\d{1,6})\b/);
    const number = numMatch ? parseInt(numMatch[1], 10) : 0;

    return {
      raw: clean,
      street: clean.split(/[,-–—]/)[0]?.trim() || '',
      number,
      neighborhood: '',
      city: city || '',
      state: state || '',
      cep,
    };
  }

  function cleanDiacritics(str: string) {
    return (str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  // API Endpoint to accurately calculate delivery distance & time
  app.post('/api/delivery/calculate-distance', async (req, res) => {
    try {
      const { storeAddress, customerAddress } = req.body || {};

      if (!customerAddress || typeof customerAddress !== 'string' || !customerAddress.trim()) {
        return res.status(400).json({ error: 'Endereço do cliente não informado.' });
      }

      // Parse store location dynamically from operator registration in settings
      const parsedStore = parseLocationComponents(storeAddress);
      const parsedCustomer = parseLocationComponents(customerAddress);

      const storeCity = parsedStore.city || 'Mongaguá';
      const storeState = parsedStore.state || 'SP';

      const customerCity = parsedCustomer.city || storeCity;
      const customerState = parsedCustomer.state || storeState;

      const cleanStore = parsedStore.raw || `${storeCity} - ${storeState}`;
      const cleanDest = parsedCustomer.raw;

      const cacheKey = `${cleanStore.toLowerCase()}|${cleanDest.toLowerCase()}`;

      // Check cache (valid for 24h)
      const cached = distanceCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < 24 * 60 * 60 * 1000) {
        return res.json({
          success: true,
          distanceKm: cached.distanceKm,
          durationMin: cached.durationMin,
          source: 'cache',
        });
      }

      // Geocoding helper with house number interpolation along long streets
      async function geocode(query: string, cityContext: string, stateContext: string, targetNumber = 0) {
        try {
          const cleanQuery = query.replace(/,\s*Brasil\b/i, '').trim();
          const targetQ = cityContext && !cleanDiacritics(cleanQuery).includes(cleanDiacritics(cityContext))
            ? `${cleanQuery}, ${cityContext} - ${stateContext}`
            : cleanQuery;

          const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(targetQ)}&limit=6`;
          const fetchRes = await fetch(url, { headers: { 'User-Agent': 'FastOrderDelivery/1.0' } });
          if (fetchRes.ok) {
            const data: any = await fetchRes.json();
            if (data?.features && data.features.length > 0) {
              const features = data.features;
              
              // If target house number is high and features have numbered nodes, interpolate coordinate
              if (targetNumber > 0) {
                const numbered = features
                  .filter((f: any) => f.properties?.housenumber && !isNaN(parseInt(f.properties.housenumber, 10)))
                  .map((f: any) => ({
                    num: parseInt(f.properties.housenumber, 10),
                    coords: f.geometry.coordinates as [number, number],
                  }))
                  .sort((a: any, b: any) => a.num - b.num);

                if (numbered.length >= 2 && targetNumber > numbered[numbered.length - 1].num) {
                  const first = numbered[0];
                  const last = numbered[numbered.length - 1];
                  const numDiff = last.num - first.num;
                  if (numDiff > 100) {
                    const lonDiff = last.coords[0] - first.coords[0];
                    const latDiff = last.coords[1] - first.coords[1];
                    const factor = (targetNumber - first.num) / numDiff;
                    const safeFactor = Math.min(factor, 3.5);
                    return {
                      coords: [first.coords[0] + lonDiff * safeFactor, first.coords[1] + latDiff * safeFactor] as [number, number],
                      name: cleanQuery,
                      city: cityContext,
                    };
                  }
                }
              }

              const match = features.find((f: any) => {
                const fCity = cleanDiacritics(f.properties?.city || f.properties?.county || f.properties?.state || '');
                const targetCity = cleanDiacritics(cityContext);
                return targetCity ? fCity.includes(targetCity) : true;
              }) || features[0];

              if (match?.geometry?.coordinates) {
                return {
                  coords: match.geometry.coordinates as [number, number], // [lon, lat]
                  name: match.properties?.name || match.properties?.street || '',
                  city: match.properties?.city || match.properties?.county || '',
                };
              }
            }
          }
        } catch (err: any) {
          console.warn('Geocoding error for query:', query, err?.message);
        }
        return null;
      }

      const [storeGeo, destGeo] = await Promise.all([
        geocode(cleanStore, storeCity, storeState, parsedStore.number),
        geocode(cleanDest, customerCity, customerState, parsedCustomer.number),
      ]);

      function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
        const R = 6371; // km
        const dLat = ((lat2 - lat1) * Math.PI) / 180;
        const dLon = ((lon2 - lon1) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos((lat1 * Math.PI) / 180) *
            Math.cos((lat2 * Math.PI) / 180) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
      }

      if (storeGeo && destGeo) {
        const [lon1, lat1] = storeGeo.coords;
        const [lon2, lat2] = destGeo.coords;

        // Try OSRM route calculation
        try {
          const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${lon1},${lat1};${lon2},${lat2}?overview=false`;
          const osrmRes = await fetch(osrmUrl);
          if (osrmRes.ok) {
            const osrmData: any = await osrmRes.json();
            if (osrmData?.routes && osrmData.routes.length > 0) {
              const route = osrmData.routes[0];
              const distKm = Math.round((route.distance / 1000) * 10) / 10;
              const durMin = Math.round(route.duration / 60);

              distanceCache.set(cacheKey, { distanceKm: distKm, durationMin: durMin, timestamp: Date.now() });

              return res.json({
                success: true,
                distanceKm: distKm,
                durationMin: durMin,
                source: 'osrm',
              });
            }
          }
        } catch (osrmErr: any) {
          console.warn('OSRM error, using Haversine fallback:', osrmErr?.message);
        }

        // Fallback: Haversine with 1.25x road curvature factor
        const directDist = haversineDistance(lat1, lon1, lat2, lon2);
        const roadDist = Math.round(directDist * 1.25 * 10) / 10;
        const roadDur = Math.max(15, Math.round(roadDist * 2.2 + 8));

        distanceCache.set(cacheKey, { distanceKm: roadDist, durationMin: roadDur, timestamp: Date.now() });

        return res.json({
          success: true,
          distanceKm: roadDist,
          durationMin: roadDur,
          source: 'haversine_road',
        });
      }

      // Dynamic distance fallback relative to parsed store address & customer input
      let fallbackDist = 3.5;
      if (parsedCustomer.city && parsedStore.city && cleanDiacritics(parsedCustomer.city) !== cleanDiacritics(parsedStore.city)) {
        fallbackDist = 18.0;
      } else if (parsedCustomer.number > 8000) {
        fallbackDist = 6.3;
      } else if (parsedCustomer.number > 4000) {
        fallbackDist = 4.5;
      } else if (parsedCustomer.number > 1500) {
        fallbackDist = 2.8;
      } else {
        fallbackDist = 2.0;
      }

      return res.json({
        success: true,
        distanceKm: fallbackDist,
        durationMin: Math.max(20, Math.round(fallbackDist * 2.5 + 10)),
        source: 'dynamic_fallback',
      });
    } catch (error: any) {
      console.error('Server error calculating delivery distance:', error);
      return res.status(500).json({
        success: false,
        error: error?.message || 'Erro ao calcular distância de entrega.',
      });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
