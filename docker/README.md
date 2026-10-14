# HTTPS / TLS

Este diretório tem tudo para servir o EqrLog por **HTTPS de ponta a ponta**:

```
navegador ──TLS 1.2/1.3──▶ Caddy ──HTTP (rede interna)──▶ API ──TLS (CA própria)──▶ Postgres
                            │
                            └── também serve o site estático (frontend/)
```

| Arquivo | Para quê |
|---|---|
| `docker-compose.yml` | Só o Postgres local. **É o dia a dia de desenvolvimento e não muda.** |
| `docker-compose.tls.yml` | Soma ao anterior: Caddy (HTTPS), API em modo produção e Postgres com TLS. |
| `Caddyfile` | A configuração do Caddy: certificado, redirect, cabeçalhos, proxy da API. |
| `pg_hba.tls.conf` | Faz o Postgres **recusar** qualquer conexão de rede sem TLS. |

> O certificado público (Let's Encrypt) só pode ser emitido para um **domínio real
> apontando para um servidor público**. Sem isso, a pilha funciona localmente com uma
> autoridade interna (seção 1), e em produção basta trocar duas variáveis (seção 2).

---

## 1. Testar localmente (sem domínio)

Pré-requisitos: Docker, `docker/.env` com `POSTGRES_PASSWORD` e um `.env.production` do
backend (seção 3). As portas 80 e 443 do computador precisam estar livres.

```bash
cd docker
docker compose -f docker-compose.yml -f docker-compose.tls.yml up -d --build
```

Sobe nesta ordem: certificados do Postgres → Postgres → migrações → API → Caddy. O site fica
em **https://eqrlog.localhost** (navegadores resolvem `*.localhost` para a sua máquina).

Esse certificado vem de uma autoridade **local** do Caddy, que o seu navegador não conhece,
então ele vai avisar que o site "não é seguro". Isso é esperado. Opções:

* **Confiar na CA local** (só na sua máquina): copie o certificado raiz e importe no sistema.
  ```bash
  docker cp eqrlog-caddy:/data/caddy/pki/authorities/local/root.crt ./caddy-root.crt
  ```
  No Windows: duplo clique → *Instalar certificado* → *Autoridades de Certificação Raiz Confiáveis*.
  Instalar uma CA raiz é uma decisão sua, e **só vale para testes locais**: remova depois.
* **Antivírus com "verificar conexões criptografadas"** (Kaspersky, ESET, Avast…) intercepta
  o HTTPS no navegador e mostra a página dele no lugar do site, porque também não conhece a CA
  local. Em produção, com certificado do Let's Encrypt, isso não acontece.

Voltar ao desenvolvimento normal (sem TLS, Postgres como antes):

```bash
docker compose -f docker-compose.yml -f docker-compose.tls.yml down      # NÃO use -v: apagaria o banco
docker compose up -d postgres
```

> Enquanto a pilha TLS estiver de pé, o Postgres **recusa conexões sem TLS** (de propósito). O
> `npm run dev` rodando no seu computador não conecta nele; use o passo acima para voltar.

## 2. Colocar no ar com certificado de verdade

Você precisa de: um servidor com IP público e Docker, um domínio (o HTML já usa
`https://eqrlog.app` em `canonical`/`og:url`; confirme que ele é **seu**) e as portas **80 e 443**
liberadas no firewall do servidor/provedor (a 80 é necessária para o Let's Encrypt validar o domínio).

1. **DNS:** crie um registro `A` (e `AAAA`, se tiver IPv6) do domínio apontando para o IP do servidor.
   Confira com `nslookup seu-dominio`.
2. **`docker/.env`:**
   ```
   POSTGRES_PASSWORD=<openssl rand -hex 32>
   SITE_ADDRESS=eqrlog.app
   TLS_MODE=voce@empresa.com                 # seu e-mail: vira a conta no Let's Encrypt
   ACME_CA=https://acme-staging-v02.api.letsencrypt.org/directory   # 1º teste: STAGING
   HSTS_MAX_AGE=0                            # liga só depois (seção 4)
   ```
3. **`backend/.env.production`:** os segredos (seção 3).
4. Suba: `docker compose -f docker-compose.yml -f docker-compose.tls.yml up -d --build` e
   acompanhe: `docker logs -f eqrlog-caddy` (procure `certificate obtained successfully`).
5. O staging emite um certificado **não confiável** pelos navegadores, mas valida que DNS, portas
   e e-mail estão certos sem gastar o limite do Let's Encrypt. Deu certo? Apague a linha `ACME_CA`
   do `.env`, rode `docker compose ... up -d` de novo e o Caddy pede o certificado de produção.
6. **Renovação é automática** (o Caddy renova ~30 dias antes de vencer). Não precisa de cron nem
   de certbot. Mantenha a porta 80 aberta (redireciona os visitantes e é uma das formas de validação) e **não apague o volume `caddy_data`** (guarda o
   certificado e a conta); inclua-o no seu backup.

Se hospedar em plataformas gerenciadas (Vercel, Netlify, GitHub Pages para o site; Render,
Railway, Fly para a API), **elas já fazem o TLS sozinhas** e você não usa o Caddy. O que continua
valendo no backend: `TRUST_PROXY_HOPS` conforme o proxy deles, `COOKIE_SAME_SITE=strict`,
`CORS_ORIGINS` só com origens `https://` e `sslmode=require` na `DATABASE_URL`.

## 3. O `backend/.env.production`

Nunca vai para o git (o `.gitignore` já cobre `.env.*`). Aqui ficam só os **segredos**:
`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `DATA_ENCRYPTION_KEY`, `BLIND_INDEX_KEY` e o que mais
o backend exigir em produção (veja `backend/.env.example`). **Gere valores novos**, nunca reuse os
de desenvolvimento.

O que depende da topologia o `docker-compose.tls.yml` fixa por conta própria (e vence o arquivo):
`NODE_ENV`, `DATABASE_URL` (com TLS estrito), `TRUST_PROXY_HOPS=1`, `COOKIE_SAME_SITE=strict` e
`CORS_ORIGINS=https://<SITE_ADDRESS>`. Assim uma linha esquecida no arquivo não desliga o TLS.

## 4. HSTS: ligar com cuidado

O HSTS faz o navegador **se recusar a abrir o site em HTTP** durante o prazo informado. Ótimo para
segurança, mas não tem "desfazer" para quem já visitou. Por isso começa desligado (`HSTS_MAX_AGE=0`).
Depois que tudo estiver estável por HTTPS, suba aos poucos, reiniciando o Caddy a cada passo:

| Etapa | `HSTS_MAX_AGE` | Prazo |
|---|---|---|
| 1 | `300` | 5 minutos (um erro se corrige rápido) |
| 2 | `86400` | 1 dia |
| 3 | `31536000` | 1 ano (valor final) |

O cabeçalho inclui `includeSubDomains`: só use `31536000` se **todos** os subdomínios do seu
domínio também servirem HTTPS. A diretiva `preload` não é enviada de propósito: entrar na lista
de preload dos navegadores é praticamente irreversível.

## 5. Postgres com TLS

* A CA e o certificado do banco são gerados uma vez (`pg-cert-init`) e ficam no volume `pg_certs`.
  A chave da CA é **apagada** logo depois de assinar.
* A API conecta com `sslmode=require&sslcert=/pg-certs/ca.crt&sslaccept=strict`: além de cifrar,
  ela **valida** que o servidor é o banco certo (uma CA diferente é recusada).
* O `pg_hba.tls.conf` rejeita conexão sem TLS (`hostnossl … reject`).
* O certificado vale **10 anos**. Para trocar antes, apague só os volumes de certificado e suba de
  novo (isso **não** apaga os dados do banco):
  ```bash
  docker compose -f docker-compose.yml -f docker-compose.tls.yml down
  docker volume rm eqrlog-backend_pg_certs
  docker compose -f docker-compose.yml -f docker-compose.tls.yml up -d
  ```

## 6. Cache, backup e monitoramento

### Cache do site
O `Caddyfile` define quanto tempo o navegador guarda cada arquivo:

| Arquivo | Cache | Por quê |
|---|---|---|
| HTML | `no-cache` (revalida sempre, resposta 304 barata) | deploy aparece na hora |
| CSS/JS com `?v=<hash>` | 1 ano, `immutable` | a URL muda quando o arquivo muda |
| Imagens e fontes | 30 dias | trocar uma imagem = trocar o nome do arquivo |
| API (`/api`, `/health`) | `no-store` | dados pessoais e tokens |

**Ao alterar qualquer CSS/JS do site, rode antes de commitar:**
```bash
cd frontend && npm run assets:version
```
Ele recalcula o `?v=` em todos os HTML. O CI (`frontend-ci.yml`) falha se você esquecer.

### Backup automático do banco
O serviço `backup` sobe junto com a pilha e, a cada `BACKUP_INTERVAL_HOURS` (padrão 24h):
1. faz `pg_dump` pela rede interna, com TLS verificado;
2. confere se o arquivo abre (`pg_restore --list`) e grava o `sha256` ao lado;
3. guarda em `backups/daily/` (14 dias) e, no dia 1 de cada mês, em `backups/monthly/` (12 meses);
4. **opcional, mas recomendado:** copia para fora do servidor (`BACKUP_OFFSITE`, via rclone,
   credenciais em `docker/backup.env`, modelo em `backup.env.example`). Backup que só existe no
   servidor some junto com ele;
5. **opcional:** avisa o monitor (`BACKUP_HEARTBEAT_URL`). Se um backup falhar ou parar de rodar,
   chega alerta.

Acompanhar: `docker logs eqrlog-backup`. Os backups contêm dados pessoais (nome e e-mail ficam
cifrados, mas o resto não): guarde-os com o mesmo cuidado do banco e **guarde também a
`DATA_ENCRYPTION_KEY`** em lugar seguro e separado. Sem ela, os dados cifrados do backup não voltam.

**Restaurar** (num banco vazio; teste isso de vez em quando):
```bash
docker cp backups/daily/eqrlog-AAAAMMDD-HHMMSS.dump eqrlog-postgres:/tmp/restore.dump
docker exec eqrlog-postgres pg_restore -U eqrlog -d eqrlog --clean --if-exists --no-owner /tmp/restore.dump
docker exec eqrlog-postgres rm /tmp/restore.dump
```
`--clean` apaga o conteúdo atual antes de restaurar: confira o arquivo antes (`sha256sum -c`).

### Monitoramento e alertas
O serviço `monitor` confere a cada minuto: o site pelo HTTPS, a API com o banco
(`/health/ready`) e o espaço em disco. Tudo certo, ele manda um "sinal de vida" para um serviço
externo. Se algo falhar duas vezes seguidas, manda o alerta com o motivo. **Se o servidor inteiro
cair**, os sinais param de chegar e o alerta dispara do mesmo jeito.

Configuração (uma vez, grátis no plano básico):
1. Crie uma conta em [healthchecks.io](https://healthchecks.io).
2. Crie dois *checks*:
   * **Site** — período `1 minuto`, tolerância `5 minutos` → copie a URL para `MONITOR_PING_URL`;
   * **Backup** — período `1 dia`, tolerância `2 horas` → copie a URL para `BACKUP_HEARTBEAT_URL`.
3. Em *Integrations*, ligue os canais de alerta: e-mail (comercial@eqrlog.com.br), WhatsApp,
   Telegram ou SMS.
4. Preencha as duas URLs no `docker/.env` e rode `docker compose ... up -d` de novo.

Recomendado também: um monitor **de fora** que acesse o site pela internet (ex.: UptimeRobot,
HTTP a cada 5 minutos em `https://seu-dominio/health/ready`). Ele pega problemas que o monitor
interno não vê, como DNS, firewall ou certificado vencido.

Os containers usam `restart: unless-stopped`: se algum cair, o Docker o sobe de novo. Para
voltarem sozinhos depois de um reboot do servidor, deixe o serviço do Docker habilitado
(`sudo systemctl enable docker`).

## 7. Conferir de fora

```bash
# certificado, cadeia e protocolo
openssl s_client -connect seu-dominio:443 -servername seu-dominio </dev/null 2>/dev/null \
  | openssl x509 -noout -issuer -subject -dates
# TLS 1.0/1.1 têm que ser recusados; 1.2 e 1.3 aceitos
openssl s_client -connect seu-dominio:443 -tls1_1 </dev/null 2>&1 | grep -i "alert\|handshake failure"
openssl s_client -connect seu-dominio:443 -tls1_2 </dev/null 2>&1 | grep "Protocol"
```

Para uma avaliação pública e independente, rode o seu domínio em <https://www.ssllabs.com/ssltest/>.

## 8. Problemas comuns

| Sintoma | Causa provável |
|---|---|
| Caddy não obtém certificado | DNS ainda não propagou, porta 80/443 fechada no firewall, ou `SITE_ADDRESS` com erro de digitação. Veja `docker logs eqrlog-caddy`. |
| `too many certificates` / `rate limit` | Muitas tentativas no Let's Encrypt de produção. Use o staging (`ACME_CA`) para testar. |
| Login do navegador dá erro 500 | `CORS_ORIGINS` sem o `https://<seu-dominio>`. O compose já preenche isso a partir de `SITE_ADDRESS`; se você sobrescreveu, confira. |
| API não sobe: `DATABASE_URL deve definir sslmode` | Em produção o backend se recusa a subir sem `sslmode` explícito. |
| Página do antivírus no lugar do site (local) | Veja a seção 1: o antivírus não conhece a CA local. |
