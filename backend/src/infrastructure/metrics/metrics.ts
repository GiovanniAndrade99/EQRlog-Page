import client from "prom-client";

/**
 * Registro Prometheus dedicado (nao usa o registro default global) para
 * evitar colisao de metricas caso este modulo seja importado mais de uma vez.
 */
export const metricsRegistry = new client.Registry();
client.collectDefaultMetrics({ register: metricsRegistry, prefix: "eqrlog_" });

export const httpRequestDuration = new client.Histogram({
  name: "eqrlog_http_request_duration_seconds",
  help: "Duracao das requisicoes HTTP em segundos",
  labelNames: ["method", "route", "status_code"] as const,
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [metricsRegistry],
});

export const httpRequestsTotal = new client.Counter({
  name: "eqrlog_http_requests_total",
  help: "Total de requisicoes HTTP processadas",
  labelNames: ["method", "route", "status_code"] as const,
  registers: [metricsRegistry],
});

export const authFailuresTotal = new client.Counter({
  name: "eqrlog_auth_failures_total",
  help: "Total de falhas de autenticacao (login invalido, token invalido, etc.)",
  labelNames: ["reason"] as const,
  registers: [metricsRegistry],
});
