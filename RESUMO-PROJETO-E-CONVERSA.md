# EqrLog — Resumo do projeto e da conversa

> Este documento resume tudo que foi decidido e construído nesta conversa. Sirva-se dele para retomar o contexto em um chat novo (basta anexar este arquivo) ou como referência rápida do projeto.

## 1. O projeto

**EqrLog** é o novo nome do **CargoTrack**, uma plataforma de gestão e rastreamento de cargas para transportadoras. A marca CargoTrack foi completamente removida do material voltado ao público — landing page, nome do produto etc. — e substituída por EqrLog.

Objetivo atual: usar o material (landing page + arquitetura de backend) como apresentação/rascunho para atrair **parceiros e investidores**, e evoluir o produto para validação em campo com um cliente-piloto.

## 2. Site institucional (3 páginas + assets compartilhados)

> **Nota (2026-08-19):** o que era uma única página virou um site de 3 páginas. CSS e JS foram extraídos para `assets/css/site.css` e `assets/js/site.js` — compartilhados pelas 3, em vez de duplicados. Estética "cyberpunk" dark com neon ciano/roxo/verde, tipografia Space Grotesk/Space Mono, mantida em todas.

- **`eqrlog-landing.html`** — a página principal, só institucional (sem formulários): hero → barra de confiança → problema → solução (3 pilares) → galeria de fotos → como funciona (7 passos) → perfis de acesso (ADMIN/DRIVER/RECEIVER) → **números** (ticker/marquee animado com métricas honestas de execução, não de uso) → oportunidade de mercado → estágio atual → **empresa** (bloco "quem constrói", com terminal com efeito de digitação) → **valores** (lista editorial numerada) → **parceiros** (chamada honesta "buscando parceiro fundador", sem logos inventados) → CTA final → rodapé.
- **`contato.html`** — página dedicada com abas "Parceria & investimento" / "Tirar dúvidas". Cada aba é um formulário que monta assunto/corpo automaticamente e abre via `mailto:` (sem backend).
- **`carreiras.html`** — página dedicada de carreiras: por que entrar agora, áreas de interesse (Tecnologia, Comercial/Operações) e formulário de candidatura espontânea (mesmo padrão `mailto:`).

**Decisão importante sobre honestidade do conteúdo:** as seções "Números" e "Parceiros" foram escritas para nunca inventar métricas de uso ou parceiros/clientes que não existem — o produto está em fase de protótipo, sem cliente-piloto ainda (confirmado com o usuário em 2026-08-19). "Números" mostra fatos de execução técnica (perfis, passos do fluxo, Clean Architecture) e dado de mercado já citado alhures; "Parceiros" é uma chamada aberta ("essa vaga é sua"), não uma lista fake.

**Animações/interações implementadas:**
- Headline do hero "decodificando" (text-scramble) ao carregar, em cascata.
- Rota de GPS animada no fundo do hero (SVG), scanline, grid com drift contínuo.
- Scroll reveal (fade + slide) via `IntersectionObserver` em todas as seções, incluindo animações que só "acordam" quando a seção entra em tela (beam giratório no CTA, digitação do terminal).
- Contadores numéricos animados.
- **Scrollspy**: o item da nav correspondente à seção visível acende em ciano durante o scroll.
- **Cursor-glow**: brilho radial que segue o mouse pela página inteira (desabilitado em touch/`prefers-reduced-motion`).
- **Parallax** sutil no fundo do hero conforme rola.
- **Botões magnéticos**: deslocam levemente em direção ao cursor no hover.
- **Ticker/marquee** horizontal infinito na seção "Números".
- Tudo respeita `prefers-reduced-motion` (acessibilidade).

**Imagens usadas** (fotos reais, licença livre Unsplash, sem necessidade de atribuição):
- Hero (fundo, com overlay escuro): `photo-1635681463939-dc861a9a42c9` — caminhão em rodovia à noite.
- Galeria: `photo-1627408840712-d008e21dfdd5` (caminhão à noite), `photo-1602607771743-9f829d8419e9` (caminhão na neblina), `photo-1703194531119-e8b98a555cb6` (vista aérea de pátio logístico).
- CTA final (fundo): `photo-1641977374824-b5456d0d4c5b` — rodovia à noite em longa exposição.

**Rodapé:** redesenhado em formato profissional — colunas de Produto / Empresa / Contato, ícones de contato, linha de créditos com aviso legal ("documento de apresentação, não constitui oferta de investimento") e gradiente neon no topo.

