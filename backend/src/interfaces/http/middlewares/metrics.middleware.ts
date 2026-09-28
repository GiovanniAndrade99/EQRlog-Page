import { NextFunction, Request, Response } from "express";
import { httpRequestDuration, httpRequestsTotal } from "@infrastructure/metrics/metrics";

/**
 * Usa `req.route.path` (padrao da rota, ex: "/expenses/:id") em vez de
 * `req.path` (valor real, ex: "/expenses/uuid-123") como label — evita
 * explosao de cardinalidade no Prometheus (uma serie temporal por ID).
 */
export function metricsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const start = process.hrtime.bigint();

  res.on("finish", () => {
    const routePath = req.route?.path ? `${req.baseUrl}${req.route.path}` : req.path;
    const labels = { method: req.method, route: routePath, status_code: String(res.statusCode) };
    const durationSeconds = Number(process.hrtime.bigint() - start) / 1e9;

    httpRequestDuration.observe(labels, durationSeconds);
    httpRequestsTotal.inc(labels);
  });

  next();
}
