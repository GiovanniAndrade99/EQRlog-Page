# EqrLog

Plataforma de gestão e rastreamento de cargas para transportadoras. Este repositório reúne o material de apresentação do produto (site institucional) e a implementação técnica (backend), usados como base para conversas com **parceiros, investidores e o primeiro cliente-piloto**.

> **Estágio atual:** protótipo funcional, pré-operação. Ainda não há cliente em produção — o objetivo deste material é justamente validar a tese e encontrar o primeiro parceiro fundador.

## Estrutura do repositório

```
.
├── frontend/                → site institucional (HTML/CSS/JS puro, sem build)
│   ├── eqrlog-landing.html   → página principal
│   ├── cargas.html           → tipos de carga
│   ├── frota.html            → tipos de veículo
│   ├── contato.html          → contato (parceria/investimento, dúvidas)
│   ├── carreiras.html        → carreiras
│   ├── glossario.html        → glossário de logística
│   ├── privacidade.html      → política de privacidade (LGPD)
│   ├── 404.html               → página de erro customizada
│   └── assets/                → CSS/JS/imagens compartilhados pelas páginas
│
├── backend/                  → API (Node.js + TypeScript + Express + Prisma + PostgreSQL)
│   │                             Clean Architecture, autenticação JWT, gestão de despesas,
│   │                             observabilidade (logs estruturados + Prometheus) e segurança
│   └── prisma/                 → schema e migrations do banco (fica junto do backend de propósito —
│                                  os comandos `npx prisma ...` dependem disso)
│
├── docker/
│   ├── docker-compose.yml    → sobe o Postgres local usado pelo backend (dia a dia)
│   ├── docker-compose.tls.yml → pilha HTTPS: Caddy + API + Postgres com TLS (ver docker/README.md)
│   ├── Caddyfile             → configuração do Caddy (certificado, redirect, cabeçalhos, proxy)
│   └── pg_hba.tls.conf       → faz o Postgres recusar conexão sem TLS
│
├── .github/workflows/        → CI do backend (typecheck + testes + build a cada push)
│
├── backups/                  → dumps do banco (so na sua maquina — ignorado pelo git e fora do
│                                contexto de build do Docker; contem dados pessoais)
│
└── docs/
    └── README.md               → este arquivo
```

Hoje o repositório reúne **duas partes independentes**: o site institucional (material de marketing estático, sem login) e o backend (API/arquitetura técnica usada como prova de conceito). Não há um painel/frontend autenticado publicado neste material de apresentação.

## Site institucional

HTML/CSS/JS puro, sem build. Identidade "EQR see.trust" — navy/dourado/creme, tipografia Montserrat + Space Mono. Banner de consentimento de cookies (LGPD) antes de carregar o Google Analytics.

Para publicar (Vercel/Netlify/GitHub Pages), aponte o **diretório raiz do deploy para `frontend/`**.

## Backend

Node.js + TypeScript + Express + Prisma + PostgreSQL, seguindo Clean Architecture — request ID único por requisição, logs estruturados, JWT com refresh token rotativo, RBAC, rate limiting, validação Zod em toda rota. Documentação completa: [backend/README.md](../backend/README.md).

## Como rodar localmente

```bash
# Backend
cd backend
cp .env.example .env   # edite os segredos JWT e gere DATA_ENCRYPTION_KEY / BLIND_INDEX_KEY (comandos no proprio .env.example)
cp ../docker/.env.example ../docker/.env   # gere POSTGRES_PASSWORD com openssl rand -hex 32
# use a mesma senha no DATABASE_URL do backend/.env
docker compose --env-file ../docker/.env -f ../docker/docker-compose.yml up -d postgres
npm install && npx prisma generate && npx prisma migrate dev
npm run dev             # http://localhost:3010 (ou a PORT definida no .env)

# Site institucional
cd frontend
npm install              # so o GSAP, vendorizado localmente em assets/js/vendor
# abra eqrlog-landing.html com a extensão "Live Server" do VS Code, ou:
npx serve -l 5000 .
```

## Licença / uso

Repositório privado. Conteúdo institucional é material de apresentação para fins de captação — não constitui oferta de investimento.
