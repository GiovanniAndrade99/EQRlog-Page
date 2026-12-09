# Publicar na Vercel (site + API) com banco no Supabase

```
visitante ──▶ Vercel, projeto "eqrlog-site"  (frontend/, HTML estático)
                    │  formulário (fetch + reCAPTCHA)
                    ▼
              Vercel, projeto "eqrlog-api"   (backend/, função serverless Express)
                    │
                    ▼
              Supabase (Postgres), projeto xjqgxmzarztiaktngylr
```

São **dois projetos na Vercel**, cada um apontando para uma pasta do mesmo repositório.

> **Licença:** o plano Hobby (grátis) da Vercel é só para uso pessoal/não comercial. O EqrLog é de
> uma empresa; para uso comercial a Vercel pede o plano Pro. Se isso for um problema, o frontend
> roda igual no Cloudflare Pages (grátis, permite uso comercial) e só a API fica na Vercel.

## 1. Banco (Supabase): criar as tabelas, uma vez

A URL `https://xjqgxmzarztiaktngylr.supabase.co` é da API REST do Supabase, **não** do Postgres.
Precisamos da string de conexão do Postgres:

1. Supabase → projeto → botão **Connect** → copie duas strings (usuário `postgres.xjqgxmzarztiaktngylr`):
   - **Transaction pooler** (porta 6543) → vai na Vercel (`DATABASE_URL`).
   - **Session pooler** (porta 5432) → só para criar tabelas (`MIGRATE_DATABASE_URL`).
   Use os poolers, não a "Direct connection": a direta é só IPv6 e a Vercel usa IPv4.
2. Cole as duas, com a senha do banco, em `backend/.env.production` (arquivo local, fora do git).
   Esqueceu a senha? Supabase → Project Settings → Database → **Reset database password**.
3. Crie as tabelas (PowerShell, na pasta `backend`):
   ```powershell
   $env:DATABASE_URL = "<valor de MIGRATE_DATABASE_URL>"; npx prisma migrate deploy
   ```
   Deve aplicar 9 migrations. Se der `P3005 (schema not empty)`, o banco já tinha tabelas: use um
   projeto novo do Supabase para o EqrLog.
4. A última migration liga o **RLS** em `contact_messages` (ninguém lê a tabela pela API pública do
   Supabase com a chave `anon`). Não desligue.

## 2. API (projeto "eqrlog-api")

1. `git push` do repositório para o GitHub.
2. vercel.com → **Add New → Project** → importe o repositório.
3. **Project Name:** `eqrlog-api` (a URL fica `https://eqrlog-api.vercel.app`; se o nome estiver
   ocupado, a Vercel sugere outro, e você ajusta `API_PRODUCTION` em `frontend/assets/js/site.js`).
4. **Root Directory:** `backend`. O resto (build, install, rewrites) já vem do `backend/vercel.json`.
5. **Environment Variables:** cole as de `backend/.env.production`, **exceto** `MIGRATE_DATABASE_URL`.
6. Deploy. Teste `https://eqrlog-api.vercel.app/health/ready` → `{"status":"ok","database":"up"}`.

## 3. Site (projeto "eqrlog-site")

1. **Add New → Project** → o mesmo repositório.
2. **Project Name:** o que quiser (a URL será `https://<nome>.vercel.app`).
3. **Root Directory:** `frontend`. **Framework Preset:** Other. Build Command e Output Directory: vazios.
4. Deploy. Anote a URL.
5. Volte no projeto da API → Settings → Environment Variables e corrija, **usando a URL do site**:
   - `CORS_ORIGINS` = `https://<nome>.vercel.app`
   - `RECAPTCHA_ALLOWED_HOSTNAMES` = `<nome>.vercel.app`
   Depois **Redeploy** (variável nova só vale em deploy novo).
6. **reCAPTCHA:** console do reCAPTCHA v3 → sua chave → **Domínios** → adicione `<nome>.vercel.app`
   (e seu domínio próprio, se houver). Sem isso o formulário falha.
7. Domínio próprio (opcional): Settings → Domains no projeto do site; depois inclua-o em
   `CORS_ORIGINS` (separado por vírgula) e `RECAPTCHA_ALLOWED_HOSTNAMES`.

## 4. Conferir

- Envie um formulário em `https://<nome>.vercel.app/contato.html`.
- Veja chegar o e-mail e a linha em Supabase → Table Editor → `contact_messages` (campos cifrados,
  é o esperado).
- Ler decifrado: em `backend`, com `DATABASE_URL` (use a Session pooler) e `DATA_ENCRYPTION_KEY` de
  produção no ambiente, `npm run contact:list`.
- Logs: projeto da API → **Logs** na Vercel.

## 5. Cuidados

- **`DATA_ENCRYPTION_KEY`:** a cópia guardada precisa ser a mesma do `.env.production`/Vercel.
  Sem ela as mensagens não se recuperam.
- **Rate limit em serverless:** o limite por IP fica na memória de cada instância; como a Vercel
  cria e descarta instâncias, ele é mais fraco que num servidor fixo. O reCAPTCHA v3 e a validação
  continuam protegendo o formulário. Para limite global rígido, a Vercel tem Firewall/WAF no painel.
- **Transaction pooler:** o `connection_limit=1&pgbouncer=true` na `DATABASE_URL` é obrigatório; sem
  ele cada instância abre conexões demais e o Supabase recusa.
- **Canonical/sitemap** apontam para `https://eqrlog.app`. Se esse não for o domínio de produção,
  troque nos HTML, `sitemap.xml` e `robots.txt` e rode `npm run assets:version` em `frontend/`.
- **Mudou o schema?** Rode `prisma migrate deploy` (Session pooler) do seu computador antes do deploy.
- O Supabase grátis pausa o projeto após ~1 semana sem atividade.
