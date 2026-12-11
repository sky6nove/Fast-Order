#!/usr/bin/env bash
# ==============================================================================
# Instalador Interativo de Servidor - FastOrder PDV
# Uso em servidor novo (Ubuntu / Debian / LXC / VPS):
#   1) apt update && apt upgrade -y && apt install -y git curl
#   2) git clone <SEU_REPOSITORIO> && cd Fast-Order
#   3) bash install.sh
# ==============================================================================

set -e

# Cores para saída amigável
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

APP_NAME="fastorder"
APP_PORT="3000"
PROJECT_DIR="$(pwd)"

print_header() {
  clear 2>/dev/null || true
  echo -e "${CYAN}${BOLD}"
  echo "=============================================================================="
  echo "               🚀 INSTALADOR INTERATIVO - FASTORDER PDV"
  echo "=============================================================================="
  echo -e "${NC}"
}

info()    { echo -e "${BLUE}➜${NC} $1"; }
success() { echo -e "${GREEN}✓${NC} $1"; }
warn()    { echo -e "${YELLOW}⚠${NC} $1"; }
error()   { echo -e "${RED}✖${NC} $1"; }

ask_yes_no() {
  local prompt="$1"
  local default="${2:-S}"
  local reply=""
  local hint="[S/n]"
  if [[ "$default" =~ ^[Nn]$ ]]; then
    hint="[s/N]"
  fi
  read -r -p "$(echo -e "${BOLD}${prompt}${NC} ${hint}: ")" reply || true
  reply="${reply:-$default}"
  [[ "$reply" =~ ^[SsYy]$ ]]
}

# Verificar privilégios (root ou sudo)
SUDO=""
if [ "$(id -u)" -ne 0 ]; then
  if command -v sudo >/dev/null 2>&1; then
    SUDO="sudo"
  else
    error "Execute como root (ou instale o sudo) para conseguir instalar dependências do sistema."
    exit 1
  fi
fi

# Verificar se está na pasta raiz do projeto
if [ ! -f "$PROJECT_DIR/package.json" ] || [ ! -f "$PROJECT_DIR/server.ts" ]; then
  error "Arquivo package.json ou server.ts não encontrado em: $PROJECT_DIR"
  echo "   Entre na pasta clonada do projeto (ex: cd Fast-Order) e execute novamente: bash install.sh"
  exit 1
fi

print_header
info "Diretório do projeto: ${BOLD}$PROJECT_DIR${NC}"

# Detectar IP local / principal
DETECTED_IP=$(hostname -I 2>/dev/null | awk '{print $1}' || echo "127.0.0.1")
DETECTED_IP="${DETECTED_IP:-127.0.0.1}"

echo ""
echo -e "${BOLD}--- 1. CONFIGURAÇÃO INICIAL ---${NC}"
echo ""

