<div align="center">

# 🍔 FastOrder — Sistema Completo de PDV, Delivery, Totem & Multi-Lojas

**Plataforma completa para gestão de restaurantes, lanchonetes, pizzarias, dark kitchens e redes multi-empresas.**  
Cardápio Digital • PDV Desktop & Mobile • Totem de Autoatendimento • Cozinha (KDS) • Painel de Senhas • Entregadores • WhatsApp • iFood

[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Express](https://img.shields.io/badge/Express-4-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)

</div>

---

## ✨ Principais Recursos

### 🛍️ Cardápio Digital & Delivery (`?view=delivery`)
- Vitrine profissional com categorias, busca, banner/logo da loja e seção de **Destaques** configurável em **Marketing**.
- Montagem completa de **Combos** em etapas, **Pizzas Meio a Meio** (por maior valor ou média), adicionais/complementos por grupo e observações.
- **Cálculo de taxa de entrega inteligente**: mapa interativo com **aros concêntricos por distância** e **zonas hexagonais personalizadas** (taxa fixa, adicional ou área bloqueada).
- **Acompanhamento do pedido em tempo real** pelo cliente (`/acompanhar/<token>`), chat direto com a loja e pagamento via **PIX Automático (Mercado Pago)**, PIX transferência, dinheiro (com troco) ou cartão.
- Suporte a pedidos agendados e retirada no balcão.

### 🖥️ Operação de Loja & Frente de Caixa
- **PDV Desktop & PDV Mobile**: lançamento rápido de pedidos de balcão/delivery, troca de forma de pagamento, envio direto à cozinha e impressão térmica (80mm).
- **Totem de Autoatendimento (`?view=totem&token=...`)**: interface fullscreen com retorno automático por inatividade, PIX no totem ou pagamento no caixa.
- **Painel da Cozinha — KDS (`?view=cozinha&token=...`)**: acompanhamento em tempo real dos pedidos em preparo com alerta sonoro configurável.
- **Painel de Chamada de Senhas (`?view=painel&token=...`)**: tela para TV com chamada visual e sonora das senhas prontas.
- **Gestão de Cardápio & Operação**: produtos, categorias, ingredientes, grupos de complementos, preços por canal (Balcão, Delivery, Marketplace), pausas programadas de turno/grupos e controle de usuários por permissão.

### 🛵 Gestão de Entregadores & Mapa
- **Portal do Entregador (`?view=entregador&token=...`)** para o motoboy visualizar entregas atribuídas, rotas e status.
- **Mapa de Pedidos e Raios de Entrega** com visualização geográfica via **Leaflet**.
- Controle de acerto financeiro por entregador e registro de ocorrências/complementos de entrega.

### 💬 WhatsApp Automático + 🛵 Integração iFood
- **WhatsApp nativo (`@whiskeysockets/baileys`)**: conexão via QR Code por empresa e envio automático de mensagens a cada mudança de status (novo pedido, preparo, saiu para entrega, pronto, concluído e cancelado).
- **iFood via API Oficial** e **Extensão Chrome (`ifood-extension/`)**: capture pedidos direto do Gestor de Pedidos do iFood para a loja correta mesmo sem API oficial (ideal para múltiplas lojas / dark kitchens).

### 🏢 Arquitetura Multi-Empresas (SaaS / Multi-Tenant)
- Múltiplas lojas isoladas no mesmo servidor usando rotas diretas (ex.: `https://seudominio.com/horadolanche`).
- Isolamento total de cardápio, pedidos, configurações, sessões do WhatsApp e links operacionais por empresa.
- Painel **Super Admin** com gestão de empresas, criação a partir de modelo/clone, controle de mensalidades, cobrança PIX automatizada e bloqueio/desbloqueio automático por inadimplência.

---

## 🛠️ Stack Tecnológica

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Recharts, Leaflet
- **Backend:** Node.js, Express, `esbuild` (bundle de produção em `dist/server.cjs`)
- **Integrações:** `@whiskeysockets/baileys` (WhatsApp), `qrcode`, `jsqr`, Mercado Pago PIX API, iFood API + Chrome Extension (Manifest V3)
- **Persistência:** Armazenamento isolado em arquivos JSON por tenant (`data/` e `data/tenants/`) com backup automático (`.bak`)

---

## 🚀 Instalação Rápida em Servidor Novo (Ubuntu / Debian / LXC / VPS)

Em um servidor Linux limpo, após atualizar o sistema e clonar o repositório, execute o **instalador interativo**:

```bash
apt update && apt upgrade -y && apt install -y git curl
git clone https://github.com/sky6nove/Fast-Order.git
cd Fast-Order
bash install.sh
```

O instalador `install.sh` conduz você passo a passo:
1. Pergunta o **domínio ou IP** de acesso e gera o `.env` configurado para produção.
2. Instala automaticamente dependências do sistema e o **Node.js 20 LTS** (caso ainda não exista).
3. Instala os pacotes (`npm install`) e compila o frontend e servidor (`npm run build`).
4. Configura execução em segundo plano via **PM2** (com inicialização automática no boot) ou **Systemd** (`fastorder.service`).
5. Opcionalmente configura **Nginx como proxy reverso**, **SSL gratuito via Certbot (Let's Encrypt)** e regras do **UFW**.

---

## 💻 Execução em Desenvolvimento

```bash
# 1. Instalar dependências
npm install

# 2. Copiar variáveis de ambiente (opcional)
cp .env.example .env

# 3. Iniciar servidor de desenvolvimento (porta 3000)
npm run dev
```

Acesse no navegador: `http://localhost:3000`

---

## 🔄 Atualização Segura em Produção

Para atualizar o servidor com as novidades do GitHub **sem perder pedidos, cardápios, lojas ou sessões do WhatsApp**:

```bash
cd Fast-Order
npm run update
```

O script `update.sh` realiza automaticamente:
1. Backup preventivo de `data/` e `.env` em `backups/`.
2. Pull das atualizações do GitHub preservando os dados de produção.
3. Reinstalação de dependências e recompilação (`npm run build`).
4. Reinício automático do processo no **PM2** ou **Systemd**.

---

## 🧩 Extensão Chrome para Gestor de Pedidos iFood

A pasta `ifood-extension/` contém a extensão para capturar pedidos diretamente do Gestor de Pedidos do iFood e enviá-los para o servidor e loja configurados (`https://seudominio.com/slug-da-loja`).

1. No Google Chrome, acesse `chrome://extensions/`.
2. Ative o **Modo do desenvolvedor** (canto superior direito).
3. Clique em **Carregar sem compactação** e selecione a pasta `ifood-extension/` (ou baixe o pacote pronto dentro do painel em **Configurações > Integração iFood**).
4. Informe a URL do servidor com a loja de destino e o token da loja.

---

## 📁 Estrutura do Projeto

```text
Fast-Order/
├── server.ts                 # Servidor Express, rotas de API, proxy iFood e static/Vite
├── install.sh                # Instalador interativo para novos servidores Linux
├── update.sh                 # Atualizador seguro com backup automático de data/
├── package.json              # Scripts (dev, build, start, setup, update, lint)
├── ifood-extension/          # Extensão Chrome (Manifest V3) para captura no Gestor iFood
├── public/                   # Ativos públicos e ZIP da extensão Chrome
└── src/
    ├── App.tsx               # Roteamento principal, links operacionais e proteção de acesso
    ├── context/
    │   └── StoreContext.tsx  # Estado global sincronizado, multi-tenant e ações da loja
    ├── components/           # Telas (Delivery, PDV, Totem, Cozinha, Painel, Admin, SaaS...)
    ├── data/                 # Dados iniciais e configurações padrão
    └── utils/                # Regras de cálculo, impressão térmica, tokens e tenant manager
```

---

## 📜 Scripts Disponíveis

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Inicia o servidor completo em modo desenvolvimento na porta `3000` |
| `npm run build` | Compila o frontend (Vite) e o servidor (`dist/server.cjs`) para produção |
| `npm start` | Inicia a aplicação compilada em produção |
| `npm run setup` | Executa o instalador interativo (`bash install.sh`) |
| `npm run update` | Atualiza via GitHub com backup e reinício automático (`bash update.sh`) |
| `npm run lint` | Verifica erros de tipagem TypeScript (`tsc --noEmit`) |

---

<div align="center">
Desenvolvido para operação ágil em food service 🚀
</div>
