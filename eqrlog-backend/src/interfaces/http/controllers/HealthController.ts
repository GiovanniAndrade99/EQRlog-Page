import { Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { metricsRegistry } from "@infrastructure/metrics/metrics";
import { logger } from "@shared/logging/logger";

export class HealthController {
  constructor(private readonly prisma: PrismaClient) {}

  /** Liveness: o processo esta de pe. Nao verifica dependencias externas. */
  live = (_req: Request, res: Response): void => {
    res.status(200).json({ status: "ok" });
  };

  /** Readiness: o processo consegue de fato atender trafego (depende do banco). */
  ready = async (_req: Request, res: Response): Promise<void> => {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      res.status(200).json({ status: "ok", database: "up" });
    } catch (err) {
      logger.error("health.ready.failed", { message: err instanceof Error ? err.message : String(err) });
      res.status(503).json({ status: "unavailable", database: "down" });
    }
  };

  metrics = async (_req: Request, res: Response): Promise<void> => {
    res.setHeader("Content-Type", metricsRegistry.contentType);
    res.send(await metricsRegistry.metrics());
  };
}
