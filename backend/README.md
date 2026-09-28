# EqrLog Backend

Backend do EqrLog — autenticação, gestão de despesas, observabilidade e segurança — construído em **Node.js + TypeScript + Express + Prisma + PostgreSQL**, seguindo **Clean Architecture**.

## 1. Arquitetura

```
src/
  domain/            → entidades e regras de negócio puras. Não depende de Express, Prisma ou qualquer framework.
    entities/         User, Expense
    value-objects/    Email, Money (garantem que valores inválidos nunca existem no sistema)
    repositories/     Interfaces (portas) que a infraestrutura implementa
    errors/           Erros de regra de negócio

  application/        → casos de uso. Cada classe = 1 ação de negócio (ex: LoginUseCase, CreateExpenseUseCase).
    interfaces/        Portas para serviços externos (IHasher, ITokenService)
    use-cases/          auth/ e expenses/

  infrastructure/      → implementações concretas das portas do domínio/aplicação.
    database/           Repositórios Prisma
    security/            BcryptHasher, JwtTokenService
    metrics/              Métricas Prometheus

  interfaces/http/      → Express: a única camada que sabe o que é uma requisição HTTP.
    controllers/, routes/, middlewares/, validators/

  shared/                → configuração, logger, erros base, injeção de dependência (container.ts)
```

**Regra de dependência**: `domain` não depende de nada. `application` depende só de `domain`. `infrastructure` e `interfaces` dependem de `application`/`domain`, nunca o contrário. Isso é o que permite testar toda a regra de negócio (veja `LoginUseCase.spec.ts`) sem banco de dados real — só com fakes em memória.

## 2. Rastreabilidade (Request ID)

Toda requisição recebe um **UUID único** (`req.requestId`):
- Reaproveitado do header `x-request-id` se o cliente/gateway já enviou um UUID válido (rastreabilidade ponta-a-ponta através de múltiplos serviços); gerado aqui caso contrário.
- Propagado por **toda a call chain** (controller → use case → repositório) via `AsyncLocalStorage` (`shared/logging/requestContext.ts`) — nenhuma função precisa recebê-lo como parâmetro manualmente.
- Devolvido no header de resposta `X-Request-Id`.
- Presente em **todo log** emitido durante o processamento (`shared/logging/logger.ts` injeta automaticamente) e em **todo corpo de erro** (`{ error: { requestId, ... } }`).

Na prática: um usuário reporta um erro → você pega o `requestId` que apareceu na resposta/no toast do frontend → `grep` nos logs por esse ID → vê a árvore completa da requisição (autenticação, query no banco, regra de negócio que falhou), sem precisar cruzar timestamps.

## 3. Logs estruturados

