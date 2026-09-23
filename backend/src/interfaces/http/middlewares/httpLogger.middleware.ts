import { NextFunction, Request, Response } from "express";
import { logger } from "@shared/logging/logger";

/**
 * Log estruturado de UMA linha por requisicao (inicio implicito + fim),
 * com metodo, rota, status, duracao e requestId/userId (injetados
 * automaticamente pelo logger via AsyncLocalStorage). E o log que se usa
 * pra reconstruir "o que aconteceu" olhando so pelo requestId.
 */
export function httpLoggerMiddleware(req: Request, res: Response, next: NextFunction): void {
  const start = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
    const level = res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";

    logger[level]("http.request", {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      ip: req.ip,
      userAgent: req.get("user-agent"),
    });
  });

  next();
}
