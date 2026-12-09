# EqrLog Backend

API que recebe os formulários do site (contato, parceria, cotação e carreiras), com observabilidade e segurança — construída em **Node.js + TypeScript + Express + Prisma + PostgreSQL**, seguindo **Clean Architecture**.

## 1. Arquitetura

```
src/
  domain/            → regras de negócio puras. Não depende de Express, Prisma ou qualquer framework.
    repositories/     Interfaces (portas) que a infraestrutura implementa

  application/        → casos de uso. Cada classe = 1 ação de negócio (ex: SubmitContactMessageUseCase).
    interfaces/        Portas para serviços externos (IContactNotifier)
    use-cases/          contact/

  infrastructure/      → implementações concretas das portas.
    database/           Repositório Prisma
    notifications/       Aviso por e-mail (SMTP)
    security/             FieldEncryption (AES-256-GCM)
    metrics/               Métricas Prometheus

  interfaces/http/      → Express: a única camada que sabe o que é uma requisição HTTP.
    controllers/, routes/, middlewares/, validators/

  shared/                → configuração, logger, erros base, injeção de dependência (container.ts)
```

**Regra de dependência**: `domain` não depende de nada. `application` depende só de `domain`. `infrastructure` e `interfaces` dependem de `application`/`domain`, nunca o contrário. Isso permite testar a regra de negócio (veja `SubmitContactMessageUseCase.spec.ts`) sem banco de dados real, só com fakes em memória.

## 2. Rastreabilidade (Request ID)

Toda requisição recebe um **UUID único** (`req.requestId`):
- Reaproveitado do header `x-request-id` se o cliente/gateway já enviou um UUID válido; gerado aqui caso contrário.
- Propagado por **toda a call chain** via `AsyncLocalStorage` (`shared/logging/requestContext.ts`).
- Devolvido no header de resposta `X-Request-Id`.
- Presente em **todo log** emitido durante o processamento e em **todo corpo de erro** (`{ error: { requestId, ... } }`).

## 3. Logs estruturados

