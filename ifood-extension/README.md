# Fast-Order: Extensão Integrador do Gestor de Pedidos iFood 🛵

Esta extensão do Google Chrome permite sincronizar pedidos do **Gestor de Pedidos Web do iFood** (`https://gestordepedidos.ifood.com.br`) direto para o seu sistema **Fast-Order** (PDV, Painel de Comandas, KDS de Cozinha e Impressoras), **sem precisar de chaves de API oficiais**.

---

## 🚀 Como Instalar no Google Chrome (1 Minuto)

1. Abra o **Google Chrome** no computador onde você abre o Gestor do iFood.
2. Na barra de endereços do Chrome, digite:
   ```
   chrome://extensions/
   ```
3. No canto superior direito, ative a chave **"Modo do desenvolvedor"** (Developer mode).
4. No canto superior esquerdo, clique no botão **"Carregar sem compactação"** (Load unpacked).
5. Selecione a pasta **`ifood-extension`** do seu projeto Fast-Order.
6. Pronto! O ícone do **Fast-Order** aparecerá na barra de extensões do Chrome.

---

## ⚙️ Como Configurar

1. Clique no ícone do **Fast-Order** na barra de ferramentas do Chrome.
2. Em **Servidor ou Link da Loja**, você pode inserir:
   - O link completo da sua loja: `https://fastorder.vendabella.uk/horadolanche`
   - Ou o endereço base do servidor: `https://fastorder.vendabella.uk` ou `http://localhost:3000`
3. Em **Identificador da Loja (Tenant)**:
   - Digite o slug da sua loja, por exemplo: `horadolanche` (ou `default` para a matriz).
   *(Se você colou o link completo no passo 2, a extensão preenche automaticamente o slug da loja!)*
4. Clique em **"Salvar & Testar Conexão"**. A luz verde acenderá informando **Online: Hora do Lanche (horadolanche)**.

---

## 🎯 Como Usar no Dia a Dia

1. Abra o **Gestor de Pedidos do iFood**:
   [https://gestordepedidos.ifood.com.br](https://gestordepedidos.ifood.com.br)
2. Faça seu login com usuário, senha e 2FA normalmente.
3. No canto inferior direito da tela do iFood, você verá o selo verde:
   > 🟢 **Fast-Order Conectado**
4. Assim que um cliente fizer um pedido no iFood:
   - O pedido é interceptado em milissegundos.
   - O pedido cai automaticamente no **Fast-Order**, toca o som de alerta, aparece na **Cozinha (KDS)** e dispara a **Impressão Térmica**!
