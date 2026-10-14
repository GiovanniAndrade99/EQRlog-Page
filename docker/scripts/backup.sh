#!/bin/sh
# ==============================================================================
# Backup automatico do Postgres (servico "backup" do docker-compose.tls.yml)
#
#  - pg_dump em formato custom (-Fc, comprimido) pela rede interna, com TLS
#    verificado contra a CA do proprio banco;
#  - confere se o arquivo abre (pg_restore --list) antes de considerar valido;
#  - guarda em /backups/daily (BACKUP_KEEP_DAYS dias) e, no dia 1 de cada mes,
#    uma copia em /backups/monthly (BACKUP_KEEP_MONTHS meses);
#  - opcional: copia para fora do servidor com rclone (BACKUP_OFFSITE);
#  - opcional: avisa um monitor (BACKUP_HEARTBEAT_URL, ex.: healthchecks.io).
#    Se um backup falhar ou parar de rodar, o monitor dispara o alerta.
#
# Restaurar: ver docker/README.md, secao "Backup e restauracao".
# ==============================================================================
set -u

INTERVAL_HOURS="${BACKUP_INTERVAL_HOURS:-24}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
KEEP_MONTHS="${BACKUP_KEEP_MONTHS:-12}"
DIR=/backups

log() { echo "[backup] $(date -u '+%Y-%m-%dT%H:%M:%SZ') $*"; }

ping_monitor() { # $1 = "" (sucesso) ou "/fail"
  [ -n "${BACKUP_HEARTBEAT_URL:-}" ] || return 0
  wget -q -T 10 -O /dev/null "${BACKUP_HEARTBEAT_URL}$1" || log "aviso: nao consegui avisar o monitor"
}

if [ -n "${BACKUP_OFFSITE:-}" ] && ! command -v rclone >/dev/null 2>&1; then
  log "instalando rclone para a copia off-site"
  apk add --no-cache rclone >/dev/null || log "ERRO: nao foi possivel instalar o rclone"
fi

run_backup() {
  stamp="$(date -u '+%Y%m%d-%H%M%S')"
  mkdir -p "$DIR/daily" "$DIR/monthly"
  file="$DIR/daily/eqrlog-$stamp.dump"
  tmp="$file.partial"

  log "iniciando dump"
  if ! pg_dump -Fc --no-owner --no-privileges -f "$tmp"; then
    log "ERRO: pg_dump falhou"; rm -f "$tmp"; return 1
  fi
  if ! pg_restore --list "$tmp" >/dev/null 2>&1; then
    log "ERRO: arquivo gerado nao e um dump valido"; rm -f "$tmp"; return 1
  fi
  mv "$tmp" "$file"
  chmod 600 "$file"
  sha256sum "$file" | sed "s#$DIR/daily/##" > "$file.sha256"
  log "ok: $(basename "$file") ($(du -h "$file" | cut -f1))"

  if [ "$(date -u '+%d')" = "01" ]; then
    cp "$file" "$DIR/monthly/" && cp "$file.sha256" "$DIR/monthly/"
    log "copia mensal guardada"
  fi

  # rotacao
  find "$DIR/daily" -name 'eqrlog-*.dump*' -mtime +"$KEEP_DAYS" -delete
  find "$DIR/monthly" -name 'eqrlog-*.dump*' -mtime +"$((KEEP_MONTHS * 31))" -delete

  if [ -n "${BACKUP_OFFSITE:-}" ]; then
    if rclone copy "$DIR" "$BACKUP_OFFSITE" --include 'daily/**' --include 'monthly/**' --max-age 48h; then
      log "copia off-site enviada para $BACKUP_OFFSITE"
    else
      log "ERRO: falha na copia off-site"; return 1
    fi
  fi
  return 0
}

while true; do
  if run_backup; then ping_monitor ""; else ping_monitor "/fail"; fi
  sleep "$((INTERVAL_HOURS * 3600))"
done
