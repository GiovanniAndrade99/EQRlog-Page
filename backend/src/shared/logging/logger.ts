import pino from "pino";
import { env } from "@shared/config/env";
import { requestContext } from "@shared/logging/requestContext";
import { anonymizeIp } from "@shared/logging/anonymizeIp";

/**
 * Campos que jamais devem aparecer em texto puro nos logs, em nenhum nivel
 * de profundidade do objeto logado. O pino substitui o valor por "[Redacted]".
 */
const REDACT_PATHS = [
  "password",
  "*.password",
  "*.*.password",
  "newPassword",
  "*.newPassword",
  "passwordHash",
  "*.passwordHash",
  "token",
  "*.token",
  "accessToken",
  "*.accessToken",
  "authorization",
  "*.authorization",
  "req.headers.authorization",
  "req.headers.cookie",
  "*.headers.authorization",
  "*.headers.cookie",
  // dado pessoal: cifrado no banco, entao tambem nao pode vazar pelo log.
  // ("name" fica de fora de proposito: o pino usa "name" pro nome do
  // servico e erros tem err.name — nome de usuario nao e logado.)
  "email",
  "*.email",
  "*.*.email",
];

const base = pino({
  name: env.SERVICE_NAME,
  level: env.LOG_LEVEL,
  redact: { paths: REDACT_PATHS, censor: "[Redacted]" },
  formatters: {
    level(label) {
      // nivel como string legivel no JSON, em vez de numero
      return { level: label };
    },
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  transport:
    env.LOG_FORMAT === "pretty"
      ? { target: "pino-pretty", options: { colorize: true, translateTime: "HH:MM:ss.l", ignore: "pid,hostname" } }
      : undefined,
});

/**
 * Injeta automaticamente requestId (vindo do AsyncLocalStorage) em
 * toda linha de log, sem que cada chamada precise passar esses campos.
 * Use este logger em toda a aplicacao — nunca console.log diretamente.
 *
 * Campo "ip": e SEMPRE anonimizado aqui (ver anonymizeIp), num ponto so,
 * para que nenhum log — atual ou futuro — grave o IP completo do visitante.
 */
function withContext(extra?: Record<string, unknown>) {
  const ctx = requestContext.get();
  return {
    ...(ctx?.requestId ? { requestId: ctx.requestId } : {}),
    ...(ctx?.route ? { route: ctx.route } : {}),
    ...extra,
    ...(extra && "ip" in extra ? { ip: anonymizeIp(extra.ip) } : {}),
  };
}

export const logger = {
  debug(message: string, extra?: Record<string, unknown>) {
    base.debug(withContext(extra), message);
  },
  info(message: string, extra?: Record<string, unknown>) {
    base.info(withContext(extra), message);
  },
  warn(message: string, extra?: Record<string, unknown>) {
    base.warn(withContext(extra), message);
  },
  error(message: string, extra?: Record<string, unknown>) {
    base.error(withContext(extra), message);
  },
  /** Eventos de seguranca/auditoria (contato recebido, honeypot, rate limit, etc). */
  audit(event: string, extra?: Record<string, unknown>) {
    base.info(withContext({ ...extra, audit: true, event }), `audit: ${event}`);
  },
};