**Dado de mercado citado:** transporte rodoviário de cargas no Brasil, US$ 45,1B (2025) → US$ 47,1B (2026), crescimento de +7% em 2025 (CNT), CAGR de 4,58% a.a. até 2031 (US$ 58,9B). Fonte: [Mordor Intelligence — Brazil Road Freight Transport Market](https://www.mordorintelligence.com/industry-reports/brazil-road-freight-transport-market).

## 3. Backend (`eqrlog-backend/`)

> **Nota (2026-08-18):** este backend foi **recriado do zero** dentro da pasta `EQRLOG SITE`. Havia uma versão anterior em `Área de Trabalho/projeto transportadora/eqrlog-backend`, mas essa pasta pertence a um projeto diferente que tinha se misturado por engano — foi deixada de lado. A versão atual é a única fonte de verdade.

Backend em **Node.js + TypeScript + Express + Prisma + PostgreSQL**, seguindo **Clean Architecture**.

**Camadas:**
```
src/
  domain/          → entidades e regras de negócio puras, sem dependência de framework
  application/     → casos de uso (1 classe = 1 ação de negócio)
  infrastructure/  → implementações concretas (Prisma, bcrypt, JWT, métricas)
  interfaces/http/ → Express: controllers, rotas, middlewares, validators
  shared/          → config de ambiente, logger, erros, injeção de dependência (container.ts)
```

**Rastreabilidade:** todo endpoint recebe um `requestId` único (gerado ou reaproveitado do header `x-request-id`), propagado via `AsyncLocalStorage` por toda a chamada, devolvido no header de resposta (`X-Request-Id`) e em todo corpo de erro.

**Logs estruturados:** pino em JSON, com redação automática de dados sensíveis (`password`, `token`, `authorization`, `cookie`) e `requestId`/`userId` injetados em cada linha, mais um canal de auditoria (`logger.audit`) para eventos de segurança (login, logout, reuso de refresh token, RBAC negado).

**Autenticação:** JWT (access token de 15min + refresh token opaco de 256 bits com rotação e detecção de reuso — hash SHA-256 em banco, nunca o valor bruto), bcrypt (12 rounds), RBAC por papel (ADMIN/MANAGER/USER), bloqueio de conta após 5 tentativas de login inválidas, mensagem genérica anti-enumeração de e-mail, refresh token em cookie httpOnly/Secure/SameSite restrito à rota `/api/v1/auth`.

**Módulo de despesas:** CRUD completo com categorias (combustível, pedágio, manutenção, reembolso de motorista, seguro, salário, administrativo, outros), fluxo de status `PENDING → APPROVED/REJECTED → PAID` com transições validadas na entidade, resumo agregado por categoria/status, paginação e filtros, valores sempre em centavos.

**Segurança:** helmet, CORS por allowlist, hpp (HTTP Parameter Pollution), rate limiting (global + mais agressivo em `/auth`), validação Zod em toda rota (body/query/params), política de senha forte, erros nunca vazam stack trace ao cliente.

**Monitoramento:** `/health/live`, `/health/ready` (testa o Postgres), `/health/metrics` (Prometheus: duração por rota/status, falhas de auth, métricas de processo Node).

**Testes:** `vitest` com exemplos em `Money.spec.ts` (value object) e `LoginUseCase.spec.ts` (regra de bloqueio de conta e anti-enumeração, usando repositórios fake em memória — sem banco real).

**Status de validação:** o ambiente onde este backend foi escrito **não tem Node.js/npm instalados**, então não foi possível rodar `npm install`, `tsc --noEmit` nem os testes aqui — o código foi revisado manualmente com cuidado, mas rode `npm install && npm run typecheck && npm run test` na sua máquina antes de considerar pronto para produção. Detalhes completos em `eqrlog-backend/README.md`.

## 4. Frontend do painel (`eqrlog-frontend/`)

App estático em **HTML/CSS/JS puro (sem build/bundler)**, separado da landing page de marketing, que consome a API do `eqrlog-backend`: tela de login/cadastro, dashboard com resumo de despesas, criação, listagem com filtros/paginação, e aprovação/rejeição/pagamento (para ADMIN/MANAGER). Reaproveita a identidade visual "cyberpunk" (cores neon, Space Grotesk/Space Mono) da landing page. Access token só em memória (nunca em localStorage), refresh token em cookie httpOnly. Detalhes em `eqrlog-frontend/README.md`.

## 5. Onde tudo está salvo

Pasta **`EQRLOG SITE`**, na Área de Trabalho, contendo:
- `eqrlog-backend/` — o backend (Clean Architecture, auth, despesas, observabilidade, segurança).
- `eqrlog-frontend/` — o painel/app estático que consome o backend (login + gestão de despesas).
- `eqrlog-landing.html`, `contato.html`, `carreiras.html` — o site institucional (marketing), independente do painel acima.
- `assets/css/site.css`, `assets/js/site.js` — CSS/JS compartilhados pelas 3 páginas do site institucional.
- Este arquivo (`RESUMO-PROJETO-E-CONVERSA.md`).

## 6. Próximos passos sugeridos (ainda não feitos)

- Rodar `npm install && npm run typecheck && npm run test` no `eqrlog-backend` numa máquina com Node.js/internet normais, e me avisar se algo não compilar.
- `docker compose up -d postgres && npx prisma generate && npx prisma migrate dev` para validar o backend de ponta a ponta com banco real.
- Servir `eqrlog-frontend/` com Live Server (ou `npx serve`) e testar o fluxo completo (cadastro → login → criar despesa → aprovar).
- Portar módulos do CargoTrack antigo (viagens, frota, motoristas, checklist, ocorrências, confirmação de entrega) para a mesma estrutura de Clean Architecture, se ainda fizer sentido para o produto.
- Definir hospedagem/domínio pra publicar a landing page e o painel de verdade.

## 6. Como continuar esta conversa em outro lugar

Sessões do Cowork ficam vinculadas à sua conta e sincronizam entre desktop, web e mobile automaticamente — não é preciso exportar nada pra continuar de outro dispositivo. Pra acessar pelo Chrome: entre em claude.ai, aba "Home", selecione "Cowork" na caixa de mensagem, e esta sessão deve aparecer pra retomar. Importante: acesso aos arquivos locais (como a pasta `EQRLOG site`) só funciona enquanto o app desktop estiver aberto no seu computador, mesmo acessando pelo navegador.

Se preferir começar um **chat novo do zero** com todo o contexto, basta anexar este arquivo (`RESUMO-PROJETO-E-CONVERSA.md`) na primeira mensagem.
