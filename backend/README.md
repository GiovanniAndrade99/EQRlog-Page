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
| Firewall HTTP: rate limit antes de analisar o corpo e allowlist de metodos | `app.ts` e `requestFirewall.middleware.ts` |
| reCAPTCHA v3 em login/cadastro: valida token, action, score e hostname | `recaptcha.middleware.ts` |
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

Toda resposta de sucesso tem o formato `{ data, requestId }` (listas incluem `meta: { total, page, pageSize }`); todo erro tem o formato `{ error: { code, message, requestId, details? } }`. Quando reCAPTCHA estiver habilitado, `/login` e `/register` exigem `captchaToken` no corpo. O cliente deve gerar o token com a action correspondente (`login` ou `register`); o segredo nunca deve sair do backend. Em desenvolvimento, sem segredo configurado, a verificacao e ignorada. Em producao, o backend nao inicia sem `RECAPTCHA_SECRET_KEY` e `RECAPTCHA_ALLOWED_HOSTNAMES`.

## 9. Validacao e deploy

O workflow `.github/workflows/backend-ci.yml` executa `npm ci`, gera o cliente Prisma e roda `npm run check` em pushes e pull requests que alterem o backend. A suite inclui testes HTTP para autenticacao, permissao de aprovacao, request ID e 404, alem dos testes unitarios de dominio e casos de uso.

### Imagem Docker

O `Dockerfile` produz uma imagem final sem dependencias de desenvolvimento e executa como usuario sem privilegios. O alvo `runtime` e a API; o alvo `migrate` executa as migracoes como tarefa de release. Defina as variaveis exigidas pelo `.env.example` no gerenciador de segredos do ambiente. Em producao, configure no minimo `NODE_ENV=production`, `DATABASE_URL`, segredos JWT fortes e diferentes, `COOKIE_SAME_SITE=strict`, `TRUST_PROXY_HOPS` de acordo com a topologia e `CORS_ORIGINS` com as origens reais.

Exemplo de publicacao em host com Docker e PostgreSQL gerenciado:

```bash
# Na raiz do repositorio, construir a imagem da API
docker build -t eqrlog-backend:release ./backend

# Antes de iniciar/atualizar as instancias da API, executar uma vez a migracao
docker build --target migrate -t eqrlog-backend-migrate ./backend
docker run --rm --env-file backend/.env.production eqrlog-backend-migrate

# Subir a API; o proxy TLS deve encaminhar para a porta 3000
docker run -d --name eqrlog-backend --restart unless-stopped --env-file backend/.env.production -p 3000:3000 eqrlog-backend:release
```

Armazene os segredos fora da imagem, configure o health check para `GET /health/ready` e execute o alvo `migrate` como etapa de release antes de trocar o trafego. Defina `RECAPTCHA_SECRET_KEY` e os hostnames publicos em `RECAPTCHA_ALLOWED_HOSTNAMES`. O Caddy do perfil `tls` no Compose fornece TLS e proxy reverso, mas nao e um WAF; esse perfil espera um upstream em `API_UPSTREAM` (por padrao, `api:3000`), e o Compose atual ainda nao define o servico da API. O firewall HTTP da API tambem nao substitui regras de rede/WAF de borda; configure-as no provedor de hospedagem. Use PostgreSQL gerenciado com backup automatico e teste de restauracao. O comando de exemplo pressupoe que `backend/.env.production` foi provisionado diretamente no host; nao o adicione ao repositorio.

## 10. Criptografia de dados pessoais e retencao

Nome e e-mail dos usuarios ficam cifrados no banco (AES-256-GCM, com o valor amarrado a linha e a coluna); o login busca pelo `emailHash`, um indice cego HMAC com chave propria. A cifragem acontece so em `PrismaUserRepository` — o resto do codigo trabalha com texto puro em memoria. Isso protege contra dump do banco, backup vazado e acesso direto ao Postgres; nao protege contra quem controla o servidor da API, que precisa da chave pra funcionar.

Variaveis obrigatorias: `DATA_ENCRYPTION_KEY` e `BLIND_INDEX_KEY` (32 bytes em base64, diferentes entre si — ver `.env.example`). **Perder a `DATA_ENCRYPTION_KEY` e perder o nome e o e-mail de todos os usuarios.** Guarde uma copia num cofre de segredos separado do backup do banco.

### Primeiro deploy em um banco que ja tem usuarios

A migracao e dividida em tres etapas, porque cifrar exige a chave, que nao pode estar em SQL versionado:

```bash
# 0. Backup antes de qualquer coisa
pg_dump -Fc "$DATABASE_URL" > backup-pre-cifragem.dump

# 1. Cria as colunas cifradas; a etapa 3 vai FALHAR de proposito (trava de seguranca)
docker run --rm --env-file backend/.env.production eqrlog-backend-migrate
# 2. Libera a etapa 3 e cifra os usuarios existentes (idempotente)
docker run --rm --env-file backend/.env.production eqrlog-backend-migrate npx prisma migrate resolve --rolled-back 20260930120100_encrypt_user_pii_drop_plaintext
docker run --rm --env-file backend/.env.production eqrlog-backend:release node dist/scripts/encryptUserPii.js
# 3. Remove as colunas em texto puro (so passa se todo usuario ja estiver cifrado)
docker run --rm --env-file backend/.env.production eqrlog-backend-migrate
```

Em banco novo, sem usuarios, as tres etapas passam direto no `migrate` normal.

### Retencao de sessoes (LGPD)

Cada sessao guarda IP e navegador. A API apaga as sessoes expiradas ha mais de `SESSION_RETENTION_DAYS` dias (padrao 7) ao subir e a cada 6 horas. Sessoes revogadas que ainda nao expiraram sao mantidas de proposito: sao elas que detectam o reuso de um refresh token roubado.
