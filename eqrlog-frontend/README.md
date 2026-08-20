# EqrLog Frontend (painel)

Painel interno (login + gestão de despesas) que consome a API do [`eqrlog-backend`](../eqrlog-backend). **HTML/CSS/JS puro, sem build/bundler/framework** — abra e edite os arquivos diretamente.

Isto é diferente da `eqrlog-landing.html` (que fica na raiz do projeto): a landing page é material de marketing estático; este painel é a aplicação de verdade, autenticada, que fala com o backend.

## Estrutura

```
eqrlog-frontend/
  index.html        → ponto de entrada: decide se manda para login.html ou dashboard.html
  login.html          → login e cadastro
  dashboard.html        → painel de despesas (resumo, criação, listagem, aprovação)
  assets/
    css/styles.css       → design system (reaproveita as cores/tipografia da landing page)
    js/config.js           → URL da API (único lugar a editar para apontar para outro ambiente)
    js/api.js                → cliente HTTP: sessão, refresh silencioso, chamadas de despesas
    js/ui.js                   → helpers de UI (toasts, formatação de moeda/data, labels)
    js/auth.js                   → lógica da página de login/cadastro
    js/dashboard.js                → lógica do painel
```

## Como rodar

Precisa de um servidor HTTP estático simples (não pode ser `file://` — cookies e `fetch` com `credentials: 'include'` exigem `http://`). Qualquer um destes funciona:

```bash
# opção 1: extensão "Live Server" do VS Code (porta 5500 por padrão)
# clique com o botão direito em index.html → "Open with Live Server"

# opção 2: pacote "serve"
npx serve -l 5500 .

# opção 3: servidor embutido do Python
python -m http.server 5500
```

Depois, garanta que:
1. O `eqrlog-backend` está rodando (`npm run dev`, por padrão em `http://localhost:3000`).
2. `assets/js/config.js` aponta para a URL correta da API.
3. `CORS_ORIGINS` no `.env` do backend inclui a origem de onde este frontend está sendo servido (ex: `http://localhost:5500`) — o `.env.example` já vem com isso configurado para o Live Server.

Acesse `http://localhost:5500` → crie uma conta em "Criar conta" → faça login → use o painel.

## Decisões de segurança no frontend

- **Access token só em memória** (variável JS, nunca `localStorage`/`sessionStorage`) — reduz o que um eventual XSS conseguiria roubar. Ao recarregar a página, o app troca o cookie httpOnly de refresh token por um novo access token via `restoreSession()`.
- **Refresh token nunca é lido pelo JavaScript** — é um cookie `httpOnly`, só o backend o lê.
- Todas as chamadas incluem o header `X-Requested-With`, que navegadores não deixam sites de terceiros forjarem em requisições simples — uma camada extra contra CSRF, somada ao `SameSite` do cookie.
- Toda mensagem de erro exibida ao usuário mostra o **requestId** da chamada que falhou (rodapé do toast) — é o mesmo ID que aparece nos logs estruturados do backend, então um print de tela já é o suficiente para o suporte investigar.
