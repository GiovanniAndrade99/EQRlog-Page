import rateLimit from "express-rate-limit";
import { Request, Response } from "express";
import { env } from "@shared/config/env";
import { logger } from "@shared/logging/logger";

function tooManyRequestsHandler(req: Request, res: Response) {
  logger.audit("rate_limit.exceeded", { ip: req.ip, path: req.path });
  res.status(429).json({
    error: { code: "TOO_MANY_REQUESTS", message: "Muitas tentativas. Tente novamente mais tarde.", requestId: req.requestId },
  });
}

/** Limite global, aplicado a toda a API — contem abuso genérico/scraping. */
export const globalRateLimiter = rateLimit({
  windowMs: env.GLOBAL_RATE_LIMIT_WINDOW_MINUTES * 60_000,
  limit: env.GLOBAL_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  handler: tooManyRequestsHandler,
});

/**
 * Formulario de contato do site: publico, sem login, e grava no banco —
 * alvo natural de spam. Poucas mensagens por IP por hora (uma pessoa de
 * verdade manda uma ou duas).
 */
export const contactRateLimiter = rateLimit({
  windowMs: env.CONTACT_RATE_LIMIT_WINDOW_MINUTES * 60_000,
  limit: env.CONTACT_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  handler: tooManyRequestsHandler,
});