# Perguntar domínio ou IP
read -r -p "$(echo -e "${BOLD}Domínio ou IP de acesso${NC} (Enter para usar http://${DETECTED_IP}:${APP_PORT}): ")" INPUT_HOST || true
INPUT_HOST="${INPUT_HOST// /}"

if [ -z "$INPUT_HOST" ]; then
  APP_URL="http://${DETECTED_IP}:${APP_PORT}"
  DOMAIN_NAME=""
elif [[ "$INPUT_HOST" =~ ^https?:// ]]; then
  APP_URL="${INPUT_HOST%/}"
  DOMAIN_NAME=$(echo "$INPUT_HOST" | sed -E 's#^https?://([^/:]+).*#\1#')
else
  DOMAIN_NAME="${INPUT_HOST%%/*}"
  if [[ "$DOMAIN_NAME" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    APP_URL="http://${DOMAIN_NAME}:${APP_PORT}"
  else
    APP_URL="https://${DOMAIN_NAME}"
  fi
fi
success "URL configurada: $APP_URL"

# Perguntar forma de execução em segundo plano
echo ""
echo -e "${BOLD}Como deseja manter o servidor rodando em segundo plano?${NC}"
echo "  1) PM2 (Recomendado — reinício automático no boot e compatível com 'npm run update')"
echo "  2) Systemd (Serviço nativo Linux 'fastorder.service')"
echo "  3) Apenas instalar e compilar (eu inicio manualmente depois)"
read -r -p "$(echo -e "${BOLD}Escolha uma opção [1-3]${NC} (padrão 1): ")" SERVICE_CHOICE || true
SERVICE_CHOICE="${SERVICE_CHOICE:-1}"

# Perguntar sobre Nginx + SSL (apenas se informou um domínio que não seja IP)
SETUP_NGINX="false"
SETUP_SSL="false"
if [ -n "$DOMAIN_NAME" ] && ! [[ "$DOMAIN_NAME" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo ""
  if ask_yes_no "Deseja instalar/configurar Nginx como Proxy Reverso (porta 80 -> ${APP_PORT}) para ${DOMAIN_NAME}?" "N"; then
    SETUP_NGINX="true"
    if ask_yes_no "Deseja tentar gerar certificado SSL HTTPS gratuito (Certbot / Let's Encrypt)?" "S"; then
      SETUP_SSL="true"
      read -r -p "$(echo -e "${BOLD}E-mail para avisos do SSL Let's Encrypt${NC} (opcional): ")" SSL_EMAIL || true
    fi
  fi
fi

# Perguntar sobre Gemini API Key (opcional)
echo ""
EXISTING_GEMINI_KEY=""
if [ -f "$PROJECT_DIR/.env" ]; then
  EXISTING_GEMINI_KEY=$(grep -E '^GEMINI_API_KEY=' "$PROJECT_DIR/.env" 2>/dev/null | cut -d '=' -f2- | tr -d '"' || true)
fi

GEMINI_KEY_VALUE="$EXISTING_GEMINI_KEY"
if [ -z "$GEMINI_KEY_VALUE" ] || [ "$GEMINI_KEY_VALUE" = "MY_GEMINI_API_KEY" ]; then
  if ask_yes_no "Deseja informar uma GEMINI_API_KEY agora? (opcional, pode deixar para depois)" "N"; then
    read -r -p "$(echo -e "${BOLD}Cole sua GEMINI_API_KEY:${NC} ")" GEMINI_KEY_VALUE || true
  else
    GEMINI_KEY_VALUE=""
  fi
fi

echo ""
echo -e "${BOLD}--- 2. VERIFICANDO SISTEMA E DEPENDÊNCIAS ---${NC}"
echo ""

# Instalar pacotes básicos do sistema (Debian/Ubuntu)
if command -v apt-get >/dev/null 2>&1; then
  info "Verificando pacotes essenciais do sistema (curl, git, build-essential, ca-certificates)..."
  $SUDO apt-get update -qq
  $SUDO apt-get install -y -qq curl git ca-certificates gnupg build-essential >/dev/null
  success "Pacotes essenciais instalados."
else
  warn "Sistema não utiliza apt-get. Certifique-se de ter Node.js >= 20, git, curl e ferramentas de compilação instaladas."
fi

# Verificar/Instalar Node.js 20 LTS
NEED_NODE="false"
if command -v node >/dev/null 2>&1; then
  NODE_MAJOR=$(node -v | sed -E 's/^v([0-9]+).*/\1/')
  if [ "${NODE_MAJOR:-0}" -lt 18 ]; then
    warn "Node.js encontrado ($(node -v)) é muito antigo. Atualizando para Node.js 20 LTS..."
    NEED_NODE="true"
  else
    success "Node.js $(node -v) já instalado."
  fi
else
  info "Node.js não encontrado. Instalando Node.js 20 LTS..."
  NEED_NODE="true"
fi

if [ "$NEED_NODE" = "true" ]; then
  if command -v apt-get >/dev/null 2>&1; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | $SUDO -E bash -
    $SUDO apt-get install -y nodejs
    success "Node.js $(node -v) instalado com sucesso!"
  else
    error "Instale o Node.js 20 LTS manualmente e rode o script novamente."
    exit 1
  fi
fi

echo ""
echo -e "${BOLD}--- 3. CONFIGURANDO AMBIENTE E PASTAS ---${NC}"
echo ""

mkdir -p "$PROJECT_DIR/data" "$PROJECT_DIR/backups"
success "Pastas 'data/' e 'backups/' garantidas."

# Criar ou atualizar .env preservando backups se já existir
WRITE_ENV="true"
if [ -f "$PROJECT_DIR/.env" ]; then
  if ! ask_yes_no "Arquivo .env já existe. Deseja atualizar APP_URL e NODE_ENV nele (será feito backup)?" "S"; then
    WRITE_ENV="false"
  else
    cp "$PROJECT_DIR/.env" "$PROJECT_DIR/.env.bak_$(date +%Y%m%d_%H%M%S)"
  fi
fi

if [ "$WRITE_ENV" = "true" ]; then
  cat > "$PROJECT_DIR/.env" <<EOF
NODE_ENV=production
PORT=${APP_PORT}
APP_URL="${APP_URL}"
GEMINI_API_KEY="${GEMINI_KEY_VALUE}"
EOF
  success "Arquivo .env configurado para produção."
fi

# Garantir permissão de execução no update.sh e neste script
chmod +x "$PROJECT_DIR/update.sh" "$PROJECT_DIR/install.sh" 2>/dev/null || true

echo ""
echo -e "${BOLD}--- 4. INSTALANDO PACOTES E COMPILANDO O PROJETO ---${NC}"
echo ""

info "Executando npm install..."
npm install

# Garantir que o binário do esbuild funcione caso install-scripts esteja bloqueado no npm do sistema
if [ -f "$PROJECT_DIR/node_modules/esbuild/install.js" ]; then
  node "$PROJECT_DIR/node_modules/esbuild/install.js" >/dev/null 2>&1 || true
fi

info "Compilando frontend e servidor para produção (npm run build)..."
npm run build
success "Compilação concluída com sucesso (pasta dist/ pronta)."

echo ""
echo -e "${BOLD}--- 5. CONFIGURANDO INICIALIZAÇÃO DO SERVIDOR ---${NC}"
echo ""

if [ "$SERVICE_CHOICE" = "1" ]; then
  if ! command -v pm2 >/dev/null 2>&1; then
    info "Instalando PM2 globalmente..."
    $SUDO npm install -g pm2
  fi

  cat > "$PROJECT_DIR/ecosystem.config.cjs" <<EOF
module.exports = {
  apps: [
    {
      name: '${APP_NAME}',
      script: 'dist/server.cjs',
      cwd: '${PROJECT_DIR}',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: ${APP_PORT}
      }
    }
  ]
};
EOF

  pm2 delete "$APP_NAME" >/dev/null 2>&1 || true
  pm2 start "$PROJECT_DIR/ecosystem.config.cjs"
  pm2 save

  # Configurar startup automático no boot
  STARTUP_CMD=$(pm2 startup systemd -u "$(whoami)" --hp "$HOME" 2>/dev/null | grep -E "sudo .*pm2 startup|pm2 startup" | tail -n 1 || true)
  if [ -n "$STARTUP_CMD" ]; then
    eval "$STARTUP_CMD" >/dev/null 2>&1 || true
  else
    $SUDO env PATH="$PATH" pm2 startup >/dev/null 2>&1 || true
  fi
  pm2 save >/dev/null 2>&1 || true
  success "Servidor iniciado e registrado no PM2 (nome: ${APP_NAME})."

elif [ "$SERVICE_CHOICE" = "2" ]; then
  NODE_BIN=$(command -v node)
  RUN_USER=$(whoami)
  SERVICE_FILE="/etc/systemd/system/${APP_NAME}.service"

  $SUDO bash -c "cat > ${SERVICE_FILE}" <<EOF
[Unit]
Description=FastOrder PDV Server
After=network.target

[Service]
Type=simple
User=${RUN_USER}
WorkingDirectory=${PROJECT_DIR}
EnvironmentFile=${PROJECT_DIR}/.env
Environment=NODE_ENV=production
ExecStart=${NODE_BIN} ${PROJECT_DIR}/dist/server.cjs
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

  $SUDO systemctl daemon-reload
  $SUDO systemctl enable "${APP_NAME}"
  $SUDO systemctl restart "${APP_NAME}"
  success "Serviço systemd '${APP_NAME}' criado, habilitado no boot e iniciado."
else
  info "Instalação concluída em modo manual. Para iniciar o servidor, execute: NODE_ENV=production npm start"
fi

# Configurar Nginx + Certbot se solicitado
if [ "$SETUP_NGINX" = "true" ] && [ -n "$DOMAIN_NAME" ]; then
  echo ""
  info "Configurando Nginx para ${DOMAIN_NAME}..."
  if command -v apt-get >/dev/null 2>&1; then
    $SUDO apt-get install -y -qq nginx >/dev/null
    NGINX_CONF="/etc/nginx/sites-available/${APP_NAME}"
    $SUDO bash -c "cat > ${NGINX_CONF}" <<EOF
server {
    listen 80;
    server_name ${DOMAIN_NAME};

    client_max_body_size 50M;

    location / {
        proxy_pass http://127.0.0.1:${APP_PORT};
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
    }
}
EOF
    $SUDO ln -sf "$NGINX_CONF" "/etc/nginx/sites-enabled/${APP_NAME}"
    $SUDO rm -f /etc/nginx/sites-enabled/default
    $SUDO nginx -t && $SUDO systemctl enable nginx && $SUDO systemctl restart nginx
    success "Nginx configurado para http://${DOMAIN_NAME} -> 127.0.0.1:${APP_PORT}."

    if [ "$SETUP_SSL" = "true" ]; then
      info "Instalando Certbot e solicitando certificado SSL..."
      $SUDO apt-get install -y -qq certbot python3-certbot-nginx >/dev/null
      if [ -n "$SSL_EMAIL" ]; then
        $SUDO certbot --nginx -d "$DOMAIN_NAME" --non-interactive --agree-tos -m "$SSL_EMAIL" --redirect || warn "Certbot falhou (verifique se o DNS de ${DOMAIN_NAME} já aponta para este servidor). Você pode tentar depois com: sudo certbot --nginx -d ${DOMAIN_NAME}"
      else
        $SUDO certbot --nginx -d "$DOMAIN_NAME" --non-interactive --agree-tos --register-unsafely-without-email --redirect || warn "Certbot falhou (verifique se o DNS de ${DOMAIN_NAME} já aponta para este servidor). Você pode tentar depois com: sudo certbot --nginx -d ${DOMAIN_NAME}"
      fi
    fi
  fi
fi

# Liberar porta no UFW se o firewall estiver ativo
if command -v ufw >/dev/null 2>&1; then
  if $SUDO ufw status 2>/dev/null | grep -q "Status: active"; then
    echo ""
    if ask_yes_no "Firewall UFW detectado ativo. Deseja liberar as portas necessárias (3000, 80, 443)?" "S"; then
      $SUDO ufw allow ${APP_PORT}/tcp >/dev/null 2>&1 || true
      if [ "$SETUP_NGINX" = "true" ]; then
        $SUDO ufw allow 'Nginx Full' >/dev/null 2>&1 || true
      fi
      success "Regras de firewall atualizadas."
    fi
  fi
fi

# Teste rápido de saúde se serviço foi iniciado
if [ "$SERVICE_CHOICE" = "1" ] || [ "$SERVICE_CHOICE" = "2" ]; then
  echo ""
  info "Aguardando servidor responder na porta ${APP_PORT}..."
  SERVER_OK="false"
  for _ in 1 2 3 4 5 6; do
    sleep 1
    if curl -fsS "http://127.0.0.1:${APP_PORT}/api/store/state" >/dev/null 2>&1; then
      SERVER_OK="true"
      break
    fi
  done

  if [ "$SERVER_OK" = "true" ]; then
    success "Servidor online e respondendo perfeitamente!"
  else
    warn "O servidor ainda está subindo ou encontrou erro. Verifique os logs."
  fi
fi

echo ""
echo -e "${GREEN}${BOLD}=============================================================================="
echo " ✅ INSTALAÇÃO CONCLUÍDA COM SUCESSO!"
echo "==============================================================================${NC}"
echo ""
echo -e " 🌐 ${BOLD}Acesso local/rede:${NC}  http://${DETECTED_IP}:${APP_PORT}"
if [ -n "$DOMAIN_NAME" ]; then
  echo -e " 🔗 ${BOLD}Acesso domínio:${NC}     ${APP_URL}"
fi
echo -e " 📁 ${BOLD}Pasta do sistema:${NC}   ${PROJECT_DIR}"
echo ""
echo -e " ${BOLD}Comandos úteis:${NC}"
echo "   • Atualizar sistema via GitHub:   npm run update"
if [ "$SERVICE_CHOICE" = "1" ]; then
  echo "   • Ver status do servidor:         pm2 status"
  echo "   • Ver logs em tempo real:         pm2 logs ${APP_NAME}"
  echo "   • Reiniciar servidor:             pm2 restart ${APP_NAME}"
elif [ "$SERVICE_CHOICE" = "2" ]; then
  echo "   • Ver status do serviço:          systemctl status ${APP_NAME}"
  echo "   • Ver logs em tempo real:         journalctl -u ${APP_NAME} -f"
  echo "   • Reiniciar servidor:             systemctl restart ${APP_NAME}"
else
  echo "   • Iniciar servidor manualmente:   NODE_ENV=production npm start"
fi
echo ""
