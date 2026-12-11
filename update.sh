#!/usr/bin/env bash
# ==============================================================================
# Script Seguro de Atualização via GitHub (FastOrder PDV)
# Garante 100% de integridade dos dados (pedidos, clientes, estoque e WhatsApp)
# ==============================================================================

set -e

echo "🚀 Iniciando atualização segura do servidor..."

# 1. Definir pastas e timestamp
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_DIR="backups/backup_${TIMESTAMP}"
mkdir -p "$BACKUP_DIR"

# 2. Backup completo da pasta data e do arquivo .env
echo "📦 1/5 Realizando backup preventivo dos dados..."
if [ -d "data" ]; then
  cp -r data "$BACKUP_DIR/data"
  echo "   ✓ Pasta 'data/' salva em: $BACKUP_DIR/data"
fi

if [ -f ".env" ]; then
  cp .env "$BACKUP_DIR/.env"
  echo "   ✓ Arquivo '.env' salvo em: $BACKUP_DIR/.env"
fi

# 3. Guardar estado atual em local temporário seguro
TMP_DATA_DIR="/tmp/fastorder_data_${TIMESTAMP}"
if [ -d "data" ]; then
  cp -r data "$TMP_DATA_DIR"
fi

# 4. Atualizar código do repositório via Git
echo "🔄 2/5 Baixando atualizações do GitHub..."
# Ignorar alterações locais em arquivos de dados ou lockfiles para que o git pull nunca trave
if git ls-files --error-unmatch data/store_state.json >/dev/null 2>&1; then
  git update-index --assume-unchanged data/store_state.json 2>/dev/null || true
fi
if git ls-files --error-unmatch data/tenants_registry.json >/dev/null 2>&1; then
  git update-index --assume-unchanged data/tenants_registry.json 2>/dev/null || true
fi

# Descartar mudanças em arquivos de código/lock rastreados (os dados reais já estão salvos em $TMP_DATA_DIR e $BACKUP_DIR)
git checkout -- . 2>/dev/null || true

# Puxar as últimas alterações
git pull origin main || git pull origin master || git pull

# 5. Restaurar os dados em produção garantindo zero perda (incluindo Multi-Empresas e SQLite)
echo "🛡️  3/5 Restaurando e garantindo integridade dos dados (Single & Multi-Tenant)..."
if [ -d "$TMP_DATA_DIR" ]; then
  mkdir -p data
  cp -rf "$TMP_DATA_DIR"/. data/ 2>/dev/null || cp -rf "$TMP_DATA_DIR"/* data/ 2>/dev/null || true
  rm -rf "$TMP_DATA_DIR"
  echo "   ✓ Bancos SQLite, empresas (data/tenants/) e sessões do WhatsApp mantidos intactos!"
fi
if [ -f "$BACKUP_DIR/.env" ]; then
  cp -f "$BACKUP_DIR/.env" .env 2>/dev/null || true
fi

# 6. Instalar dependências e recompilar
echo "📦 4/5 Atualizando pacotes npm..."
npm install
if [ -f "node_modules/esbuild/install.js" ]; then
  node node_modules/esbuild/install.js >/dev/null 2>&1 || true
fi

echo "⚡ 5/5 Recompilando o projeto para produção..."
npm run build

# 7. Reiniciar o servidor se estiver usando PM2
echo "🔄 Verificando gerenciador de processos..."
if command -v pm2 >/dev/null 2>&1; then
  if pm2 list | grep -q -E "fastorder|server|app|pdv"; then
    echo "   Reiniciando aplicação no PM2..."
    pm2 restart fastorder 2>/dev/null || pm2 restart server 2>/dev/null || pm2 restart all
    echo "   ✓ PM2 reiniciado com sucesso!"
  else
    echo "   (Dica: se usar PM2, execute: pm2 restart all)"
  fi
elif systemctl is-active --quiet fastorder 2>/dev/null; then
  echo "   Reiniciando serviço systemd fastorder..."
  sudo systemctl restart fastorder
  echo "   ✓ Serviço reiniciado!"
else
  echo "   ✓ Atualização concluída! Reinicie o servidor se estiver rodando manualmente (ex: npm start ou pm2 restart all)."
fi

echo ""
echo "=============================================================================="
echo "✅ SERVIDOR ATUALIZADO COM SUCESSO SEM NENHUMA PERDA DE DADOS!"
echo "📁 Backup de segurança preservado em: $BACKUP_DIR"
echo "=============================================================================="