Via [pino](https://getpino.io/), sempre em JSON em produção (`LOG_FORMAT=json`) — cada linha é um objeto com `level`, `time`, `requestId`, `userId` (quando autenticado), `msg` e campos extras relevantes ao evento.

- **Redação automática**: `password`, `passwordHash`, `token`, `authorization`, `cookie` nunca aparecem em texto puro nos logs, em nenhuma profundidade do objeto (`shared/logging/logger.ts`).
- **Log de auditoria** (`logger.audit(...)`): eventos de segurança/negócio (login, logout, reuso de refresh token, RBAC negado, mudança de status de despesa) — a trilha que um time de segurança ou compliance precisa.
- Em desenvolvimento (`LOG_FORMAT=pretty`), os logs saem coloridos e legíveis via `pino-pretty`.

## 4. Autenticação e segurança

| Mecanismo | Onde |
|---|---|
| Senha com hash bcrypt (12 rounds) | `BcryptHasher` |
| Access token JWT de vida curta (15 min) | `JwtTokenService` |
| Refresh token opaco (256 bits), com **rotação** a cada uso e detecção de reuso (se um token já revogado for reapresentado, todas as sessões do usuário são revogadas — indício de roubo) | `RefreshTokenUseCase` |
| Refresh token em cookie **httpOnly + Secure + SameSite**, com `path` restrito a `/api/v1/auth` (inacessível via JS, não trafega para o resto da API) | `AuthController` |
| Bloqueio de conta após 5 tentativas de login inválidas (15 min) | `User.registerFailedLogin` |
| Mensagem de erro **genérica** em login (não revela se o e-mail existe) + comparação de senha em "tempo constante" mesmo quando o e-mail não existe | `LoginUseCase` |
| RBAC (ADMIN / MANAGER / USER) em rotas sensíveis (aprovar/rejeitar/pagar despesa) | `requireRole` middleware |
| Rate limiting: global + limite mais agressivo em `/auth` | `rateLimiter.middleware.ts` |
| Helmet (cabeçalhos de segurança, HSTS, no-sniff) | `app.ts` |
| CORS por **allowlist** explícita (`CORS_ORIGINS`) | `app.ts` |
| Proteção contra HTTP Parameter Pollution | `hpp` em `app.ts` |
| Validação estrita de **todo** input (body/query/params) com Zod — campos desconhecidos são descartados | `validate.middleware.ts` |
| Política de senha (10+ caracteres, maiúscula, minúscula, número, símbolo) | `auth.schema.ts` |
| Erros nunca vazam stack trace/mensagem interna ao cliente | `errorHandler.middleware.ts` |
| Valores monetários sempre em centavos (inteiros) — sem erro de ponto flutuante | `Money` value object |

## 5. Monitoramento

- `GET /health/live` — liveness (processo de pé).
- `GET /health/ready` — readiness (testa conexão com o Postgres).
- `GET /health/metrics` — exige `Authorization: Bearer <METRICS_TOKEN>` (sem `METRICS_TOKEN` configurado a rota responde 404). Métricas Prometheus (`prom-client`): duração de requisições por rota/status, contadores de falha de autenticação, métricas padrão de processo Node (heap, event loop lag, etc).

## 6. Módulo de despesas

CRUD completo com categorias (combustível, pedágio, manutenção, reembolso de motorista, seguro, salário, administrativo, outros), fluxo de status `PENDING → APPROVED/REJECTED → PAID` (transições inválidas são rejeitadas pela entidade `Expense`), resumo agregado por categoria/status, paginação e filtros. `USER` só vê/edita as próprias despesas enquanto `PENDING`; `ADMIN`/`MANAGER` aprovam, rejeitam e marcam como pagas.

## 7. Como rodar localmente

Pré-requisitos: Node.js 18+, Docker (para o Postgres) — ou um Postgres já rodando.

```bash
cp .env.example .env
# edite .env: gere segredos fortes para JWT_ACCESS_SECRET e JWT_REFRESH_SECRET
#   openssl rand -base64 64
cp ../docker/.env.example ../docker/.env
# gere uma senha do Postgres com `openssl rand -hex 32` e coloque-a em
# ../docker/.env e no DATABASE_URL deste .env (a senha hex nao precisa de URL encoding)

docker compose --env-file ../docker/.env -f ../docker/docker-compose.yml up -d postgres   # sobe só o banco
npm install
npx prisma generate
npx prisma migrate dev --name init

npm run dev                        # http://localhost:3010 (ver PORT no .env)
```

Outros comandos úteis:

```bash
npm run typecheck    # tsc --noEmit
npm run test          # vitest run
npm run build          # compila para dist/
npm start                # roda dist/server.js (produção)
npx prisma studio        # navega o banco visualmente
```

## 8. Endpoints

```
POST   /api/v1/auth/register        cadastro público (sempre cria papel USER)
POST   /api/v1/auth/login           login → { user, accessToken } + cookie httpOnly de refresh
POST   /api/v1/auth/refresh          rotaciona o refresh token → novo accessToken
POST   /api/v1/auth/logout           revoga o refresh token atual
GET    /api/v1/auth/me               dados do usuário autenticado (requer Bearer token)

POST   /api/v1/expenses              cria despesa (autenticado)
GET    /api/v1/expenses              lista despesas (filtros: status, category, requesterId, fromDate, toDate, page, pageSize)
GET    /api/v1/expenses/summary       resumo agregado por categoria/status
PATCH  /api/v1/expenses/:id/status    aprova/rejeita/paga (somente ADMIN/MANAGER)
DELETE /api/v1/expenses/:id           remove despesa PENDING (dono ou ADMIN)

GET    /health/live | /health/ready | /health/metrics
```

Toda resposta de sucesso tem o formato `{ data, requestId }` (listas incluem `meta: { total, page, pageSize }`); todo erro tem o formato `{ error: { code, message, requestId, details? } }`.
