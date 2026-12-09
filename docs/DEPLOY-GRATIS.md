# Publicar de graça: Cloudflare Pages + Render + Supabase

```
visitante ──▶ Cloudflare Pages (frontend/, HTML estático)
                    │  formulário
                    ▼
              Render (API, Docker, plano free) ──▶ Supabase (Postgres)
```

| Parte | Serviço | Custo | Limitação a conhecer |
|---|---|---|---|
| Site | Cloudflare Pages | grátis | nenhuma relevante |
| API | Render (free web service) | grátis | dorme após ~15 min sem uso; o 1º envio depois disso leva ~30–60 s |
| Banco | Supabase (free) | grátis | projeto pausa após 1 semana sem atividade; 500 MB |

## 1. Banco (Supabase)

1. Painel do Supabase → seu projeto → **Connect** → aba **Session pooler**. Copie a string
   (`postgresql://postgres.<ref>:<senha>@aws-0-<regiao>.pooler.supabase.com:5432/postgres`).
   Use o **pooler**, não a "Direct connection": a conexão direta do Supabase é só IPv6 e o Render
   usa IPv4.
2. Abra `backend/.env.production` (já existe no seu computador, fora do git) e cole em `DATABASE_URL`,
   mantendo `?schema=public&sslmode=require&connection_limit=5&pool_timeout=20` no final. Se a senha
   tiver `@ : / # ?`, codifique (`@` → `%40`).
3. Crie as tabelas, **uma vez**, rodando do seu computador:
   ```bash
   cd backend
   # PowerShell:
   $env:DATABASE_URL = "<a mesma string>" ; npx prisma migrate deploy
   # Git Bash:
   DATABASE_URL="<a mesma string>" npx prisma migrate deploy
   ```
   Se der `P3005: The database schema is not empty`, o banco já tem tabelas: use um projeto novo do
   Supabase para o EqrLog (o mais simples) ou fale comigo para fazer o baseline.
4. A última migration liga o **RLS** em `contact_messages`, para ninguém ler a tabela pela API pública
   do Supabase com a chave `anon`. Não desligue.

## 2. API (Render)

1. Suba o código para o GitHub (`git push`).
2. render.com → **New → Blueprint** → escolha o repositório. Ele lê o `render.yaml` da raiz.
3. Quando pedir as variáveis, cole as de `backend/.env.production`: `DATABASE_URL`,
   `DATA_ENCRYPTION_KEY`, `RECAPTCHA_SECRET_KEY`, `SMTP_PASS`, `CORS_ORIGINS` e
   `RECAPTCHA_ALLOWED_HOSTNAMES` (os dois últimos você só sabe depois da etapa 3 — pode deixar um
   valor provisório e corrigir depois em **Environment**).
4. Aguarde o build. A URL será `https://eqrlog-api.onrender.com` (se o nome estiver livre; senão o
   Render dá outro, e você ajusta `API_PRODUCTION` em `frontend/assets/js/site.js`).
5. Teste: abra `https://<sua-api>.onrender.com/health/ready` → `{"status":"ok","database":"up"}`.
6. **Evitar o "sono"** (opcional): crie um monitor grátis no UptimeRobot (ou cron-job.org) batendo em
   `/health/live` a cada 5 minutos.

## 3. Site (Cloudflare Pages)

1. dash.cloudflare.com → **Workers & Pages → Create → Pages → Connect to Git** → o repositório.
2. Configuração: **Framework: None**, **Build command: (vazio)**, **Build output directory:
   `frontend`**.
3. Anote a URL (`https://<nome>.pages.dev`). Volte no Render → Environment e ajuste:
   - `CORS_ORIGINS` = `https://<nome>.pages.dev`
   - `RECAPTCHA_ALLOWED_HOSTNAMES` = `<nome>.pages.dev`
4. **reCAPTCHA:** console do reCAPTCHA v3 → sua chave → adicione `<nome>.pages.dev` (e seu domínio
   próprio, se houver) em **Domínios**. Sem isso o formulário falha.
5. Domínio próprio (opcional): Pages → Custom domains. Depois inclua o domínio em `CORS_ORIGINS`
   (separados por vírgula) e em `RECAPTCHA_ALLOWED_HOSTNAMES`.

## 4. Conferir

- Envie um formulário em `https://<nome>.pages.dev/contato.html`.
- Veja a mensagem chegar no e-mail e no banco (Supabase → Table Editor → `contact_messages`: os
  campos aparecem cifrados, é o esperado).
- Para ler decifrado: `cd backend` e, com `DATABASE_URL` e `DATA_ENCRYPTION_KEY` de produção no
  ambiente, `npm run contact:list`.

## 5. Cuidados

- **`DATA_ENCRYPTION_KEY`**: guarde uma cópia fora do computador. Sem ela as mensagens não se recuperam.
- **Canonical/sitemap** do site apontam para `https://eqrlog.app`. Se esse não for seu domínio de
  produção, troque nos HTML, `sitemap.xml` e `robots.txt`, e rode `npm run assets:version` em `frontend/`.
- **Mudou o schema?** Rode `prisma migrate deploy` de novo, do seu computador, antes de publicar o código.
- Plano free do Render não guarda disco: tudo que importa está no Supabase, o que é o certo.
