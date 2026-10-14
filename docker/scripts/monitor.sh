#!/bin/sh
# ==============================================================================
# Monitor de disponibilidade (servico "monitor" do docker-compose.tls.yml)
#
# A cada MONITOR_INTERVAL_SECONDS confere:
#   1. site     - a pagina inicial responde pelo Caddy (HTTPS);
#   2. api      - /health/ready responde 200 (API de pe E banco conectado);
#   3. disco    - uso do disco abaixo de MONITOR_DISK_MAX_PERCENT.
#
# Tudo OK  -> manda um "sinal de vida" para MONITOR_PING_URL (healthchecks.io).
# Falhou 2x seguidas -> manda MONITOR_PING_URL/fail com o motivo.
#
# Por que sinal de vida e nao so alerta de erro: se o SERVIDOR inteiro cair
# (ou este container), ninguem consegue avisar. O healthchecks.io percebe que
# os sinais pararam de chegar e dispara o alerta (e-mail, WhatsApp, Telegram,
# SMS...) mesmo assim.
# ==============================================================================
set -u

INTERVAL="${MONITOR_INTERVAL_SECONDS:-60}"
SITE="${SITE_ADDRESS:-eqrlog.localhost}"
DISK_MAX="${MONITOR_DISK_MAX_PERCENT:-90}"
# com a CA interna (TLS_MODE=internal) o certificado nao e publico: aceita.
INSECURE=""
[ "${TLS_MODE:-internal}" = "internal" ] && INSECURE="-k"

log() { echo "[monitor] $(date -u '+%Y-%m-%dT%H:%M:%SZ') $*"; }

ping() { # $1 = "" ou "/fail", $2 = corpo (motivo)
  [ -n "${MONITOR_PING_URL:-}" ] || return 0
  curl -fsS -m 10 --retry 3 -o /dev/null --data-raw "$2" "${MONITOR_PING_URL}$1" || log "aviso: nao consegui falar com o monitor externo"
}

check() {
  problems=""
  code=$(curl -s $INSECURE -o /dev/null -w '%{http_code}' -m 15 --connect-to "$SITE:443:caddy:443" "https://$SITE/")
  [ "$code" = "200" ] || problems="$problems site=HTTP$code;"

  code=$(curl -s -o /dev/null -w '%{http_code}' -m 10 "http://api:3000/health/ready")
  [ "$code" = "200" ] || problems="$problems api/banco=HTTP$code;"

  used=$(df -P / | awk 'NR==2 {gsub("%","",$5); print $5}')
  [ "${used:-0}" -lt "$DISK_MAX" ] || problems="$problems disco=${used}%;"

  echo "$problems"
}

[ -n "${MONITOR_PING_URL:-}" ] || log "MONITOR_PING_URL vazio: checando so localmente, sem alertas externos"
failures=0
while true; do
  problems="$(check)"
  if [ -z "$problems" ]; then
    [ "$failures" -gt 0 ] && log "recuperado"
    failures=0
    ping "" "ok"
  else
    failures=$((failures + 1))
    log "falha ($failures):$problems"
    # 2 falhas seguidas evitam alerta falso por um soluco de rede/deploy
    [ "$failures" -ge 2 ] && ping "/fail" "EQR.log com problema em $SITE:$problems"
  fi
  sleep "$INTERVAL"
done
