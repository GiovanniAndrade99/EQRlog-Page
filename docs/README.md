# EqrLog

Plataforma de gestão e rastreamento de cargas para transportadoras. Este repositório reúne o material de apresentação do produto (site institucional) e a implementação técnica (backend), usados como base para conversas com **parceiros, investidores e o primeiro cliente-piloto**.

> 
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
│   │                             Clean Architecture, API de contato/carreiras (formulários do site),
│   │                             logs estruturados e segurança
│   └── prisma/                 → schema e migrations do banco (fica junto do backend de propósito —
│                                  os comandos `npx prisma ...` dependem disso)
│
├── .github/workflows/        → CI do backend (typecheck + testes + build a cada push)
│
├── backups/                  → dumps do banco (so na sua maquina — ignorado pelo git; contem dados pessoais)
│
└── docs/
    ├── README.md               → este arquivo
    └── DEPLOY-VERCEL.md        → publicação do site e da API na Vercel
```

Hoje o repositório reúne **duas partes independentes**: o site institucional (material de marketing estático, sem login) e o backend (API que recebe os formulários do site).

## Site institucional

HTML/CSS/JS puro, sem build. Identidade "EQR.log" — navy/dourado/creme, tipografia Montserrat + Space Mono. Banner de consentimento de cookies (LGPD) antes de carregar o Google Analytics.

Para publicar (Vercel/Netlify/GitHub Pages), aponte o **diretório raiz do deploy para `frontend/`**.

## Backend

Node.js + TypeScript + Express + Prisma + PostgreSQL, seguindo Clean Architecture — request ID único por requisição, logs estruturados, dados dos formulários cifrados, reCAPTCHA v3, rate limiting, validação Zod em toda rota. Documentação completa: [backend/README.md](../backend/README.md).

## Como rodar localmente

```bash
# Backend
cd backend
cp .env.example .env   # gere DATA_ENCRYPTION_KEY (comando no proprio .env.example)
# preencha DATABASE_URL no backend/.env (Postgres local ou projeto Supabase)
npm install && npx prisma generate && npx prisma migrate dev
npm run dev             # http://localhost:3000 (ou a PORT definida no .env)

# Site institucional
cd frontend
# abra eqrlog-landing.html com a extensão "Live Server" do VS Code, ou:
npx serve -l 5000 .
```

## Licença / uso

Repositório privado. Conteúdo institucional é material de apresentação para fins de captação — não constitui oferta de investimento.
