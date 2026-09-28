import { NextFunction, Request, Response } from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "@shared/config/env";
import { UnauthorizedError } from "@shared/errors/AppError";
import { logger } from "@shared/logging/logger";

const BEARER_PREFIX = "Bearer ";

// compara os hashes (tamanho fixo) em vez das strings: timingSafeEqual exige
// buffers do mesmo tamanho, e comparar direto vazaria o tamanho do token.
function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/**
 * Protege /health/metrics: as metricas expoem rotas, volume de trafego,
 * contagem de falhas de login e dados do processo — informacao util pra
 * quem esta mapeando o sistema. So quem tem o METRICS_TOKEN (o scraper do
 * Prometheus) le. Sem METRICS_TOKEN configurado a rota fica desligada (404),
 * nunca aberta por padrao.
 */
export function metricsAuthMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (!env.METRICS_TOKEN) {
    res.status(404).json({
      error: { code: "NOT_FOUND", message: `Rota ${req.method} ${req.path} nao existe`, requestId: req.requestId },
    });
    return;
  }

  const header = req.header("authorization");
  const token = header?.startsWith(BEARER_PREFIX) ? header.slice(BEARER_PREFIX.length).trim() : "";

  if (!token || !timingSafeEqual(digest(token), digest(env.METRICS_TOKEN))) {
    logger.audit("metrics.unauthorized", { ip: req.ip });
    return next(new UnauthorizedError("Token de metricas invalido ou ausente"));
  }

  next();
}
