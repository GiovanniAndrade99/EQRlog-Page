import { NextFunction, Request, Response } from "express";
import { logger } from "@shared/logging/logger";

const ALLOWED_METHODS = ["GET", "HEAD", "POST", "PATCH", "DELETE", "OPTIONS"];
const allowedMethods = new Set(ALLOWED_METHODS);

export function requestFirewallMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (allowedMethods.has(req.method)) {
    next();
    return;
  }

  logger.audit("http.method_blocked", { method: req.method, ip: req.ip, path: req.path });
  res.setHeader("Allow", ALLOWED_METHODS.join(", "));
  res.status(405).json({
    error: { code: "METHOD_NOT_ALLOWED", message: "Metodo HTTP nao permitido", requestId: req.requestId },
  });
}