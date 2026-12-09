# EqrLog

Site da **EQR.log**, transportadora de cargas com matriz em Ribeirão Preto (SP) e filial em Uberaba (MG) (CNPJ 57.039.604/0001-69, RNTRC 059365000). Domínio: [eqrlog.com.br](https://eqrlog.com.br).

Este repositório reúne o site institucional (frontend) e a API que recebe os formulários de cotação, parceria, dúvidas e carreiras (backend). O sistema próprio de acompanhamento de cargas da empresa está em desenvolvimento e **não faz parte deste repositório**; o site o cita uma única vez, na seção "Como trabalhamos".

## Estrutura do repositório

```
.
├── frontend/                → site institucional (HTML/CSS/JS puro, sem build)
│   ├── eqrlog-landing.html   → página principal
│   ├── cargas.html           → tipos de carga
│   ├── frota.html            → tipos de veículo
│   ├── contato.html          → contato (cotação, parceria, dúvidas)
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

Hoje o repositório reúne **duas partes independentes**: o site institucional (estático, sem login) e o backend (API que recebe os formulários do site).

## Site institucional

HTML/CSS/JS puro, sem build. Identidade "EQR.log" — navy/dourado/creme, tipografia Montserrat + Space Mono. Banner de consentimento de cookies (LGPD) antes de carregar o Google Analytics.

Ao alterar CSS/JS, rode `npm run assets:version` dentro de `frontend/` para atualizar o `?v=` (cache busting) em todas as páginas; `npm run assets:check` confere se está tudo em dia.

Publicação na Vercel com o **diretório raiz do projeto em `frontend/`**; os cabeçalhos de segurança (CSP, HSTS etc.) ficam em `frontend/vercel.json`. Passo a passo em [DEPLOY-VERCEL.md](DEPLOY-VERCEL.md).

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

Repositório privado. Conteúdo institucional da EQR.log.
