import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import { defineConfig, Plugin } from 'vite';

function storePersistencePlugin(): Plugin {
  const DATA_DIR = path.join(process.cwd(), 'data');
  const STATE_FILE_PATH = path.join(DATA_DIR, 'store_state.json');

  const getStoreState = () => {
    try {
      if (fs.existsSync(STATE_FILE_PATH)) {
        return JSON.parse(fs.readFileSync(STATE_FILE_PATH, 'utf-8'));
      }
    } catch (e) {}
    return null;
  };

  const saveStoreState = (data: any) => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(STATE_FILE_PATH, JSON.stringify(data, null, 2), 'utf-8');
    } catch (e) {
      console.error('Erro ao gravar store_state.json no vite plugin:', e);
    }
  };

  return {
    name: 'store-persistence-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/store/')) {
          return next();
        }

        const url = req.url.split('?')[0];

        if (url === '/api/store/state' && req.method === 'GET') {
          const state = getStoreState();
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              success: true,
              hasData: !!state,
              state: state || null,
              updatedAt: state?._updatedAt || Date.now(),
            })
          );
          return;
        }

        if (url === '/api/store/state' && req.method === 'POST') {
          let body = '';
          req.on('data', (chunk: Buffer | string) => {
            body += chunk.toString();
          });
          req.on('end', () => {
            try {
              const incoming = JSON.parse(body || '{}');
              const incomingState = incoming.state || {};
              const currentState = getStoreState() || {};

              const newState = {
                ...currentState,
                ...incomingState,
                settings: {
                  ...(currentState.settings || {}),
                  ...(incomingState.settings || {}),
                },
                _updatedAt: Date.now(),
              };

              saveStoreState(newState);
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  success: true,
                  updatedAt: newState._updatedAt,
                  state: newState,
                })
              );
            } catch (err: any) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ success: false, error: err?.message }));
            }
          });
          return;
        }

        if (url === '/api/store/settings' && req.method === 'POST') {
          let body = '';
          req.on('data', (chunk: Buffer | string) => {
            body += chunk.toString();
          });
          req.on('end', () => {
            try {
              const incoming = JSON.parse(body || '{}');
              const incomingSettings = incoming.settings || {};
              const currentState = getStoreState() || {};

              const newState = {
                ...currentState,
                settings: {
                  ...(currentState.settings || {}),
                  ...incomingSettings,
                },
                _updatedAt: Date.now(),
              };

              saveStoreState(newState);
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  success: true,
                  updatedAt: newState._updatedAt,
                  settings: newState.settings,
                })
              );
            } catch (err: any) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ success: false, error: err?.message }));
            }
          });
          return;
        }

        if (url === '/api/store/reset' && req.method === 'POST') {
          let body = '';
          req.on('data', (chunk: Buffer | string) => {
            body += chunk.toString();
          });
          req.on('end', () => {
            try {
              const { mode } = JSON.parse(body || '{}');
              let currentState = getStoreState() || {};

              if (mode === 'orders') {
                currentState.orders = [];
              } else if (mode === 'keep_menu') {
                currentState.orders = [];
                if (currentState.settings) {
                  currentState.settings.contadorSenha = 1;
                }
              } else if (mode === 'entire') {
                currentState = null;
                try {
                  if (fs.existsSync(STATE_FILE_PATH)) fs.unlinkSync(STATE_FILE_PATH);
                } catch (e) {}
              }

              if (currentState) {
                currentState._updatedAt = Date.now();
                saveStoreState(currentState);
              }

              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  success: true,
                  updatedAt: currentState?._updatedAt || Date.now(),
                  state: currentState,
                })
              );
            } catch (err: any) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ success: false, error: err?.message }));
            }
          });
          return;
        }

        next();
      });
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), storePersistencePlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      allowedHosts: true as true,
    },
  };
});