Via [pino](https://getpino.io/), em JSON em produção (`LOG_FORMAT=json`).

- **Redação automática**: `password`, `token`, `authorization`, `cookie` nunca aparecem em texto puro nos logs (`shared/logging/logger.ts`).
- **Log de auditoria** (`logger.audit(...)`): eventos de segurança (rate limit excedido, reCAPTCHA recusado, métricas sem token).
- Em desenvolvimento (`LOG_FORMAT=pretty`), os logs saem legíveis via `pino-pretty`.

## 4. Segurança

| Mecanismo | Onde |
|---|---|
| Rate limiting: global + limite próprio do formulário de contato | `rateLimiter.middleware.ts` |
| Firewall HTTP: rate limit antes de analisar o corpo e allowlist de métodos | `app.ts` e `requestFirewall.middleware.ts` |
| reCAPTCHA v3 no formulário: valida token, action, score e hostname | `recaptcha.middleware.ts` |
| Dados do formulário (nome, e-mail, mensagem) cifrados no banco | `FieldEncryption` |
| Helmet (cabeçalhos de segurança, HSTS, no-sniff) | `app.ts` |
| CORS por **allowlist** explícita (`CORS_ORIGINS`) | `app.ts` |
| Proteção contra HTTP Parameter Pollution | `hpp` em `app.ts` |
| Validação estrita de **todo** input com Zod — campos desconhecidos são descartados | `validate.middleware.ts` |
| Consentimento LGPD obrigatório para gravar qualquer mensagem | `contact.schema.ts` |
| Erros nunca vazam stack trace/mensagem interna ao cliente | `errorHandler.middleware.ts` |

## 5. Monitoramento

- `GET /health/live` — liveness (processo de pé).
- `GET /health/ready` — readiness (testa conexão com o Postgres).
- `GET /health/metrics` — exige `Authorization: Bearer <METRICS_TOKEN>` (sem `METRICS_TOKEN` configurado a rota responde 404). Métricas Prometheus (`prom-client`): duração de requisições por rota/status e métricas padrão do processo Node.

## 6. Como rodar localmente

Pré-requisitos: Node.js 18+, Docker (para o Postgres) — ou um Postgres já rodando.

```bash
cp .env.example .env
# gere a DATA_ENCRYPTION_KEY (comando no próprio .env.example)
cp ../docker/.env.example ../docker/.env
# gere uma senha do Postgres com `openssl rand -hex 32` e coloque-a em
# ../docker/.env e no DATABASE_URL deste .env (a senha hex não precisa de URL encoding)

docker compose --env-file ../docker/.env -f ../docker/docker-compose.yml up -d postgres   # sobe só o banco
npm install
npx prisma generate
npx prisma migrate dev

npm run dev                        # http://localhost:3010 (ver PORT no .env)
```

Outros comandos úteis:

```bash
npm run typecheck        # tsc --noEmit
npm run test             # vitest run
npm run build            # compila para dist/
npm start                # roda dist/server.js (produção)
npm run contact:list     # lê as mensagens recebidas (decifra no terminal)
npm run contact:test-email   # testa o envio de e-mail via SMTP
npx prisma studio        # navega o banco visualmente
```

## 7. Endpoints

```
POST   /api/v1/contact        recebe uma mensagem (kind: PARTNERSHIP | QUESTION | CAREER | QUOTE)
GET    /health/live | /health/ready | /health/metrics
```

Todo erro tem o formato `{ error: { code, message, requestId, details? } }`. O corpo do `POST /api/v1/contact` exige `consent: true` e, com reCAPTCHA habilitado, `captchaToken` gerado com a action `contact`. O segredo do reCAPTCHA nunca deve sair do backend. Em desenvolvimento, sem segredo configurado, a verificação é ignorada. Em produção, o backend não inicia sem `RECAPTCHA_SECRET_KEY` e `RECAPTCHA_ALLOWED_HOSTNAMES`.

## 8. Validação e deploy

O workflow `.github/workflows/backend-ci.yml` executa `npm ci`, gera o cliente Prisma e roda `npm run check` em pushes e pull requests que alterem o backend.

### Imagem Docker

O `Dockerfile` produz uma imagem final sem dependências de desenvolvimento e executa como usuário sem privilégios. O alvo `runtime` é a API; o alvo `migrate` executa as migrações como tarefa de release. Em produção, configure no mínimo `NODE_ENV=production`, `DATABASE_URL` (com `sslmode`), `DATA_ENCRYPTION_KEY`, `TRUST_PROXY_HOPS` de acordo com a topologia e `CORS_ORIGINS` com as origens reais.

Para publicar com HTTPS na própria máquina/VPS, use a pilha pronta em [`../docker/README.md`](../docker/README.md) (Caddy + API + Postgres com TLS).

Publicação manual da API em host com Docker e PostgreSQL gerenciado:

```bash
# Na raiz do repositório
docker build -t eqrlog-backend:release ./backend

# Antes de iniciar/atualizar a API, executar a migração
docker build --target migrate -t eqrlog-backend-migrate ./backend
docker run --rm --env-file backend/.env.production eqrlog-backend-migrate

# Subir a API; o proxy TLS deve encaminhar para a porta 3000
docker run -d --name eqrlog-backend --restart unless-stopped --env-file backend/.env.production -p 3000:3000 eqrlog-backend:release
```

Armazene os segredos fora da imagem, configure o health check para `GET /health/ready` e execute o alvo `migrate` como etapa de release antes de trocar o tráfego. O firewall HTTP da API não substitui regras de rede/WAF de borda. Use PostgreSQL com backup automático e teste de restauração. Não adicione `backend/.env.production` ao repositório.

## 9. Criptografia dos dados do formulário

Nome, e-mail, mensagem e campos extras de cada contato ficam cifrados no banco (AES-256-GCM, com o valor amarrado à linha e à coluna). A cifragem acontece só em `PrismaContactMessageRepository` — o resto do código trabalha com texto puro em memória. Isso protege contra dump do banco, backup vazado e acesso direto ao Postgres; não protege contra quem controla o servidor da API, que precisa da chave para funcionar.

Variável obrigatória: `DATA_ENCRYPTION_KEY` (32 bytes em base64 — ver `.env.example`). **Perder a chave é perder todas as mensagens já recebidas.** Guarde uma cópia num cofre de segredos separado do backup do banco.

## 10. Histórico: auth e despesas removidos

O backend já teve login/cadastro (JWT) e um módulo de despesas, removidos por não serem usados pelo site. A migration `20261208120000_drop_auth_and_expenses` apaga as tabelas `users`, `refresh_tokens` e `expenses`. O código antigo continua no histórico do git.
