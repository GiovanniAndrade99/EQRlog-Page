# EqrLog

Plataforma de gestão e rastreamento de cargas para transportadoras. Este repositório reúne o material de apresentação do produto (site institucional) e a implementação técnica (backend + painel), usados como base para conversas com **parceiros, investidores e o primeiro cliente-piloto**.

> **Estágio atual:** protótipo funcional, pré-operação. Ainda não há cliente em produção — o objetivo deste material é justamente validar a tese e encontrar o primeiro parceiro fundador.

## Estrutura do repositório

```
.
├── eqrlog-landing.html      → site institucional: página principal
├── contato.html             → site institucional: contato (parceria/investimento, dúvidas)
├── carreiras.html           → site institucional: carreiras
├── assets/                  → CSS/JS compartilhados pelas 3 páginas do site
│
├── eqrlog-backend/          → API (Node.js + TypeScript + Express + Prisma + PostgreSQL)
│                               Clean Architecture, autenticação JWT, gestão de despesas,
│                               observabilidade (logs estruturados + Prometheus) e segurança
│
├── eqrlog-frontend/         → painel interno (HTML/CSS/JS puro) que consome a API do backend:
│                               login, dashboard de despesas, aprovação/rejeição/pagamento
│
└── RESUMO-PROJETO-E-CONVERSA.md → histórico de decisões do projeto
```

As três partes são **independentes entre si** hoje: o site institucional é só material de marketing estático (sem login), o painel é uma aplicação interna autenticada que fala com o backend, e não há link entre o site e o painel.

## Site institucional

HTML/CSS/JS puro, sem build. Estética "cyberpunk" dark com neon ciano/roxo/verde. Ver detalhes de design e interações em [assets/](assets/).

## Backend

Node.js + TypeScript + Express + Prisma + PostgreSQL, seguindo Clean Architecture — request ID único por requisição, logs estruturados, JWT com refresh token rotativo, RBAC, rate limiting, validação Zod em toda rota. Documentação completa: [eqrlog-backend/README.md](eqrlog-backend/README.md).

## Painel (frontend do backend)

HTML/CSS/JS puro consumindo a API acima: login, dashboard de despesas com filtros/paginação, aprovação por papel. Documentação: [eqrlog-frontend/README.md](eqrlog-frontend/README.md).

## Como rodar localmente

```bash
# Backend
cd eqrlog-backend
cp .env.example .env   # edite os segredos JWT
docker compose up -d postgres
npm install && npx prisma generate && npx prisma migrate dev
npm run dev             # http://localhost:3000

# Painel (em outro terminal)
cd eqrlog-frontend
npx serve -l 5500 .     # http://localhost:5500

# Site institucional
# abra eqrlog-landing.html com a extensão "Live Server" do VS Code, ou:
npx serve -l 5000 .
```

## Licença / uso

Repositório privado. Conteúdo institucional é material de apresentação para fins de captação — não constitui oferta de investimento.
