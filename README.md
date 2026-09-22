# EqrLog

Plataforma de gestão e rastreamento de cargas para transportadoras. Este repositório reúne o material de apresentação do produto (site institucional) e a implementação técnica (backend + painel), usados como base para conversas com **parceiros, investidores e o primeiro cliente-piloto**.

> **Estágio atual:** protótipo funcional, pré-operação. Ainda não há cliente em produção — o objetivo deste material é justamente validar a tese e encontrar o primeiro parceiro fundador.

## Estrutura do repositório

```
.
├── eqrlog-landing.html      → site institucional: página principal
├── cargas.html              → site institucional: tipos de carga
├── frota.html               → site institucional: frota
├── carreiras.html           → site institucional: carreiras
├── contato.html             → site institucional: contato (parceria/investimento, dúvidas)
├── glossario.html           → site institucional: glossário
├── privacidade.html         → site institucional: política de privacidade
├── assets/                  → CSS/JS/imagens compartilhados pelas páginas do site
│    ├── css/
│    ├── js/
│    └── img/
│
├── eqrlog-backend/          → API (Node.js + TypeScript + Express + Prisma + PostgreSQL)
│                               Clean Architecture, autenticação JWT, gestão de despesas,
│                               observabilidade (logs estruturados + Prometheus) e segurança
│
└── docs/                    → documentação interna do projeto
     └── RESUMO-PROJETO-E-CONVERSA.md → histórico de decisões do projeto
```

Hoje o repositório reúne **duas partes independentes**: o site institucional (material de marketing estático, sem login) e o backend (API/arquitetura técnica usada como prova de conceito). Não há um painel/frontend autenticado publicado neste material de apresentação.

## Site institucional

HTML/CSS/JS puro, sem build. Estética "cyberpunk" dark com neon ciano/roxo/verde. Ver detalhes de design e interações em [assets/](assets/).

## Backend

Node.js + TypeScript + Express + Prisma + PostgreSQL, seguindo Clean Architecture — request ID único por requisição, logs estruturados, JWT com refresh token rotativo, RBAC, rate limiting, validação Zod em toda rota. Documentação completa: [eqrlog-backend/README.md](eqrlog-backend/README.md).

## Como rodar localmente

```bash
# Backend
cd eqrlog-backend
cp .env.example .env   # edite os segredos JWT
docker compose up -d postgres
npm install && npx prisma generate && npx prisma migrate dev
npm run dev             # http://localhost:3000

# Site institucional
# abra eqrlog-landing.html com a extensão "Live Server" do VS Code, ou:
npx serve -l 5000 .
```

## Licença / uso

Repositório privado. Conteúdo institucional é material de apresentação para fins de captação — não constitui oferta de investimento.
